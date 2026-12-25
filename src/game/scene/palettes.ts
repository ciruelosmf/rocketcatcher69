import { Color, Vector3 } from 'three';
import type { SkyName } from '../config';

export interface Palette {
  zenith: Color;
  middle: Color;
  horizon: Color;
  /** Colour of the ground as reflected in steel. */
  bounce: Color;
  sun: Color;
  sunDirection: Vector3;
  /** Brightness of the disc itself. */
  sunDisc: number;
  sunLight: number;
  fill: number;
  environment: number;
  cloud: Color;
  cloudCover: number;
  stars: number;
  haze: number;
  sea: Color;
  /** Floodlights and lamps, 0 off to 1 full. */
  lamps: number;
  rain: boolean;
  exposure: number;
}

const c = (hex: string, strength = 1) => new Color(hex).multiplyScalar(strength);
const from = (azimuth: number, elevation: number) => {
  const a = (azimuth * Math.PI) / 180;
  const e = (elevation * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

export const PALETTES: Record<SkyName, Palette> = {
  golden: {
    zenith: c('#2c4f86', 0.75),
    middle: c('#b98f8a', 0.95),
    horizon: c('#ffb067', 1.25),
    bounce: c('#5b4a34', 0.5),
    sun: c('#ffb871'),
    sunDirection: from(52, 8),
    sunDisc: 26,
    sunLight: 4.2,
    fill: 1.3,
    environment: 1.3,
    cloud: c('#ffd2a6', 1.25),
    cloudCover: 0.5,
    stars: 0,
    haze: 0.0032,
    sea: c('#0c2a3d'),
    lamps: 0.15,
    rain: false,
    exposure: 1,
  },
  breeze: {
    zenith: c('#2f6fb5', 0.9),
    middle: c('#8fb6d2', 1),
    horizon: c('#f3dcb8', 1.15),
    bounce: c('#5d5a45', 0.6),
    sun: c('#ffe2b8'),
    sunDirection: from(64, 20),
    sunDisc: 30,
    sunLight: 4.4,
    fill: 1.2,
    environment: 1.1,
    cloud: c('#ffffff', 1.25),
    cloudCover: 0.62,
    stars: 0,
    haze: 0.0026,
    sea: c('#0b3a4d'),
    lamps: 0,
    rain: false,
    exposure: 0.95,
  },
  ember: {
    zenith: c('#1d2a55', 0.6),
    middle: c('#8d4a58', 0.85),
    horizon: c('#ff7a3c', 1.3),
    bounce: c('#3f2a22', 0.45),
    sun: c('#ff8a4a'),
    sunDirection: from(48, 3.5),
    sunDisc: 22,
    sunLight: 3.6,
    fill: 1.1,
    environment: 1.4,
    cloud: c('#ff9a6a', 1.2),
    cloudCover: 0.56,
    stars: 0.15,
    haze: 0.0036,
    sea: c('#0b1f33'),
    lamps: 0.45,
    rain: false,
    exposure: 1.05,
  },
  dusk: {
    zenith: c('#1a2140', 0.6),
    middle: c('#4a4a72', 0.7),
    horizon: c('#b3708a', 0.85),
    bounce: c('#26242c', 0.5),
    sun: c('#d99ab0'),
    sunDirection: from(44, 6),
    sunDisc: 3,
    sunLight: 1.7,
    fill: 1,
    environment: 1.4,
    cloud: c('#7d6f92', 0.9),
    cloudCover: 0.85,
    stars: 0.1,
    haze: 0.0052,
    sea: c('#0a1a2c'),
    lamps: 0.8,
    rain: false,
    exposure: 1.15,
  },
  night: {
    zenith: c('#070c1a', 0.6),
    middle: c('#101a2e', 0.7),
    horizon: c('#24344c', 0.7),
    bounce: c('#0a0d14', 0.5),
    sun: c('#a9c4ff'),
    sunDirection: from(38, 24),
    sunDisc: 2.5,
    sunLight: 0.75,
    fill: 0.35,
    environment: 1.1,
    cloud: c('#2b3850', 0.7),
    cloudCover: 0.8,
    stars: 0.5,
    haze: 0.0075,
    sea: c('#040a14'),
    lamps: 1,
    rain: true,
    exposure: 1.35,
  },
};
