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
import { grain, masonry, paint } from './paint';
import { Kit } from './kit';

export function pavement(town: boolean, snow=false, wet=false, circuit=false) {
  const r = seededRandom(56);
  const tex = paint(1024, 1024, (c) => {
    c.fillStyle = snow?'#dae5f0':wet?'#384344':circuit?'#4a4e55':town ? '#625e58' : '#565a60';
    c.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x++) {
      const v = Math.abs(x - 512);
      c.fillStyle =
        'rgba(19,24,32,' +
        (r() * 0.055 + 0.15 * Math.exp(-(((v - 92) / 48) ** 2)) + 0.09 * Math.exp(-(((v - 272) / 57) ** 2))) +
        ')';
      c.fillRect(x, 0, 1, 1024);
    }
    if(snow){
    for(const x of [128,299,725,896]) for(let i=-27;i<=27;i++){
      c.fillStyle=Math.abs(i)>23?'#ffffffb0':'rgba(93,130,172,'+(.16+r()*.2)+')';
      c.fillRect(x+i,0,1,1024);
      if(i%6===0)for(let y=0;y<1024;y+=16)c.fillRect(x+i,y+Math.abs(i)*.28,6,5)
    }
    grain(c,36);return;
    }
    for (let i = 0; i < (circuit ? 0 : 14); i++) {
      let x = r() * 1024,
        y = r() * 1024;
      if (i % 4 === 0) {
        c.fillStyle = '#15182324';
        c.fillRect(x, y, r() * 160, r() * 110);
      }
      c.strokeStyle = '#19171b9c';
      c.lineWidth = 1 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 19; j++) c.lineTo((x += r() * 12 - 5), (y += r() * 10));
      c.stroke();
    }
    c.fillStyle = '#fff6dd';
    for (const x of [26, 983]) c.fillRect(x, 0, 15, 1024);
    if (!circuit) for (const y of [0, 512]) c.fillRect(505, y, 14, 235);
    grain(c, 65);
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
export function terrain(k: Kit, town: boolean, jungle=false) {
  const map = paint(512, 512, (c) => {
    if (town) masonry(c, 512, 32, 16);
    else {
      c.fillStyle = '#eeeeee';
      c.fillRect(0, 0, 512, 512);
      const r = seededRandom(4);
      for (let j = 0; j < 15000; j++) {
        c.fillStyle = '#61743659';
        c.fillRect(r() * 512, r() * 512, 1 + r() * 3, 2 + r() * 8);
      }
    }
    grain(c, 51);
  });
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide });
  const rock = paint(256, 256, (c) => {
    masonry(c, 256, 64, 32);
    grain(c, 63);
  });
  const soil = paint(256, 256, (c) => {
    c.fillStyle = '#b29d79';
    c.fillRect(0, 0, 256, 256);
    grain(c, 103);
  });
  const shade = new T.CanvasTexture(k.shade.canvas);
  mat.onBeforeCompile = (s) => {
    s.uniforms.shade = { value: shade };
    s.uniforms.grit = { value: soil };
    s.uniforms.stone = { value: rock };
    s.fragmentShader =
      'uniform sampler2D grit,stone,shade;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
 #include <map_fragment>
 float incline=1.-abs((vec4(normalize(vNormal),0.)*viewMatrix).y);
 diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(grit,vMapUv*2.).rgb,vColor.b*.5);
 diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(stone,vMapUv).rgb,smoothstep(.35,.8,incline)*.25);
 diffuseColor.rgb*=texture2D(shade,.5+vMapUv*(5./1024.)).rgb;
 `,
      );
  };
  mat.addEventListener('dispose', () => {
    rock.dispose();
    soil.dispose();
    shade.dispose();
  });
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
      ...(town ? [0.49, 0.41, 0.35] : jungle?[0.052,0.21+y*.005,.079]:[0.29 + y * 0.009, 0.47 + y * 0.013, 0.09 + 0.17 * (1 - f)]),
    ];
  });
  const add = (g: T.BufferGeometry, material: T.Material) => {
    const m = new T.Mesh(g, material);
    m.receiveShadow = true;
    k.add(m);
  };
  add(ground, mat);
  const kerb = paint(512, 512, (c) => {
    c.fillStyle = town ? '#af9e86' : '#f7efdc';
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = town ? '#968572' : jungle?'#e1961d':'#d14230';
    c.fillRect(0, 0, 512, 256);
    for (let j = 0; j < 512; j += 64) {
      c.fillStyle = '#24212c55';
      c.fillRect(0, j, 512, 3);
    }
    grain(c, 42);
  });
  const trim = new T.MeshLambertMaterial({ map: kerb, side: T.DoubleSide });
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
        return [p.x, y, p.z, p.x / 5, p.z / 5, ...(town ? [0.63, 0.55, 0.47] : jungle?[.08,.26,.17]:[0.38, 0.49, 0.65 / (1 + j)])];
      }),
      mat,
    );
  }
  if (town) return;
  const water = paint(256, 256, (c) => {
    c.fillStyle = jungle?'#289283':'#54aeb3';
    c.fillRect(0, 0, 256, 256);
    const r = seededRandom(1);
    for (let i = 0; i < 390; i++) {
      c.fillStyle = '#d5ffff52';
      c.fillRect(r() * 256, r() * 256, 1 + r() * 6, 1);
    }
    grain(c, 19);
  });
  add(
    grid(1, 1, (i, j) => [(i - 0.5) * 960, -0.65, (j - 0.5) * 52, i * 78, j * 5]),
    new T.MeshStandardMaterial({ map: water, roughness: 0.23 }),
  );
  if(!jungle) mountains(k);
}
export function mountains(k: Kit, winter=false) {
  const peaks = grid(390, 30, (i, j) => {
    const a = (i / 390) * Math.PI * 2,
      f = j / 30,
      r = 418 + f * 470;
    const ridge =
      0.5 + 0.22 * Math.cos(9 * a) + 0.13 * Math.sin(21 * a) + 0.075 * Math.sin(44 * a) + 0.043 * Math.cos(91 * a);
    const y =
      -18 +
      Math.sin(f * 3.14) *
        (48 +
          109 * ridge +
          10 * Math.sin(a * 34 + f * 11) +
          8 * Math.cos(81 * a - f * 21) +
          5 * Math.sin(164 * a + f * 42));
    const snow = T.MathUtils.smoothstep(y + 12 * Math.cos(43 * a) + 9 * Math.sin(84 * a), 68, 92);
    const col = new T.Color('#617581').lerp(new T.Color('#f7f9ff'), snow);
    return [r * Math.cos(a), y, r * Math.sin(a), i / 8, j / 8, col.r, col.g, col.b];
  });
  const strata=paint(512,512,c=>{
    c.fillStyle='#dedade';c.fillRect(0,0,512,512);
    const r=seededRandom(119);
    for(let i=0;i<1300;i++){
      c.fillStyle=i%4?'#4a48502b':'#ffffff88';
      c.setTransform(1,-.32,.27,1,r()*512,r()*512);
      c.fillRect(-16,-8,r()*47,1+r()*9)
    }
    grain(c,71)
  });
  const m = new T.MeshLambertMaterial({map:strata,side: T.DoubleSide, vertexColors: true, fog: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
    #include <map_fragment>
    float deposit=smoothstep(.5,1.,abs((vec4(normalize(vNormal),0.)*viewMatrix).y)+vColor.r*.85+diffuseColor.r*.32);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.98,1.),deposit);
    `).replace(
      '#include <opaque_fragment>',
      'outgoingLight=mix(outgoingLight,vec3(.50,.70,.87),smoothstep(150.,890.,gl_FragCoord.z/gl_FragCoord.w)*.4+.19);\n#include <opaque_fragment>',
    );
  };
  const mesh=new T.Mesh(peaks,m);
  if(winter){mesh.scale.set(2.6,3.6,2.6);mesh.position.set(0,-80,-110)}
  k.add(mesh);
}
