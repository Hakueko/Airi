"""Add lo-fi tracks to Airi's radio "Lo-fi music" station.
Only use tracks whose license allows streaming them in a bot (for example Creative Commons BY, or a license you
bought that says so). Each track is credited on the radio panel while it plays.

1. Put the audio files (mp3, wav, ogg, flac…) in a folder, e.g. tools/radio/incoming/
2. Next to them, a credits.csv with one line per file:
     file,title,artist,license,link
     rainy_day.mp3,Rainy Day,Some Artist,CC BY 4.0,https://example.org/rainy-day
3. python3 add_music.py tools/radio/incoming
   → bot/assets/radio/music/<id>.ogg (Opus 192 kbps, 48 kHz; the bot sets the volume live) and tracks.json
Run it again with more files to add more; tracks already there are kept."""
import csv, json, os, re, subprocess, sys

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'radio', 'music')


def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')[:40] or 'track'


def main(folder):
    os.makedirs(OUT, exist_ok=True)
    index = os.path.join(OUT, 'tracks.json')
    tracks = json.load(open(index)) if os.path.exists(index) else []
    have = {t['id'] for t in tracks}
    rows = list(csv.DictReader(open(os.path.join(folder, 'credits.csv'), newline='', encoding='utf-8')))
    for r in rows:
        missing = [k for k in ('file', 'title', 'artist', 'license') if not (r.get(k) or '').strip()]
        if missing:
            print('skipped (missing', ', '.join(missing) + '):', r); continue
        tid = slug(f"{r['artist']}_{r['title']}")
        if tid in have:
            print('already there:', r['title']); continue
        src = os.path.join(folder, r['file'])
        out = os.path.join(OUT, f'{tid}.ogg')
        # same loudness for every track (two-pass loudnorm keeps the music's dynamics), then one clean high-bitrate encode
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-af', 'aresample=48000:resampler=soxr:precision=28,loudnorm=I=-18:TP=-1.5:LRA=11',
                        '-c:a', 'libopus', '-b:a', '192k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio',
                        '-ar', '48000', '-ac', '2', '-f', 'ogg', out + '.tmp'], check=True)
        os.replace(out + '.tmp', out)
        tracks.append({'id': tid, 'title': r['title'].strip(), 'artist': r['artist'].strip(), 'license': r['license'].strip(), 'link': (r.get('link') or '').strip()})
        have.add(tid); print('added:', r['title'], '·', r['artist'])
    json.dump(tracks, open(index, 'w'), indent=2, ensure_ascii=False)
    print(len(tracks), 'tracks in the Lo-fi music station')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'incoming'))
