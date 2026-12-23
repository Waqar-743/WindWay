import * as T from 'three';

// Linear, mip-filtered grain stays attached to the panel as it recedes.
let grain: T.DataTexture | undefined;
export function finishGrain() {
  if (grain) return grain;
  const bytes = new Uint8Array(128 * 128);
  let seed = 1357;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  grain = new T.DataTexture(bytes, 128, 128, T.RedFormat);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.needsUpdate = true;
  return grain;
}

let lettering: T.CanvasTexture | undefined;
export function sidewall() {
  if (lettering) return lettering;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(256, 256);
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 900 36px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const text = i % 2 ? 'SLICK' : 'WINDWAY';
    ctx.save();
    ctx.rotate(i * Math.PI / 2 - (text.length - 1) * .074);
    for (const letter of text) {
      ctx.fillText(letter, 0, -205);
      ctx.rotate(.148);
    }
    ctx.restore();
  }
  lettering = new T.CanvasTexture(canvas);
  lettering.anisotropy = 2;
  return lettering;
}
