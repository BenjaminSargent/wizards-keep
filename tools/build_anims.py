#!/usr/bin/env python3
"""Pack the PixelLab character animations into one sheet per character.

    python3 tools/build_anims.py          # everyone
    python3 tools/build_anims.py orc ram  # just these

Each character downloads as a ZIP. assets/anim/<name>.png gets 9 columns and 9
rows: walk (8 frames) facing south, east, north, then attack (9 frames, the blow
lands on column 5), then idle (up to 9 frames, played forward and back) in the
same order. RESTLESS ones have no idle. <name>_m.png is for the Siege page: idle and a
habit, facing south-east. West is east mirrored by the game. Feet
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
    'shaman': '633a2f00-9321-4d93-9355-955e83c5eb1a', 'digger': '79695153-9cef-45a6-a96c-e39b58468c43', 'wraith': '710ea9ab-ddc1-4e73-907c-2fe89d8477ef', 'imp': '58c0cd8a-811c-4d27-9c01-286e329abe4b', 'gargoyle': 'fa55d62e-f910-432c-b9d8-9eb514632638',
    'king': '59c966b0-d91b-482a-b801-7167bb6ecbf7', 'lich': '87ce44c0-157e-45c9-8914-c81053e573d1', 'drake': '7f565cc8-fc76-4815-928b-3325cc34abd8', 'demon': 'ab48ac9b-69da-4e02-80c3-cb22f3126fcd',
    # The wizard on the tower, one look per tower: he casts, but never walks.
    'mage': '37e7b1c8-f200-4113-8261-02a61ba1e70c', 'mage2': 'c6641614-66e1-4603-a535-86b9c5e665c3', 'mage3': '076dfd5e-fc85-47cd-93bc-56c15124c6ee',
    'mage4': '1b21917b-4fef-4188-9704-a56efcc530f1', 'mage5': '70411ef4-b999-401e-9c43-4d1cb6524da6', 'mage6': 'b818d688-01fa-4680-9196-5215532f2251',
}
# The horde's armour in later ages (js/data.js, LOOKS). On the field they have no idle; on the Siege page (_m) only that.
AGES = {
    'iron': {'goblin': 'a845cdb5-9e58-44ca-99c4-020716767718', 'wolf': 'dc3f7406-5d73-453a-9135-5b6312331655', 'orc': '4fabfac8-3764-47c9-befe-577f20aa1ca1', 'gobarcher': '6991ddce-2f97-4575-9979-b5d656262d05', 'troll': '0c4c6a72-0874-4122-a192-c1551d3c59e7'},
    'bone': {'goblin': '78fa3e56-3b3c-4c18-8e26-55b9f3d03733', 'wolf': '66711c2a-129e-4031-9a3b-04731458a541', 'orc': 'be676a22-99e9-4ac9-ab1a-f12d6a63dba5', 'gobarcher': '0065963e-6282-438d-a42b-8b4da1e9149f', 'troll': 'e0c0562d-34da-44fc-8ac6-faac714ab770', 'ram': '02a78d59-8f7d-4101-83fd-1d57843c2b6e'},
    'dragon': {'goblin': '69b2c172-198b-4f3f-bbc8-779a56c84e5d', 'wolf': 'a36c631d-f21d-4ee1-b1c8-c16309c6c9ed', 'orc': '51535243-7990-402a-a256-0bd7e536e70b', 'gobarcher': 'f5f2f42c-7bf1-4979-a1c3-aac7d948b067', 'troll': '2b8481b6-3541-4da3-a947-d20ff7ad61d5', 'ram': 'e14923a8-8369-4f4b-addb-80ec214befca'},
    'crystal': {'goblin': '4dfc4ce0-b13c-4bf3-981a-7518314ed361', 'wolf': 'd4a08e7d-8042-4f43-81d1-8d3f2428e232', 'orc': '193fa0ae-e11a-46f2-9606-9d684cb57bb4', 'gobarcher': '5c837206-d727-4b0b-afa2-da608a092eb8', 'troll': '56e6c094-f84a-4102-93d2-5b531301a48c', 'ram': '758a2463-44b1-49aa-b307-05e49db8ee75'},
}
for look, who in AGES.items():
    for n, i in who.items():
        IDS[n + '-' + look] = i
RESTLESS = ('ram', 'shaman', 'digger', 'wraith', 'imp', 'gargoyle', 'king', 'lich', 'drake', 'demon')  # no idle: they never stand still
MENU = {'orc_m': ('taunt', range(13)), 'troll_m': ('habit', range(13)), 'goblin_m': ('habit', [0, 1, 2, 3, 4, 5, 6, 7, 6, 4, 3, 2, 1]), 'wolf_m': ('habit', range(13))}
# Which drawn frames to play, so the blow lands on column 5 (and views that turn around are skipped).
LATE = [0, 1, 2, 3, 3, 4, 5, 7, 8]
ORDER = {
    ('goblin', 'east'): LATE, ('goblin', 'north'): [0, 1, 2, 3, 5, 6, 7, 8, 8], ('wolf', 'south'): [0, 1, 2, 2, 3, 4, 5, 7, 8],
    ('wolf', 'east'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('wolf', 'north'): [0, 1, 2, 3, 3, 1, 0, 0, 0], ('orc', 'east'): LATE, ('orc', 'south'): LATE,
    ('troll', 'north'): [0, 1, 2, 3, 3, 4, 5, 6, 8], ('gobarcher', 'east'): [0, 2, 3, 4, 5, 6, 7, 8, 8], ('ram', 'north'): [0, 1, 2, 3, 3, 0, 1, 0, 0],
    ('boss', 'north'): [0, 1, 2, 2, 2, 5, 6, 7, 8], ('apprentice', 'north'): [0, 1, 2, 3, 3, 3, 2, 1, 0], ('builder', 'north'): [0, 1, 2, 3, 3, 4, 5, 6, 8],
    ('bowman', 'south'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('bowman', 'east'): [0, 1, 2, 2, 3, 4, 5, 7, 8], ('bowman', 'north'): LATE,
}
ORDER.update({  # columns 2 and 3: staff raised. 5 on: thrust forward
    ('mage2', 'south'): [0, 1, 2, 3, 4, 5, 6, 1, 0], ('mage2', 'east'): [0, 1, 2, 2, 2, 6, 7, 8, 1], ('mage2', 'north'): [0, 1, 2, 3, 4, 5, 6, 1, 0],
    ('mage3', 'south'): [0, 1, 2, 1, 2, 4, 5, 6, 0], ('mage3', 'east'): [0, 1, 2, 2, 2, 6, 7, 8, 1], ('mage3', 'north'): [0, 1, 2, 3, 4, 5, 6, 8, 0],
    ('mage4', 'south'): [0, 1, 2, 2, 5, 6, 7, 8, 0], ('mage4', 'east'): [0, 1, 3, 4, 4, 5, 6, 7, 1], ('mage4', 'north'): [0, 1, 2, 8, 2, 7, 7, 8, 0],
    ('mage5', 'south'): [0, 1, 2, 3, 4, 5, 6, 7, 0], ('mage5', 'east'): [0, 1, 3, 4, 4, 5, 6, 7, 0], ('mage5', 'north'): [0, 1, 1, 0, 1, 5, 6, 7, 0],
    ('mage6', 'south'): [0, 1, 3, 4, 4, 5, 6, 7, 1], ('mage6', 'east'): [0, 1, 2, 2, 2, 4, 5, 6, 1], ('mage6', 'north'): [0, 1, 2, 3, 4, 5, 6, 7, 0],
})
ORDER.update({
    ('gargoyle', 'south'): [0, 1, 1, 1, 1, 2, 4, 6, 8], ('gargoyle', 'east'): [0, 1, 2, 2, 2, 3, 5, 7, 8], ('gargoyle', 'north'): [0, 1, 1, 1, 1, 2, 4, 6, 8],
    ('shaman', 'south'): [0, 1, 2, 3, 3, 6, 7, 8, 0], ('shaman', 'east'): [0, 1, 2, 3, 4, 6, 7, 8, 0], ('shaman', 'north'): [0, 1, 2, 3, 3, 6, 7, 8, 0],
    ('wraith', 'east'): [0, 1, 2, 2, 2, 1, 1, 0, 0], ('wraith', 'north'): [0, 1, 2, 2, 2, 1, 1, 0, 0], ('imp', 'north'): [0, 1, 2, 1, 2, 2, 2, 1, 0],
    ('king', 'south'): [0, 1, 2, 3, 5, 6, 7, 8, 8], ('drake', 'south'): [0, 2, 3, 4, 5, 6, 6, 5, 0], ('drake', 'east'): [0, 1, 2, 3, 5, 7, 8, 6, 4], ('drake', 'north'): [0, 1, 2, 3, 4, 6, 6, 5, 0],
    ('demon', 'east'): [0, 1, 2, 3, 4, 5, 8, 8, 0], ('demon', 'north'): [0, 1, 2, 2, 2, 6, 7, 7, 8],
})
# For the later armour: which drawn frame shows the blow (south, east, north). 0: turns round, so only a jolt is played.
HITS = {
    'goblin-iron': (3, 4, 4), 'goblin-bone': (4, 5, 4), 'goblin-dragon': (4, 4, 4), 'goblin-crystal': (3, 4, 4), 'orc-iron': (4, 4, 4), 'orc-bone': (4, 3, 4), 'orc-dragon': (5, 3, 4), 'orc-crystal': (4, 3, 3),
    'gobarcher-bone': (5, 6, 5), 'gobarcher-dragon': (5, 6, 5), 'gobarcher-crystal': (5, 6, 5), 'wolf-iron': (5, 4, 0), 'wolf-bone': (4, 4, 0), 'wolf-dragon': (4, 4, 0), 'wolf-crystal': (4, 4, 0),
    'troll-iron': (5, 6, 4), 'troll-bone': (5, 5, 6), 'troll-dragon': (6, 6, 5), 'troll-crystal': (4, 5, 5), 'ram-bone': (4, 3, 0),
}
BEATS = {0: [0, 1, 2, 3, 3, 1, 0, 0, 0], 3: [0, 1, 2, 2, 2, 3, 4, 5, 8], 4: LATE, 6: [0, 2, 3, 4, 5, 6, 7, 8, 8]}
ORDER.update({(n, d): BEATS[h] for n, hs in HITS.items() for d, h in zip(DIRS, hs) if h in BEATS})
ORDER.update({('ram-bone', 'north'): [0] * 9, ('wolf-bone', 'north'): [0] * 9, ('ram-dragon', 'south'): LATE, ('ram-dragon', 'north'): [0, 1, 1, 1, 1, 0, 1, 0, 0], ('ram-crystal', 'north'): [0, 1, 2, 2, 2, 0, 6, 7, 8]})
WALK = {('imp', 'south'): [0, 3, 4, 5, 6, 7, 4, 5]}  # frames where its head flashes are left out
# Idle frames to leave out: ones that step, turn round or lose what they are holding.
IDLE = {
    ('apprentice', 'north'): [0, 1, 2], ('builder', 'south'): [0, 1, 2, 3], ('builder', 'east'): [0, 1, 2, 3, 4], ('builder', 'north'): [0, 1, 2, 3], ('bowman', 'south'): [3, 4, 5, 6, 7, 8],
    ('bowman', 'east'): [0, 1, 2, 3], ('bowman', 'north'): [3, 4, 5, 6, 7], ('gatherer', 'south'): [0, 1, 2, 3, 4], ('guard', 'east'): [0, 1, 2], ('guard', 'north'): [0, 1, 2, 3], ('healer', 'north'): [0, 1, 2, 3],
    ('orc', 'north'): [0, 1], ('troll', 'north'): [0, 1, 2, 3, 4, 5], ('mage4', 'east'): [0, 1, 2], ('mage5', 'east'): [0, 1, 2], ('mage5', 'north'): [4, 5, 6, 7, 8], ('mage6', 'east'): [0, 1, 2, 3],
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
    who = name.split('_')[0]
    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://api.pixellab.ai/mcp/characters/%s/download?states=%s' % (IDS[who], IDS[who])).read()))
    files = sorted(n for n in z.namelist() if n.endswith('.png'))
    clip = lambda a, d: [pixels(z.read(n)) for n in files if '/animations/%s/%s/' % (a, d) in n]
    rows, tall, idle, cols = [], 0, [], 13 if name in MENU else COLS
    page = name.endswith('_m')
    for a in ('idle', 'habit') if name in MENU else ('idle',) if page else ('walk', 'attack') if name in RESTLESS or '-' in name else ('walk', 'attack', 'idle'):
        for d in ['south-east'] if page else DIRS:
            stand = next(pixels(z.read(n)) for n in files if n.endswith('/rotations/%s.png' % d))
            top, foot = bounds(stand); tall = max(tall, foot - top)
            fr = clip(CLIP.get((name, d), a) if a == 'attack' else MENU[name][0] if a == 'habit' else a, d)
            if name.startswith('mage') and a == 'walk':
                fr = [stand] * 8
            assert len(fr) == {'walk': 8, 'habit': 13}.get(a, 9), (name, a, d, len(fr))
            if a == 'attack':
                fr = [fr[i] for i in ORDER.get((name, d), range(9))]
            if a == 'walk':
                fr = [fr[i] for i in WALK.get((name, d), range(8))]
            if a == 'habit':
                fr = [fr[i] for i in MENU[name][1]]
            if a == 'idle':
                fr = [fr[i] for i in IDLE.get((name, d), range(9))]; idle.append(len(fr))
            rows.append((fr, foot - stand[1] / 2))  # feet, measured from the canvas centre
    # One cell size that holds every frame with its feet on the same line.
    up = down = side = 0
    for fr, foot in rows:
        for im in fr:
            t, b = bounds(im); up = max(up, foot - (t - im[1] / 2)); down = max(down, b - im[1] / 2 - foot)
            side = max(side, im[0] / 2)
    down = min(down, FOOT); w, h = int(side * 2), int(up + 0.99) + FOOT
    out = bytearray(w * cols * h * len(rows) * 4)
    for r, (fr, foot) in enumerate(rows):
        for c, (iw, ih, p) in enumerate(fr):
            ox, oy = c * w + (w - iw) // 2, h - FOOT - int(foot + ih / 2)
            for y in range(ih):
                if 0 <= y + oy < h:
                    k = ((r * h + y + oy) * w * cols + ox) * 4
                    out[k:k + iw * 4] = p[y * iw * 4:(y + 1) * iw * 4]
    dst = os.path.join(ROOT, 'assets', 'anim', name + '.png'); os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '%dx%d' % (w * cols, h * len(rows)), '-i', '-', dst], input=bytes(out), check=True)
    return {'w': w, 'h': h, 'tall': tall, **({'idle': idle} if idle else {})}


if __name__ == '__main__':
    path = os.path.join(ROOT, 'js', 'anims.js')
    sizes = json.loads(open(path).read().split('=', 1)[1].rstrip(';\n')) if os.path.exists(path) else {}
    names = sys.argv[1:] or [*IDS, *MENU, *(n + '_m' for n in IDS if '-' in n and n.split('-')[0] in ('goblin', 'wolf', 'orc', 'troll'))]
    with ProcessPoolExecutor(5) as pool:
        for n, size in zip(names, pool.map(build, names)):
            sizes[n] = size; print(n, size)
    open(path, 'w').write('// Written by tools/build_anims.py: cell size and standing height of each character sheet.\nexport const ANIMS = ' + json.dumps(sizes, indent=1) + ';\n')
