const { put } = require("@vercel/blob");
const store = require("../lib/store");

const SLOTS = { hero: 1, about: 1 };
const MAX_BYTES = 3 * 1024 * 1024; // the browser shrinks photos first; this is a backstop

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const gate = await store.requireEditor(req);
  if (gate.status !== 200) return res.status(gate.status).json({ error: gate.error });

  if (!store.hasStorage()) {
    return res.status(503).json({ error: "Storage is not connected yet." });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const slot = String(body.slot || "");
  if (!SLOTS[slot]) return res.status(400).json({ error: "Unknown photo slot." });

  // The browser sends a resized JPEG as a data URL.
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
    String(body.dataUrl || "")
  );
  if (!match) return res.status(400).json({ error: "That file did not arrive as an image." });

  let bytes;
  try {
    bytes = Buffer.from(match[2], "base64");
  } catch (e) {
    return res.status(400).json({ error: "Could not read the image data." });
  }
  if (!bytes.length) return res.status(400).json({ error: "That image was empty." });
  if (bytes.length > MAX_BYTES) {
    return res.status(413).json({ error: "That photo is too large even after shrinking." });
  }

  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const pathname = "photos/" + slot + "-" + Date.now() + "." + ext;

  let uploaded;
  try {
    uploaded = await put(pathname, bytes, {
      access: "public",
      contentType: "image/" + match[1],
      addRandomSuffix: false,
      cacheControlMaxAge: 31536000
    });
  } catch (e) {
    return res.status(500).json({
      error: "Could not upload: " + (e && e.message ? e.message : e)
    });
  }

  // Record it straight away, so uploading a photo is the whole job —
  // nobody has to remember to press Save afterwards.
  const current = gate.read.content;
  const photos = store.cleanPhotos(current.photos);
  photos[slot] = uploaded.url;

  try {
    await store.writeContent({
      text: current.text || {},
      appearances: Array.isArray(current.appearances) ? current.appearances : [],
      admins: Array.isArray(current.admins) ? current.admins : [],
      photos: photos
    });
  } catch (e) {
    return res.status(500).json({
      error: "Photo uploaded but could not be attached: " + (e && e.message ? e.message : e)
    });
  }

  return res.status(200).json({ ok: true, slot: slot, url: uploaded.url });
};
