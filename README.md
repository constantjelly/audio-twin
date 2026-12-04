# Audio Twin — static site

A tiny static site for an Instagram page that connects people who share a Spotify
"Audio Twin" card. Visitors can upload one or two screenshots (Audio Twin and
"How you're connected"), confirm the parsed fields on their own phone, and send
them to a Tally form. Matching happens later, offline. The site has no backend,
no database, no analytics and no build step.

## What is here

```
/index.html              Home + the scan/confirm flow + Tally embed
/card.html              1080x1920 canvas share card
/privacy.html            Plain-language privacy page
/css/style.css           The only stylesheet
/js/scan.js              OCR flow, image preprocessing and the text parser
/js/card.js              Canvas share card, share/download
/fonts/                  Self-hosted woff2 (Archivo Black, Space Mono)
/assets/                 Favicon + OG image
/vendor/tesseract/       Self-hosted Tesseract.js worker, core wasm, English data
/samples/                Owner's sample cards (development only, do not deploy)
/tests/parse.test.js     Parser fixtures, run with node
/.gitignore              Keeps /samples and node_modules out of git
/.nojekyll               Tells GitHub Pages to serve /vendor/ as-is
```

## Run it locally

No install step. From this folder:

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000>. Use a phone-sized viewport (360px) in devtools.
A plain `file://` open is not recommended because the OCR worker needs a real
HTTP origin.

## Current configuration

These values are already filled in:

| What | Value | Where |
|---|---|---|
| Instagram handle | `@findmytwinspotify` | `index.html`, `js/scan.js` |
| Instagram URL | `https://www.instagram.com/findmytwinspotify/` | All pages |
| Tally form | `https://tally.so/r/yX91v4` | `js/scan.js` |
| Contact email | `findmytwin@proton.me` | `privacy.html` |
| Site name | **AUDIO TWIN** (working name) | Header, titles, footer |
| Owner name | Not published — the privacy page says “the person behind @findmytwinspotify” | `privacy.html` |

One placeholder remains until the domain is live:

| Placeholder | Where | What it is |
|---|---|---|
| `TODO_DOMAIN` | `index.html`, `card.html`, `privacy.html`, `js/card.js` | Canonical and Open Graph URLs. Replace it with the live domain after launch. The site works without it; social previews and canonical URLs stay generic until then. The share card itself uses the live domain automatically, so the `js/card.js` value is only a `file://` fallback. |

To find anything still unset:

```bash
grep -RIn "TODO_" --exclude-dir=vendor --exclude-dir=samples .
```

The README itself contains `TODO_DOMAIN` examples, so it will show up in that
search. The site name is deliberately left as **AUDIO TWIN** so the layout is
usable before branding arrives. Treat it as a placeholder and change it if
needed.

### Optional Tally hidden fields

The form needs these hidden fields, exactly as named:

```
location, age, star_sign, listens, joined, artist_1, artist_2, shared_count, shared_song, shared_song_artist, shared_song_plays, shared_genre, handle
```

If you want to record the under-18 consent choice as well, add one more hidden
field called `handle_share`. The site does not require it; the consent checkbox
is what actually controls whether you may share the handle.

## Connect the Tally form

1. The Tally form is already connected at `https://tally.so/r/yX91v4`. In
   Tally, confirm it has hidden fields named `location`, `age`, `star_sign`,
   `listens`, `joined`, `artist_1`, `artist_2`, `shared_count`, `shared_song`,
   `shared_song_artist`, `shared_song_plays`, `shared_genre`, and `handle`
   (type `/hidden` to insert them). They are case-sensitive and must exist
   before prefill works.
2. Add the questions you want the visitor to confirm. To pre-fill a question
   from a hidden field, open the question's settings and choose the hidden field
   under **Default answer**.
3. If you switch to a different form, copy its share link
   (`https://tally.so/r/...`) or its embed link (`https://tally.so/embed/...`).
4. Open `js/scan.js` and replace the `configured` value:

   ```js
   var configured = 'https://tally.so/r/yX91v4';
   ```

   A normal share link is converted to an embed link automatically. Existing
   query parameters are kept.
5. The site appends `hideTitle=1`, `transparentBackground=1`,
   `dynamicHeight=1` and the hidden-field values to the embed URL. Tally
   recommends this iframe + widget pattern for standard embeds.
6. If the form fails to load, the page still shows every submitted field in a
   black box with a **COPY** button. That is the fallback. It always appears,
   not just on failure, so a visitor can recover from any prefill problem.

Tally docs used:

- Hidden fields / URL parameters: <https://tally.so/help/hidden-fields>
- Pre-populate fields: <https://tally.so/help/pre-populate-form-fields>
- Embed options: <https://tally.so/help/embed-your-form>
- Embed developer notes: <https://developers.tally.so/widgets/embeds>

