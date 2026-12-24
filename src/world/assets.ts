import * as T from 'three';
import type { GameMap } from '../game/maps';
import { getRenderQuality } from '../utils/renderQuality';
import { openGround, openVolume, worldLight } from './light';
import baked from './baked.json';

type MapId = GameMap['id'];
type Triple = [number, number, number];
/** Written by tools/bake: where the sun stands in the photographed sky, and what the stored light covers. */
export interface Bake {
  sun: Triple; disc: Triple; sky: Triple; fog: string;
  rect?: [number, number, number, number];
  volume?: { min: Triple; size: Triple; cells: Triple };
}
export const bakes = baked as unknown as Record<MapId, Bake>;

const url = (path: string) => `${import.meta.env.BASE_URL}world/${path}`;
/** Most phones and small laptops get half-size pictures: a quarter of the memory. */
const small = () => { const q = getRenderQuality(); return q.shadowMapSize <= 512 || (!q.strong && window.matchMedia('(pointer: coarse)').matches); };

/** Downloads one file and reports it to the shared loading bar. */
async function download(path: string) {
  const address = url(path);
  T.DefaultLoadingManager.itemStart(address);
  try {
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return await response.blob();
  } finally { T.DefaultLoadingManager.itemEnd(address); }
}
async function picture(path: string, shrink = 1) {
  const image = await createImageBitmap(await download(path), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (shrink === 1) return image;
  const resized = await createImageBitmap(image, { resizeWidth: Math.round(image.width * shrink), resizeHeight: Math.round(image.height * shrink), resizeQuality: 'high', premultiplyAlpha: 'none' });
  image.close();
  return resized;
}
/** A missing picture never stops a race: the surface just falls back to a plain colour. */
async function texture(path: string, { shrink = 1, color = false, repeat = true, plain = [128, 128, 128], format = T.RGBAFormat as T.PixelFormat } = {}) {
  let result: T.Texture;
  try {
    result = new T.Texture(await picture(path, shrink));
    result.flipY = false;
    result.format = format;
    result.generateMipmaps = true;
    result.minFilter = T.LinearMipmapLinearFilter;
  } catch (error) {
    console.warn('Windway world picture missing', path, error);
    result = new T.DataTexture(new Uint8Array([...plain, 255]), 1, 1);
  }
  if (repeat) result.wrapS = result.wrapT = T.RepeatWrapping;
  if (color) result.colorSpace = T.SRGBColorSpace;
  result.needsUpdate = true;
  return result;
}

/**
 * Rebuilds a bright, high-range environment for reflections from the ordinary sky picture. Below the horizon it holds the
 * map's own ground colour, so car floors and doors reflect road and grass, not more sky.
 */
function environment(sky: ImageBitmap, ground: string) {
  const width = 1024, height = 512, canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(sky, 0, 0, width, height * SKY_SPAN);
  const pixels = c.getImageData(0, 0, width, height).data;
  const linear = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return -Math.log(1 - Math.min(l, 0.992)) / 1.25; });
  const earth = new T.Color(ground), data = new Uint16Array(width * height * 4), half = T.DataUtils.toHalfFloat;
  for (let y = 0; y < height; y++) {
    // The picture stops just below the horizon. Row 0 of a data texture is the bottom of the sky.
    const row = height - 1 - y, blend = T.MathUtils.smoothstep(y, height * 0.497, height * 0.515);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, o = (row * width + x) * 4;
      data[o] = half(linear[pixels[i]] * (1 - blend) + earth.r * blend);
      data[o + 1] = half(linear[pixels[i + 1]] * (1 - blend) + earth.g * blend);
      data[o + 2] = half(linear[pixels[i + 2]] * (1 - blend) + earth.b * blend);
      data[o + 3] = 15360;
    }
  }
  const result = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType);
  result.mapping = T.EquirectangularReflectionMapping;
  result.minFilter = result.magFilter = T.LinearFilter;
  result.colorSpace = T.LinearSRGBColorSpace;
  result.needsUpdate = true;
  return result;
}

/** The sky picture reaches from straight up to a little below the horizon: this share of half a turn. */
export const SKY_SPAN = 0.56;
async function skyOf(id: MapId) {
  let image: ImageBitmap;
  try { image = await picture(`${id}/sky.avif`, small() ? 0.5 : 1); } catch (error) {
    console.warn('Windway sky missing', id, error);
    const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 32;
    const c = canvas.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, '#3c78b8'); g.addColorStop(0.9, bakes[id].fog); c.fillStyle = g; c.fillRect(0, 0, 64, 32);
    image = await createImageBitmap(canvas);
  }
  const sky = new T.Texture(image);
  sky.flipY = false;
  sky.colorSpace = T.SRGBColorSpace;
  sky.generateMipmaps = false;
  sky.minFilter = T.LinearFilter;
  sky.wrapS = T.RepeatWrapping;
  sky.needsUpdate = true;
  const ground = { alpine: '#39401f', town: '#3b332b', jungle: '#1c2616', snow: '#aeb9c6', circuit: '#3d3f38' }[id];
  return { sky, env: environment(image, ground) };
}

function levelOf(texture: T.Texture) {
  if (!(texture.image instanceof ImageBitmap)) return 0.2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(texture.image, 0, 0, 16, 16);
  const pixels = c.getImageData(0, 0, 16, 16).data, color = new T.Color();
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) { color.setRGB(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255, T.SRGBColorSpace); sum += (color.r + color.g + color.b) / 3; }
  return sum / 256;
}

