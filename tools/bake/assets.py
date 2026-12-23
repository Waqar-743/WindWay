"""Turns photographed CC0 skies and surfaces (Poly Haven) and open elevation data into the game's world textures.

Runs on Google Colab: python3 assets.py <out folder> [sky|surfaces|all] [map ...]
Skies are written in three.js equirectangular layout with the sun moved to a chosen compass angle.
"""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2

out = sys.argv[1]; job = sys.argv[2] if len(sys.argv) > 2 else 'all'; only = sys.argv[3:]
cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache'); os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)

def get(url):
    name = os.path.join(cache, url.split('//')[1].replace('/', '_')[-150:])
    if not os.path.exists(name):
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=180).read()
        open(name, 'wb').write(data)
    return name

def files(asset): return json.load(open(get(f'https://api.polyhaven.com/files/{asset}')))

# ---- Skies -------------------------------------------------------------------------------------------------
# sun: compass angle of the sun in the game, atan2(z, x) in degrees. view: latitude, longitude, eye height above the
# valley floor and the bearing that ends up under the sun, for maps whose horizon is a real mountain range.
SKIES = {
    'alpine':  dict(hdri='kloofendal_48d_partly_cloudy_puresky', sun=35, expose=1.5, light=33, tint=(.93, 1.03, 1), view=(46.625, 7.900, 60, 168), haze=26000, rise=(2500, 9000)),
    'town':    dict(hdri='table_mountain_2_puresky', sun=35, expose=1.5, light=30),
    'jungle':  dict(hdri='kloofendal_misty_morning_puresky', sun=35, expose=1.9, tint=(.98, 1, .95), light=52),
    'snow':    dict(hdri='table_mountain_1_puresky', sun=35, expose=1.5, light=22, tint=(.94, 1.02, 1), view=(36.19, 74.55, 900, 200), white=True, haze=42000, rise=(4000, 14000)),
    'circuit': dict(hdri='sunflowers_puresky', sun=35, expose=1.5, light=34, view=(43.95, 11.37, 40, 180), haze=12000, rise=(1200, 6000)),
}
W, H = 4096, 2048

