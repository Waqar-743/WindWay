"""Joins sky.json and every map's light.json into the file the game reads: python3 pack.py <world folder> <baked.json>"""
import json, os, re, sys

world, target = sys.argv[1:3]; maps = json.load(open(f'{world}/sky.json'))
for name, about in maps.items():
    if os.path.exists(f'{world}/{name}/light.json'): about.update(json.load(open(f'{world}/{name}/light.json')))
text = json.dumps(maps, indent=1)
text = re.sub(r'\[\s+([^\[\]]*?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', text)
open(target, 'w').write(text + '\n')
