import * as T from 'three';
import { TRACK_POINTS } from '../game/track';
import { Kit } from './kit';
import { paint } from './paint';

export const teams = ['#ca2834', '#005886', '#008775', '#e5a535', '#334163', '#ec6335'];
const brands = ['VELOCETTA', 'NORTHLINE', 'VIA VERDE', 'SOLANO', 'WINDWAY', 'APEXA'];
// Four columns of enamel boards. The last two rows hold the video wall and the fence.
const screen = 24;
export const fence = 26;
export const tyre = 27;
export const video = screen;

function artwork() {
  return paint(2048, 1024, (c) => {
    function text(label: string, size: number, x: number, y: number, w: number, color = '#fffdf4') {
      c.fillStyle = color;
      c.font = '900 ' + size + 'px Arial';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, x, y, w);
    }
    for (let i = 0; i < 28; i++) {
      if (i === 25) continue;
      c.save();
      c.translate((i % 4) * 512, Math.floor(i / 4) * 128);
      c.beginPath();
      c.rect(0, 0, i === screen ? 1024 : 512, i >= screen ? 256 : 128);
      c.clip();
      if (i < 6) {
        c.fillStyle = teams[i];
        c.fillRect(0, 0, 512, 128);
        c.transform(1, 0, -0.23, 1, 14, 0);
        for (let j = 0; j < 3; j++) {
          c.fillStyle = ['#ffffff80', '#ffffffba', '#ffffff'][j];
          c.fillRect(34 + j * 21, 54 - j * 9, 14, 40 + j * 9);
        }
        text(brands[i], 84, 284, 70, 354);
      } else if (i === 6) {
        c.fillStyle = '#192c46';
        c.fillRect(0, 0, 512, 128);
        c.transform(1, 0, -0.18, 1, 11, 0);
        text('WINDWAY', 84, 148, 69, 232);
        text('GRAND PRIX', 64, 383, 69, 202, '#ffbe57');
      } else if (i < 11) {
        c.fillStyle = '#fffef0';
        c.fillRect(0, 0, 512, 128);
        c.fillStyle = i === 7 ? '#138372' : '#da3035';
        c.fillRect(0, 0, 36, 128);
        c.scale(1.88, 1);
        text(['DRS', '150', '100', '50'][i - 7], 111, 144, 71, 201, '#12263c');
      } else if (i < 20) {
        c.fillStyle = '#16283f';
        c.fillRect(0, 0, 512, 128);
        c.scale(1.48, 1);
        text('TURN', 64, 102, 69, 157, '#ffbf49');
        text('0' + (i - 10), 105, 253, 72, 121);
      } else if (i < 24) {
        c.fillStyle = teams[i - 20];
        c.fillRect(0, 0, 512, 128);
        c.transform(1, 0, -0.5, 1, 20, 0);
        for (let j = 0; j < 3; j++) {
          c.fillStyle = j === 1 ? '#ffc945' : '#fffef2';
          c.fillRect(115 + j * 55, 0, 36, 128);
        }
        text('W', 121, 366, 70, 138);
      } else if (i === screen) {
        c.fillStyle = '#102337';
        c.fillRect(0, 0, 1024, 256);
        c.fillStyle = '#e63736';
        c.fillRect(32, 22, 145, 55);
        text('LIVE', 46, 105, 54, 108);
        text('WAQAR INTERNATIONAL', 39, 338, 121, 562);
        text('GRAND PRIX', 94, 338, 198, 584, '#ffb939');
        c.lineJoin = 'round';
        c.beginPath();
        // Project the actual circuit onto the stadium screen.
        for (const [i, { point }] of TRACK_POINTS.entries()) {
          const x = 834 + point.x * 0.48,
            y = -3 + point.z * 0.48;
          if (!i) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.closePath();
        c.strokeStyle = '#42ebcf';
        c.lineWidth = 8;
        c.stroke();
        c.fillStyle = '#ff5741';
        c.fillRect(803, 30, 20, 20);
        c.fillStyle = '#18273366';
        for (let y = 0; y < 256; y += 5) c.fillRect(0, y, 1024, 1);
      } else if (i === fence) {
        c.strokeStyle = '#63737b';
        c.lineWidth = 1.32;
        c.beginPath();
        for (let x = -256; x <= 768; x += 20) {
          c.moveTo(x, 0);
          c.lineTo(x + 256, 256);
          c.moveTo(x, 0);
          c.lineTo(x - 256, 256);
        }
        c.stroke();
        for (let y = 0; y < 256; y += 84) {
          c.fillStyle = '#354653';
          c.fillRect(0, y, 512, 4);
        }
      } else {
        c.fillStyle = '#0d131b';
        c.fillRect(0, 0, 512, 256);
        for (let x = 0; x < 512; x += 128)
          for (let y = 0; y < 256; y += 48) {
            const g = c.createLinearGradient(x, 0, x + 128, 0);
            g.addColorStop(0, '#13151d');
            g.addColorStop(0.45, '#484b53');
            g.addColorStop(1, '#111822');
            c.fillStyle = g;
            c.beginPath();
            c.roundRect(x + 1, y, 126, 45, 10);
            c.fill();
            c.fillStyle = '#0c142840';
            for (let n = 1; n <= 3; n++) c.fillRect(x + 4, y + n * 10, 120, 3);
          }
      }
      c.restore();
    }
  });
}

// Batch all printed surfaces, including transparent cutouts, without one material per sponsor.
export class Signs {
  private positions: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  constructor(private kit: Kit) {}
  face(tile: number, x: number, y: number, z: number, w: number, h: number, angle = Math.PI) {
    const base = this.positions.length / 3;
    for (const v of [-1, 1])
      for (const u of [-1, 1]) {
        const p = this.kit.point(x + u * w * 0.5 * Math.cos(angle), y + v * h * 0.5, z - u * w * 0.5 * Math.sin(angle));
        this.positions.push(p.x, p.y, p.z);
        const width = tile === screen ? 1024 : 512,
          height = tile >= screen ? 256 : 128;
        this.uv.push(
          ((tile % 4) * 512 + width * 0.5 + u * (width * 0.5 - 5)) / 2048,
          1 - (Math.floor(tile / 4) * 128 + height * 0.5 - v * (height * 0.5 - 4)) / 1024,
        );
      }
    this.indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    // Paint directly on the collider faces without setting the adverts inside the run-off.
    const mat = new T.MeshBasicMaterial({
      map: artwork(),
      alphaTest: 0.27,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.kit.add(new T.Mesh(g, mat));
  }
}
