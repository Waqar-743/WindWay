import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { activeTier } from '../game/renderTier';
import { nearestTrackPoint } from '../game/track';
import { tileArray, TREE_ROWS, treeTiles } from './paint';
import { receiveLeafLight, receiveWorldLight } from './light';
import { SKY_SPAN, type WorldAssets } from './assets';
import { vehicleMaterial, vehicleShape, type Vehicle } from './parked';

type Shape = 'box' | 'round' | 'rock' | 'card' | 'light' | 'trunk' | 'tree' | Vehicle;
type Item = { matrix: T.Matrix4; color: string; tile: number; distance?: number };
export const white = '#ffffff';
/** Width divided by height of each photographed plant. */
const shapes: Record<string, Record<number, number>> = {
  valley: { 16: 0.56, 33: 0.84, 17: 1.17, 34: 0.68 },
  jungle: { 16: 0.76, 33: 0.76, 17: 0.98, 34: 1.27 },
  snow: { 16: 0.6, 33: 1.0, 17: 0.6, 34: 1.0 },
};
const crowds = [19, 36, 37, 38];
/** Plain blocks in these colours are window glass and car glass. */
const glazing = new Set(['#355672', '#425a6b', '#364447']);

/** Metres covered by one photographed tile. Other tiles are pictures that fill their block once. */
const scales = 'float metres = tile < .5 ? 4. : tile < 1.5 ? 2.2 : tile < 2.5 ? 3. : abs(tile - 32.) < .5 ? 3.5 : abs(tile - 25.) < .5 ? 2.4 : abs(tile - 27.) < .5 ? 4. : tile > 43.5 ? 2.4 : 0.;';
/** These tiles hold window panes that mirror the sky. */
const panes = '(tile > 2.5 && tile < 4.5 || abs(tile - 28.) < .5 || tile > 39.5 && tile < 42.5) ? 1. : abs(tile - 39.) < .5 ? 2. : 0.';
const blockVertex = `
#include <begin_vertex>
float tile = tiled.x;
vTile = tiled.y; vTileUv = uv; vTone = 1.; vPane = ${panes};
${scales}
#ifdef USE_INSTANCING
if (metres > 0.) {
  // Lay the photograph over the block in real-world size, starting somewhere different on each block.
  vec3 span = position * vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
  vec3 face = abs(normal);
  vec2 flat_ = face.x > .6 ? span.zy : face.y > .6 ? span.xz : span.xy;
  if (abs(tile - 25.) < .5 && length(instanceMatrix[1]) > 1.5 * max(length(instanceMatrix[0]), length(instanceMatrix[2]))) flat_ = flat_.yx;
  // Roof tiles overlap down the slope, whichever way the roof leans.
  if (tile > 43.5 && face.y > .6) flat_ = abs(instanceMatrix[0].y) > .01 ? vec2(span.z, span.x * sign(instanceMatrix[0].y)) : vec2(span.x, span.z * sign(instanceMatrix[2].y + .001));
  float seed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);
  vTileUv = flat_ / metres + vec2(seed, seed * 7.);
  vTone = .93 + .14 * seed;
}
#endif
`;
const cardVertex = `
#include <begin_vertex>
float tile = tiled.x;
vTile = tiled.y; vTileUv = uv; vTone = 1.;
#ifdef USE_INSTANCING
{
  float phase = wind * 3. + instanceMatrix[3].x + instanceMatrix[3].z, person = abs(tile - 19.) < .5 ? 1. : 0.;
  float seed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5);
  transformed.x += uv.y * mix(.018, .012, person) * sin(phase);
  transformed.y += person * uv.y * .03 * abs(sin(phase * 1.9));
  if (seed > .5) vTileUv.x = 1. - uv.x;
  // Cards are darker inside and near the ground, which gives a flat picture some volume.
  vTone = (.86 + .28 * fract(seed * 13.)) * mix(mix(.62, 1.08, uv.y), 1., person);
}
#endif
`;
/** A whole photographed tree on one card that always turns towards the camera, shaded as if it were round. */
const treeVertex = `
#include <begin_vertex>
// The card is trimmed to the outline of its picture, so little time goes into empty corners.
int slot = ${treeTiles.map((tile, i) => i === treeTiles.length - 1 ? i : `tiled.x < ${tile}.5 ? ${i} : `).join('')};
vec2 edges = hull[slot * ${TREE_ROWS} + int(uv.y * ${TREE_ROWS - 1}. + .5)];
float across = mix(edges.x, edges.y, uv.x);
vTile = tiled.y; vTileUv = vec2(across, uv.y); vTone = 1.;
#ifdef USE_INSTANCING
{
  vec3 root = instanceMatrix[3].xyz;
  float seed = fract(sin(dot(root.xz, vec2(12.99, 78.23))) * 43758.5), phase = wind * 1.7 + root.x + root.z;
  vec2 facing = normalize(cameraPosition.xz - root.xz + 1e-4), side = vec2(facing.y, -facing.x);
  float sway = uv.y * uv.y * .012 * (sin(phase) + .4 * sin(phase * 2.7));
  // Every second tree is mirrored.
  float x = seed > .5 ? .5 - across : across - .5;
  transformed = vec3(side.x * (x + sway), position.y, side.y * (x + sway));
  vTone = (.84 + .3 * fract(seed * 13.)) * mix(.7, 1.06, uv.y);
  treeNormal = normalize(vec3(side.x * x * 1.9 + facing.x * .55, .35 + .75 * uv.y, side.y * x * 1.9 + facing.y * .55));
}
#endif
`;
const leafFragment = `
vec2 texels = fwidth(vTileUv) * 512.;
float rim = .75 * max(texels.x, texels.y) / 512. + .001;
vec4 texel = texture(tiles, vec3(clamp(vTileUv, rim, 1. - rim), floor(vTile + .5)));
// Distant mip levels lose their thin leaves; push the coverage back up so far trees stay full.
float cover = texel.a * (1. + .22 * max(0., log2(max(texels.x, texels.y))));
cover = (cover - .42) / max(fwidth(cover), .06) + .5;
if (cover < .1) discard;
diffuseColor.rgb *= texel.rgb / max(texel.a, .04) * vTone;
diffuseColor.a = clamp(cover, 0., 1.);
`;

