# KeyArc benchmark (after)

Parsed spotify.xml (28356 tracks) + beatport.xml (1486) in 612 ms.

### Spotify playlists (pop, rap, R&B, latin, rock, EDM): 444 playlists, Smooth mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 4.7% | 79.7% | 76.6% | 14.7% / 72.5% | 38.0% | 18% | - | 0.0 |
| Random order | 100% | 4.3% | 79.8% | 78.4% | 15.8% / 72.4% | 38.8% | 19% | - | 0.0 |
| Sorted by BPM only | 100% | 19.0% | 79.7% | 6.9% | 0.4% / 5.0% | 0.0% | 19% | - | 0.0 |
| Simple key-then-BPM greedy | 100% | 58.2% | 6.4% | 38.5% | 2.4% / 32.5% | 17.3% | 19% | - | 0.2 |
| KeyArc Best matches (setlist 1) | 32% | 100.0% | 0.0% | 0.0% | 0.9% / 3.4% | 0.0% | 16% | - | 2.3 |
| KeyArc Every track | 100% | 62.4% | 28.0% | 15.4% | 1.7% / 8.3% | 8.0% | 19% | - | 3.5 |

Best matches offered 2.6 setlists per playlist on average.

### Beatport EDM playlists: 23 playlists, Smooth mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 13.7% | 71.5% | 57.3% | 5.4% / 50.3% | 28.4% | 37% | 78.5% | 0.0 |
| Random order | 100% | 11.2% | 74.0% | 58.5% | 5.3% / 50.0% | 29.0% | 37% | 82.3% | 0.0 |
| Sorted by BPM only | 100% | 26.0% | 73.3% | 3.3% | 0.0% / 3.1% | 0.0% | 28% | 78.7% | 0.0 |
| Simple key-then-BPM greedy | 100% | 81.6% | 3.5% | 16.1% | 0.8% / 16.4% | 6.9% | 30% | 57.9% | 0.2 |
| KeyArc Best matches (setlist 1) | 72% | 100.0% | 0.0% | 0.0% | 0.7% / 3.3% | 0.0% | 31% | 56.5% | 6.1 |
| KeyArc Every track | 100% | 85.5% | 10.1% | 6.9% | 0.8% / 5.3% | 2.9% | 29% | 58.2% | 6.7 |

Best matches offered 1.6 setlists per playlist on average.

### Spotify playlists (pop, rap, R&B, latin, rock, EDM): 444 playlists, Energy boost mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 6.5% | 71.1% | 76.6% | 14.7% / 72.5% | 38.0% | 18% | - | 0.0 |
| Random order | 100% | 6.2% | 71.0% | 78.4% | 15.8% / 72.4% | 38.8% | 19% | - | 0.0 |
| Sorted by BPM only | 100% | 27.0% | 71.0% | 6.9% | 0.4% / 5.0% | 0.0% | 19% | - | 0.0 |
| Simple key-then-BPM greedy | 100% | 65.7% | 3.9% | 32.7% | 1.8% / 28.7% | 14.0% | 19% | - | 0.1 |
| KeyArc Best matches (setlist 1) | 46% | 100.0% | 0.0% | 0.0% | 0.9% / 3.5% | 0.0% | 18% | - | 3.6 |
| KeyArc Every track | 100% | 74.6% | 15.7% | 14.5% | 1.6% / 8.4% | 7.7% | 19% | - | 4.5 |

Best matches offered 2.3 setlists per playlist on average.

### Beatport EDM playlists: 23 playlists, Energy boost mode, 4% tempo tolerance

| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |
|---|---|---|---|---|---|---|---|---|---|
| As given (playlist order) | 100% | 19.8% | 56.5% | 57.3% | 5.4% / 50.3% | 28.4% | 37% | 68.2% | 0.0 |
| Random order | 100% | 16.9% | 59.4% | 58.5% | 5.3% / 50.0% | 29.0% | 37% | 73.5% | 0.0 |
| Sorted by BPM only | 100% | 41.5% | 57.2% | 3.3% | 0.0% / 3.1% | 0.0% | 28% | 69.0% | 0.0 |
| Simple key-then-BPM greedy | 100% | 86.0% | 2.0% | 13.1% | 0.0% / 12.9% | 5.0% | 29% | 55.5% | 0.1 |
| KeyArc Best matches (setlist 1) | 82% | 100.0% | 0.0% | 0.0% | 0.0% / 3.1% | 0.0% | 30% | 52.1% | 9.8 |
| KeyArc Every track | 100% | 92.3% | 3.9% | 5.4% | 0.0% / 4.3% | 2.9% | 29% | 53.9% | 9.9 |

Best matches offered 1.3 setlists per playlist on average.

### Build me a set: 29,842 track library, Smooth mode

| Prompt | Tracks | Minutes | Genre fit | Mixable moves | Key clashes | Tempo jumps > 4% | Repeated songs | ms |
|---|---|---|---|---|---|---|---|---|
| 60 min deep house warm-up into tech house | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 273 |
| peak time techno | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 189 |
| 90 min progressive house into electro house | 31 | 91 / 90 | 100% | 100% | 0% | 0% | 0 | 330 |
| trance then psytrance | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 147 |
| drum and bass | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 140 |
| hip hop into r&b | 25 | 61 / 60 | 100% | 100% | 0% | 0% | 0 | 261 |
| latin pop into reggaeton | 24 | 61 / 60 | 100% | 100% | 0% | 0% | 0 | 211 |
| chill warm-up 120 bpm into peak-time 128 bpm | 25 | 60 / 60 | n/a | 100% | 0% | 0% | 0 | 223 |
| big room festival bangers | 24 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 289 |
| 2 hours house, then techno, closing with deep house | 28 | 118 / 120 | 100% | 100% | 0% | 0% | 0 | 318 |
| dubstep | 14 | 58 / 60 | 93% | 100% | 0% | 0% | 0 | 131 |
| disco into house | 19 | 58 / 60 | 32% | 100% | 0% | 0% | 0 | 268 |

All prompts: genre fit 94%, mixable 100.0%, clashes 0.0%, tempo jumps over 4% 0.0%.

### Build me a set: 1,486 track library, Smooth mode

| Prompt | Tracks | Minutes | Genre fit | Mixable moves | Key clashes | Tempo jumps > 4% | Repeated songs | ms |
|---|---|---|---|---|---|---|---|---|
| 60 min deep house warm-up into tech house | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 5 |
| peak time techno | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 6 |
| 90 min progressive house into electro house | 21 | 89 / 90 | 100% | 100% | 0% | 0% | 0 | 7 |
| trance then psytrance | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 4 |
| drum and bass | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 5 |
| hip hop into r&b | 14 | 59 / 60 | 57% | 92% | 0% | 8% | 0 | 4 |
| latin pop into reggaeton | 14 | 59 / 60 | 0% | 92% | 0% | 8% | 0 | 4 |
| chill warm-up 120 bpm into peak-time 128 bpm | 14 | 59 / 60 | n/a | 100% | 0% | 0% | 0 | 4 |
| big room festival bangers | 14 | 59 / 60 | 100% | 100% | 0% | 0% | 0 | 4 |
| 2 hours house, then techno, closing with deep house | 28 | 118 / 120 | 100% | 100% | 0% | 0% | 0 | 9 |
| dubstep | 14 | 59 / 60 | 93% | 100% | 0% | 0% | 0 | 4 |
| disco into house | 14 | 59 / 60 | 43% | 100% | 0% | 0% | 0 | 4 |

All prompts: genre fit 83%, mixable 98.9%, clashes 0.0%, tempo jumps over 4% 1.1%.

### What do I play next? (500 random tracks, 29,842 track library)

Got 3 picks for 100% of tracks; picks in a fitting key 100.0%, within 4% tempo 100.0%; 4.0 ms per track.

### Speed on a 60,000 track library

Parse 1.1 s, 2-hour set build 0.66 s, sorting a 1,000 track playlist 0.66 s.
