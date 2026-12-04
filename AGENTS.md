# Project: Audio Twin site

Build a small, fast, static website for an Instagram page that connects people who share a Spotify "Audio Twin" card. Visitors upload one or two screenshots of their Spotify Wrapped cards (the Audio Twin card and the "How you're connected" card), the site reads the text on their own phone, they confirm it, and the data goes into a single Tally form. Instagram is the traffic source, so most visitors arrive on a phone from a link in a bio or story.

## What the cards contain

Two card types (samples in `/samples/`). Visitors may upload either or both, in any order. Detect the type from the text.

**Card 1: Audio Twin card.** These five facts describe the visitor's audio twin (the other person Spotify matched them with), not the visitor. (detect by "Age" and "Star sign"). Two layouts exist: the in-app screenshot and the shared story image.

| Field | Example |
|---|---|
| Location ("close to") | Buenos Aires, Argentina |
| Age | 21 |
| Star sign | Scorpio |
| Usually listens | Late night |
| Joined Spotify | March 2019 |

**Card 2: "How you're connected" card** (detect by "without missing a beat" or "top artists are the same"). The artists on this card are **the most important data for matching**.

| Field | Example |
|---|---|
| Hop from (artist 1) | Radiohead |
| Hop to (artist 2) | Koshun Nakao |
| Shared top artists count | 10 |
| Shared song (optional) | Last of a Dying Breed |
| Shared song artist (optional) | Joji |
| Shared song plays, "more than N times" (optional) | 3 |
| Shared top genre (optional) | Soft pop |

Spotify words this card in different ways ("You two hop from" / "We both jump from"; a shared song on one card, a shared genre on another), so every field on card 2 except the two artists and the count may be missing. Matching happens later, offline, so the site only collects and does no matching.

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
  1. Bordered box with **SCAN MY CARDS** (file input, `accept="image/*"`, `multiple`, works with the phone gallery) and a smaller **OR TYPE IT YOURSELF** link. Tell visitors they can add both cards.
  2. While scanning, show a progress bar and the text "Reading your cards on your phone. Nothing is uploaded." Scan each image separately and detect its card type.
  3. Show **editable fields** grouped under two headings, "YOUR AUDIO TWIN" (location, age, star sign, usually listens, joined Spotify) and "YOUR ARTISTS" (artist 1, artist 2, shared top artists count, shared song, song artist, song plays, shared genre). Highlight any required field the parser could not find. If a card type was not uploaded, show its group empty with a note that artists make matching much better. Tell the visitor to check and fix everything.
  4. Ask for their Instagram handle and a required consent checkbox, then **CONTINUE** loads the Tally embed with the values prefilled via hidden fields `location`, `age`, `star_sign`, `listens`, `joined`, `artist_1`, `artist_2`, `shared_count`, `shared_song`, `shared_song_artist`, `shared_song_plays`, `shared_genre`, `handle`. Check Tally's current docs for how prefill and the embed work. If prefill fails, show the text with a **COPY** button.
  5. The scanned age belongs to the visitor's twin, so never use it for age rules. Age rules use the visitor's own `your_age` answer in Tally. If it is under 18, Tally must not ask for an email and the entry must not be matched or published.
- **Preprocessing:** downscale large images (max about 1600px on the long side), convert to grayscale, boost contrast. Use page segmentation mode 6. If fewer than three fields are found, retry once with inverted colors.
- **Free the image** from memory after scanning. Never upload, store, log or send it anywhere.

### Parsing rules (`js/scan.js`)

OCR reads each card in reading order. Test fixtures below are raw OCR output from the sample screenshots (OCR noise from artwork is removed, otherwise unchanged). Use all four as tests.

**Card 1 fixtures**

In-app screenshot (has phone UI noise):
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
Shared story image:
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
Expected: `Buenos Aires, Argentina` / `21` / `Scorpio` / `Late night` / `March 2019`, and `Athens, Greece` / `36` / `Capricorn` / `Afternoon` / `March 2024`.