/** Glass shows the photographed sky, stronger at a shallow angle, each pane tilted a hair differently. */
const glassFragment = `
float pane = vPane > 1.5 ? 1. : vPane * (1. - smoothstep(.05, .22, dot(texel.rgb, vec3(.333))));
if (pane > .01) {
  vec3 eye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), face = normalize((vec4(normal, 0.) * viewMatrix).xyz);
  vec2 sheet = floor(lightPoint.xz * .8 + lightPoint.y * .6);
  face = normalize(face + .035 * (fract(sin(vec3(dot(sheet, vec2(12.9, 78.2)), dot(sheet, vec2(39.3, 11.1)), dot(sheet, vec2(73.1, 52.2)))) * 43758.5) - .5));
  vec3 mirror = reflect(-eye, face);
  vec3 seen = texture2D(skyView, vec2(atan(mirror.z, mirror.x) * .159155 + .5, min(acos(clamp(mirror.y, -1., 1.)) * .31831 / ${SKY_SPAN}, .995))).rgb;
  seen = -log(1. - min(seen, .96)) * .8 * mix(.3, 1., smoothstep(-.06, .08, mirror.y));
  outgoingLight += seen * pane * (.1 + .9 * pow(1. - max(dot(eye, face), 0.), 5.)) * (.35 + .65 * baked.g);
}
#include <opaque_fragment>
`;

function fromRoad(item: Item) {
  const { elements } = item.matrix;
  return item.distance ??= nearestTrackPoint(elements[12], elements[14]).distance;
}

