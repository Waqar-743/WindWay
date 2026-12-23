import * as T from 'three';
import {
  nearestTrackPoint,
  roadHalfWidthAt,
  TRACK_LENGTH,
  TRACK_SEGMENTS,
  trackFrame,
  ribbonGeometry,
  ROAD_WIDTH,
  seededRandom,
} from '../game/track';
import { grain, paint } from './paint';
import { receiveGroundLight, type Shader } from './light';
import type { WorldAssets } from './assets';
import { Kit } from './kit';

/** Paint and wear only: lane lines, tyre-darkened paths and packed snow. The stones come from a photograph. */
export function pavement(town: boolean, snow=false, wet=false, circuit=false) {
  const r = seededRandom(56);
  const tex = paint(1024, 1024, (c) => {
    c.fillStyle = snow?'#e4ebf3':wet?'#41484a':circuit?'#55585d':town ? '#615e5a' : '#5d5f63';
    c.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x++) {
      const v = Math.abs(x - 512);
      c.fillStyle =
        'rgba(19,22,28,' +
        (r() * 0.02 + 0.17 * Math.exp(-(((v - 92) / 48) ** 2)) + 0.12 * Math.exp(-(((v - 272) / 57) ** 2))) +
        ')';
      c.fillRect(x, 0, 1, 1024);
    }
    if(snow){
    for(const x of [128,299,725,896]) for(let i=-27;i<=27;i++){
      c.fillStyle=Math.abs(i)>23?'#ffffffb0':'rgba(93,130,172,'+(.16+r()*.12)+')';
      c.fillRect(x+i,0,1,1024);
      if(i%6===0)for(let y=0;y<1024;y+=16)c.fillRect(x+i,y+Math.abs(i)*.28,6,5)
    }
    return;
    }
    for (let i = 0; i < (circuit ? 0 : 3); i++) {
      // Old repairs: soft-edged patches of newer asphalt with a sealed rim.
      const x = 60 + i * 300 + r() * 90, y = r() * 760, w = 60 + r() * 150, h = 90 + r() * 130;
      c.fillStyle = '#1b1d211c';
      c.fillRect(x, y, w, h);
      c.strokeStyle = '#0c0e112a';
      c.lineWidth = 4;
      c.strokeRect(x, y, w, h);
    }
    c.fillStyle = town ? '#d9d2c0' : '#e9e6dc';
    for (const x of [26, 983]) c.fillRect(x, 0, 15, 1024);
    if (!circuit) for (const y of [0, 512]) c.fillRect(505, y, 14, 235);
    // Worn paint: small chips let the road show through.
    for (let i = 0; i < 5200; i++) {
      const x = [26, 983, 505][i % 3] + r() * 15;
      c.fillStyle = 'rgba(80,82,86,' + r() * 0.55 + ')';
      c.fillRect(x, r() * 1024, 1 + r() * 3, 1 + r() * 9);
    }
  });
  const road = ribbonGeometry(ROAD_WIDTH);
  const uv = [];
  for (let i = 0; i <= TRACK_SEGMENTS; i++) {
    const y = (i / TRACK_SEGMENTS) * Math.round(TRACK_LENGTH / 14);
    uv.push(0, y, 1, y);
  }
  road.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return { road, tex };
}
export function height(x: number, z: number, town: boolean, n = nearestTrackPoint(x, z)) {
  const d = n.distance - roadHalfWidthAt(n.progress);
  if (town) return n.point.y - 0.14;
  const rolling = (Math.sin(x * 0.071) + Math.cos(z * 0.09) + 0.45 * Math.cos(x * 0.18 + z * 0.12)) * 2.6;
  const blend = T.MathUtils.smoothstep(d, 5, 39);
  const hill = T.MathUtils.lerp(n.point.y - 0.14, 5 + rolling, blend);
  return T.MathUtils.lerp(-4, hill, T.MathUtils.smoothstep(Math.abs(z), 18, 34));
}
export function grid(cols: number, rows: number, sample: (i: number, j: number) => number[]) {
  const p = [],
    uv = [],
    indices = [],
    colors = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const [x, y, z, u, v, a = 1, b = 1, c = 1] = sample(i, j);
      p.push(x, y, z);
      uv.push(u, v);
      colors.push(a, b, c);
      const k = j * (cols + 1) + i;
      if (i < cols && j < rows) indices.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
/**
 * Photographed land. Vertex colours carry data, not colour: red is brightness, green the share of bare soil, blue dampness.
 * A second, much larger reading of the same picture hides the repeat.
 */
export function landMaterial(assets: WorldAssets, { metres = 4, tint = '#ffffff', mown = false, rocky = true, cold = false } = {}) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const color = new T.Color(tint), level = Math.max(assets.landLevel, 0.02);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { land: { value: assets.land }, soil: { value: assets.soil }, stone: { value: assets.rock }, tint: { value: color } });
    s.fragmentShader =
      'uniform sampler2D land, soil, stone; uniform vec3 tint;\n' +
      s.fragmentShader.replace('#include <color_fragment>', '').replace(
        '#include <map_fragment>',
        `
      vec2 spot = groundPoint.xz / ${metres.toFixed(2)};
      vec3 broad = texture2D(land, spot * .113 + .37).rgb, near = texture2D(land, spot).rgb;
      // Far away the small pattern would shimmer and repeat, so the large one takes over.
      vec3 field = mix(near, broad, .25 + .45 * clamp(length(vViewPosition) / 70., 0., 1.)) * tint;
      field *= .55 + .55 * dot(broad, vec3(.333)) / ${level.toFixed(4)};
      ${mown ? 'field *= .9 + .2 * smoothstep(-.12, .12, sin((groundPoint.x * .8 + groundPoint.z * .6) * .52));' : ''}
      vec2 across = dFdx(spot), along = dFdy(spot);
      if (vColor.g > .01) {
        float patchy = smoothstep(.35, .65, vColor.g + (dot(near, vec3(.333)) - .3) * .8 + (dot(broad, vec3(.333)) - .3) * .7);
        field = mix(field, textureGrad(soil, spot * .8, across * .8, along * .8).rgb, patchy);
      }
      ${rocky ? `float incline = 1. - abs((vec4(normalize(vNormal), 0.) * viewMatrix).y);
      if (incline > .1) field = mix(field, textureGrad(stone, spot * .6, across * .6, along * .6).rgb${cold ? ' * vec3(.5, .6, .78)' : ''}, smoothstep(.16, .42, incline + .12 * (near.g - .3)));` : ''}
      diffuseColor.rgb = field * vColor.r * (1. - .45 * vColor.b);
    `,
      );
    receiveGroundLight(s, false);
  };
  mat.customProgramCacheKey = () => ['land', metres, mown, rocky, cold, level].join();
  return mat;
}
/** Photographed stones over a painted map, laid out in world space so nothing stretches in corners. */
export function grit(assets: WorldAssets, metres: number, strength: number) {
  return (s: Shader) => {
    s.uniforms.grain = { value: assets.grain };
    s.fragmentShader = 'uniform sampler2D grain;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float stones = texture2D(grain, groundPoint.xz / ${metres.toFixed(2)}).r, worn = texture2D(grain, groundPoint.xz / ${(metres * 7.3).toFixed(2)}).r;
      diffuseColor.rgb *= mix(1., 2. * stones, ${strength.toFixed(2)}) * (.72 + .56 * worn);`);
    receiveGroundLight(s);
  };
}
export function waterMaterial(k: Kit, color: string) {
  const mat = new T.MeshStandardMaterial({ color, roughness: 0.07, metalness: 0, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.ripple = { value: k.assets.detail }; s.uniforms.time = k.breeze;
    s.fragmentShader = 'uniform sampler2D ripple; uniform float time;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 wave = texture2D(ripple, groundPoint.xz * .021 + time * vec2(.012, .004)).rg + texture2D(ripple, groundPoint.zx * .047 - time * vec2(.006, .017)).rg - 1.;
      normal = normalize(normal + (viewMatrix * vec4(wave.x * .5, 0., wave.y * .5, 0.)).xyz);`);
    receiveGroundLight(s);
  };
  mat.customProgramCacheKey = () => 'water';
  return mat;
}
export function terrain(k: Kit, town: boolean, jungle=false) {
  const mat = landMaterial(k.assets, town ? { metres: 2.6, tint: '#b3a595', rocky: false } : jungle ? { metres: 5, tint: '#8f9d72' } : { metres: 4, tint: '#a9bd90' });
  const size = town ? 48 : jungle?100:142;
  const ground = grid(size, size, (i, j) => {
    const x = (i / size - 0.5) * (jungle?540:970),
      z = (j / size - 0.5) * (jungle?540:970) + (town ? 230 : 0),
      n = nearestTrackPoint(x, z);
    const y = height(x, z, town, n);
    const f = T.MathUtils.smoothstep(n.distance, 9, 26);
    return [
      x,
      y,
      z,
      x / 5,
      z / 5,
      ...(town ? [0.9, 0, 0] : [0.94 + y * 0.004, 0.3 * (1 - f) + (Math.abs(z) < 34 ? 0.45 : 0), Math.abs(z) < 30 ? 0.6 : 0]),
    ];
  });
  const add = (g: T.BufferGeometry, material: T.Material) => {
    const m = new T.Mesh(g, material);
    m.receiveShadow = true;
    m.userData.ground = true;
    k.add(m);
  };
  add(ground, mat);
  const kerb = paint(512, 512, (c) => {
    c.fillStyle = town ? '#a59c8e' : '#e4dfd2';
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = town ? '#8d857a' : jungle?'#c98a26':'#b8382a';
    c.fillRect(0, 0, 512, 256);
    for (let j = 0; j < 512; j += 64) {
      c.fillStyle = '#24212c55';
      c.fillRect(0, j, 512, 3);
    }
    grain(c, 42);
  });
  const trim = new T.MeshLambertMaterial({ map: kerb, side: T.DoubleSide });
  trim.onBeforeCompile = grit(k.assets, 1.6, 0.7);
  trim.customProgramCacheKey = () => 'kerb';
  for (const side of [-1, 1]) {
    const cross = [
      [0, 0],
      [0.065, 0.083],
      [0.42, 0.083],
      [0.51, 0],
      [0.56, -0.14],
    ];
    const frames = Array.from({ length: TRACK_SEGMENTS + 1 }, (_, i) => trackFrame(i / TRACK_SEGMENTS));
    add(
      grid(4, TRACK_SEGMENTS, (j, i) => {
        const t = i / TRACK_SEGMENTS,
          { point, right } = frames[i];
        const p = point.clone().addScaledVector(right, side * (roadHalfWidthAt(t) + cross[j][0]));
        return [p.x, p.y + cross[j][1], p.z, j / 4, t * Math.round(TRACK_LENGTH / 4)];
      }),
      trim,
    );
    add(
      grid(3, TRACK_SEGMENTS, (j, i) => {
        const t = i / TRACK_SEGMENTS,
          { point, right } = frames[i],
          d = [0.46, 1, 3, 7][j];
        const p = point.clone().addScaledVector(right, side * (roadHalfWidthAt(t) + d));
        const y = j === 3 ? height(p.x, p.z, town) - 0.25 : point.y - (town ? 0.045 : 0.055 + j * 0.021);
        return [p.x, y, p.z, p.x / 5, p.z / 5, ...(town ? [1, 0, 0] : [0.96, [1, 0.8, 0.42, 0.1][j], 0])];
      }),
      mat,
    );
  }
  if (town) return;
  add(
    grid(1, 1, (i, j) => [(i - 0.5) * 960, -0.65, (j - 0.5) * 52, i * 78, j * 5]),
    waterMaterial(k, jungle ? '#24443a' : '#27454a'),
  );
}
