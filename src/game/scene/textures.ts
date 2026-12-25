// Surface textures drawn on a canvas at start-up, so there is nothing to download.

import {
  CanvasTexture,
  LinearSRGBColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return { element, g: element.getContext('2d')! };
}

function toTexture(element: HTMLCanvasElement, color: boolean): Texture {
  const texture = new CanvasTexture(element);
  texture.colorSpace = color ? SRGBColorSpace : LinearSRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Repeatable random numbers, so the game looks the same on every visit. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) {
  const random = seeded(seed);
  const image = g.getImageData(0, 0, w, h);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (random() - 0.5) * amount;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  g.putImageData(image, 0, 0);
}

/** Stainless steel rings welded together, burnt towards the engines. */
export function steelTextures() {
  const w = 1024;
  const h = 2048;
  const random = seeded(77);
  const color = canvas(w, h);
  const rough = canvas(w, h);
  const bump = canvas(w, h);
  color.g.fillStyle = '#c3c6ca';
  color.g.fillRect(0, 0, w, h);
  rough.g.fillStyle = 'rgb(0,92,0)';
  rough.g.fillRect(0, 0, w, h);
  bump.g.fillStyle = '#808080';
  bump.g.fillRect(0, 0, w, h);

  const ring = h / 38;
  for (let y = 0; y < h; y += ring) {
    // Each sheet catches the light a little differently.
    for (let x = 0; x < w; x += w / 4) {
      const shade = random();
      color.g.fillStyle = shade > 0.5 ? `rgba(255,255,255,${(shade - 0.5) * 0.28})` : `rgba(40,44,52,${(0.5 - shade) * 0.3})`;
      color.g.fillRect(x, y, w / 4, ring);
      rough.g.fillStyle = `rgba(0,${70 + random() * 70},0,0.55)`;
      rough.g.fillRect(x, y, w / 4, ring);
      const seam = x + ((y / ring) % 2) * (w / 8);
      color.g.fillStyle = 'rgba(30,32,38,0.35)';
      color.g.fillRect(seam, y, 1.5, ring);
    }
    color.g.fillStyle = 'rgba(28,30,36,0.55)';
    color.g.fillRect(0, y, w, 2);
    color.g.fillStyle = 'rgba(255,255,255,0.25)';
    color.g.fillRect(0, y + 2, w, 1.5);
    rough.g.fillStyle = 'rgba(0,190,0,0.6)';
    rough.g.fillRect(0, y - 1, w, 5);
    bump.g.fillStyle = '#4a4a4a';
    bump.g.fillRect(0, y - 1, w, 3);
    bump.g.fillStyle = '#a8a8a8';
    bump.g.fillRect(0, y + 2, w, 2);
  }

  // Frost and soot running down the tank.
  for (let i = 0; i < 420; i++) {
    const x = random() * w;
    const y = random() * h * 0.8;
    const length = 60 + random() * 420;
    const streak = color.g.createLinearGradient(0, y, 0, y + length);
    const dark = random() > 0.4;
    const tone = dark ? '38,34,32' : '240,244,250';
    streak.addColorStop(0, `rgba(${tone},0)`);
    streak.addColorStop(0.3, `rgba(${tone},${0.05 + random() * 0.1})`);
    streak.addColorStop(1, `rgba(${tone},0)`);
    color.g.fillStyle = streak;
    color.g.fillRect(x, y, 2 + random() * 14, length);
  }

  // Re-entry and engine scorching: heat tint first, then soot.
  const burn = color.g.createLinearGradient(0, h * 0.5, 0, h);
  burn.addColorStop(0, 'rgba(120,84,56,0)');
  burn.addColorStop(0.45, 'rgba(120,80,52,0.32)');
  burn.addColorStop(0.75, 'rgba(66,46,40,0.62)');
  burn.addColorStop(1, 'rgba(22,19,20,0.92)');
  color.g.fillStyle = burn;
  color.g.fillRect(0, h * 0.5, w, h * 0.5);
  const soot = rough.g.createLinearGradient(0, h * 0.55, 0, h);
  soot.addColorStop(0, 'rgba(0,200,0,0)');
  soot.addColorStop(1, 'rgba(0,215,0,0.85)');
  rough.g.fillStyle = soot;
  rough.g.fillRect(0, h * 0.55, w, h * 0.45);
  for (let i = 0; i < 160; i++) {
    const x = random() * w;
    const top = h * (0.55 + random() * 0.3);
    const flare = color.g.createLinearGradient(0, h, 0, top);
    flare.addColorStop(0, `rgba(18,15,16,${0.2 + random() * 0.35})`);
    flare.addColorStop(1, 'rgba(18,15,16,0)');
    color.g.fillStyle = flare;
    color.g.fillRect(x, top, 6 + random() * 40, h - top);
  }
  speckle(color.g, w, h, 10, 5);

  return {
    map: toTexture(color.element, true),
    roughnessMap: toTexture(rough.element, false),
    bumpMap: toTexture(bump.element, false),
  };
}

/** The launch pad: cast slabs, blast marks and painted safety lines. */
export function padTexture() {
  const size = 1024;
  const { element, g } = canvas(size, size);
  const random = seeded(311);
  g.fillStyle = '#8d8a84';
  g.fillRect(0, 0, size, size);
  const slab = size / 8;
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      g.fillStyle = `rgba(${random() > 0.5 ? '255,250,240' : '30,28,26'},${random() * 0.1})`;
      g.fillRect(x * slab, y * slab, slab, slab);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 10 + random() * 70;
    const stain = g.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, `rgba(36,30,26,${0.05 + random() * 0.16})`);
    stain.addColorStop(1, 'rgba(36,30,26,0)');
    g.fillStyle = stain;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = 'rgba(30,28,26,0.7)';
  for (let i = 0; i <= 8; i++) {
    g.fillRect(i * slab - 1, 0, 2.5, size);
    g.fillRect(0, i * slab - 1, size, 2.5);
  }
  speckle(g, size, size, 26, 9);
  return toTexture(element, true);
}

/** Yellow and black warning stripes. */
export function hazardTexture() {
  const { element, g } = canvas(128, 128);
  g.fillStyle = '#d99a1c';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#1b1b1d';
  for (let i = -1; i < 3; i++) {
    g.beginPath();
    g.moveTo(i * 64, 128);
    g.lineTo(i * 64 + 32, 128);
    g.lineTo(i * 64 + 160, 0);
    g.lineTo(i * 64 + 128, 0);
    g.fill();
  }
  speckle(g, 128, 128, 30, 3);
  return toTexture(element, true);
}

/** Corrugated wall panels with a row of windows, for the hangars. */
export function wallTexture() {
  const { element, g } = canvas(512, 256);
  const random = seeded(41);
  g.fillStyle = '#c9ccd0';
  g.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 8) {
    g.fillStyle = `rgba(20,24,30,${0.08 + random() * 0.12})`;
    g.fillRect(x, 0, 3, 256);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(70,50,34,${random() * 0.12})`;
    g.fillRect(random() * 512, 0, 4 + random() * 10, 256);
  }
  g.fillStyle = 'rgba(30,34,42,0.5)';
  g.fillRect(0, 126, 512, 3);
  speckle(g, 512, 256, 16, 8);
  return toTexture(element, true);
}
