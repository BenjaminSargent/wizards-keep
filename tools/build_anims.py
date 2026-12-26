#!/usr/bin/env python3
"""Pack the PixelLab character animations into one sheet per character.

    python3 tools/build_anims.py          # everyone
    python3 tools/build_anims.py orc ram  # just these

Each character downloads as a ZIP. assets/anim/<name>.png gets 9 columns and 6
rows: walk (8 frames) facing south, east, north, then attack (9 frames, the blow
lands on column 5) in the same order. West is east mirrored by the game. Feet
sit FOOT px above the bottom of every cell; js/anims.js holds the sizes.
Needs ffmpeg.
"""
import io, json, os, subprocess, sys, urllib.request, zipfile
from concurrent.futures import ProcessPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOOT, COLS, DIRS = 8, 9, ['south', 'east', 'north']
IDS = {
    'goblin': '03ebfc39-a936-4664-bc09-d7eeb4ea322a', 'wolf': 'ec496565-71f9-4148-95cc-6098ddf8d903',
    'orc': '5a965679-87d7-4949-8876-c8a7bfdac310', 'troll': '3680d023-9971-4f98-8347-8b1a531cf07d',
    'gobarcher': 'e3290453-892f-464c-b754-7e1303a7ce33', 'ram': 'ce4d6691-be68-4a85-ad7a-2120b4d405b9',
    'boss': '4cf61e60-746d-4912-9845-65c75a9b3aee', 'builder': '03584518-6301-4c51-8be1-e09c9f092dfc',
    'bowman': '753505c3-e10b-43aa-960d-ce89a485748f', 'gatherer': '0daee511-c366-49b7-8995-0c3b232d9b65',
    'guard': 'd533cf36-3cee-4e4e-9150-34676da365d7', 'apprentice': 'cac6e8b8-9deb-4f32-898d-fa81e76574ae',
    'healer': '48405cba-84a6-4de9-8563-c16d36e379a6', 'bomber': '21a32c19-1bc6-417a-ac4d-8f04f291cede',
    'mage': '37e7b1c8-f200-4113-8261-02a61ba1e70c',  # the wizard on the tower: he casts, but never walks
}
# Which drawn frames to play, so the blow lands on column 5 (and views that turn around are skipped).
LATE = [0, 1, 2, 3, 3, 4, 5, 7, 8]
ORDER = {
    ('goblin', 'east'): LATE, ('goblin', 'north'): [0, 1, 2, 3, 5, 6, 7, 8, 8], ('wolf', 'south'): [0, 1, 2, 2, 3, 4, 5, 7, 8],
    ('wolf', 'east'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('wolf', 'north'): [0, 1, 2, 3, 3, 1, 0, 0, 0], ('orc', 'east'): LATE, ('orc', 'south'): LATE,
    ('troll', 'north'): [0, 1, 2, 3, 3, 4, 5, 6, 8], ('gobarcher', 'east'): [0, 2, 3, 4, 5, 6, 7, 8, 8], ('ram', 'north'): [0, 1, 2, 3, 3, 0, 1, 0, 0],
    ('boss', 'north'): [0, 1, 2, 2, 2, 5, 6, 7, 8], ('apprentice', 'north'): [0, 1, 2, 3, 3, 3, 2, 1, 0], ('builder', 'north'): [0, 1, 2, 3, 3, 4, 5, 6, 8],
    ('bowman', 'south'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('bowman', 'east'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('bowman', 'north'): LATE,
}
CLIP = {('goblin', 'south'): 'attack2', ('goblin', 'east'): 'attack2', ('goblin', 'north'): 'attack3'}


def pixels(png):
    w, h = int.from_bytes(png[16:20], 'big'), int.from_bytes(png[20:24], 'big')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], input=png, capture_output=True, check=True).stdout
    return w, h, raw


def bounds(im):
    w, h, p = im
    ys = [y for y in range(h) if any(p[(y * w + x) * 4 + 3] > 60 for x in range(w))]
    return ys[0], ys[-1] + 1


def build(name):
    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://api.pixellab.ai/mcp/characters/%s/download' % IDS[name]).read()))
    files = sorted(n for n in z.namelist() if n.endswith('.png'))
    clip = lambda a, d: [pixels(z.read(n)) for n in files if '/animations/%s/%s/' % (a, d) in n]
    rows, tall = [], 0
    for a in ('walk', 'attack'):
        for d in DIRS:
            stand = next(pixels(z.read(n)) for n in files if n.endswith('/rotations/%s.png' % d))
            top, foot = bounds(stand); tall = max(tall, foot - top)
            fr = clip(CLIP.get((name, d), a) if a == 'attack' else a, d)
            if name == 'mage' and a == 'walk':
                fr = [stand] * 8
            assert len(fr) == (8 if a == 'walk' else 9), (name, a, d, len(fr))
            if a == 'attack':
                fr = [fr[i] for i in ORDER.get((name, d), range(9))]
            rows.append((fr, foot - stand[1] / 2))  # feet, measured from the canvas centre
    # One cell size that holds every frame with its feet on the same line.
    up = down = side = 0
    for fr, foot in rows:
        for im in fr:
            t, b = bounds(im); up = max(up, foot - (t - im[1] / 2)); down = max(down, b - im[1] / 2 - foot)
            side = max(side, im[0] / 2)
    down = min(down, FOOT); w, h = int(side * 2), int(up + 0.99) + FOOT
    out = bytearray(w * COLS * h * len(rows) * 4)
    for r, (fr, foot) in enumerate(rows):
        for c, (iw, ih, p) in enumerate(fr):
            ox, oy = c * w + (w - iw) // 2, h - FOOT - int(foot + ih / 2)
            for y in range(ih):
                if 0 <= y + oy < h:
                    k = ((r * h + y + oy) * w * COLS + ox) * 4
                    out[k:k + iw * 4] = p[y * iw * 4:(y + 1) * iw * 4]
    dst = os.path.join(ROOT, 'assets', 'anim', name + '.png'); os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '%dx%d' % (w * COLS, h * len(rows)), '-i', '-', dst], input=bytes(out), check=True)
    return {'w': w, 'h': h, 'tall': tall}


if __name__ == '__main__':
    path = os.path.join(ROOT, 'js', 'anims.js')
    sizes = json.loads(open(path).read().split('=', 1)[1].rstrip(';\n')) if os.path.exists(path) else {}
    names = sys.argv[1:] or list(IDS)
    with ProcessPoolExecutor(5) as pool:
        for n, size in zip(names, pool.map(build, names)):
            sizes[n] = size; print(n, size)
    open(path, 'w').write('// Written by tools/build_anims.py: cell size and standing height of each character sheet.\nexport const ANIMS = ' + json.dumps(sizes, indent=1) + ';\n')
