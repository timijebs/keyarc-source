# KeyArc benchmark

Checks the sort, "Build me a set" and "What do I play next?" on **real** track metadata
instead of hand-made test libraries. Nothing here ships with the app; no audio is used.

## Data (free, public)

| Source | What | Licence |
|---|---|---|
| [TidyTuesday 2020-01-21 Spotify songs](https://github.com/rfordatascience/tidytuesday/tree/master/data/2020/2020-01-21) | 28,356 tracks in 471 real, human-made playlists (EDM, pop, rap, R&B, latin, rock): key, mode, tempo, sub-genre, length | CC0 (TidyTuesday) |
| [GiantSteps MTG key dataset](https://github.com/GiantSteps/giantsteps-mtg-key-dataset) | 1,486 Beatport tracks over 16 EDM genres: Beatport BPM, Beatport key and a key checked by an expert | CC BY 4.0 |

`make_libraries.py` downloads them into `bench/data/` (gitignored) and writes Rekordbox-style
`collection.xml` files that go through the app's own parser (`src/lib/parseXml.ts`):
`spotify.xml`, `beatport.xml` (one playlist per genre plus mixed-genre playlists) and
`big-60k.xml` (both sources copied to 60,000 tracks, speed test only).

```bash
python3 bench/make_libraries.py
BENCH_LABEL=after npm run bench   # writes bench/results/after.md
```

## What is measured

Per playlist, at the app's default 4% tempo tolerance, in Smooth and Energy boost mode:

- **Tracks kept**: share of the playlist's analysed tracks in setlist 1.
- **Mixable moves**: transitions where the key fits *and* the tempo moves 4% or less.
- **Key clashes**, **tempo jumps > 4%**, **big tempo drops**, **genre changes**.
- **Real clashes** (Beatport only): clashes using the expert key instead of the tagged one.
  Beatport's tagged key agrees with the expert on only 27% of these tracks, so about half of
  all moves clash in reality whatever the order: a sort is only as good as its key tags.

Compared with: the playlist as given, random order, BPM order, and a simple
"fitting key first, then closest BPM" greedy.

## Results (Dec 2026)

`results/before.md` is main before the fixes, `results/after.md` after.

| | Before | After |
|---|---|---|
| Best matches keeps, mixed playlists (Smooth) | 26% | 32% (of a 38% ceiling) |
| Best matches keeps, EDM playlists (Smooth) | 47% | 72% (of a 78% ceiling) |
| Best matches keeps, EDM playlists (Energy boost) | 71% | 82% |
| Every track key clashes, mixed / EDM (Smooth) | 36% / 14% | 28% / 10% |
| Every track key clashes, mixed / EDM (Energy boost) | 26% / 8% | 16% / 4% |
| Build me a set: tracks in the asked genre | 82% | 94% |
| Dense 1,000-track playlist sort (worst case) | 10-22 s | 0.04-1.9 s |

"Ceiling" = the biggest group of tracks that are connected by fitting moves at all; no order
can keep more than that in one clash-free setlist.
