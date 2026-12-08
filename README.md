# Miss Powdersville — Mattison Broome

Static one-page site. No build step. Vercel serves it as-is.

## Files
- `index.html` — the whole site
- `styles.css` — the whole design
- `images/` — drop photos here

## Photos

Normally: upload them in **/admin → Photos**. The browser shrinks each photo to a
1600px long edge and re-encodes it as JPEG before uploading, so a raw phone photo
is fine. The upload records itself immediately — no Save step.

The two slots are the hero (top of the page, portrait suits it) and the about
photo (beside the biography, square suits it).

`images/hero.jpg` and `images/about.jpg` are still honoured as committed
fallbacks if they exist, but an uploaded photo wins. With neither, the slot shows
a "Photo coming soon" block — never a broken-image icon.

Known limitation: iPhone `.HEIC` files can't be decoded by Chrome, so the upload
fails with a message explaining how to get a JPG instead. Safari handles them.

## Before publishing — open items

1. **Donation flyer is live.** `images/support-flyer.webp` is the full printed flyer
   (Fran Broome's personal Zelle account). Served at its native 1024x1536 on purpose:
   shown whole, the QR only renders ~95px wide on a phone, which is marginal to scan,
   so the image is wrapped in a link to itself — tapping opens it full size. Don't
   downscale the file without re-checking that the code still scans.
   Known trade-offs, accepted: Zelle payments are not reversible, and a public QR
   can be screenshotted and re-posted with a swapped code. Worth periodically
   searching for the image elsewhere, and re-exporting from the original flyer if
   the account ever changes. Source flyer: `QR Code.docx`.
   This repo is public, so the flyer is reachable through GitHub code search as
   well as from the site itself.
2. **Statistics need citations.** `#numbers` has a `Sources:` line that is empty.
   Fill it in from DAODAS, America's Health Rankings, SC DPH, and NSDUH.
   Judges and reporters will ask.
3. **988 label.** The fact sheet lists 988 as "SC Office of Substance Use Services."
   988 is the national Suicide & Crisis Lifeline. Labeled correctly in the HTML —
   verify before changing it. Never publish a wrong crisis number.
4. **Facebook link** in the footer is a placeholder. Needs the real profile URL.
5. **Partner orgs** (Love Well Ministries, The Bridge Center) are named but not
   linked. Get their URLs and permission to list them.

## The /admin editor

`https://misspowdersville2027.com/admin` — sign in with Google, edit the
appearances list and any wording on the page.

How it fits together:
- `admin/` is the editor. It reads the field list out of `index.html` at runtime
  by looking for `data-edit` / `data-label` attributes, so **the page is the only
  place the editable fields are defined**. Add `data-edit="some.key"
  data-label="Friendly name"` to any element and it shows up in the editor by itself.
- `api/content.js` is the only server code. GET is public (the live page reads it);
  POST requires a Google sign-in whose email is on the approved list.
- Saved content lives in a Vercel Blob called `content.json`. Only wording that
  actually differs from `index.html` is stored, so untouched copy keeps rendering
  straight from the HTML.
- Stored HTML is sanitized on write *and* again on render, down to
  strong/em/b/i/br/a. This page carries a donation QR; a compromised editor
  account must not be able to inject script.

### Setup — done

Both steps below are complete. `GET /api/content` reports `storageOk: true`
and the sign-in button renders, so Google accepts the origins. Kept here in
case the project is ever rebuilt or the domain changes.

Note: the connected store provides `BLOB_STORE_ID` + OIDC, **not**
`BLOB_READ_WRITE_TOKEN`. `@vercel/blob` v2 handles both; v0.x does not.

**1. Google sign-in**
- In <https://console.cloud.google.com> create a project.
- *APIs & Services → OAuth consent screen*: External, fill in app name and
  support email. Then either add both approved addresses as **Test users**, or
  click **Publish app** — the only scopes used are email/profile, which need no
  Google review.
- *Credentials → Create credentials → OAuth client ID → Web application.*
  Authorized JavaScript origins (all three):
  - `https://www.misspowdersville2027.com`
  - `https://misspowdersville2027.com`
  - `https://miss-powdersville-site.vercel.app`
  No redirect URIs are needed.
- Copy the Client ID, then: `vercel env add GOOGLE_CLIENT_ID production`

**2. Connect the Blob store** (saving fails until this is done)
- The store `miss-powdersville-content` already exists but is not attached.
- Vercel dashboard → this project → **Storage** → connect it. That adds
  `BLOB_READ_WRITE_TOKEN` on its own.

Then redeploy: `vercel deploy --prod`

### Who can edit
| Env var | Value | Can do |
|---|---|---|
| `SUPERADMIN_EMAILS` | wardlawj@apps.anderson1.org | everything, including adding/removing editors |
| `ADMIN_EMAILS` | coachbroome24@gmail.com | edit appearances and wording |

Extra editors added through the *Who can edit* tab are stored in the blob, not in
env vars. The two addresses above are baked into env vars so they can always get
in even if stored content is lost.

## Deploy
Push to GitHub, import the repo in Vercel, framework preset "Other". No config needed.
