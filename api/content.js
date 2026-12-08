const store = require("../lib/store");

const MAX_BYTES = 300000;

function cleanAppearances(input) {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 200)
    .map(function (a) {
      if (!a || typeof a !== "object") return null;
      const date = String(a.date || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      const str = function (v, max) { return String(v == null ? "" : v).trim().slice(0, max); };
      const event = str(a.event, 160);
      if (!event) return null;
      return {
        date: date,
        time: str(a.time, 40),
        event: event,
        location: str(a.location, 160),
        note: str(a.note, 400)
      };
    })
    .filter(Boolean);
}

function cleanText(input) {
  if (!input || typeof input !== "object") return {};
  const out = {};
  Object.keys(input)
    .slice(0, 400)
    .forEach(function (k) {
      if (!/^[\w.]{1,60}$/.test(k)) return;
      const v = input[k];
      if (typeof v !== "string") return;
      out[k] = v.slice(0, 5000);
    });
  return out;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    const read = await store.readContent();
    const base = read.content;
    const publicContent = {
      text: base.text || {},
      appearances: Array.isArray(base.appearances) ? base.appearances : [],
      photos: store.cleanPhotos(base.photos),
      // Public by design: an OAuth client ID is not a secret, and /admin
      // needs it before anyone has signed in.
      googleClientId: process.env.GOOGLE_CLIENT_ID || "",
      // Infrastructure health, not data.
      storageOk: read.ok
    };

    // Admin UI asks for the full picture, including who can edit.
    const auth = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (auth) {
      const who = await store.verifyGoogleToken(auth);
      if (!who.error) {
        const role = store.roleFor(who.email, base);
        if (role) {
          return res.status(200).json(
            Object.assign({}, publicContent, {
              admins: base.admins || [],
              role: role,
              email: who.email,
              storageReady: read.ok,
              storageError: read.error
            })
          );
        }
      }
    }

    // Public read. Emails are never included here.
    return res.status(200).json(publicContent);
  }

  if (req.method === "POST") {
    const gate = await store.requireEditor(req);
    if (gate.status !== 200) return res.status(gate.status).json({ error: gate.error });

    if (!store.hasStorage()) {
      return res.status(503).json({
        error:
          "Storage is not connected yet. In Vercel, open the project's Storage tab and connect the 'miss-powdersville-content' Blob store, then redeploy."
      });
    }

    const current = gate.read.content;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const next = {
      text: cleanText(body.text),
      appearances: cleanAppearances(body.appearances),
      admins: Array.isArray(current.admins) ? current.admins : [],
      // Photos are only ever changed by /api/upload.
      photos: store.cleanPhotos(current.photos)
    };

    // Only a superadmin may change who is allowed in.
    if (body.admins !== undefined) {
      if (gate.role !== "superadmin") {
        return res.status(403).json({ error: "Only a superadmin can change the editor list." });
      }
      next.admins = (Array.isArray(body.admins) ? body.admins : [])
        .map(function (e) { return String(e).trim().toLowerCase(); })
        .filter(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); })
        .slice(0, 50);
    }

    if (JSON.stringify(next).length > MAX_BYTES) {
      return res.status(413).json({ error: "That is too much content to save at once." });
    }

    try {
      await store.writeContent(next);
    } catch (e) {
      return res.status(500).json({ error: "Could not save: " + (e && e.message ? e.message : e) });
    }

    return res.status(200).json({ ok: true, savedBy: gate.email, at: new Date().toISOString() });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed." });
};