### Under-18 handling

The site itself has no email field. When the age field is between 10 and 17:

- the handle-sharing consent checkbox is forced off;
- a short note explains that no email is asked for and sharing is off;
- the visitor can still tick the box themselves; it must be ticked to continue.

Ideally, mirror this in Tally with conditional logic: hide your email question
when the hidden field `age` is under 18. The site passes the age as a string.

## Editing copy

All static copy is in the HTML files, so it can be edited without touching
JavaScript. Keep sentences short and labels uppercase. The scan flow's status
messages live in `js/scan.js` (search for `showMessage`).

## OCR

Tesseract.js is committed in `/vendor/tesseract/` and is only loaded after the
visitor taps **SCAN MY CARD**:

- `tesseract.min.js` — main library (about 66 KB)
- `worker.min.js` — OCR worker (about 121 KB)
- `tesseract-core-simd-lstm.wasm.js` — SIMD core (wasm embedded)
- `tesseract-core-lstm.wasm.js` — non-SIMD fallback (wasm embedded)
- `eng.traineddata.gz` — English data

The worker chooses SIMD or non-SIMD automatically. Keep both cores if you want
older phones to work. The `.wasm.js` files are the single-file builds that
Tesseract.js loads with `importScripts`; separate `.wasm` binaries are not
needed. OCR files are intentionally large and are excluded from the 150 KB page
budget.

Image handling:

- downscale to at most 1600px on the long side;
- grayscale + contrast boost;
- page segmentation mode 6 (single block);
- if fewer than three fields are found, retry once with inverted colors;
- the working canvas is zero-sized after recognition, the worker is terminated,
  the file input is cleared, and nothing is uploaded or logged.

Licenses are in `/vendor/tesseract/` (`LICENSE-core.txt`,
`tesseract.min.js.LICENSE.txt`, `worker.min.js.LICENSE.txt`). Tesseract.js and
the language data are Apache-2.0. Fonts are under the SIL Open Font License.

## Parser tests

```bash
node tests/parse.test.js
```

This runs both sample-card fixtures from `AGENTS.md`, plus an empty input, a
one-wrong-character month/sign case, and an age-range guard.

## Deploy

### Cloudflare Pages

- Connect the repository.
- **Build command:** leave empty.
- **Build output directory:** `/` (or the repo root).
- Framework preset: **None**.
- Deploy. No environment variables, no functions, no database.
- `/samples` is in `.gitignore`, so the owner's screenshots are never
  committed or published.
- Cloudflare Pages publishes every committed file. It has no `.assetsignore`;
  that file only works on Workers static assets. Keep private notes out of this
  folder or delete them before deploying. The README, tests and `AGENTS.md` are
  harmless if they end up online, but they are not needed by visitors.

### GitHub Pages

- Push the folder to a repository. `/samples` is in `.gitignore`, so the
  owner's screenshots are not committed or published.
- **Settings → Pages → Build and deployment → Deploy from a branch**.
- Choose the branch and `/ (root)`, then save.
- Keep the empty `.nojekyll` file. Without it, GitHub's Jekyll processor
  hides `/vendor/`, and the scanner cannot load Tesseract.
- Like Cloudflare Pages, GitHub Pages serves every committed file. Do not commit
  private notes or the owner's screenshots.
- Everything uses relative paths, so it also works from
  `https://user.github.io/repo/`.

The Tally embed is the only third-party request. The OCR, fonts, CSS, JS and
images are all self-hosted. There is nothing to configure for HTTPS, redirects
or caching.

## Before you launch

- [ ] Replace `TODO_DOMAIN` when the domain is live.
- [ ] Confirm the hidden fields exist in Tally and set default answers.
- [ ] Test the Tally prefill on a real phone.
- [ ] Test both sample screenshots with `node tests/parse.test.js` and in the
      browser.
- [ ] Check the network tab during a scan: no image upload, no third-party
      request except Tally after **CONTINUE**.
- [ ] Download the share card and check it is exactly 1080 × 1920.
- [ ] Check 360, 390, 768 and 1280px wide with no horizontal scroll.
- [ ] Run Lighthouse mobile; target 95+ Performance and Accessibility.

## Privacy notes for the owner

- Do not add analytics, pixels, fonts from a CDN, or a chat widget. The privacy
  page promises there are none.
- Do not log request bodies or query strings. The share card uses a URL hash so
  the location is not sent to the server in a normal page load.
- The site does not store anything in `localStorage` or cookies. Tally may set
  its own cookies inside the embedded form.
- Screenshots are read in the browser and discarded. Keep it that way.
