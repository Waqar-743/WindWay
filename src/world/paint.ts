import * as T from 'three';
import { seededRandom } from '../game/track';
import type { WorldAssets } from './assets';

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function grain(c: CanvasRenderingContext2D, strength: number) {
  const r = seededRandom(375),
    img = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (r() - 0.5) * strength;
    img.data[i] += v;
    img.data[i + 1] += v;
    img.data[i + 2] += v;
  }
  c.putImageData(img, 0, 0);
}
export function masonry(c: CanvasRenderingContext2D, size: number, w: number, h: number) {
  const r = seededRandom(123);
  c.fillStyle = '#807973';
  c.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += h)
    for (let x = (y / h) % 2 ? -w / 2 : 0; x < size; x += w) {
      c.fillStyle = 'hsl(35,8%,' + (65 + r() * 30) + '%)';
      c.beginPath();
      c.roundRect(x, y, w - 1, h - 1, h * 0.14);
      c.fill();
      c.fillStyle = '#362b282f';
      c.fillRect(x, y + h - 3, w - 1, 2);
    }
}
/** Where each photographed tile sits in its sheet, by column and row. */
const photographed: Record<number, [number, number]> = { 0: [0, 0], 1: [1, 0], 2: [2, 0], 25: [0, 1], 27: [1, 1], 22: [2, 1] };
const planted: Record<number, [number, number]> = { 16: [0, 0], 17: [1, 0], 18: [2, 0], 30: [3, 0], 31: [0, 1], 33: [1, 1], 34: [2, 1], 35: [3, 1] };
const fronts: Record<number, [number, number]> = { 28: [0, 0], 3: [1, 0], 4: [2, 0], 40: [0, 1], 41: [1, 1], 42: [2, 1], 43: [0, 2], 44: [1, 2], 45: [2, 2] };
/** The drawn tile that stands in when a photograph is missing. */
const standIn: Record<number, number> = { 33: 16, 34: 17, 35: 17, 36: 19, 37: 19, 38: 19, 40: 28, 41: 3, 42: 4, 43: 25, 44: 1, 45: 1 };
const people: Record<number, [number, number]> = { 19: [0, 0], 36: [1, 0], 37: [0, 1], 38: [1, 1] };

/** Tiles that hold whole trees, and how many rows of corners their cards have. */
export const treeTiles = [16, 17, 33, 34], TREE_ROWS = 7;
/** Left and right edge of a tree picture at each row of corners, from the roots up, as shares of its width. */
function outline(pixels: Uint8ClampedArray, size: number) {
  const step = size / (TREE_ROWS - 1);
  return Array.from({ length: TREE_ROWS }, (_, row) => {
    let left = size, right = 0;
    // Each corner must clear the strips above and below it.
    for (let up = Math.max(0, Math.floor((row - 1) * step)); up < Math.min(size, Math.ceil((row + 1) * step)); up++) {
      const start = (size - 1 - up) * size;
      let a = 0, b = size - 1;
      while (a < left && pixels[(start + a) * 4 + 3] < 24) a++;
      while (b > right && pixels[(start + b) * 4 + 3] < 24) b--;
      left = Math.min(left, a); right = Math.max(right, b);
    }
    return left < right ? [Math.max(0, left / size - 0.02), Math.min(1, right / size + 0.02)] : [0.48, 0.52];
  });
}

