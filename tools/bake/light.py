"""Ray traces sun and sky light for one map: python3 light.py <scene.json> <foliage.avif> <sky.json> <map> <out folder>

Writes light.avif (top-down, red = sun, green = sky), light.bin (gzip 3D grid of the same) and light.json (what they cover).
"""
import base64, gzip, json, math, os, sys
import cv2
import numpy as np
from PIL import Image
from embreex import rtcore_scene, mesh_construction

scene_file, foliage_file, sky_file, name, out = sys.argv[1:6]
data = json.load(open(scene_file)); sky = json.load(open(sky_file))[name]; os.makedirs(out, exist_ok=True)
S = np.array(sky['sun'], np.float32); S /= np.linalg.norm(S)
rng = np.random.default_rng(7)
f32 = lambda s: np.frombuffer(base64.b64decode(s), np.float32); u32 = lambda s: np.frombuffer(base64.b64decode(s), np.uint32)

# ---- Geometry ----------------------------------------------------------------------------------------------
corner = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)], np.float32)
sides = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
solids, grounds, trees, cards = [], [], [], []
for g in data['items']:
    m = f32(g['matrix']).reshape(-1, 4, 4); tile = f32(g['tile'])
    if g['shape'] in ('box', 'round', 'rock', 'trunk'):
        p = corner * {'rock': .8, 'trunk': .75}.get(g['shape'], 1)
        # rows of m are the columns of the matrix
        v = np.einsum('vi,nij->nvj', p, m[:, :3, :3]) + m[:, None, 3, :3]
        solids.append((v.reshape(-1, 3), (sides[None] + np.arange(len(m))[:, None, None] * 8).reshape(-1, 3)))
    elif g['shape'] == 'parked':
        v = np.einsum('vi,nij->nvj', corner * [1.75, 1.15, 4.3] + [0, .72, 0], m[:, :3, :3]) + m[:, None, 3, :3]
        solids.append((v.reshape(-1, 3), (sides[None] + np.arange(len(m))[:, None, None] * 8).reshape(-1, 3)))
    elif g['shape'] == 'tree': trees.append(np.column_stack([m[:, 3, :3], np.linalg.norm(m[:, 0, :3], axis=1), np.linalg.norm(m[:, 1, :3], axis=1), tile]))
    elif g['shape'] == 'card':
        big = (np.linalg.norm(m[:, 0, :3], axis=1) > 2) & np.isin(tile, (16, 17, 18, 30, 31, 33, 34, 35))
        q = np.array([[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]], np.float32)
        cards.append((np.einsum('vi,nij->nvj', q, m[big][:, :3, :3]) + m[big][:, None, 3, :3], tile[big]))
for g in data['meshes']: grounds.append((f32(g['points']).reshape(-1, 3), u32(g['index']).reshape(-1, 3)))

def join(parts):
    v, f, n = [], [], 0
    for a, b in parts: v.append(a); f.append(b + n); n += len(a)
    return np.concatenate(v).astype(np.float32), np.concatenate(f).astype(np.int32)
def build(v, f):
    s = rtcore_scene.EmbreeScene(); mesh_construction.TriangleMesh(s, v, f); return s

ground_v, ground_f = join(grounds); ground = build(ground_v, ground_f)
all_v, all_f = join(grounds + solids); opaque = build(all_v, all_f); ground_count = len(ground_f)
tree = np.concatenate(trees) if trees else np.zeros((0, 6)); tree = tree.astype(np.float32)
sheet = np.asarray(Image.open(foliage_file).convert('RGBA'))[..., 3].astype(np.float32) / 255
place = {16: (0, 0), 17: (1, 0), 18: (2, 0), 30: (3, 0), 31: (0, 1), 33: (1, 1), 34: (2, 1), 35: (3, 1)}
alpha = np.zeros((40, 512, 512), np.float32)
for t, (x, y) in place.items(): alpha[t] = np.clip((sheet[y * 512:y * 512 + 512, x * 512:x * 512 + 512] - .3) / .3, 0, 1)

def leaves(turns):
    """Trees as upright pictures. For the sun they face the sun, so their shadows are true tree outlines."""
    quads, tiles = [], []
    for turn in turns:
        side = np.array([math.sin(turn), 0, -math.cos(turn)], np.float32)
        a = tree[:, :3] - side * tree[:, 3:4] / 2; b = tree[:, :3] + side * tree[:, 3:4] / 2; up = np.zeros_like(a); up[:, 1] = tree[:, 4]
        quads.append(np.stack([a, b, b + up, a + up], 1)); tiles.append(tree[:, 5])
    for q, t in cards: quads.append(q); tiles.append(t)
    q = np.concatenate(quads).astype(np.float32); n = len(q)
    f = (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(n)[:, None, None] * 4).reshape(-1, 3).astype(np.int32)
    return build(q.reshape(-1, 3), f), np.concatenate(tiles).astype(int)
az = math.atan2(S[2], S[0])
sun_leaves, sky_leaves = leaves([az]), leaves([.4, .4 + math.pi / 2])

