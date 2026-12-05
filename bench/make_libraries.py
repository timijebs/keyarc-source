"""Turn free, public music-metadata datasets into Rekordbox-style collection.xml test libraries.

Sources (downloaded into bench/data/, which is gitignored; nothing here is shipped with the app):
  1. TidyTuesday 2020-01-21 "spotify_songs.csv": 32,833 rows / 28,356 unique tracks from 471 real,
     human-curated Spotify playlists (EDM, pop, rap, R&B, latin, rock) with key, mode, tempo,
     energy, sub-genre and duration.
     https://github.com/rfordatascience/tidytuesday/tree/master/data/2020/2020-01-21
  2. GiantSteps MTG key dataset (CC BY 4.0): 1,486 Beatport EDM tracks over 16 genres with
     Beatport's own BPM + key and a key checked by hand by an expert.
     https://github.com/GiantSteps/giantsteps-mtg-key-dataset

Writes:
  bench/data/spotify.xml   - every unique Spotify track; the 471 real playlists
  bench/data/beatport.xml  - Beatport tracks, key = Beatport's detected key (like Rekordbox analysis);
                             one playlist per genre + mixed-genre playlists
  bench/data/beatport-truth.json - TrackID -> expert key (Camelot), to measure real-world clashes
  bench/data/big-60k.xml   - both sources copied to ~60k tracks (new IDs, tiny BPM jitter): speed test only

Usage: python3 bench/make_libraries.py
"""
import csv, json, os, random, sys, urllib.request
from xml.sax.saxutils import quoteattr

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
SOURCES = {
    'spotify_songs.csv': 'https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-01-21/spotify_songs.csv',
    'gs_annotations.txt': 'https://raw.githubusercontent.com/GiantSteps/giantsteps-mtg-key-dataset/master/annotations/annotations.txt',
    'gs_beatport_metadata.txt': 'https://raw.githubusercontent.com/GiantSteps/giantsteps-mtg-key-dataset/master/annotations/beatport_metadata.txt',
}

PITCH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
ALIAS = {'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#', 'Cb': 'B', 'Fb': 'E', 'E#': 'F', 'B#': 'C'}
# Camelot number for each pitch class: major (B) and minor (A)
MAJOR = {'B': 1, 'F#': 2, 'C#': 3, 'G#': 4, 'D#': 5, 'A#': 6, 'F': 7, 'C': 8, 'G': 9, 'D': 10, 'A': 11, 'E': 12}
MINOR = {'G#': 1, 'D#': 2, 'A#': 3, 'F': 4, 'C': 5, 'G': 6, 'D': 7, 'A': 8, 'E': 9, 'B': 10, 'F#': 11, 'C#': 12}
# How Rekordbox writes Tonality (flats for most keys)
RB_NAME = {'C': 'C', 'C#': 'Db', 'D': 'D', 'D#': 'Eb', 'E': 'E', 'F': 'F', 'F#': 'F#', 'G': 'G', 'G#': 'Ab', 'A': 'A', 'A#': 'Bb', 'B': 'B'}


def fetch():
    os.makedirs(DATA, exist_ok=True)
    for name, url in SOURCES.items():
        path = os.path.join(DATA, name)
        if not os.path.exists(path):
            print('downloading', url)
            urllib.request.urlretrieve(url, path)


def key_of(pitch, minor):
    pitch = ALIAS.get(pitch, pitch)
    if pitch not in MAJOR:
        return None, ''
    cam = f"{MINOR[pitch]}A" if minor else f"{MAJOR[pitch]}B"
    tonality = RB_NAME[pitch] + ('m' if minor else '')
    return cam, tonality


def parse_text_key(s):
    parts = (s or '').strip().split()
    if len(parts) < 2:
        return None, ''
    return key_of(parts[0], parts[1].lower().startswith('min'))


def track_xml(t):
    attrs = {
        'TrackID': t['id'], 'Name': t['name'], 'Artist': t['artist'], 'Genre': t['genre'],
        'Kind': 'MP3 File', 'TotalTime': t['sec'], 'AverageBpm': f"{t['bpm']:.2f}",
        'Tonality': t['tonality'], 'Rating': 0,
        'Location': f"file://localhost/C:/Music/bench/{t['id']}.mp3",
    }
    return '<TRACK ' + ' '.join(f'{k}={quoteattr(str(v))}' for k, v in attrs.items()) + ' />'


