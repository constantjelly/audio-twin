# Project: Audio Twin site

Build a small, fast, static website for an Instagram page that connects people who share a Spotify "Audio Twin" card. Visitors upload a screenshot of their Audio Twin card, the site reads the text on their own phone, they confirm it, and the data goes into a Tally form. Instagram is the traffic source, so most visitors arrive on a phone from a link in a bio or story.

## What the card contains

Spotify's Audio Twin card (two layouts, samples in `/samples/`) shows five facts:

| Field | Example |
|---|---|
| Location ("close to") | Buenos Aires, Argentina |
| Age | 21 |
| Star sign | Scorpio |
| Usually listens | Late night |
| Joined Spotify | March 2019 |

These five fields are the data the site collects. Matching happens later, offline, so the site does not need any matching logic.

## Hard constraints

- **Mobile first.** Design at 360px wide first, then scale up. Test at 360, 390, 768 and 1280px. Nothing may scroll sideways.
- **Static only.** Plain HTML, CSS and vanilla JavaScript. No framework, no build step, no backend. It must deploy to Cloudflare Pages or GitHub Pages as-is.
- **Free to run.** No paid services. Submissions go through an embedded Tally form (URL supplied by the owner), so the site never touches a database.
- **Fast.** Whole site under 150 KB excluding fonts and the OCR files. No external requests except the Tally embed. Self-host fonts (woff2) and the OCR library. No analytics, trackers or cookie banners.
- **Works without scanning.** Typing the five fields by hand must always work.

## Design: brutalist, but friendly

Raw and loud, but obvious to use. A first-time visitor must know what to do within 3 seconds.

- **Colors:** off-white background `#F4F1EA`, black `#000` text and borders, one acid accent `#C6FF00`, one alert color `#FF4D00` used sparingly. No gradients, no transparency, no dark mode.
- **Borders and shadows:** 3px solid black borders on every block, button and input. Hard offset shadows only (`box-shadow: 6px 6px 0 #000`), no blur. Zero border radius everywhere.
- **Type:** one heavy grotesk for headings (Archivo Black or similar, uppercase, very large, tight line height) and one monospace for body (Space Mono or JetBrains Mono). Headings use `clamp()`. Body text 16px minimum.
- **Layout:** single column on mobile, stacked labelled boxes, lots of empty space around the main button. On desktop cap content at about 960px and keep the same style.
- **Buttons:** full width on mobile, at least 56px tall, uppercase label, pressed state shifts 4px down-right and removes the shadow. The primary button uses the accent color.
- **Inputs:** 16px or larger font (prevents iOS zoom), 52px tall, visible labels above (never placeholder-only), thick focus outline in the alert color.
- **Motion:** almost none. A marquee strip of cities is allowed, but it must stop under `prefers-reduced-motion`.
- **Accessibility:** contrast at least 4.5:1, visible focus states, semantic HTML, a real `<label>` for every input, tap targets at least 48px.

## Pages

1. **`index.html` (home)**
   - Giant headline and one line: "Upload your Audio Twin card. Find your twin."
   - One primary button: **FIND MY TWIN**, linking to `#join`.
   - Three-step strip: 1. Upload your card 2. We match you 3. Meet your twin on Instagram.
   - Instagram follow button, footer link to the privacy page.
2. **Join section (`#join` on the home page)**: the scan flow below, ending in the Tally embed.
3. **`card.html` (share card)**: after the visitor confirms their five fields, they can make a brutalist 1080x1920 share image on a `<canvas>` ("My audio twin is in {location}. Looking for mine." plus the site URL). Buttons: **SHARE** (Web Share API with the file when supported) and **DOWNLOAD PNG** as fallback. Show a preview scaled to the phone screen. Runs fully in the browser.
4. **`privacy.html`**: plain language on what we collect, that handles are only shared after both people consent, that data is never sold, how to request deletion (contact email supplied by the owner), and who runs the page. State clearly that screenshots are read on the visitor's own device and are never uploaded.

## Scan feature (screenshot to fields)

**The image must never leave the visitor's device.**

- **Engine:** Tesseract.js (OCR in the browser). Self-host its worker, core wasm and English language data in `/vendor/tesseract/` so nothing loads from a CDN. Lazy-load it only after the visitor taps **SCAN MY CARD**.
- **Flow:**
  1. Bordered box with **SCAN MY CARD** (file input, `accept="image/*"`, works with the phone gallery) and a smaller **OR TYPE IT YOURSELF** link.
  2. While scanning, show a progress bar and the text "Reading your card on your phone. Nothing is uploaded."
  3. Show five **editable fields** (location, age, star sign, usually listens, joined Spotify) filled from the scan. Highlight any field the parser could not find. Tell the visitor to check and fix them.
  4. Ask for their Instagram handle and a required consent checkbox, then **CONTINUE** loads the Tally embed with the values prefilled via hidden fields `location`, `age`, `star_sign`, `listens`, `joined`, `handle`. Check Tally's current docs for how prefill and embed work. If prefill fails, show the text with a **COPY** button.
  5. If the age is under 18, do not ask for an email, and make handle sharing off by default.