def through(o, d, foliage, skip):
    """Share of light left after the leaves on each ray."""
    scene, tiles = foliage; left = np.ones(len(o), np.float32); live = np.arange(len(o)); p = o + d * skip
    for _ in range(7):
        if not len(live): break
        hit = scene.run(p[live].astype(np.float32), d[live].astype(np.float32), output=True); ok = hit['primID'] >= 0
        live = live[ok]
        if not len(live): break
        prim, u, v, t = (hit[k][ok] for k in ('primID', 'u', 'v', 'tfar')); second = prim % 2 == 1
        x = np.where(second, u, u + v); y = np.where(second, u + v, v)
        a = alpha[tiles[prim // 2], np.clip(((1 - y) * 512).astype(int), 0, 511), np.clip((x * 512).astype(int), 0, 511)]
        left[live] *= 1 - a * .97; p[live] += d[live] * (t[:, None] + .02); live = live[left[live] > .04]
    return left
def reach(o, d, foliage, skip=.02):
    clear = opaque.run(o.astype(np.float32), d.astype(np.float32), query='OCCLUDED') < 0
    result = np.zeros(len(o), np.float32); k = np.nonzero(clear)[0]
    if len(k): result[k] = through(o[k], d[k], foliage, skip)
    return result
def sunward(n, spread=.013):
    d = S + rng.normal(size=(n, 3)).astype(np.float32) * spread; return d / np.linalg.norm(d, axis=1, keepdims=True)
def skyward(n, i, count):
    # Even spread over the dome, weighted towards straight up like real sky light on flat ground.
    a = (i + rng.random(n)) / count; phi = (i * 2.39996 + rng.random(n) * 1.2); r = np.sqrt(a)
    return np.column_stack([r * np.cos(phi), np.sqrt(1 - a * .985), r * np.sin(phi)]).astype(np.float32)

# ---- The ground, from above --------------------------------------------------------------------------------
track = np.array(data['track'], np.float32); edge = 62
x0, z0 = track[:, 0].min() - edge, track[:, 2].min() - edge; w, d = track[:, 0].max() + edge - x0, track[:, 2].max() + edge - z0
step = max(.21, max(w, d) / 4096); W, D = int(round(w / step / 16)) * 16, int(round(d / step / 16)) * 16
print(name, 'ground', W, D, 'step', round(w / W, 3), flush=True)

def heights(width, depth):
    zs, xs = np.mgrid[0:depth, 0:width]; o = np.column_stack([(xs.ravel() + .5) / width * w + x0, np.full(width * depth, 900), (zs.ravel() + .5) / depth * d + z0]).astype(np.float32)
    down = np.zeros_like(o); down[:, 1] = -1
    hit = ground.run(o, down, output=True); y = 900 - hit['tfar']; ok = hit['primID'] >= 0
    o[:, 1] = np.where(ok, y, np.median(y[ok])); return o, ok

# How far each texel is from the driving line: full detail beside the road, softer far away.
near = np.full((D, W), 255, np.uint8); line = ((track[:, [0, 2]] - [x0, z0]) / [w, d] * [W, D] * 16).astype(np.int32)
cv2.polylines(near, [line.reshape(-1, 1, 2)], True, 0, 3, cv2.LINE_8, 4); away = cv2.distanceTransform(near, cv2.DIST_L2, 5) * (w / W)
sun_map = np.ones((D, W), np.float32); points, _ = heights(W, D); points[:, 1] += .06; wanted = np.nonzero(away.ravel() < 75)[0]
RAYS = 10
for part in np.array_split(wanted, max(1, len(wanted) // 1500000)):
    total = np.zeros(len(part), np.float32); jitter = np.zeros((len(part), 3), np.float32)
    for _ in range(RAYS):
        jitter[:, [0, 2]] = (rng.random((len(part), 2)) - .5) * (w / W); total += reach(points[part] + jitter, sunward(len(part)), sun_leaves)
    sun_map.ravel()[part] = total / RAYS
    print('  sun', len(part), flush=True)
rest = heights(W // 8, D // 8)[0]; rest[:, 1] += .1; far = sum(reach(rest, sunward(len(rest), .03), sun_leaves) for _ in range(12)) / 12
far = cv2.resize(cv2.GaussianBlur(far.reshape(D // 8, W // 8), (0, 0), 1.2), (W, D), interpolation=cv2.INTER_LINEAR)
sun_map = np.where(away < 75, sun_map, far); soft = cv2.GaussianBlur(sun_map, (0, 0), 2.2); softer = cv2.GaussianBlur(sun_map, (0, 0), 7)
a, b = np.clip((away - 13) / 12, 0, 1), np.clip((away - 32) / 22, 0, 1); sun_map = sun_map * (1 - a) + soft * a; sun_map = sun_map * (1 - b) + softer * b
low = heights(W // 4, D // 4)[0]; low[:, 1] += .08; COUNT = 44
sky_map = sum(reach(low, skyward(len(low), i, COUNT), sky_leaves) for i in range(COUNT)) / COUNT
sky_map = cv2.resize(cv2.GaussianBlur(sky_map.reshape(D // 4, W // 4), (0, 0), .8), (W, D), interpolation=cv2.INTER_CUBIC)
# The border fades to open light, so there is no line where the picture ends.
border = np.minimum.reduce([*np.broadcast_arrays(np.arange(W)[None], np.arange(W)[::-1][None], np.arange(D)[:, None], np.arange(D)[::-1][:, None])]) * (w / W); keep = np.clip((border - 1) / 22, 0, 1)
# Light bounces between leaves, walls and ground, so shade is never as dark as the open sky alone would say.
sky_map = np.clip(sky_map, 0, 1) ** .72
sun_map, sky_map = (np.clip(1 + (m - 1) * keep, 0, 1) for m in (sun_map, sky_map))
eight = lambda m: (m * 255 + .5).astype(np.uint8)
Image.fromarray(np.dstack([eight(sun_map), eight(sky_map), eight(sun_map)])).save(f'{out}/light.avif', quality=50, subsampling='4:4:4', speed=5)
print('  light.avif', os.path.getsize(f'{out}/light.avif') // 1024, 'KB, sun', round(float(sun_map[away < 5].mean()), 2), 'sky', round(float(sky_map[away < 5].mean()), 2), flush=True)

# ---- The air, as a grid of cells ---------------------------------------------------------------------------
points, ok = heights(256, 256); y = points[ok, 1]; line_y = track[:, 1]
cell = (8, 5, 8) if name == 'snow' else (4, 3, 4)
base, top = line_y.min() - 7, line_y.max() + (30 if name in ('jungle', 'town') else 24)
cells = [int(math.ceil(v / c)) for v, c in zip((w, top - base, d), cell)]; size = [w, cells[1] * cell[1], d]
nx, ny, nz = cells; origin = np.array([x0, base, z0], np.float32); span = np.array(size, np.float32) / cells
k, j, i = np.mgrid[0:nz, 0:ny, 0:nx]; centre = (np.stack([i, j, k], -1).reshape(-1, 3) + .5) * span + origin
sun_v = np.zeros(len(centre), np.float32); sky_v = sun_v.copy(); count = sun_v.copy(); SAMPLES = 10
solid = build(*join(solids)) if solids else None
# Which way does this ray tracer point its normals? Ask one known box from outside.
box = build(corner.copy(), sides.astype(np.int32)); ask = box.run(np.array([[0, 5, 0]], np.float32), np.array([[0, -1, 0]], np.float32), output=True); outward = np.sign(ask['Ng'][0][1])
grid = heights(int(w), int(d))[0][:, 1].reshape(int(d), int(w))
for s in range(SAMPLES):
    p = (centre + (rng.random(centre.shape) - .5) * span * .9).astype(np.float32); probe = skyward(len(p), s, SAMPLES)
    floor = grid[np.clip((p[:, 2] - z0).astype(int), 0, grid.shape[0] - 1), np.clip((p[:, 0] - x0).astype(int), 0, grid.shape[1] - 1)]; good = p[:, 1] > floor
    if solid:
        # Seeing the back of a face means the point is inside a wall: ignore it.
        first = solid.run(p, probe, output=True); good &= ~((first['primID'] >= 0) & ((first['Ng'] * probe).sum(1) * outward > 0))
    g = np.nonzero(good)[0]; count[g] += 1
    # A tree does not shade itself here; its picture already has its own light and dark.
    sun_v[g] += reach(p[g], sunward(len(g), .03), sun_leaves, 2.6); sky_v[g] += reach(p[g], probe[g], sky_leaves, 2.6)
    if s % 3 == 0: print('  air', s, flush=True)
valid = (count > 0).reshape(nz, ny, nx)
fields = [np.where(valid, (v / np.maximum(count, 1)).reshape(nz, ny, nx), 0) for v in (sun_v, sky_v)]
known = valid.astype(np.float32)
def spread(a):
    for axis in range(3): b = np.pad(a, [(1, 1) if x == axis else (0, 0) for x in range(3)]); a = sum(np.take(b, np.arange(a.shape[axis]) + q, axis) for q in range(3))
    return a
while known.min() < .5:
    more = spread(known); fields = [np.where(known > .5, v, spread(v * known) / np.maximum(more, 1e-6)) for v in fields]; known = np.where(more > 0, 1., 0.).astype(np.float32)
fields[1] = np.clip(fields[1], 0, 1) ** .72
for v in fields: v[[0, -1]] = 1; v[:, :, [0, -1]] = 1; v[:, -1] = 1
grid5 = lambda v: np.clip(np.round(v * 32) * 8, 0, 255).astype(np.uint8)
raw = np.stack([grid5(v) for v in fields], -1).tobytes()
with open(f'{out}/light.bin', 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
json.dump(dict(rect=[round(float(v), 3) for v in (x0, z0, w, d)], volume=dict(min=[round(float(v), 3) for v in origin], size=[round(float(v), 3) for v in size], cells=cells)), open(f'{out}/light.json', 'w'))
print('  light.bin', cells, os.path.getsize(f'{out}/light.bin') // 1024, 'KB, valid', round(float(valid.mean()), 2), flush=True)