/** All scenery pictures as one stack of layers, so every block can repeat its own photograph without seams. */
export function tileArray(biome: string, assets: WorldAssets, used: number[]) {
  const size = assets.tileSize, layers = used.length;
  const data = new Uint8Array(size * size * 4 * layers);
  const hull = Array.from({ length: treeTiles.length * TREE_ROWS }, () => new T.Vector2(0, 1));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const signs = atlas(biome, size).image as HTMLCanvasElement;
  // Colours are stored already multiplied by their coverage, so distant leaves never pick up a dark outline.
  const light = Float32Array.from({ length: 256 }, (_, v) => new T.Color().setRGB(v / 255, 0, 0, T.SRGBColorSpace).r);
  const code = Uint8Array.from({ length: 4097 }, (_, v) => Math.round(255 * (v < 13 ? (v / 4096) * 12.92 : 1.055 * (v / 4096) ** (1 / 2.4) - 0.055)));
  for (let layer = 0; layer < layers; layer++) {
    const i = used[layer];
    c.clearRect(0, 0, size, size);
    const wall = photographed[i], plant = planted[i], fans = people[i], front = fronts[i];
    if (i === 32) { if (assets.rockTile) c.drawImage(assets.rockTile, 0, 0, size, size); else { c.fillStyle = '#8d877d'; c.fillRect(0, 0, size, size); } }
    else if (wall && assets.walls) c.drawImage(assets.walls, wall[0] * 512, wall[1] * 512, 512, 512, 0, 0, size, size);
    else if (plant && assets.foliage) c.drawImage(assets.foliage, plant[0] * 512, plant[1] * 512, 512, 512, 0, 0, size, size);
    else if (fans && assets.crowd) c.drawImage(assets.crowd, fans[0] * 512, fans[1] * 512, 512, 512, 0, 0, size, size);
    else if (front && assets.fronts) c.drawImage(assets.fronts, front[0] * 512, front[1] * 512, 512, 512, 0, 0, size, size);
    else if (i === 39) { c.fillStyle = '#fff'; c.fillRect(0, 0, size, size); }
    else { const s = standIn[i] ?? i; c.drawImage(signs, (s % 8) * size, Math.floor(s / 8) * size, size, size, 0, 0, size, size); }
    const pixels = c.getImageData(0, 0, size, size).data;
    const slot = treeTiles.indexOf(i);
    if (slot >= 0) outline(pixels, size).forEach((bounds, row) => hull[slot * TREE_ROWS + row].fromArray(bounds));
    for (let p = 0; p < pixels.length; p += 4) {
      const a = pixels[p + 3];
      if (a === 255) continue;
      for (let k = p; k < p + 3; k++) pixels[k] = code[Math.round(light[pixels[k]] * a * 16.0627)];
    }
    // Layers start at the bottom row, like every other texture.
    for (let y = 0; y < size; y++) data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), (layer * size + y) * size * 4);
  }
  signs.width = signs.height = 0;
  const t = new T.DataArrayTexture(data, size, size, layers);
  t.format = T.RGBAFormat;
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return { tiles: t, hull };
}
export function atlas(biome:string, size = 256) {
  const r = seededRandom(42);
  return paint(8 * size, 4 * size, (c) => {
    c.scale(size / 256, size / 256);
    function rect(color: string, x: number, y: number, w: number, h: number) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function disk(color: string, x: number, y: number, a: number, b = a) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, 7);
      c.fill();
    }
    function line(color: string, w: number, ...p: number[]) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      c.stroke();
    }
    for (let i = 0; i < 32; i++) {
      c.save();
      c.translate((i % 8) * 256, Math.floor(i / 8) * 256);
      c.beginPath();
      c.rect(0, 0, 256, 256);
      c.clip();
      if (i === 1 || i === 2) masonry(c, 256, i === 1 ? 32 : 64, i === 1 ? 12 : 28);
      else if (i === 3 || i === 4 || i === 28) {
        rect('#433930', 0, 0, 256, 256);
        for (let x = 12; x < 245; x += 120)
          for (let y = 12; y < 245; y += 116) {
            rect('#ae9372', x - 5, y - 5, 121, 117);
            rect(i === 4 ? '#ffd28b' : '#36454b', x, y, 110, 106);
            rect('#17171656', x, y, 110, 18);
            line('#fcf6d430', 14, x + 11, y + 95, x + 90, y + 23);
          }
        if (i === 3) {
          line('#11191e', 5, 152, 18, 174, 68, 153, 100, 214, 167);
          line('#171e20', 29, 169, 73, 190, 59, 180, 93);
        }
      } else if (i >= 5 && i < 16) {
        const titles = [
          'MONTARO',
          biome==='snow'?'FROSTBITE':biome==='jungle'?'CANOPY RUN':'VALLE   GP',
          'VELOCEA',
          'CIMA  •  98',
          'BELVA  RADIO',
          'HÔTEL  ORIEL',
          'CINÉ  LUNA',
          'CAFÉ  1937',
          'ORSI   &   FILS',
          'FONDERIE',
          biome==='snow'?'FINISH':biome==='jungle'?'RANGER':'POSTA',
        ];
        rect(['#ad3528', '#174458', '#277266', '#c64a32'][i % 4], 0, 0, 256, 256);
        c.strokeStyle = '#ffeac6';
        c.lineWidth = 4;
        c.strokeRect(7, 11, 242, 234);
        c.fillStyle = '#fff3cd';
        c.textAlign = 'center';
        c.font = '900 68px Arial';
        c.scale(1, 2.3);
        c.fillText(titles[i - 5], 128, 78, 222);
      } else if (i === 16 || i === 17) {
        const pine = i === 16;
        for (let j = 0; j < 95; j++) {
          const f = j / 95,
            y = pine ? 190 - Math.floor(f * 12) * 15 + r() * 6 : 218 - f * 195,
            x = 128 + (j % 2 ? -1 : 1) * (pine ? (1 - f) * 95 + 7 : Math.sin(f * 3.14) * 87) * (0.35 + 0.65 * r());
          line('#514632', 3, 128, y + (pine ? 0 : 26), x, y + (pine ? 23 : 0));
          for (let n = 0; n < 72; n++) {
            const a = r(),
              b = r() - 0.5;
            disk(
              pine&&biome==='snow'?(b<-.06?'#fff9f8':b<.18?'#b4cedf':'#254657'):'hsl(' + (pine ? 127 : biome==='jungle'?132:87) + ',35%,' + (16 + f * 19 + r() * 15 - b * 19) + '%)',
              128 + (x - 128) * a + b * 27,
              y + (pine ? 25 * a : b * 28 + 12 * (1 - a)) + b * 13,
              pine ? 1 + r() * 3 : 2 + r() * 6,
              pine ? 2 + r() * 4 : 2 + r() * 6,
            );
          }
        }
      } else if (i === 18) {
        for (let j = 0; j < 120; j++) {
          const x = 40 + r() * 176,
            y = 52 + r() * 176;
          line(j % 2 ? '#839833' : '#577832', 3, x, 256, x + r() * 64 - 32, y);
          if (j % 8 === 0) disk(biome==='jungle'?(j%3?'#ffa618':'#f497bf'):j % 3 ? '#ffce41' : '#fff9ef', x, y, 6);
        }
      } else if (i === 19) {
        for (let j = 0; j < 4; j++) {
          const x = 32 + j * 64,
            y = 56 + r() * 28,
            col = ['#df5739', '#efeee5', '#3695a3', '#eeb841'][j];
          const skin=['#b57850','#ffc18b','#87492c','#ecaa76'][j]; c.lineCap='round';c.lineJoin='round';line('#374353', 15, x - 13, 255, x - 9, y + 70, x + 10, y + 70, x + 14, 255);
          line(
            skin,
            10,
            x - 28,
            y + (j % 2 ? 58 : -28),
            x - 21,
            y + 18,
            x + 15,
            y + 15,
            x + 29,
            y + (j % 3 ? 51 : -9),
          );
          line(col,24,x-20,y+24,x,y+18,x+20,y+24);
          line(col,37,x,y+23,x+(j%2?3:-3),y+62);
          line('#ffffff60',4,x-15,y+33,x+12,y+33);
          disk(skin,x-28,y+(j%2?58:-28),7,9);
          rect('#11172455', x - 20, y + 60, 40, 8);
          disk(skin, x, y - 9, 16, 22);
          disk(j===2?'#dd9830':'#372e27', x, y - 22, 17, 9);
          if(j%2){disk('#d63e29',x,y-27,17,10);disk('#fff4df',x+6,y-22,19,3)}
          else line('#252837',5,x-12,y-12,x+12,y-12);
        }
      } else if (i === 20 || i === 21) {
        rect('#ffd76a', 0, 0, 256, 256);
        if (i === 21) {
          c.translate(256, 0);
          c.scale(-1, 1);
        }
        for (let j = 0; j < 3; j++) line('#28252a', 39, 9 + j * 85, 0, 73 + j * 85, 128, 9 + j * 85, 256);
      } else if (i === 22) {
        rect('#544c43', 0, 0, 256, 256);
        for (let j = 0; j < 256; j += 26) rect('#161b20', 9, j + 4, 238, 14);
      } else if (i === 23) {
        const g = c.createRadialGradient(128, 128, 1, 128, 128, 128);
        g.addColorStop(0, '#ffed97');
        g.addColorStop(0.24, '#ffa53570');
        g.addColorStop(1, '#ff942000');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
      } else if (i === 24) {
        rect('#ece4ca', 0, 0, 256, 256);
        for (let x = 0; x < 256; x += 32) rect('#964538', x, 0, 16, 256);
      } else if (i === 25) {
        rect('#e9dcc1', 0, 0, 256, 256);
        for (let j = 0; j < 32; j++) rect('#382d2555', j * 8, 0, 1, 256);
      } else if(i===30||i===31){
        for(let j=0;j<12;j++){
          const side=j%2?1:-1,w=side*(48+r()*74),h=35+r()*135;
          const color=['#266846','#449344','#92b839','#38732d'][j%4];
          for(let n=0;n<44;n++){
            const t=n/44,x=128+w*t,y=240-h*t-75*Math.sin(2.9*t),b=Math.sin(t*Math.PI)*(i===30?18:36);
            line(color,i===30?2:5,x-side*b*.49,y-b*.7,x,y,x+side*b*.28,y+b)
          }
          c.beginPath();c.moveTo(128,240);c.quadraticCurveTo(128+w*.5,95-h*.5,128+w,222-h);c.strokeStyle='#b1c44c';c.lineWidth=1;c.stroke();
        }
      } else if (i === 29) {
        rect('#b86b2c', 0, 0, 256, 256);
        for (let y = 0; y < 256; y += 12) rect('#4d3226', 0, y, 256, 3);
      } else if (i === 26) {
        for (let j = 0; j < 64; j++)
          rect((j + Math.floor(j / 8)) % 2 ? '#242f37' : '#fffbee', (j % 8) * 32, Math.floor(j / 8) * 32, 32, 32);
      } else {
        rect('#f8f5ed', 0, 0, 256, 256);
        if (i === 27)
          for (let j = 0; j < 12; j++) {
            const x = r() * 256,
              y = r() * 256;
            for (let k = 0; k < 40; k++) disk('#7b584729', x + r() * 49, y + r() * 34, r() * 10);
          }
      }
      if (i < 16 || i >= 24 && i<30)
        for (let j = 0; j < 650; j++) rect('#432b211c', r() * 256, r() * 256, r() * 5, r() * (i === 27 ? 32 : 6));
      c.restore();
    }
  });
}
