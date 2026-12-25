// Picks how much detail this machine can draw. Starts from the graphics card's
// name, then Game.tsx lowers the resolution if frames still come out slowly.

export interface Quality {
  level: 'low' | 'high';
  /** Glow, vignette and smooth edges drawn as extra passes. */
  effects: boolean;
  shadowMap: number;
  /** Highest and lowest share of the screen's own resolution. */
  maxDpr: number;
  minDpr: number;
  smoke: number;
  rain: number;
  /** Tower camera: draw every n-th frame, at this many pixels per CSS pixel. */
  insetEvery: number;
  insetScale: number;
}

const HIGH: Quality = {
  level: 'high',
  effects: true,
  shadowMap: 2048,
  maxDpr: 1.5,
  minDpr: 0.7,
  smoke: 1,
  rain: 1800,
  insetEvery: 3,
  insetScale: 1.5,
};

const LOW: Quality = {
  level: 'low',
  effects: false,
  shadowMap: 1024,
  maxDpr: 1,
  minDpr: 0.55,
  smoke: 0.55,
  rain: 900,
  insetEvery: 5,
  insetScale: 1,
};

const WEAK = /swiftshader|llvmpipe|basic render|intel.*(hd|uhd) graphics|mali|adreno.*[2-5]\d\d|powervr|geforce (gt|mx)/i;

function detect(): Quality {
  // ?quality=low or ?quality=high in the address forces a level.
  const asked = new URLSearchParams(window.location.search).get('quality');
  if (asked === 'low') return LOW;
  if (asked === 'high') return HIGH;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return WEAK.test(name) ? LOW : HIGH;
  } catch {
    return LOW;
  }
}

export const quality = detect();
