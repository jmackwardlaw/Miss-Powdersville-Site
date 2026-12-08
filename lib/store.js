/* Shared auth + content storage, used by api/content.js and api/upload.js. */
const { put, list } = require("@vercel/blob");

const BLOB_PATH = "content.json";
const EMPTY = { text: {}, appearances: [], admins: [], photos: {} };

function emails(envValue) {
  return String(envValue || "")
    .split(/[,\s]+/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(Boolean);
}

/* Vercel's Blob integration hands functions either a read/write token or a
   store id plus an OIDC token, depending on when the store was connected.
   The SDK understands both, so just check that one of them is present. */
function hasStorage() {
  return !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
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

async function readContent() {
  if (!hasStorage()) return { content: EMPTY, ok: false, error: "No Blob store is connected." };
  try {
    const found = await list({ prefix: BLOB_PATH, limit: 1 });
    const blob = (found.blobs || []).find(function (b) { return b.pathname === BLOB_PATH; });
    if (!blob) return { content: EMPTY, ok: true, error: null }; // reachable, nothing saved yet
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

async function writeContent(next) {
  await put(BLOB_PATH, JSON.stringify(next), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0
  });
}

/* Only accept photo URLs we produced: public Vercel Blob URLs. */
function cleanPhotos(input) {
  if (!input || typeof input !== "object") return {};
  const out = {};
  ["hero", "about"].forEach(function (slot) {
    const v = input[slot];
    if (typeof v !== "string" || !v) return;
    if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(v)) return;
    out[slot] = v.slice(0, 500);
  });
  return out;
}

async function requireEditor(req) {
  const read = await readContent();
  const auth = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const who = await verifyGoogleToken(auth);
  if (who.error) return { status: 401, error: who.error, read: read };
  const role = roleFor(who.email, read.content);
  if (!role) {
    return {
      status: 403,
      error: who.email + " is not on the approved list for this site.",
      read: read
    };
  }
  return { status: 200, email: who.email, role: role, read: read };
}

module.exports = {
  BLOB_PATH, EMPTY, emails, hasStorage, verifyGoogleToken,
  roleFor, readContent, writeContent, cleanPhotos, requireEditor
};
