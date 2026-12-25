// Every number that shapes how the game feels lives here.
// 1 world unit is roughly 10 metres. Ground is y = 0.
// No three/react imports: scripts/playtest.mjs runs this file directly in Node.

export const DT = 1 / 60;

const deg = (d: number) => (d * Math.PI) / 180;

export const BOOSTER = {
  height: 7.1,
  radius: 0.45,
  mass: 1,
  /** Height of the catch pins above the booster's centre. */
  pinOffset: 2.9,
};

export const WORLD = {
  /** Where the booster has to end up, and the height the pins rest at. */
  catchX: -3.8,
  catchZ: 0,
  armTopY: 11,
  tower: { half: 0.85, height: 16 },
  mount: { radius: 1.35, height: 2.2 },
  /** Leaving this volume ends the run. */
  corridor: { radius: 45, ceiling: 78 },
};

export const ARMS = {
  hingeX: -0.95,
  /** Distance of each arm's centre line from the booster axis when closed. */
  hingeZ: 0.75,
  length: 5,
  thickness: 0.4,
  height: 0.7,
  openAngle: deg(35),
  closeTime: 0.45,
  openTime: 0.6,
  /** Brushing the side of an arm slower than this only bounces the booster. */
  safeBump: 1.5,
};

export const FLIGHT = {
  gravity: 4,
  /** Full thrust as a multiple of gravity. */
  thrustToWeight: 2,
  spoolUp: 6,
  spoolDown: 7,
  maxLean: deg(18),
  /** How crisply the autopilot reaches the lean it wants (rad/s). */
  attitude: 8,
  /** Sideways speed the autopilot holds while a key is down. */
  driftSpeed: 2.2,
  driftGain: 1.1,
  dragVertical: 0.0156,
  dragHorizontal: 0.5,
  /** Grid fin steering, works with the engine off and grows with fall speed. */
  finSteering: 0.2,
};

/** The arms only hold the booster while the pins are this far above them. */
export const CATCH_WINDOW = { min: 0, max: 2.4 };

export interface Limits {
  touch: number;
  drift: number;
  offset: number;
  /** degrees */
  tilt: number;
}

export type SkyName = 'golden' | 'breeze' | 'ember' | 'dusk' | 'night';

export interface Mission {
  id: string;
  name: string;
  brief: string;
  sky: SkyName;
  startHeight: number;
  startSpeed: number;
  startOffset: number;
  /** Seconds of full thrust. */
  fuel: number;
  wind: number;
  gust: number;
  /** 1 = the autopilot fully manages drift, lower = more manual. */
  assist: number;
  limits: Limits;
  multiplier: number;
}

export const MISSIONS: Mission[] = [
  {
    id: 'calm',
    name: 'Calm evening',
    brief: 'No wind and plenty of fuel. Learn to slow down early.',
    sky: 'golden',
    startHeight: 46,
    startSpeed: 7,
    startOffset: 5,
    fuel: 22,
    wind: 0,
    gust: 0,
    assist: 1,
    limits: { touch: 2.4, drift: 1.4, offset: 1.1, tilt: 12 },
    multiplier: 1,
  },
  {
    id: 'breeze',
    name: 'Sea breeze',
    brief: 'A steady wind pushes the booster. Check the arrow and lean into it.',
    sky: 'breeze',
    startHeight: 48,
    startSpeed: 8,
    startOffset: 6,
    fuel: 20,
    wind: 0.2,
    gust: 0,
    assist: 1,
    limits: { touch: 2.2, drift: 1.3, offset: 1.05, tilt: 12 },
    multiplier: 1.25,
  },
  {
    id: 'fumes',
    name: 'Low fuel',
    brief: 'Almost half the fuel and a faster fall. Save the burn for the end.',
    sky: 'ember',
    startHeight: 52,
    startSpeed: 10,
    startOffset: 6,
    fuel: 12,
    wind: 0.15,
    gust: 0,
    assist: 1,
    limits: { touch: 2.1, drift: 1.2, offset: 1, tilt: 11 },
    multiplier: 1.5,
  },
  {
    id: 'gusts',
    name: 'Gusts',
    brief: 'The wind comes in bursts. Wait for a lull before you close the arms.',
    sky: 'dusk',
    startHeight: 54,
    startSpeed: 11,
    startOffset: 7,
    fuel: 15,
    wind: 0.25,
    gust: 0.4,
    assist: 0.95,
    limits: { touch: 2, drift: 1.1, offset: 0.95, tilt: 10 },
    multiplier: 2,
  },
  {
    id: 'storm',
    name: 'Night storm',
    brief: 'Dark, rain, hard gusts, little fuel and tight limits.',
    sky: 'night',
    startHeight: 56,
    startSpeed: 12,
    startOffset: 8,
    fuel: 13,
    wind: 0.3,
    gust: 0.6,
    assist: 0.9,
    limits: { touch: 1.8, drift: 1, offset: 0.9, tilt: 10 },
    multiplier: 2.5,
  },
];

export const SCORE = {
  catch: 1000,
  touch: 500,
  centre: 300,
  upright: 200,
  fuel: 500,
  /** Points before the mission multiplier. */
  twoStars: 1600,
  threeStars: 1900,
};
