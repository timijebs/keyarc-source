# KeyArc benchmark (before)

Parsed spotify.xml (28356 tracks) + beatport.xml (1486) in 855 ms.

### Spotify playlists (pop, rap, R&B, latin, rock, EDM): 444 playlists, Smooth mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 4.7% | 79.7% | 76.6% | 14.7% / 72.5% | 38.0% | 18% | - | 0.0 |
| Random order | 100% | 4.3% | 79.8% | 78.4% | 15.8% / 72.4% | 38.8% | 19% | - | 0.0 |
| Sorted by BPM only | 100% | 19.0% | 79.7% | 6.9% | 0.4% / 5.0% | 0.0% | 19% | - | 0.0 |
| Simple key-then-BPM greedy | 100% | 58.2% | 6.4% | 38.5% | 2.4% / 32.5% | 17.3% | 19% | - | 0.2 |
| KeyArc Best matches (setlist 1) | 26% | 100.0% | 0.0% | 0.0% | 0.8% / 3.3% | 0.0% | 17% | - | 1.7 |
| KeyArc Every track | 100% | 60.4% | 36.3% | 10.8% | 1.3% / 7.7% | 4.9% | 19% | - | 9.6 |

Best matches offered 2.7 setlists per playlist on average.

### Beatport EDM playlists: 23 playlists, Smooth mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 13.7% | 71.5% | 57.3% | 5.4% / 50.3% | 28.4% | 37% | 78.5% | 0.0 |
| Random order | 100% | 11.2% | 74.0% | 58.5% | 5.3% / 50.0% | 29.0% | 37% | 82.3% | 0.0 |
| Sorted by BPM only | 100% | 26.0% | 73.3% | 3.3% | 0.0% / 3.1% | 0.0% | 28% | 78.7% | 0.0 |
| Simple key-then-BPM greedy | 100% | 81.6% | 3.5% | 16.1% | 0.8% / 16.4% | 6.9% | 30% | 57.9% | 0.3 |
| KeyArc Best matches (setlist 1) | 47% | 100.0% | 0.0% | 0.0% | 0.0% / 2.6% | 0.0% | 26% | 56.7% | 6.9 |
| KeyArc Every track | 100% | 83.4% | 14.4% | 5.3% | 0.0% / 4.3% | 3.3% | 28% | 59.9% | 23.6 |

Best matches offered 2.3 setlists per playlist on average.

### Spotify playlists (pop, rap, R&B, latin, rock, EDM): 444 playlists, Energy boost mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 6.5% | 71.1% | 76.6% | 14.7% / 72.5% | 38.0% | 18% | - | 0.0 |
| Random order | 100% | 6.2% | 71.0% | 78.4% | 15.8% / 72.4% | 38.8% | 19% | - | 0.0 |
| Sorted by BPM only | 100% | 27.0% | 71.0% | 6.9% | 0.4% / 5.0% | 0.0% | 19% | - | 0.0 |
| Simple key-then-BPM greedy | 100% | 65.7% | 3.9% | 32.7% | 1.8% / 28.7% | 14.0% | 19% | - | 0.2 |
| KeyArc Best matches (setlist 1) | 35% | 100.0% | 0.0% | 0.0% | 0.8% / 3.3% | 0.0% | 18% | - | 3.6 |
| KeyArc Every track | 100% | 70.0% | 25.7% | 10.7% | 1.3% / 7.5% | 5.2% | 19% | - | 13.9 |

Best matches offered 2.5 setlists per playlist on average.

