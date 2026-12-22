import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { atlas } from './paint';

type Shape = 'box' | 'round' | 'rock' | 'card' | 'light' | 'trunk';
type Item = { matrix: T.Matrix4; color: string; tile: number };
export const white = '#ffffff';
export class Kit extends T.Group {
  readonly shade = document.createElement('canvas').getContext('2d')!;
  constructor(readonly biome: "snow"|"jungle"|"valley"="valley") {
    super();
    this.shade.canvas.width = this.shade.canvas.height = 1024;
    this.shade.fillStyle = '#fff';
    this.shade.fillRect(0, 0, 1024, 1024);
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
    this.box(x, y, z, w, h, 1, color, tile, turn, 0, 0, tile === 23 ? 'light' : 'card');
  }
  tree(x: number, y: number, z: number, h: number, pine: boolean, dense: boolean) {
    const p = this.point(x, y, z),
      a = 512 + p.x,
      b = 512 - p.z,
      r = h * 0.49;
    const g = this.shade.createRadialGradient(a, b, 0, a, b, r);
    g.addColorStop(0, '#141d25db');
    g.addColorStop(0.45, '#24313d88');
    g.addColorStop(1, '#23334400');
    this.shade.fillStyle = g;
    this.shade.fillRect(a - r, b - r, 2 * r, 2 * r);
    this.box(x, y + h * 0.29, z, h * 0.035, h * 0.6, h * 0.035, '#644832', 25, 0, 0, 0, 'trunk');
    if(dense){
      for(const side of [-1,1]){
        const size=pine?.33:.54;
        this.box(x+side*h*.116,y+h*(pine?.39:.62),z,h*size,h*size,1,side===1?'#dce6cf':white,pine?16:17,side*.68,.25,-side*.44,'card');
        this.box(x+side*h*.063,y+h*(pine?.34:.48),z,h*.018,h*.19,h*.018,'#584739',25,0,0,-side*.83,'trunk')
      }
    }
    const n = dense ? 3 : 2;
    for (let i = 0; i < n; i++)
      this.card(
        x,
        y + h * (pine ? 0.62 : 0.69),
        z,
        h * (pine ? 0.58 : 0.89),
        h * (pine ? 0.93 : 0.75),
        pine ? 16 : 17,
        (i * Math.PI) / n + x,
      );
  }
  beam(a: T.Vector3, b: T.Vector3, w: number, color: string) {
    const v = b.clone().sub(a),
      p = a.clone().lerp(b, 0.5);
    this.at(p, Math.atan2(v.x, v.z)).box(0, 0, 0, w, w, v.length(), color, 0, 0, -Math.asin(v.y / v.length()));
  }
  finish() {
    const map = atlas(this.biome);
    this.textures.add(map);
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
    };
    const depth = new T.MeshDepthMaterial({
      map,
      depthPacking: T.RGBADepthPacking,
      alphaTest: 0.46,
      side: T.DoubleSide,
    });
    depth.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute vec2 patchUV;\n' +
        s.vertexShader.replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\nvMapUv=(patchUV+0.023+uv*0.954)/vec2(8.,4.);',
        );
    };
    const mats = new Map<Shape, T.Material>();
    for (const { shape, items } of this.bins.values()) {
      const leaf = shape === 'card',
        lamp = shape === 'light';
      let mat = mats.get(shape);
      if (!mat) {
        mat = lamp
          ? new T.MeshBasicMaterial({
              map,
              transparent: true,
              depthWrite: false,
              blending: T.AdditiveBlending,
              side: T.DoubleSide,
            })
          : new T.MeshLambertMaterial({ map, side: leaf ? T.DoubleSide : T.FrontSide, alphaTest: leaf ? 0.43 : 0 });
        mat.customProgramCacheKey = () => shape;
        mat.onBeforeCompile = (s) => {
          s.uniforms.wind = this.breeze;
          s.vertexShader =
            'attribute vec2 patchUV; uniform float wind;\n' +
            s.vertexShader
              .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(patchUV+0.023+uv*0.954)/vec2(8.,4.);')
              .replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\n' +
                  (leaf ? 'float phase=wind*3.+instanceMatrix[3].x+instanceMatrix[3].z; transformed.x += uv.y*.018*sin(phase); if(patchUV==vec2(3.,1.)){transformed.y+=uv.y*.053*sin(phase*1.9); transformed.x+=uv.y*.04*cos(phase);}' : ''),
              );
          if (leaf)
            s.fragmentShader = s.fragmentShader.replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\nnormal*=faceDirection;',
            );
          if (leaf)
            s.vertexShader = s.vertexShader.replace(
              '#include <defaultnormal_vertex>',
              '#include <defaultnormal_vertex>\ntransformedNormal=mat3(viewMatrix)*vec3(0.,1.,0.);',
            );
        };
        mats.set(shape, mat);
      }
      const g = geos[shape].clone();
      const mesh = new T.InstancedMesh(g, mat, items.length);
      const uv = new Float32Array(items.length * 2),
        col = new T.Color();
      items.forEach(({ matrix, color, tile }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, col.set(color));
        uv[i * 2] = tile % 8;
        uv[i * 2 + 1] = 3 - Math.floor(tile / 8);
      });
      g.setAttribute('patchUV', new T.InstancedBufferAttribute(uv, 2));
      if (leaf) mesh.customDepthMaterial = depth;
      mesh.castShadow = shape === 'box' || leaf || shape === 'trunk';
      mesh.receiveShadow = !lamp && !leaf;
      mesh.renderOrder = leaf ? 1 : 0; // Solids first, so foliage hidden behind them is never shaded.
      mesh.computeBoundingSphere();
      mesh.userData.cell = mesh.boundingSphere;
      this.add(mesh);
    }
    this.bins.clear();
    return this;
  }
  tick(camera: T.Camera, time: number, distance: number) {
    this.breeze.value = time;
    for (let i = 0; i < this.children.length; i++) {
      const m = this.children[i],
        s = m.userData.cell as T.Sphere | undefined;
      if (s) m.visible = s.center.distanceToSquared(camera.position) < (s.radius + distance) ** 2;
    }
  }
  dispose() {
    const mats = new Set<T.Material>();
    this.traverse((m) => {
      if (m instanceof T.Mesh || m instanceof T.Points) {
        m.geometry.dispose();
        mats.add(m.material);
        if (m.customDepthMaterial) mats.add(m.customDepthMaterial);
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
