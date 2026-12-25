// The rules of the catch: when the arms can hold the booster, why a run
// failed, and what a catch is worth. Pure functions, like flight.ts.

import { ARMS, BOOSTER, CATCH_WINDOW, SCORE, WORLD, type Limits, type Mission } from './config.ts';
import { clamp, noseDirection, type BodyState } from './flight.ts';

export interface Telemetry {
  /** Catch pins above the top of the arms. Zero means resting on them. */
  height: number;
  /** Booster position relative to the catch point. */
  offX: number;
  offZ: number;
  offset: number;
  driftX: number;
  driftZ: number;
  verticalSpeed: number;
  drift: number;
  /** degrees */
  tilt: number;
}

export type FailCode =
  | 'touch'
  | 'tower'
  | 'arms'
  | 'missed'
  | 'mount'
  | 'ground'
  | 'fuel'
  | 'corridor';

export interface Failure {
  code: FailCode;
  title: string;
  detail: string;
  tip: string;
}

export interface CatchResult {
  parts: { label: string; note: string; points: number; max: number }[];
  subtotal: number;
  multiplier: number;
  total: number;
  stars: 1 | 2 | 3;
  time: number;
}

export function readTelemetry(body: BodyState): Telemetry {
  const { position: p, velocity: v } = body;
  const offX = p.x - WORLD.catchX;
  const offZ = p.z - WORLD.catchZ;
  return {
    height: p.y + BOOSTER.pinOffset - WORLD.armTopY,
    offX,
    offZ,
    offset: Math.hypot(offX, offZ),
    driftX: v.x,
    driftZ: v.z,
    verticalSpeed: v.y,
    drift: Math.hypot(v.x, v.z),
    tilt: (Math.acos(clamp(noseDirection(body.rotation).y, -1, 1)) * 180) / Math.PI,
  };
}

/** Is any part of the booster in the space the arms sweep? */
export function isBetweenArms(t: Telemetry): boolean {
  const base = t.height - BOOSTER.pinOffset - BOOSTER.height / 2;
  const top = t.height - BOOSTER.pinOffset + BOOSTER.height / 2;
  const x = t.offX + WORLD.catchX;
  return (
    base < 0 &&
    top > -ARMS.height &&
    x < ARMS.hingeX + BOOSTER.radius &&
    x > ARMS.hingeX - ARMS.length - BOOSTER.radius &&
    Math.abs(t.offZ) < 1.9
  );
}

/** How far the arms can close (0..1) before they touch the booster. */
export function armContact(t: Telemetry): number {
  const reach = Math.max(0.5, ARMS.hingeX - (t.offX + WORLD.catchX));
  const innerFace = ARMS.hingeZ - ARMS.thickness / 2;
  const angle = Math.atan((Math.abs(t.offZ) + BOOSTER.radius - innerFace) / reach);
  return clamp(1 - angle / ARMS.openAngle, 0, 1);
}

/** Null when the arms can take hold, otherwise the reason they can't. */
export function whyNotHold(t: Telemetry, limits: Limits): string | null {
  if (t.height > CATCH_WINDOW.max) return 'Too high, lower it between the arms';
  if (t.height < CATCH_WINDOW.min) return 'Too low, the pins are under the arms';
  if (t.offset > limits.offset) return 'Off centre';
  if (t.drift > limits.drift) return 'Drifting too fast';
  if (t.tilt > limits.tilt) return 'Leaning too much';
  return null;
}

const n = (v: number) => v.toFixed(1);

export function describeFailure(code: FailCode, t: Telemetry, limits: Limits): Failure {
  const speed = Math.abs(t.verticalSpeed);
  switch (code) {
    case 'touch':
      return {
        code,
        title: 'Too hard on the arms',
        detail: `Touched at ${n(speed)}, limit ${n(limits.touch)}.`,
        tip: 'Once the arms hold it, tap Space to ease it down.',
      };
    case 'tower':
      return {
        code,
        title: 'Hit the tower',
        detail:
          t.drift > 0.5
            ? `Drifting at ${n(t.drift)} when it hit.`
            : `Came down on it at ${n(speed)}.`,
        tip: 'Line up while you are still above the tower, then go down.',
      };
    case 'arms':
      return {
        code,
        title: 'Hit the arms',
        detail: `${n(t.offset)} off centre, coming down at ${n(speed)}.`,
        tip: 'Arms open and centred before you go in between them.',
      };
    case 'missed':
      return {
        code,
        title: 'Dropped past the arms',
        detail: `The pins went under the arms at ${n(speed)}.`,
        tip: 'Slow down earlier and press E while the pins are just above the arms.',
      };
    case 'mount':
      return {
        code,
        title: 'Hit the launch mount',
        detail: `Came down at ${n(speed)}.`,
        tip: 'Close the arms before the booster drops this low.',
      };
    case 'fuel':
      return {
        code,
        title: 'Out of fuel',
        detail: 'The engines had nothing left to burn.',
        tip: 'Let it fall first. One late burn uses less than hovering.',
      };
    case 'corridor':
      return {
        code,
        title: 'Left the flight area',
        detail: 'The booster flew too far from the tower.',
        tip: 'Use the target at the bottom right to steer back.',
      };
    default:
      return {
        code: 'ground',
        title: 'Hit the ground',
        detail: `Came down at ${n(speed)}, ${n(t.offset)} from the arms.`,
        tip: 'Start the burn earlier and steer while you fall.',
      };
  }
}

export function scoreCatch(
  mission: Mission,
  run: { touchSpeed: number; offset: number; tilt: number; fuelLeft: number; time: number },
): CatchResult {
  const { limits } = mission;
  const share = (value: number, limit: number) => clamp(1 - value / limit, 0, 1);
  const part = (label: string, note: string, max: number, ratio: number) => ({
    label,
    note,
    max,
    points: Math.round(max * ratio),
  });

  const parts = [
    part('Catch', '', SCORE.catch, 1),
    part('Soft touch', n(run.touchSpeed), SCORE.touch, share(run.touchSpeed, limits.touch)),
    part('Centring', `${n(run.offset)} off`, SCORE.centre, share(run.offset, limits.offset)),
    part('Upright', `${n(run.tilt)}°`, SCORE.upright, share(run.tilt, limits.tilt)),
    part('Fuel left', `${Math.round(run.fuelLeft * 100)}%`, SCORE.fuel, clamp(run.fuelLeft, 0, 1)),
  ];
  const subtotal = parts.reduce((sum, p) => sum + p.points, 0);
  return {
    parts,
    subtotal,
    multiplier: mission.multiplier,
    total: Math.round(subtotal * mission.multiplier),
    stars: subtotal >= SCORE.threeStars ? 3 : subtotal >= SCORE.twoStars ? 2 : 1,
    time: run.time,
  };
}