def terrain(lat, lon, zoom=12, tiles=9):
    """Elevation in metres on a square grid around a point, from the open Terrain Tiles set."""
    n = 2 ** zoom; x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    x0, y0 = int(x) - tiles // 2, int(y) - tiles // 2
    def tile(k):
        i, j = k
        a = np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x0 + i}/{y0 + j}.png')).convert('RGB')).astype(np.float32)
        return i, j, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    dem = np.zeros((tiles * 256, tiles * 256), np.float32)
    with ThreadPoolExecutor(12) as pool:
        for i, j, a in pool.map(tile, [(i, j) for i in range(tiles) for j in range(tiles)]): dem[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = a
    metres = 40075016 * math.cos(math.radians(lat)) / n / 256
    # The same square seen from space: Sentinel-2 cloudless 2016 by EOX, CC BY 4.0.
    def photo(k):
        i, j = k
        return i, j, np.asarray(Image.open(get(f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{zoom + 1}/{y0 * 2 + j}/{x0 * 2 + i}.jpg')).convert('RGB'))
    colour = np.zeros((tiles * 512, tiles * 512, 3), np.uint8)
    with ThreadPoolExecutor(8) as pool:
        for i, j, a in pool.map(photo, [(i, j) for i in range(tiles * 2) for j in range(tiles * 2)]): colour[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = a
    return dem, metres, ((x - x0) * 256, (y - y0) * 256), colour

def noise(shape, seed, octaves=6, base=8):
    r = np.random.default_rng(seed); total = np.zeros(shape, np.float32)
    for o in range(octaves):
        s = base * 2 ** o
        total += cv2.resize(r.random((min(s, shape[0]), min(s, shape[1])), np.float32), shape[::-1], interpolation=cv2.INTER_CUBIC) / 2 ** o
    return total / total.max()

def mountains(sky, sun_dir, o):
    """Ray traces the real range around the view point and lays it over the lower sky, with haze."""
    from embreex import rtcore_scene, mesh_construction
    lat, lon, eye, bearing = o['view']
    dem, metres, (cx, cy), colour = terrain(lat, lon)
    dem = cv2.resize(dem, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC); metres /= 1.5; cx *= 1.5; cy *= 1.5
    size = dem.shape[0]; rough = noise(dem.shape, 5, 9, 16)
    gy, gx = np.gradient(cv2.GaussianBlur(dem, (0, 0), 2) / metres); steep = np.hypot(gx, gy)
    dem = dem + ((rough - .5) * 90 + (noise(dem.shape, 11, 8, 96) - .5) * 70) * np.clip(steep, 0, 1.2)
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float32)
    # Turn the range so the chosen bearing sits below the sun. Game axes: x east-ish, z south-ish, y up.
    turn = math.radians(bearing - 90) - math.radians(o['sun'])
    ex, ez = (xs - cx) * metres, (ys - cy) * metres
    px, pz = ex * math.cos(turn) + ez * math.sin(turn), -ex * math.sin(turn) + ez * math.cos(turn)
    away = np.sqrt(px ** 2 + pz ** 2); low, high = o['rise']; s = np.clip((away - low) / (high - low), 0, 1); s = s * s * (3 - 2 * s)
    floor = np.percentile(dem[away < high], 8)
    # The game's own land fills the first kilometres, so the real range rises gently out of a flat valley floor.
    P = np.stack([px, (dem - floor) * s - eye - away ** 2 / 2 / 7.3e6, pz], -1)
    i = np.arange(size * size).reshape(size, size)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    faces = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)]).astype(np.int32)
    verts = P.reshape(-1, 3).astype(np.float32)
    scene = rtcore_scene.EmbreeScene(); mesh_construction.TriangleMesh(scene, verts, faces)
    du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); N = np.cross(dv, du); N /= np.linalg.norm(N, axis=-1, keepdims=True); N = N.reshape(-1, 3)
    top, bottom, ss = int(H * .34), int(H * .56), 2
    w, h = W * ss, (bottom - top) * ss
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    phi = ((u + .5) / w - .5) * 2 * math.pi; th = math.pi / 2 - (top + (v + .5) / ss) / H * math.pi
    D = np.stack([np.cos(th) * np.cos(phi), np.sin(th), np.cos(th) * np.sin(phi)], -1).reshape(-1, 3).astype(np.float32)
    O = np.zeros_like(D); O[:] = [0, 0, 0];     hit = scene.run(O, D, output=True); ok = hit['geomID'] >= 0; k = np.nonzero(ok)[0]
    prim, bu, bv, t = hit['primID'][k], hit['u'][k][:, None], hit['v'][k][:, None], hit['tfar'][k]
    f = faces[prim]; w0 = 1 - bu - bv
    n = N[f[:, 0]] * w0 + N[f[:, 1]] * bu + N[f[:, 2]] * bv; n /= np.linalg.norm(n, axis=1, keepdims=True)
    q = O[k] + D[k] * t[:, None]; far = np.linalg.norm(q, axis=1)
    flat = lambda field: (field.reshape(-1)[f] * np.concatenate([w0, bu, bv], 1)).sum(1)
    fine = flat(noise(dem.shape, 11, 8, 64)); scale = colour.shape[0] / size
    fold = lambda a: np.resize(a * scale, (math.ceil(len(a) / 8192), 8192)).astype(np.float32)
    seen = cv2.remap(colour, fold(flat(xs)), fold(flat(ys)), cv2.INTER_CUBIC).reshape(-1, 3)[:len(k)] / 255.
    S = np.asarray(sun_dir, np.float32); q2 = (q + n * 25).astype(np.float32)
    lit = scene.run(q2, np.broadcast_to(S, q2.shape).astype(np.float32).copy(), query='OCCLUDED') < 0
    sun = np.clip(n @ S, 0, 1) * lit
    r = np.random.default_rng(1); ao = np.zeros(len(k), np.float32)
    for _ in range(10):
        d = r.normal(size=(len(k), 3)).astype(np.float32); d /= np.linalg.norm(d, axis=1, keepdims=True); d = n + d * .98; d /= np.linalg.norm(d, axis=1, keepdims=True)
        ao += (scene.run(q2, d.astype(np.float32), query='OCCLUDED') < 0) / 10
    up = n[:, 1]; smooth = lambda a, b, x: (lambda s: s * s * (3 - 2 * s))(np.clip((x - a) / (b - a), 0, 1))
    col = np.where(seen <= .04045, seen / 12.92, ((seen + .055) / 1.055) ** 2.4) * (.62 + .5 * fine)[:, None]
    if o.get('white'):
        # Winter: snow settles wherever the slope lets it, and the photographed rock shows through on the rest.
        cover = smooth(.60, .80, up + .42 * (fine - .5))
        col = col * .8 + (np.array([.80, .84, .90]) * (.86 + .28 * fine)[:, None] - col * .8) * cover[:, None]
    light = np.array([1., .93, .83]) * 3.0 * sun[:, None] + np.array([.42, .56, .82]) * 1.0 * ao[:, None]
    shade = col * light
    strip = cv2.resize(sky[top:bottom], (w, h), interpolation=cv2.INTER_LINEAR).reshape(-1, 3)
    wide = lambda a, blur: cv2.GaussianBlur(np.tile(a, (1, 3, 1)).astype(np.float32), (0, 0), blur)[:, a.shape[1]:a.shape[1] * 2]
    rim = np.repeat(sky[int(H * .46):int(H * .495)].mean(0)[None], 9, 0); air = wide(rim, 170); mist = air.mean((0, 1)); air = air * .55 + mist * .35
    air = np.tile(cv2.resize(air, (w, 9))[4], (h, 1))
    fade = (1 - np.exp(-far / o['haze']))[:, None] * np.array([.86, .94, 1.0])
    strip[k] = shade * (1 - fade) + air[k] * fade
    # Mist lies in the valley: the picture ends in one even colour, the same as the game's fog.
    low = smooth(.062, -.002, th.reshape(-1) + .02 * (cv2.resize(noise((64, 256), 3, 4, 8), (w, h), interpolation=cv2.INTER_CUBIC).reshape(-1) - .5))[:, None]
    strip = strip + (mist * .92 - strip) * low
    strip = cv2.resize(strip.reshape(h, w, 3), (W, bottom - top), interpolation=cv2.INTER_AREA)
    sky = sky.copy(); sky[top:bottom] = strip
    print('  range covers', round(ok.mean() * 100), '% of the strip')
    return sky