def write_xml(path, tracks, playlists):
    with open(path, 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<DJ_PLAYLISTS Version="1.0.0">\n')
        f.write('  <PRODUCT Name="rekordbox" Version="6.8.5" Company="AlphaTheta"/>\n')
        f.write(f'  <COLLECTION Entries="{len(tracks)}">\n')
        for t in tracks:
            f.write('    ' + track_xml(t) + '\n')
        f.write('  </COLLECTION>\n  <PLAYLISTS>\n')
        f.write(f'    <NODE Type="0" Name="ROOT" Count="{len(playlists)}">\n')
        for name, ids in playlists:
            f.write(f'      <NODE Name={quoteattr(name)} Type="1" KeyType="0" Entries="{len(ids)}">\n')
            for i in ids:
                f.write(f'        <TRACK Key="{i}"/>\n')
            f.write('      </NODE>\n')
        f.write('    </NODE>\n  </PLAYLISTS>\n</DJ_PLAYLISTS>\n')
    print('wrote', path, len(tracks), 'tracks', len(playlists), 'playlists')


def spotify():
    rows = list(csv.DictReader(open(os.path.join(DATA, 'spotify_songs.csv'), encoding='utf-8')))
    ids, tracks, playlists = {}, [], {}
    for r in rows:
        sid = r['track_id']
        if sid not in ids:
            k = int(r['key'])
            cam, ton = key_of(PITCH[k], r['mode'] == '0') if k >= 0 else (None, '')
            ids[sid] = len(ids) + 1
            tracks.append({
                'id': ids[sid], 'name': r['track_name'], 'artist': r['track_artist'],
                'genre': r['playlist_subgenre'].title(), 'sec': int(int(r['duration_ms']) / 1000),
                'bpm': float(r['tempo'] or 0), 'tonality': ton,
            })
        playlists.setdefault((r['playlist_genre'], r['playlist_name']), []).append(ids[sid])
    pls = [(f"{g.upper()} / {n}", list(dict.fromkeys(v))) for (g, n), v in playlists.items()]
    return tracks, pls


def beatport():
    meta = list(csv.DictReader(open(os.path.join(DATA, 'gs_beatport_metadata.txt'), encoding='utf-8', errors='replace'), delimiter='\t'))
    ann = {r['ID']: r for r in csv.DictReader(open(os.path.join(DATA, 'gs_annotations.txt'), encoding='utf-8'), delimiter='\t')}
    tracks, truth, by_genre = [], {}, {}
    for i, r in enumerate(meta):
        tid = 100000 + i
        cam, ton = parse_text_key(r['BP KEY'])
        true_cam, _ = parse_text_key(ann.get(r['ID'], {}).get('MANUAL KEY', ''))
        conf = ann.get(r['ID'], {}).get('C', '0')
        title = r['SONG TITLE'] + (f" ({r['MIX']})" if r['MIX'] else '')
        tracks.append({'id': tid, 'name': title, 'artist': r['ARTIST'], 'genre': r['BP GENRE'],
                       'sec': 390, 'bpm': float(r['BP BPM'] or 0), 'tonality': ton})
        if true_cam and conf == '2':
            truth[tid] = true_cam
        by_genre.setdefault(r['BP GENRE'], []).append(tid)
    rng = random.Random(7)
    pls = [(f"BP / {g}", ids) for g, ids in sorted(by_genre.items())]
    # Mixed-genre playlists, the kind a DJ's "to sort" folder looks like
    families = {
        'House family': ['House', 'Deep House', 'Tech House', 'Progressive House', 'Electro House'],
        'Techno family': ['Techno', 'Minimal', 'Tech House'],
        'Trance family': ['Trance', 'Psy-Trance', 'Hard Dance'],
        'Bass family': ['Dubstep', 'Drum & Bass', 'Breaks'],
    }
    for name, gs in families.items():
        pool = [i for g in gs for i in by_genre[g]]
        pls.append((f"BP mix / {name}", rng.sample(pool, min(150, len(pool)))))
    allids = [t['id'] for t in tracks]
    for n in (50, 150, 400):
        pls.append((f"BP mix / random {n}", rng.sample(allids, n)))
    pls.append(('BP mix / everything', allids))
    return tracks, pls, truth


def main():
    fetch()
    st, spl = spotify()
    bt, bpl, truth = beatport()
    write_xml(os.path.join(DATA, 'spotify.xml'), st, spl)
    write_xml(os.path.join(DATA, 'beatport.xml'), bt, bpl)
    json.dump(truth, open(os.path.join(DATA, 'beatport-truth.json'), 'w'))
    print('expert keys for', len(truth), 'beatport tracks')
    # Size test: ~60k tracks
    rng = random.Random(1)
    base = st + bt
    big = []
    while len(big) < 60000:
        for t in base:
            if len(big) >= 60000:
                break
            c = dict(t)
            c['id'] = len(big) + 1
            if c['bpm']:
                c['bpm'] = round(c['bpm'] * (1 + rng.uniform(-0.01, 0.01)), 2)
            big.append(c)
    write_xml(os.path.join(DATA, 'big-60k.xml'), big, [('All 60k', [t['id'] for t in big])])


if __name__ == '__main__':
    sys.exit(main())