export class Kit extends T.Group {
  constructor(readonly assets: WorldAssets, readonly biome: "snow"|"jungle"|"valley"="valley") {
    super();
  }
  private bins = new Map<string, { shape: Shape; items: Item[] }>();
  private anchor = new T.Vector3();
  private yaw = 0;
  private dummy = new T.Object3D();
  readonly breeze = { value: 0 };
  private textures = new Set<T.Texture>();
  at(point: T.Vector3, yaw = 0) {
    this.anchor.copy(point);
    this.yaw = yaw;
    return this;
  }
  point(x: number, y: number, z: number) {
    const a = Math.cos(this.yaw),
      b = Math.sin(this.yaw);
    return new T.Vector3(x * a + z * b, y, z * a - x * b).add(this.anchor);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    tile = 0,
    turn = 0,
    pitch = 0,
    roll = 0,
    shape: Shape = 'box',
  ) {
    if (tile === 0 && glazing.has(color)) { tile = 39; color = '#1a2127'; }
    const m = this.dummy;
    m.position.copy(this.point(x, y, z));
    m.rotation.set(pitch, this.yaw + turn, roll, 'YXZ');
    m.scale.set(w, h, d);
    m.updateMatrix();
    const cell=this.biome==="snow"?205:135;
    const key = shape + ':' + Math.floor(m.position.x / cell) + ':' + Math.floor(m.position.z / cell);
    let bin = this.bins.get(key);
    if (!bin) {
      bin = { shape, items: [] };
      this.bins.set(key, bin);
    }
    bin.items.push({ matrix: m.matrix.clone(), color, tile });
  }
  card(x: number, y: number, z: number, w: number, h: number, tile: number, turn = 0, color = white) {
    if (tile === 19) tile = crowds[this.pick(x, z, 4)];
    this.box(x, y, z, w, h, 1, color, tile, turn, 0, 0, tile === 23 ? 'light' : 'card');
  }
  /** A repeatable choice for one spot, so looks vary without disturbing the scenery's random sequence. */
  private pick(x: number, z: number, n: number) {
    const p = this.point(x, 0, z);
    return Math.abs(Math.floor(p.x * 7.3 + p.z * 13.7)) % n;
  }
  /** One card per tree. The size is the full height in metres, roots at y. */
  tree(x: number, y: number, z: number, h: number, pine: boolean, color = white) {
    const tile = [pine ? 16 : 17, pine ? 33 : 34][this.pick(x, z, 5) < 3 ? 0 : 1];
    const w = h * shapes[this.biome][tile], keep = this.yaw;
    const p = this.point(x, y, z), from = this.anchor.clone();
    this.at(p).box(0, 0, 0, w, h, w, color, tile, 0, 0, 0, 'tree');
    this.at(from, keep);
  }
  /** A parked vehicle with its wheels at y, nose along the local +Z axis. */
  park(x: number, y: number, z: number, turn: number, paint: string, kind: Vehicle = 'saloon') {
    this.box(x, y, z, 1, 1, 1, paint, 0, turn, 0, 0, kind);
  }
  beam(a: T.Vector3, b: T.Vector3, w: number, color: string) {
    const v = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5);
    this.at(p, Math.atan2(v.x, v.z)).box(0, 0, 0, w, w, v.length(), color, 0, 0, -Math.asin(v.y / v.length()));
  }
  finish() {
    // Only the pictures this map uses go to the graphics card.
    const used = [...new Set([32, ...[...this.bins.values()].flatMap(({ items }) => items.map((item) => item.tile))])].sort((a, b) => a - b);
    const layerOf = new Map(used.map((tile, i) => [tile, i]));
    const { tiles, hull } = tileArray(this.biome, this.assets, used);
    this.textures.add(tiles);
    const rock = new T.IcosahedronGeometry(0.5, 1);
    const pos = rock.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j),
        s = 1 + 0.21 * Math.sin(x * 8 + z * 9 + y * 3);
      pos.setXYZ(j, x * s, Math.min(0.34, y * s), z * s);
    }
    const geos = {
      box: new T.BoxGeometry(),
      round: new RoundedBoxGeometry(1, 1, 1, 1, 0.21),
      rock,
      trunk: new T.CylinderGeometry(0.22, 0.55, 1, 6),
      card: new T.PlaneGeometry(),
      light: new T.PlaneGeometry(),
      tree: new T.PlaneGeometry(1, 1, 2, TREE_ROWS - 1).translate(0, 0.5, 0),
    };
    const mats = new Map<string, T.Material>();
    for (const { shape, items } of this.bins.values()) {
      const parked = shape === 'saloon' || shape === 'van';
      const tree = shape === 'tree',
        leaf = shape === 'card' || tree,
        lamp = shape === 'light';
      let mat = mats.get(parked ? 'parked' : shape);
      if (!mat && parked) mats.set('parked', (mat = vehicleMaterial()));
      if (!mat) {
        mat = lamp
          ? new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })
          : new T.MeshLambertMaterial({ side: leaf ? T.DoubleSide : T.FrontSide, alphaTest: leaf ? 0.5 : 0, alphaToCoverage: leaf });
        mat.customProgramCacheKey = () => 'kit-' + shape;
        mat.onBeforeCompile = (s) => {
          s.uniforms.wind = this.breeze;
          s.uniforms.tiles = { value: tiles };
          if (tree) s.uniforms.hull = { value: hull };
          s.uniforms.skyView = { value: this.assets.sky };
          s.vertexShader =
            'attribute vec2 tiled; uniform float wind; varying vec2 vTileUv; varying float vTile, vTone, vPane;\n' +
            s.vertexShader.replace('#include <begin_vertex>', tree ? treeVertex : leaf || lamp ? cardVertex : blockVertex);
          s.fragmentShader =
            'uniform mediump sampler2DArray tiles; uniform sampler2D skyView; varying vec2 vTileUv; varying float vTile, vTone, vPane;\n' +
            s.fragmentShader.replace('#include <map_fragment>', leaf ? leafFragment : 'vec4 texel = texture(tiles, vec3(vTileUv, floor(vTile + .5)));\ndiffuseColor *= vec4(texel.rgb / max(texel.a, .04) * vTone, texel.a);');
          if (!leaf && !lamp) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', glassFragment);
          if (leaf) {
            s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '');
            // Leaves scatter light, so a card is shaded like open ground instead of like a flat board.
            if (tree) s.vertexShader = `vec3 treeNormal; uniform vec2 hull[${hull.length}];\n` + s.vertexShader;
            receiveLeafLight(s, tree ? 'treeNormal' : 'normalize(vec3(.25, 1., .2))');
          } else if (!lamp) receiveWorldLight(s);
        };
        mats.set(shape, mat);
      }
      // Trees nearest the road first: they cover most of the ones behind, which are then skipped.
      if (tree) items.sort((a, b) => fromRoad(a) - fromRoad(b));
      const g = parked ? vehicleShape[shape]() : geos[shape].clone();
      const mesh = new T.InstancedMesh(g, mat, items.length);
      const layer = new Float32Array(items.length * 2),
        col = new T.Color(), grey = new T.Color();
      items.forEach(({ matrix, color, tile }, i) => {
        mesh.setMatrixAt(i, matrix);
        col.set(color);
        // The photographed planks are warm already; a warm paint on top would turn them red.
        if (tile === 25) col.lerp(grey.setScalar((col.r + col.g + col.b) / 3), 0.4);
        mesh.setColorAt(i, col);
        const id = shape === 'rock' ? 32 : tile;
        layer[i * 2] = id;
        layer[i * 2 + 1] = layerOf.get(id)!;
      });
      g.setAttribute('tiled', new T.InstancedBufferAttribute(layer, 2));
      mesh.userData.shape = parked ? 'parked' : shape;
      mesh.renderOrder = leaf ? 1 : 0; // Solids first, so foliage hidden behind them is never shaded.
      mesh.computeBoundingSphere();
      mesh.userData.cell = mesh.boundingSphere;
      this.add(mesh);
    }
    // Land goes after everything solid: cars, road and houses hide much of it, and hidden land then costs nothing.
    for (const child of this.children) if (child.userData.ground) child.renderOrder = 0.5;
    this.bins.clear();
    return this;
  }
  tick(camera: T.Camera, time: number, distance: number) {
    this.breeze.value = time;
    distance *= activeTier.distanceScale;
    for (let i = 0; i < this.children.length; i++) {
      const m = this.children[i],
        s = m.userData.cell as T.Sphere | undefined;
      if (!s) continue;
      const shape = m.userData.shape;
      const fine = shape === 'card' || shape === 'light' || shape === 'parked';
      const far = fine && activeTier.detail ? Math.min(distance, 160 * activeTier.distanceScale) : distance;
      m.visible = s.center.distanceToSquared(camera.position) < (s.radius + far) ** 2;
      if (m.visible && shape === 'tree') {
        const trees = m as T.InstancedMesh;
        trees.count = Math.ceil(trees.instanceMatrix.count * activeTier.distanceScale);
      }
    }
  }
  dispose() {
    const mats = new Set<T.Material>();
    this.traverse((m) => {
      if (m instanceof T.Mesh || m instanceof T.Points) {
        m.geometry.dispose();
        mats.add(m.material);
        if (m instanceof T.InstancedMesh) m.dispose();
      }
    });
    for (const mat of mats) {
      if (
        mat instanceof T.PointsMaterial || mat instanceof T.MeshStandardMaterial ||
        mat instanceof T.MeshBasicMaterial ||
        mat instanceof T.MeshLambertMaterial
      ) {
        if (mat.map) this.textures.add(mat.map);
      }
      mat.dispose();
    }
    for (const t of this.textures) t.dispose();
  }
}
