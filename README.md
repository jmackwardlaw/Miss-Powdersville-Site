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

1. **Donation method.** The flyer uses a personal Zelle QR on Fran Broome's account.
   Zelle has no purchase protection and no refunds, the QR is trivially swapped by
   anyone who screenshots the page, and the flyer shows a partial phone number.
   Safer: a sponsorship email (current behavior), or a Venmo/PayPal page with the
   display name visible. Decide before putting a QR image on a public URL.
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
