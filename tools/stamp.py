#!/usr/bin/env python3
"""Puts the version on every script and style address in index.html, so an update always loads as a whole."""
import json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
v = sys.argv[1]
files = sorted(p.name for p in (root / 'js').glob('*.js'))
imports = {f'./js/{f}': f'./js/{f}?v={v}' for f in files}
block = f"""<!-- versions: tools/publish.sh keeps this block up to date, so a phone never mixes files from two versions -->
<link rel="stylesheet" href="style.css?v={v}">
<script type="importmap">{json.dumps({'imports': imports})}</script>
<script type="module">import './js/main.js';</script>
<!-- /versions -->"""
p = root / 'index.html'
s, n = re.subn(r'<!-- versions:.*?<!-- /versions -->', lambda m: block, p.read_text(), flags=re.S)
assert n == 1
p.write_text(s)
