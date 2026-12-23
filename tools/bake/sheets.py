"""Packs the tree, plant and crowd cut-outs into sheets: python3 sheets.py <folder with PNGs> <out folder>

Every picture is cropped to its outline and stretched to fill its 512 pixel tile; kit.ts gives it its true shape back.
"""
import os, sys
import cv2
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
T = 512
SHEETS = {
    'foliage-valley': (4, ['tree-pine-a', 'tree-broadleaf-a', 'grass-meadow', 'plant-fern', 'bush', 'tree-pine-b', 'tree-broadleaf-b', 'bush']),
    'foliage-jungle': (4, ['plant-palm', 'tree-jungle-a', 'plant-fern', 'plant-banana', 'plant-fern', 'plant-palm', 'tree-jungle-b', 'bush']),
    'foliage-snow': (4, ['tree-pine-snow-a', 'tree-pine-snow-a', 'grass-dry', 'grass-dry', 'bush', 'tree-pine-snow-b', 'tree-pine-snow-b', 'bush']),
    'crowd': (2, ['crowd-a', 'crowd-b', 'crowd-c', 'crowd-d']),
}

# Saturation, then red, green and blue strength, so all plants look like they stand in the same light.
GRADE = {
    'tree-broadleaf-b': (.68, .86, .84, .84), 'tree-broadleaf-a': (.82, .94, .94, .94), 'grass-meadow': (.95, .66, .70, .50), 'plant-fern': (.8, .82, .84, .8),
    'bush': (.8, .84, .86, .82), 'tree-jungle-a': (.82, .9, .92, .88), 'tree-jungle-b': (.82, .9, .92, .88), 'plant-banana': (.78, .84, .86, .8), 'plant-palm': (.82, .9, .92, .88),
}

# Straight pictures of windows, shopfronts and doors, followed by two photographed roofs.
FRONTS = ['window-town', 'window-old', 'window-lit', 'window-chalet', 'shopfront-a', 'shopfront-b', 'door-town']
ROOFS = [('roof_tiles', 1), ('roof_slates_03', .6)]

def bleed(rgb, a):
    """Spreads the colour of the leaves into the empty area, so distant trees get no dark or white outline."""
    levels = [(rgb * a[..., None], a)]
    while levels[-1][1].shape[0] > 1:
        c, w = levels[-1]; n = c.shape[0] // 2
        levels.append((c.reshape(n, 2, n, 2, 3).mean((1, 3)), w.reshape(n, 2, n, 2).mean((1, 3))))
    result = levels[-1][0] / max(levels[-1][1].max(), 1e-4)
    for c, w in reversed(levels[:-1]):
        n = c.shape[0]; result = cv2.resize(result.reshape(n // 2, n // 2, 3), (n, n), interpolation=cv2.INTER_LINEAR if n > 2 else cv2.INTER_NEAREST)
        k = np.clip(w, 0, 1)[..., None]; result = c + result * (1 - k)
    return result

for sheet, (columns, names) in SHEETS.items():
    rows = len(names) // columns; page = np.zeros((rows * T, columns * T, 4), np.uint8)
    for i, name in enumerate(names):
        im = np.asarray(Image.open(f'{src}/{name}.png').convert('RGBA')); ys, xs = np.nonzero(im[..., 3] > 40)
        im = im[max(0, ys.min() - 2):ys.max() + 1, max(0, xs.min() - 2):xs.max() + 3]
        saturation, *strength = GRADE.get(name, (.95, 1, 1, 1)); rgb = im[..., :3].astype(np.float32); luma = rgb @ np.array([.2126, .7152, .0722], np.float32)
        rgb = np.clip((luma[..., None] + (rgb - luma[..., None]) * saturation) * np.array(strength, np.float32), 0, 255)
        a = im[..., 3:].astype(np.float32) / 255; pre = np.dstack([rgb * a, a * 255])
        pre = np.clip(cv2.resize(pre, (T - 6, T - 3), interpolation=cv2.INTER_AREA), 0, 255)
        tile = np.zeros((T, T, 4), np.float32); tile[3:, 3:-3] = pre
        alpha = tile[..., 3] / 255; rgb = tile[..., :3] / np.maximum(alpha, 1e-3)[..., None]
        done = np.dstack([bleed(rgb, alpha), alpha * 255]); y, x = i // columns * T, i % columns * T
        page[y:y + T, x:x + T] = np.clip(done + .5, 0, 255).astype(np.uint8)
        print(sheet, name, 'width / height', round(im.shape[1] / im.shape[0], 2))
    Image.fromarray(page).save(f'{out}/{sheet}.avif', quality=60, speed=3)
    print(sheet, os.path.getsize(f'{out}/{sheet}.avif') // 1024, 'KB', flush=True)

if os.path.exists(f'{src}/{FRONTS[0]}.png'):
    sys.argv = [sys.argv[0], out, 'none']
    from assets import flatten, texture
    page = Image.new('RGB', (T * 3, T * 3))
    for i, name in enumerate(FRONTS): page.paste(Image.open(f'{src}/{name}.png').convert('RGB').resize((T, T), Image.LANCZOS), (i % 3 * T, i // 3 * T))
    for i, (asset, keep) in enumerate(ROOFS): page.paste(flatten(texture(asset, 'diffuse', T), keep, .5), ((i + 1) * T, 2 * T))
    page.save(f'{out}/fronts.avif', quality=60, speed=3); print('fronts', os.path.getsize(f'{out}/fronts.avif') // 1024, 'KB')
