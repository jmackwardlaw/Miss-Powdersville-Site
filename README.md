# Miss Powdersville — Mattison Broome

Static one-page site. No build step. Vercel serves it as-is.

## Files
- `index.html` — the whole site
- `styles.css` — the whole design
- `images/` — drop photos here

## Photos needed
Two files, nothing else:
- `images/hero.jpg` — portrait orientation (4:5), crown shot
- `images/about.jpg` — square (1:1), casual / teaching / dance

Until those exist the slots show a pink gradient with the alt text. Site still works.

## Before publishing — open items

1. **Donation QR is live.** `images/zelle-qr.png` is cropped from the printed flyer —
   Fran Broome's personal Zelle account, shown with a disclaimer line in the page.
   Known trade-offs, accepted: Zelle payments are not reversible, and a public QR
   can be screenshotted and re-posted with a swapped code. Worth periodically
   searching for the image elsewhere, and re-cropping from the original flyer if
   the account ever changes.
2. **Statistics need citations.** `#numbers` has a `Sources:` line that is empty.
   Fill it in from DAODAS, America's Health Rankings, SC DPH, and NSDUH.
   Judges and reporters will ask.
3. **988 label.** The fact sheet lists 988 as "SC Office of Substance Use Services."
   988 is the national Suicide & Crisis Lifeline. Labeled correctly in the HTML —
   verify before changing it. Never publish a wrong crisis number.
4. **Facebook link** in the footer is a placeholder. Needs the real profile URL.
5. **Partner orgs** (Love Well Ministries, The Bridge Center) are named but not
   linked. Get their URLs and permission to list them.

## Deploy
Push to GitHub, import the repo in Vercel, framework preset "Other". No config needed.
