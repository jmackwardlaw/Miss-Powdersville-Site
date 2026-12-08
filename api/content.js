const { put, list } = require("@vercel/blob");

const BLOB_PATH = "content.json";
const MAX_BYTES = 300000;

function emails(envValue) {
  return String(envValue || "")
    .split(/[,\s]+/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(Boolean);
}

/* ponytail: Google's tokeninfo endpoint does the signature check for us.
   One extra round trip per request, which is nothing at this volume.
   If logins ever feel slow, verify the JWT locally against Google's JWKS. */
async function verifyGoogleToken(token) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return { error: "GOOGLE_CLIENT_ID is not set on the server." };
  if (!token) return { error: "Not signed in." };

  let data;
  try {
    const r = await fetch(
      "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token)
    );
    if (!r.ok) return { error: "Sign-in token was rejected by Google." };
    data = await r.json();
  } catch (e) {
    return { error: "Could not reach Google to check the sign-in." };
  }

  if (data.aud !== clientId) return { error: "Token was issued for a different app." };
  if (data.iss !== "accounts.google.com" && data.iss !== "https://accounts.google.com") {
    return { error: "Token has an unexpected issuer." };
  }
  if (data.email_verified !== "true" && data.email_verified !== true) {
    return { error: "That Google account has no verified email address." };
  }
  if (Number(data.exp) * 1000 < Date.now()) return { error: "Sign-in expired. Sign in again." };
  if (!data.email) return { error: "Google did not return an email address." };

  return { email: String(data.email).toLowerCase(), name: data.name || "" };
}

/* Vercel's Blob integration hands functions either a read/write token or a
   store id plus an OIDC token, depending on when the store was connected.
   The SDK understands both, so just check that one of them is present. */
function hasStorage() {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

const EMPTY = { text: {}, appearances: [], admins: [] };

async function readContent() {
  if (!hasStorage()) return { content: EMPTY, ok: false, error: "No Blob store is connected." };
  try {
    const found = await list({ prefix: BLOB_PATH, limit: 1 });
    const blob = (found.blobs || []).find(function (b) { return b.pathname === BLOB_PATH; });
    if (!blob) return { content: EMPTY, ok: true, error: null }; // store reachable, nothing saved yet
    const r = await fetch(blob.url + "?t=" + Date.now());
    if (!r.ok) return { content: EMPTY, ok: true, error: null };
    const parsed = await r.json();
    return {
      content: parsed && typeof parsed === "object" ? parsed : EMPTY,
      ok: true,
      error: null
    };
  } catch (e) {
    return { content: EMPTY, ok: false, error: e && e.message ? e.message : String(e) };
  }
}

function roleFor(email, stored) {
  const supers = emails(process.env.SUPERADMIN_EMAILS);
  if (supers.indexOf(email) !== -1) return "superadmin";
  const baseline = emails(process.env.ADMIN_EMAILS);
  const extra = Array.isArray(stored && stored.admins)
    ? stored.admins.map(function (e) { return String(e).toLowerCase(); })
    : [];
  if (baseline.indexOf(email) !== -1 || extra.indexOf(email) !== -1) return "editor";
  return null;
}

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
  const read = await readContent();
  const stored = read.content;

  if (req.method === "GET") {
    const base = stored;
    const publicContent = {
      text: base.text || {},
      appearances: Array.isArray(base.appearances) ? base.appearances : [],
      // Public by design: an OAuth client ID is not a secret, and /admin
      // needs it before anyone has signed in.
      googleClientId: process.env.GOOGLE_CLIENT_ID || "",
      // Infrastructure health, not data. Lets /admin warn before someone
      // types out a long edit that cannot be saved.
      storageOk: read.ok
    };

    // Admin UI asks for the full picture, including who can edit.
    const auth = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (auth) {
      const who = await verifyGoogleToken(auth);
      if (!who.error) {
        const role = roleFor(who.email, stored);
        if (role) {
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).json(
            Object.assign({}, publicContent, {
              admins: (stored && stored.admins) || [],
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
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(publicContent);
  }

  if (req.method === "POST") {
    const auth = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const who = await verifyGoogleToken(auth);
    if (who.error) return res.status(401).json({ error: who.error });

    const role = roleFor(who.email, stored);
    if (!role) {
      return res.status(403).json({
        error: who.email + " is not on the approved list for this site."
      });
    }

    if (!hasStorage()) {
      return res.status(503).json({
        error:
          "Storage is not connected yet. In Vercel, open the project's Storage tab and connect the 'miss-powdersville-content' Blob store, then redeploy."
      });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const next = {
      text: cleanText(body.text),
      appearances: cleanAppearances(body.appearances),
      admins: Array.isArray(stored && stored.admins) ? stored.admins : []
    };

    // Only a superadmin may change who is allowed in.
    if (body.admins !== undefined) {
      if (role !== "superadmin") {
        return res.status(403).json({ error: "Only a superadmin can change the editor list." });
      }
      next.admins = (Array.isArray(body.admins) ? body.admins : [])
        .map(function (e) { return String(e).trim().toLowerCase(); })
        .filter(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); })
        .slice(0, 50);
    }

    const payload = JSON.stringify(next);
    if (payload.length > MAX_BYTES) {
      return res.status(413).json({ error: "That is too much content to save at once." });
    }

    try {
      await put(BLOB_PATH, payload, {
        access: "public",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 0
      });
    } catch (e) {
      return res.status(500).json({ error: "Could not save: " + (e && e.message ? e.message : e) });
    }

    return res.status(200).json({ ok: true, savedBy: who.email, at: new Date().toISOString() });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed." });
};
