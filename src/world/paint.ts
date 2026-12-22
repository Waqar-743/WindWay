import * as T from 'three';
import { seededRandom } from '../game/track';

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
export function atlas() {
  const r = seededRandom(42);
  return paint(2048, 1024, (c) => {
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
          'VALLE   GP',
          'VELOCEA',
          'CIMA  •  98',
          'BELVA  RADIO',
          'HÔTEL  ORIEL',
          'CINÉ  LUNA',
          'CAFÉ  1937',
          'ORSI   &   FILS',
          'FONDERIE',
          'POSTA',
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
              'hsl(' + (pine ? 127 : 87) + ',35%,' + (16 + f * 19 + r() * 15 - b * 19) + '%)',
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
          if (j % 8 === 0) disk(j % 3 ? '#ffce41' : '#fff9ef', x, y, 6);
        }
      } else if (i === 19) {
        for (let j = 0; j < 4; j++) {
          const x = 32 + j * 64,
            y = 40 + r() * 30,
            col = ['#df5739', '#efeee5', '#3695a3', '#eeb841'][j];
          line('#374353', 15, x - 13, 255, x - 9, y + 70, x + 10, y + 70, x + 14, 255);
          line(
            '#ce946a',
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
          rect(col, x - 20, y + 9, 40, 81);
          rect('#11172455', x - 20, y + 60, 40, 8);
          disk('#bd7950', x, y - 9, 16, 22);
          disk('#372e27', x, y - 22, 17, 9);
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
      if (i < 16 || i >= 24)
        for (let j = 0; j < 650; j++) rect('#432b211c', r() * 256, r() * 256, r() * 5, r() * (i === 27 ? 32 : 6));
      c.restore();
    }
    grain(c, 22);
  });
}