- **Preprocessing:** downscale large images (max about 1600px on the long side), convert to grayscale, boost contrast. Use page segmentation mode 6. If fewer than three fields are found, retry once with inverted colors.
- **Free the image** from memory after scanning. Never upload, store, log or send it anywhere.

### Parsing rules (`js/scan.js`)

OCR reads the card in reading order, and the two-column layout comes out merged on single lines. The two sample cards produce this raw text (use these as test fixtures):

Card 1 (in-app screenshot, has phone UI noise):
```
(1:24 - 9Ou
€ 6 a0)
Your audio twin is close to
Buenos Aires,
Argentina

Age Star sign
21 Scorpio
Usually listens Joined Spotify
Late night March 2019
Next
NV; Share this story
```

Card 2 (shared story image):
```
My Audio Twin
Located close to:
Athens, Greece
Age Star sign
36 Capricorn
Usually listens Joined Spotify
Afternoon March 2024
4 - - be.
=> SPOTIFY.COM/WRAPPED
```

Expected results: card 1 gives `Buenos Aires, Argentina`, `21`, `Scorpio`, `Late night`, `March 2019`. Card 2 gives `Athens, Greece`, `36`, `Capricorn`, `Afternoon`, `March 2024`.

Rules:
- Split into lines, trim, drop empty lines. Ignore anything that is not part of the five fields (clock, "Next", "Share this story", "My Audio Twin", the Spotify URL, random symbols).
- **Location:** the line(s) after the one containing "close to" (up to the line that starts with "Age"). Join wrapped lines with a space ("Buenos Aires," + "Argentina").
- **Age and star sign:** the line after the one containing "Age" and "Star sign". Age is the first whole number between 10 and 99. Star sign is one of the 12 zodiac names, matched case-insensitively with tolerance for one wrong character.
- **Listening time and joined date:** the line after the one containing "Usually listens" and "Joined". Joined is a month name plus a four-digit year (tolerate one wrong character in the month). Listening time is the text left over on that line (for example "Late night", "Afternoon").
- If a field is not found, leave it empty and highlight it. Never block the visitor.
- Keep the parser as one small, commented function with a fixture test (`tests/parse.test.js`, runnable with `node`) covering both cards.

## Copy

Short, direct, a little funny. Sentences under 15 words. Uppercase labels. No corporate language. Keep all static text in the HTML so the owner can edit it easily.

## Files

```
/index.html
/card.html
/privacy.html
/css/style.css      (one stylesheet, CSS variables for colors and spacing)
/js/scan.js         (OCR flow, preprocessing, text parsing)
/js/card.js         (canvas share card)
/vendor/tesseract/  (self-hosted Tesseract.js worker, wasm core, English data)
/fonts/             (self-hosted woff2)
/assets/            (logo, favicon, og-image if provided)
/samples/           (the owner's sample Audio Twin screenshots, development only, not deployed)
/tests/parse.test.js
/README.md          (how to change the Tally URL, how to deploy)
```

## Meta and sharing

Viewport meta tag, title, description, and Open Graph and Twitter card tags so links look good when shared on Instagram and WhatsApp. Add a favicon. If no logo is provided, make a black square with an accent-colored letter.

## Do not

- Do not add frameworks, CDNs, or tracking. The only third-party code allowed is Tesseract.js, committed into `/vendor/` and self-hosted.
- Do not store or log any user data or image.
- Do not use rounded corners, gradients, blur, or soft shadows.
- Do not invent copy claims (member counts, prices, partnerships). Do not use the Spotify logo or name in branding in a way that suggests the site is made by Spotify.
- Do not guess missing information. If something marked **NEEDED** is missing, use an obvious placeholder like `TODO_TALLY_URL` and list it in the README.

## NEEDED from the owner (use placeholders until provided)

- Site name and tagline
- Instagram handle and link
- Tally form URL (form has hidden fields `location`, `age`, `star_sign`, `listens`, `joined`, `handle`)
- Contact email for data deletion requests
- Logo (optional), og-image (optional), domain (optional)

## Done when

- [ ] Home, card and privacy pages work at 360px with no horizontal scroll.
- [ ] Primary button is visible without scrolling on a 360x640 screen.
- [ ] `node tests/parse.test.js` passes for both sample cards.
- [ ] Scan works on a phone with both sample screenshots, showing the five fields correctly and editable.
- [ ] Network tab shows no image upload and no third-party requests during a scan.
- [ ] Continuing opens the Tally form with the fields prefilled, or the COPY fallback works.
- [ ] Typing the fields by hand works if the scan fails.
- [ ] Share card downloads as a correct 1080x1920 PNG and shares on mobile where supported.
- [ ] Lighthouse mobile scores 95+ for Performance and Accessibility.
- [ ] README explains deployment to Cloudflare Pages and GitHub Pages.
