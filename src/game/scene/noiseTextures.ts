// Noise computed once at start-up. Reading a small texture is many times
// cheaper than working the noise out again for every pixel of every frame.

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  type Texture,
} from 'three';

const SIZE = 256;

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** Layered noise that repeats without a seam. Values are roughly 0..1. */
function tile(seed: number, firstCells: number, octaves: number) {
  const out = new Float32Array(SIZE * SIZE);
  let strength = 0.5;
  for (let o = 0, cells = firstCells; o < octaves; o++, cells *= 2, strength *= 0.5) {
    const next = random(seed + o * 101);
    const grid = Float32Array.from({ length: cells * cells }, next);
    for (let y = 0; y < SIZE; y++) {
      const gy = (y / SIZE) * cells;
      const y0 = Math.floor(gy);
      const ty = gy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const row0 = (y0 % cells) * cells;
      const row1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < SIZE; x++) {
        const gx = (x / SIZE) * cells;
        const x0 = Math.floor(gx);
        const tx = gx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const c0 = x0 % cells;
        const c1 = (x0 + 1) % cells;
        const top = grid[row0 + c0] * (1 - sx) + grid[row0 + c1] * sx;
        const low = grid[row1 + c0] * (1 - sx) + grid[row1 + c1] * sx;
        out[y * SIZE + x] += (top * (1 - sy) + low * sy) * strength;
      }
    }
  }
  return out;
}

function finish(data: Uint8Array): Texture {
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

let cloud: Texture | undefined;
/** Three independent cloudy patterns in red, green and blue. */
export function cloudNoise(): Texture {
  if (cloud) return cloud;
  const layers = [tile(11, 4, 6), tile(23, 8, 5), tile(47, 16, 4)];
  const data = new Uint8Array(SIZE * SIZE * 4).fill(255);
  layers.forEach((layer, channel) => {
    for (let i = 0; i < layer.length; i++) data[i * 4 + channel] = Math.min(255, layer[i] * 255);
  });
  return (cloud = finish(data));
}

let waves: Texture | undefined;
/** Slope of a choppy water surface, stored around 0.5 in red and green. */
export function waveSlopes(): Texture {
  if (waves) return waves;
  const height = tile(71, 8, 5);
  const data = new Uint8Array(SIZE * SIZE * 4).fill(255);
  const at = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const slope = (v: number) => Math.max(0, Math.min(255, 127.5 + v * 1500));
      data[i] = slope(at(x + 1, y) - at(x - 1, y));
      data[i + 1] = slope(at(x, y + 1) - at(x, y - 1));
      data[i + 2] = Math.min(255, at(x, y) * 255);
    }
  }
  return (waves = finish(data));
}