**Card 1 rules**
- Split into lines, trim, drop empty lines. Ignore everything that is not part of the five fields.
- **Location:** the line(s) after the one containing "close to", up to the line that starts with "Age". Join wrapped lines with a space.
- **Age and star sign:** the line after the one containing "Age" and "Star sign". Age is the first whole number from 10 to 99. Star sign is one of the 12 zodiac names, matched case-insensitively with one wrong character tolerated.
- **Listening time and joined date:** the line after the one containing "Usually listens" and "Joined". Joined is a month name plus a four-digit year (one wrong character tolerated in the month). Listening time is the text left over on that line.

**Card 2 fixtures**

In-app screenshot (note the music player bar at the top, which contains an artist name that must be ignored):
```
1:24 ° "9700
< 1], at that time... - Koshun Nakao .4))
How yow're connected
You two hop from Radiohead to Koshun Nakao
without missing a beat. 10 of your top artists are the
same. And you each played Last of a Dying Breed by
Joji more than 3 times. Parallel lives.
Next ee "
NV; Share this story
```
Shared story image (this one also has a free-text sticker the user added, which may or may not be read):
```
How We're Connected
We both jump from ZAYN to Azooz without missing a
beat.
17 of our top artists are the same. We both have Soft pop
asa top genre.
=) SPOTIFY.COM/WRAPPED
```
Expected: `Radiohead` / `Koshun Nakao` / `10` / `Last of a Dying Breed` / `Joji` / `3` / (no genre), and `ZAYN` / `Azooz` / `17` / (no song) / `Soft pop`.

**Card 2 rules**
- Join all lines into one string and collapse whitespace first, because the sentences wrap across lines.
- Never take artist names from the player bar or any line outside these sentences. Only parse the sentences below.
- Hop: `(?:hop|jump)\s+from\s+(.+?)\s+to\s+(.+?)\s+without missing a beat` (case-insensitive). If more than one " to " could split the artists, take the first match and let the visitor fix it.
- Shared count: `(\d{1,3})\s+of\s+(?:your|our)\s+top artists are the same`.
- Shared song (optional): `played\s+(.+?)\s+by\s+(.+?)\s+more than\s+(\d+)\s+times`.
- Shared genre (optional): `(?:both have|share)\s+(.+?)\s+as\s*a\s+top genre`. OCR sometimes drops the space in "as a", so the pattern allows `asa`.
- Trim stray punctuation from every captured value.
- Never trust the free-text sticker. Ignore text that is not part of these sentences.

**General**
- If a field is not found, leave it empty and highlight it. Never block the visitor.
- Keep the parser as small, commented functions with fixture tests (`tests/parse.test.js`, runnable with `node`) covering all four cards.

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
/samples/           (the owner's sample card screenshots, four files, development only, not deployed)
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
- Tally form URL (one form with hidden fields `location`, `age`, `star_sign`, `listens`, `joined`, `artist_1`, `artist_2`, `shared_count`, `shared_song`, `shared_song_artist`, `shared_song_plays`, `shared_genre`, `handle`)
- Visible Tally questions (not hidden fields), about the VISITOR themself, used to find their twin's match: consent checkbox; `your_country` (dropdown, required); `your_city` (text, required); `your_age` (number, required); `your_star_sign` (dropdown, required); `your_listens` (optional: Morning, Afternoon, Evening, Late night); `your_joined` (optional: month and year they joined Spotify); optional email. The site does not need to know about these; they exist only in Tally.
- Contact email for data deletion requests
- Logo (optional), og-image (optional), domain (optional)

## Done when

- [ ] Home, card and privacy pages work at 360px with no horizontal scroll.
- [ ] Primary button is visible without scrolling on a 360x640 screen.
- [ ] `node tests/parse.test.js` passes for all four sample cards.
- [ ] Scan works on a phone with all four sample screenshots, alone or together, showing the fields correctly and editable. The player-bar artist name on the in-app connection card is never picked up.
- [ ] Network tab shows no image upload and no third-party requests during a scan.
- [ ] Continuing opens the Tally form with the fields prefilled, or the COPY fallback works.
- [ ] Typing all fields by hand works if the scan fails.
- [ ] Share card downloads as a correct 1080x1920 PNG and shares on mobile where supported.
- [ ] Lighthouse mobile scores 95+ for Performance and Accessibility.
- [ ] README explains deployment to Cloudflare Pages and GitHub Pages.