async function volumeOf(id: MapId) {
  const about = bakes[id].volume;
  if (!about) return openVolume;
  try {
    const packed = await download(`${id}/light.bin`);
    const data = new Uint8Array(await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const [w, h, d] = about.cells;
    if (data.length !== w * h * d * 2) throw new Error(`light.bin has ${data.length} bytes`);
    const volume = new T.Data3DTexture(data, w, h, d);
    volume.format = T.RGFormat;
    volume.minFilter = volume.magFilter = T.LinearFilter;
    volume.unpackAlignment = 1;
    volume.needsUpdate = true;
    return volume;
  } catch (error) { console.warn('Windway stored light missing', id, error); return openVolume; }
}

const surfaces: Record<MapId, string[]> = {
  alpine: ['road', 'grass', 'soil', 'rock'], town: ['road', 'cobble', 'soil', 'rock'], jungle: ['road', 'leaves', 'soil', 'rock'],
  snow: ['ice', 'snow', 'soil', 'rock'], circuit: ['track', 'grass', 'gravel', 'rock'],
};
const foliage: Record<MapId, string> = { alpine: 'valley', town: 'valley', circuit: 'valley', jungle: 'jungle', snow: 'snow' };

export interface WorldAssets {
  sky: T.Texture; env: T.Texture;
  /** Brightness of the road's stones, then its surface normal with roughness in blue. */
  grain: T.Texture; detail: T.Texture;
  land: T.Texture; soil: T.Texture; rock: T.Texture;
  /** Average brightness of the land picture, 0 to 1 in linear light. */
  landLevel: number;
  walls: ImageBitmap | null; rockTile: ImageBitmap | null; foliage: ImageBitmap | null; crowd: ImageBitmap | null; fronts: ImageBitmap | null;
  tileSize: number;
}

async function load(id: MapId): Promise<WorldAssets> {
  const shrink = small() ? 0.5 : 1, [road, land, soil, rock] = surfaces[id], quiet = (path: string) => picture(path).catch(() => null);
  const [{ sky, env }, grain, detail, landMap, soilMap, rockMap, walls, rockTile, leaves, crowd, fronts, ground, volume] = await Promise.all([
    skyOf(id),
    texture(`surface/${road}.avif`), texture(`surface/${road}-detail.avif`, { plain: [128, 128, 210], shrink }),
    texture(`surface/${land}.avif`, { color: true, shrink }), texture(`surface/${soil}.avif`, { color: true, shrink: 0.5 }), texture(`surface/${rock}.avif`, { color: true, shrink: 0.5 }),
    quiet('surface/walls.avif'), quiet('surface/rock.avif'), quiet(`surface/foliage-${foliage[id]}.avif`), id === 'snow' ? null : quiet('surface/crowd.avif'), quiet('surface/fronts.avif'),
    bakes[id].rect ? texture(`${id}/light.avif`, { repeat: false, shrink, plain: [255, 255, 255], format: T.RGFormat }) : Promise.resolve(openGround),
    volumeOf(id),
  ]);
  worldLight.volume.value = volume; worldLight.ground.value = ground;
  const { rect, volume: about } = bakes[id];
  if (rect && (ground.image as { width: number }).width > 1) worldLight.groundRect.value.set(rect[0], rect[1], 1 / rect[2], 1 / rect[3]);
  if (about) { worldLight.volumeMin.value.fromArray(about.min); worldLight.volumeSize.value.fromArray(about.size); }
  return { sky, env, grain, detail, landLevel: levelOf(landMap), land: landMap, soil: soilMap, rock: rockMap, walls, rockTile, foliage: leaves, crowd, fronts, tileSize: small() ? 256 : 512 };
}

/** How crisp the ground stays at a shallow angle. This costs more drawing time than anything else on a laptop, so only High goes all the way. */
export function sharpen(assets: WorldAssets, rich: boolean) {
  const set = (list: T.Texture[], anisotropy: number) => { for (const t of list) if (t.anisotropy !== anisotropy) { t.anisotropy = anisotropy; t.needsUpdate = true; } };
  set([assets.grain, assets.detail], rich ? 8 : 4);
  set([assets.land, assets.soil, assets.rock], rich ? 8 : 2);
}

let current: { id: MapId; promise: Promise<void>; assets?: WorldAssets } | null = null;
/** Starts the download early, for example while the driver is still choosing. Only one map is held at a time. */
export function loadWorld(id: MapId) {
  if (current?.id === id) return current;
  const previous = current;
  const entry: NonNullable<typeof current> = { id, promise: Promise.resolve() };
  entry.promise = load(id).then((assets) => { entry.assets = assets; if (previous) void previous.promise.then(() => release(previous.assets)); });
  return (current = entry);
}
function release(assets?: WorldAssets) {
  if (!assets) return;
  for (const t of [assets.sky, assets.env, assets.grain, assets.detail, assets.land, assets.soil, assets.rock]) { t.dispose(); if (t.image instanceof ImageBitmap) t.image.close(); }
  for (const image of [assets.walls, assets.rockTile, assets.foliage, assets.crowd, assets.fronts]) image?.close();
}
/** Suspends the scene until the map's pictures are ready. */
export function useWorld(id: MapId): WorldAssets {
  const entry = loadWorld(id);
  if (!entry.assets) throw entry.promise;
  return entry.assets;
}