### Beatport EDM playlists: 23 playlists, Energy boost mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 19.8% | 56.5% | 57.3% | 5.4% / 50.3% | 28.4% | 37% | 68.2% | 0.0 |
| Random order | 100% | 16.9% | 59.4% | 58.5% | 5.3% / 50.0% | 29.0% | 37% | 73.5% | 0.0 |
| Sorted by BPM only | 100% | 41.5% | 57.2% | 3.3% | 0.0% / 3.1% | 0.0% | 28% | 69.0% | 0.0 |
| Simple key-then-BPM greedy | 100% | 86.0% | 2.0% | 13.1% | 0.0% / 12.9% | 5.0% | 29% | 55.5% | 0.1 |
| KeyArc Best matches (setlist 1) | 71% | 100.0% | 0.0% | 0.0% | 0.0% / 2.8% | 0.0% | 27% | 53.7% | 18.6 |
| KeyArc Every track | 100% | 89.3% | 7.7% | 5.2% | 0.0% / 4.2% | 3.0% | 28% | 54.5% | 40.0 |

Best matches offered 1.3 setlists per playlist on average.

### Build me a set: 29,842 track library, Smooth mode

| Prompt | Tracks | Minutes | Genre fit | Mixable moves | Key clashes | Tempo jumps > 4% | Repeated songs | ms |
|---|---|---|---|---|---|---|---|---|
| 60 min deep house warm-up into tech house | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 382 |
| peak time techno | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 310 |
| 90 min progressive house into electro house | 31 | 91 / 90 | 100% | 100% | 0% | 0% | 0 | 588 |
| trance then psytrance | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 292 |
| drum and bass | 19 | 60 / 60 | 32% | 89% | 0% | 11% | 0 | 348 |
| hip hop into r&b | 23 | 60 / 60 | 100% | 100% | 0% | 0% | 0 | 423 |
| latin pop into reggaeton | 27 | 60 / 60 | 96% | 96% | 0% | 4% | 0 | 467 |
| chill warm-up 120 bpm into peak-time 128 bpm | 25 | 60 / 60 | n/a | 100% | 0% | 0% | 0 | 421 |
| big room festival bangers | 24 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 423 |
| 2 hours house, then techno, closing with deep house | 28 | 118 / 120 | 100% | 100% | 0% | 0% | 0 | 479 |
| dubstep | 20 | 58 / 60 | 30% | 100% | 0% | 0% | 0 | 284 |
| disco into house | 19 | 58 / 60 | 32% | 100% | 0% | 0% | 0 | 332 |

All prompts: genre fit 82%, mixable 98.8%, clashes 0.0%, tempo jumps over 4% 1.2%.

### Build me a set: 1,486 track library, Smooth mode

| Prompt | Tracks | Minutes | Genre fit | Mixable moves | Key clashes | Tempo jumps > 4% | Repeated songs | ms |
|---|---|---|---|---|---|---|---|---|
| 60 min deep house warm-up into tech house | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 8 |
| peak time techno | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 9 |
| 90 min progressive house into electro house | 21 | 89 / 90 | 100% | 100% | 0% | 0% | 0 | 11 |
| trance then psytrance | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 8 |
| drum and bass | 14 | 59 / 60 | 64% | 92% | 0% | 8% | 0 | 7 |
| hip hop into r&b | 14 | 59 / 60 | 57% | 85% | 0% | 15% | 0 | 8 |
| latin pop into reggaeton | 14 | 59 / 60 | 0% | 92% | 0% | 8% | 0 | 7 |
| chill warm-up 120 bpm into peak-time 128 bpm | 14 | 59 / 60 | n/a | 100% | 0% | 0% | 0 | 6 |
| big room festival bangers | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 7 |
| 2 hours house, then techno, closing with deep house | 28 | 118 / 120 | 100% | 100% | 0% | 0% | 0 | 17 |
| dubstep | 14 | 59 / 60 | 36% | 85% | 0% | 15% | 0 | 8 |
| disco into house | 14 | 59 / 60 | 43% | 100% | 0% | 0% | 0 | 9 |

All prompts: genre fit 76%, mixable 96.6%, clashes 0.0%, tempo jumps over 4% 3.4%.

### What do I play next? (500 random tracks, 29,842 track library)

Got 3 picks for 100% of tracks; picks in a fitting key 100.0%, within 4% tempo 100.0%; 5.6 ms per track.

### Speed on a 60,000 track library

Parse 1.6 s, 2-hour set build 0.78 s, sorting a 1,000 track playlist 0.50 s.