def curve(x): return 1 - np.exp(-x * 1.25)

def skies():
    meta = json.load(open(f'{out}/sky.json')) if os.path.exists(f'{out}/sky.json') else {}
    for name, o in SKIES.items():
        if only and name not in only: continue
        src = cv2.imread(get(files(o['hdri'])['hdri']['4k']['hdr']['url']), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
        src = cv2.resize(src, (W, H), interpolation=cv2.INTER_AREA) * np.array(o.get('tint', (1, 1, 1)), np.float32)
        lum = cv2.GaussianBlur(src @ np.array([.2126, .7152, .0722], np.float32), (0, 0), 6)
        y, x = np.unravel_index(np.argmax(lum[:H // 2]), (H // 2, W))
        # three.js: u = atan2(z, x) / 2pi + 0.5
        target = int((math.radians(o['sun']) / (2 * math.pi) + .5) * W); src = np.roll(src, target - x, 1)
        el = math.pi / 2 - (y + .5) / H * math.pi; az = math.radians(o['sun'])
        sun = [math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)]
        upper = src[:H // 2]; weight = np.sin((np.arange(H // 2) + .5) / H * math.pi)[:, None, None]
        capped = np.minimum(upper, np.percentile(upper, 99.5)); mean = (capped * weight).sum((0, 1)) / weight.sum() / W
        gain = o['expose'] * .42 / float(mean @ np.array([.2126, .7152, .0722])); src *= gain; mean *= gain
        if 'view' in o: src = mountains(src, sun, o)
        else:
            # No range here: the sky sinks into an even mist at the horizon.
            rows = np.arange(H)[:, None, None]; line = src[int(H * .47):int(H * .495)].mean((0, 1)); t = np.clip((rows - H * .470) / (H * .034), 0, 1)
            src = src + (line * min(1, .95 / line.max()) - src) * (t * t * (3 - 2 * t))
        src[int(H * .56):] = src[int(H * .56) - 1:int(H * .56)].mean((0, 1))
        img = curve(src); img = np.where(img <= .0031308, img * 12.92, 1.055 * np.clip(img, 1e-6, None) ** (1 / 2.4) - .055)
        img = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
        os.makedirs(f'{out}/{name}', exist_ok=True)
        fog = np.asarray(img)[int(H * .53):int(H * .55)].astype(np.float32).mean((0, 1))
        disc = sun
        if 'light' in o: e = math.radians(o['light']); sun = [math.cos(e) * math.cos(az), math.sin(e), math.cos(e) * math.sin(az)]
        img.crop((0, 0, W, int(H * .56))).save(f'{out}/{name}/sky.avif', quality=66, speed=4)
        meta[name] = dict(sun=[round(v, 4) for v in sun], disc=[round(v, 4) for v in disc], sky=[round(float(v), 3) for v in mean], fog='#%02x%02x%02x' % tuple(int(v) for v in fog))
        print(name, 'elevation', round(math.degrees(el), 1), meta[name], os.path.getsize(f'{out}/{name}/sky.avif') // 1024, 'KB', flush=True)
    json.dump(meta, open(f'{out}/sky.json', 'w'), indent=1)

# ---- Surfaces ----------------------------------------------------------------------------------------------
def texture(asset, kind, size):
    entry = files(asset); key = next(k for k in entry if k.lower() == kind)
    res = '2k' if '2k' in entry[key] and size > 512 else '1k'
    return Image.open(get(entry[key][res]['jpg']['url'])).convert('RGB').resize((size, size), Image.LANCZOS)

def flatten(img, keep=1.0, mean=None):
    """Evens out large blotches so a tile can repeat, keeps some of its own colour and can centre the brightness."""
    a = np.asarray(img).astype(np.float32) / 255; s = img.size[0] / 5
    wide = np.concatenate([a, a, a], 1); wide = np.concatenate([wide, wide, wide], 0); n = img.size[0]
    low = cv2.GaussianBlur(cv2.resize(wide, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), s / 4); low = cv2.resize(low, (n * 3, n * 3))[n:2 * n, n:2 * n]
    a = a / np.maximum(low, .02) * (low * .25 + a.mean((0, 1)) * .75)
    grey = a.mean(-1, keepdims=True); a = grey + (a - grey) * keep
    if mean: a *= mean / a.mean()
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))

def surfaces():
    os.makedirs(f'{out}/surface', exist_ok=True)
    def save(img, name, q): img.save(f'{out}/surface/{name}.avif', quality=q, speed=4); print(name, img.size, os.path.getsize(f'{out}/surface/{name}.avif') // 1024, 'KB', flush=True)
    for name, asset, q, keep, mean in [
        ('grass', 'leafy_grass', 48, 1, None), ('soil', 'forest_ground_04', 45, 1, None), ('rock', 'rock_face_03', 48, .7, None), ('snow', 'snow_02', 50, .6, .84),
        ('cobble', 'cobblestone_floor_08', 48, .8, .5), ('gravel', 'gravel_floor', 45, 1, None), ('leaves', 'forest_leaves_02', 48, 1, None)]:
        save(flatten(texture(asset, 'diffuse', 1024), keep, mean), name, q)
    for name, asset in [('road', 'asphalt_02'), ('track', 'clean_asphalt'), ('ice', 'snow_02')]:
        # Red and green: surface normal. Blue: roughness. A second file holds only the brightness of the stones.
        normal, rough = np.asarray(texture(asset, 'nor_gl', 1024)).copy(), np.asarray(texture(asset, 'rough', 1024))
        normal[..., 2] = rough[..., 0]; save(Image.fromarray(normal), name + '-detail', 52)
        save(flatten(texture(asset, 'diffuse', 1024), 0, .5).convert('L'), name, 46)
    # Wall tiles are multiplied by the colour of each block, so they are centred on light grey.
    walls = Image.new('RGB', (1536, 1024))
    for i, (asset, keep, mean) in enumerate([('concrete_wall_008', .3, .84), ('brick_wall_003', .5, .72), ('castle_wall_slates', .55, .74), ('weathered_brown_planks', .35, .74), ('plastered_wall_04', .3, .86), ('corrugated_iron_02', .2, .74)]):
        walls.paste(flatten(texture(asset, 'diffuse', 512), keep, mean), (i % 3 * 512, i // 3 * 512))
    save(walls, 'walls', 55)

if job in ('sky', 'all'): skies()
if job in ('surfaces', 'all'): surfaces()
