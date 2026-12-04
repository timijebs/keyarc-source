# KeyArc

**Harmonic setlists for Rekordbox, built in your browser.**

KeyArc takes your Rekordbox library export, orders a playlist so every transition is in key and close in BPM, and gives you back an XML file you can import straight into Rekordbox. Your cue points, beatgrids, ratings and play counts stay exactly where they are.

**Try it:** [keyarc.eu](https://keyarc.eu/)

This repository is a public copy of the code behind keyarc.eu, published so anyone can check that KeyArc runs entirely in the browser and never uploads a library. It is refreshed from time to time as one commit.

![KeyArc preview](public/hero-preview.png)

## Why KeyArc

- **Nothing leaves your computer.** KeyArc runs entirely in the browser. There is no server, no account, no analytics and no upload. Your library is read into memory and nowhere else.
- **Your library is safe.** The exported file keeps your original `<COLLECTION>` byte for byte and only adds new playlists that point at tracks you already have. Importing it never duplicates tracks or touches their metadata.
- **No audio needed.** KeyArc works from the keys and BPMs Rekordbox has already analysed. It never opens your music files.
- **Fast on big libraries.** Parsing happens in a Web Worker, so libraries of 50,000+ tracks load without freezing the page.

## Features

- **Build me a set.** Type something like *"90 min deep house warm-up into peak-time techno"* and KeyArc builds an ordered set of that length from your own library. A rule-based reader picks out the length, genres, BPM ranges and energy words (warm-up, build, peak, closing), then a scoring pass chooses tracks by key compatibility, BPM, genre tag, Mixed In Key energy level and star rating. No AI service is involved, so it is free and works offline.
- **What do I play next?** Pick any track and get three follow-ups from your library, a smooth blend, an energy lift and a mood change, each with a one-line reason. Add one to the set and keep going from there.
- **Camelot-wheel sequencing.** Tracks are chained using same-key, relative (A/B) and adjacent (±1) moves.
- **One button.** Leave the prompt empty and the main button sorts the chosen playlist. Type a description and the same button builds a set. Everything else is folded under *Options*.
- **Two harmonic modes.** *Smooth* sticks to the safest moves. *Energy boost* also allows +2 and +7 jumps to lift the room.
- **Two strategies.** *Best matches* only makes harmonic moves and proposes up to three distinct setlists. *Every track* always uses every track, bridging dead ends with the closest BPM.
- **BPM tolerance.** Choose how big a tempo jump between neighbouring tracks is acceptable.
- **Edit the result.** Remove any track from the set, or ask for *Another version* of a built set. *Back to sorted playlist* returns from a built set to the sorted setlists.
- **Big libraries.** With the whole library selected (over 1,000 tracks), the main button builds a set instead of sorting tens of thousands of tracks into one list. An empty prompt builds the first idea shown under the box.
- **Same file every time.** The export is always called `KeyArc.xml`. In Chrome and Edge, KeyArc remembers the file you saved to and saves over it next time, so Rekordbox keeps reading the same path and a repeat import is two clicks.
- **Transition insights.** Each row shows its move on the wheel relative to the previous track.
- **Energy curve.** A mini chart of how BPM and key jumps build intensity across the set.
- **Per-playlist presets.** Your mode, strategy and tolerance are remembered for each playlist in your browser's local storage.
- **Key normalisation.** Understands both Camelot (`8A`) and classical notation (`Am`, `F#m`, `Bb major`, …).
- **22 languages.** The interface follows your browser language and can be switched from the globe menu in the top bar (English, Español, Français, Deutsch, Italiano, Português (Brasil), Nederlands, Polski, Svenska, Русский, Українська, Türkçe, العربية, עברית, हिन्दी, 日本語, 한국어, 简体中文, 繁體中文, Bahasa Indonesia, Tiếng Việt, ไทย). Arabic and Hebrew use a right-to-left layout.

Nothing is dropped silently. Tracks with no key or BPM go at the end of the setlist, and any track that *Best matches* leaves out (or that you remove) is listed under the set with an *Add them at the end* button.

## How to use it

### 1. Export your library from Rekordbox

In Rekordbox, choose **File → Export Collection in xml format** and save the file (for example `collection.xml`).

### 2. Sequence a playlist

1. Open [keyarc.eu](https://keyarc.eu/) and drop in your `collection.xml`.
2. Pick the playlist (or playlists) you want to sequence from the picker at the top.
3. Press **Sort playlist**, or type a description first to build a set instead. Open **Options** if you want to change the harmonic mode, strategy or BPM tolerance.
4. Review the proposed order, the moves between tracks and the energy curve.
5. Click **Save setlist XML** (or **Export all setlists** when there are several). The file is called `KeyArc.xml`. In Chrome and Edge you choose where to save it once, and later saves go over that same file. KeyArc then shows the Rekordbox import steps.

The new playlist is named `KeyArc - <your playlist>`. When you export several setlists at once, they go into a `KeyArc - <your playlist>` folder as `Setlist 1`, `Setlist 2` and so on.

### 3. Import the setlist into Rekordbox

1. In Rekordbox, open **Preferences → Advanced → Database → rekordbox xml** and point *Imported Library* at the file KeyArc saved.
2. In the tree view, expand **rekordbox xml** and click reload if needed.
3. Under **Playlists**, right-click the KeyArc playlist and choose **Import Playlist**.

The playlist now appears in your collection and references the tracks you already have. No tracks are duplicated.

**Next time** you only need steps 2 and 3, as long as the new export lands on the same path: in Chrome and Edge KeyArc saves over the same file for you; in other browsers, delete the old `KeyArc.xml` from your downloads before saving so the new one keeps its name.

## Local development

You need Node.js 20 or newer.

```bash
npm install
npm run dev      # start the dev server at http://localhost:5173
npm test         # run the unit tests once (Vitest)
npm run check    # type-check with svelte-check and tsc
npm run build    # production build to dist/
npm run preview  # serve the production build locally
```

Stack: Svelte 5, TypeScript, Vite, Tailwind CSS v4 and `fast-xml-parser`. Fonts (Inter and Space Grotesk) are bundled from `@fontsource-variable`, so the page makes no third-party requests. `vercel.json` sets a strict Content-Security-Policy that only allows the site's own origin.

| Path | What it does |
| --- | --- |
| `src/App.svelte` | The single-page UI: workspace, preview table and export |
| `src/lib/components/` | UI pieces: `Landing` (first screen and file drop), `PlaylistPicker`, `ActionDeck` (prompt and main button), `OptionsPanel`, `NextTrackPanel`, `DoneModal` (import steps after saving), `Logo` |
| `src/lib/worker.ts` | Web Worker that parses the XML and runs the sequencer off the main thread |
| `src/lib/sequencer.ts` | Harmonic sequencing engine, transition labels and energy curve |
| `src/lib/keyNormalization.ts` | Classical-to-Camelot key mapping |
| `src/lib/exporter.ts` | Builds the output XML without touching `<COLLECTION>` |
| `src/lib/saveFile.ts` | Saves `KeyArc.xml`, over the same file on Chrome/Edge (File System Access API), else as a download |
| `src/lib/i18n/` | Translations: a tiny store-based i18n layer and one JSON file per language in `locales/` |
| `src/lib/*.test.ts` | Unit tests for the sequencer, key mapping and exporter |

### Site URL and social previews

The canonical link, Open Graph/Twitter cards, structured data, `robots.txt` and `sitemap.xml` all use one site URL, which defaults to `https://keyarc.eu`. To move to a new domain, set `SITE_URL` (for example `https://keyarc.vercel.app`) in the Vercel project's environment variables, or change the default at the top of `vite.config.ts`, and redeploy.

The share image `public/og-image.png` and `public/apple-touch-icon.png` are rendered from `scripts/social/`. Edit `og-card.html` and run `node scripts/social/render.mjs` (needs Playwright) to regenerate them.

### Adding a language

Copy `src/lib/i18n/locales/en.json` to `<code>.json` (a BCP 47 code such as `cs`, `fa` or `pt-PT`) and translate the values. That's it: the file is picked up automatically, lazy-loaded only when chosen, listed in the language menu under its native name, and right-to-left layout is applied for Arabic, Hebrew, Persian and Urdu. Keep every `{placeholder}` and `<b>` tag; `npm test` checks that every file has the same keys, placeholders and tags as English. Keep DJ terms (BPM, Camelot keys like `8A`, Rekordbox menu names) the way DJs use them in that language.

Rekordbox XML files in the project root are ignored by git, so you can keep your own `collection.xml` there for testing.

## Support

KeyArc is free. If it saves you time before a gig, you can [buy me a coffee](https://buymeacoffee.com/keyarc).
