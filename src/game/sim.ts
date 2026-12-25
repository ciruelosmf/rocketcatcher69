// One run of the game, advanced a fixed 1/60 s at a time.
// The browser and scripts/playtest.mjs both drive exactly this code.

import { ARMS, BOOSTER, FLIGHT, WORLD, type Mission } from './config.ts';
import {
  armContact,
  describeFailure,
  isBetweenArms,
  readTelemetry,
  scoreCatch,
  whyNotHold,
  type CatchResult,
  type FailCode,
  type Failure,
  type Telemetry,
} from './catch.ts';
import {
  clamp,
  flightForces,
  holdAttitude,
  stepThrottle,
  windAt,
  type BodyState,
  type Push,
  type Vec3,
} from './flight.ts';

export type SimPhase = 'parked' | 'flying' | 'caught' | 'failed';

export interface PilotInput {
  /** Wanted direction on the ground plane, already turned into world axes. */
  x: number;
  z: number;
  thrust: boolean;
  /** True for one step when the arm key was pressed. */
  toggleArms: boolean;
}

export interface Sim {
  phase: SimPhase;
  mission: Mission;
  time: number;
  throttle: number;
  /** Seconds of full thrust left. */
  fuel: number;
  windAngle: number;
  windSeed: number;
  wind: { x: number; z: number };
  /** 0 = open, 1 = closed. */
  arms: number;
  armsClosing: boolean;
  /** The arms are closing around the booster rather than on thin air. */
  clamping: boolean;
  /** The arms have hold of the booster and it can be lowered onto them. */
  holding: boolean;
  holdOffset: number;
  holdTilt: number;
  telemetry: Telemetry;
  notice: { text: string; time: number } | null;
  failure: Failure | null;
  result: CatchResult | null;
}

export interface Spawn {
  position: Vec3;
  velocity: Vec3;
}

export const REST_Y = WORLD.armTopY - BOOSTER.pinOffset;

const still: Telemetry = {
  height: 0,
  offX: 0,
  offZ: 0,
  offset: 0,
  driftX: 0,
  driftZ: 0,
  verticalSpeed: 0,
  drift: 0,
  tilt: 0,
};

/** Booster already resting in the arms, used behind the menu. */
export function parkedSim(mission: Mission): Sim {
  return {
    phase: 'parked',
    mission,
    time: 0,
    throttle: 0,
    fuel: mission.fuel,
    windAngle: 0,
    windSeed: 0,
    wind: { x: 0, z: 0 },
    arms: 1,
    armsClosing: true,
    clamping: true,
    holding: true,
    holdOffset: 0,
    holdTilt: 0,
    telemetry: { ...still },
    notice: null,
    failure: null,
    result: null,
  };
}

export const PARKED_SPAWN: Spawn = {
  position: { x: WORLD.catchX, y: REST_Y, z: WORLD.catchZ },
  velocity: { x: 0, y: 0, z: 0 },
};

export function startRun(mission: Mission, random: () => number = Math.random) {
  const angle = random() * Math.PI * 2;
  const distance = mission.startOffset * (0.4 + 0.6 * random());
  const sim: Sim = {
    ...parkedSim(mission),
    phase: 'flying',
    windAngle: random() * Math.PI * 2,
    windSeed: random() * 50,
    arms: 0,
    armsClosing: false,
    clamping: false,
    holding: false,
  };
  const spawn: Spawn = {
    position: {
      // Always on the open side, never above the tower.
      x: WORLD.catchX - Math.abs(Math.cos(angle)) * distance,
      y: mission.startHeight,
      z: WORLD.catchZ + Math.sin(angle) * distance,
    },
    velocity: { x: 0, y: -mission.startSpeed, z: 0 },
  };
  sim.telemetry = readTelemetry({
    ...spawn,
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    spin: { x: 0, y: 0, z: 0 },
  });
  return { sim, spawn };
}

export function fail(sim: Sim, code: FailCode) {
  if (sim.phase !== 'flying') return;
  const reason = sim.fuel <= 0 && code !== 'touch' && code !== 'tower' ? 'fuel' : code;
  sim.phase = 'failed';
  sim.failure = describeFailure(reason, sim.telemetry, sim.mission.limits);
}

/** Call when the booster touches something solid. */
export function hit(sim: Sim, what: 'tower' | 'arms' | 'mount' | 'ground') {
  if (sim.phase !== 'flying') return;
  const t = sim.telemetry;
  // Coming down on top of an arm always ends the run, a gentle nudge from the
  // side does not.
  const fromAbove = t.height > BOOSTER.pinOffset + BOOSTER.height / 2 - 0.4;
  if (what === 'arms' && !fromAbove && t.drift < ARMS.safeBump) {
    sim.notice = { text: 'Careful, that was an arm', time: sim.time };
    return;
  }
  fail(sim, what);
}

/** The arms are solid unless they are wrapped around the booster. */
export const armsAreSolid = (sim: Sim) => !sim.clamping && !sim.holding;

export const armAngle = (sim: Sim) => (1 - sim.arms) * ARMS.openAngle;

function stepArms(sim: Sim, toggle: boolean, dt: number) {
  const t = sim.telemetry;
  if (toggle && !sim.holding) sim.armsClosing = !sim.armsClosing;

  const between = isBetweenArms(t);
  if (sim.armsClosing && between && sim.arms < 0.5) sim.clamping = true;
  if (sim.clamping && !sim.holding && (!between || (!sim.armsClosing && sim.arms <= 0))) {
    sim.clamping = false;
  }

  if (!sim.armsClosing) {
    sim.arms = Math.max(0, sim.arms - dt / ARMS.openTime);
    return;
  }

  // The booster's own body stops the arms until it has been centred.
  const limit = sim.clamping ? armContact(t) : 1;
  sim.arms = Math.min(Math.max(sim.arms, limit), sim.arms + dt / ARMS.closeTime, 1);
  if (sim.holding) sim.arms = Math.min(sim.arms, Math.max(limit, 0));

  if (sim.clamping && !sim.holding && sim.arms >= limit) {
    const problem = whyNotHold(t, sim.mission.limits);
    if (problem) {
      sim.armsClosing = false;
      sim.notice = { text: problem, time: sim.time };
    } else {
      sim.holding = true;
      sim.holdOffset = t.offset;
      sim.holdTilt = t.tilt;
    }
  }
}

/** Advances the run one step and returns what to push the booster with. */
export function stepSim(sim: Sim, input: PilotInput, body: BodyState, dt: number): Push {
  const t = (sim.telemetry = readTelemetry(body));
  const { position: p, velocity: v } = body;

  if (sim.phase === 'parked' || sim.phase === 'caught') {
    sim.throttle = stepThrottle(sim.throttle, 0, dt);
    sim.arms = Math.min(1, sim.arms + dt / ARMS.closeTime);
    // Pins on the rails: a stiff spring takes the weight.
    return {
      force: {
        x: -t.offX * 60 - v.x * 14,
        y: FLIGHT.gravity * BOOSTER.mass + (REST_Y - p.y) * 90 - v.y * 14,
        z: -t.offZ * 60 - v.z * 14,
      },
      torque: holdAttitude(body, 0, 0),
    };
  }

  if (sim.phase === 'failed') {
    sim.throttle = stepThrottle(sim.throttle, 0, dt);
    return {
      force: { x: -v.x * 0.1, y: -FLIGHT.dragVertical * v.y * Math.abs(v.y), z: -v.z * 0.1 },
      torque: { x: 0, y: 0, z: 0 },
    };
  }

  sim.time += dt;
  sim.throttle = stepThrottle(sim.throttle, input.thrust && sim.fuel > 0 ? 1 : 0, dt);
  sim.fuel = Math.max(0, sim.fuel - sim.throttle * dt);
  sim.wind = windAt(sim.mission, sim.windAngle, sim.windSeed, sim.time);
  stepArms(sim, input.toggleArms, dt);

  const steer = sim.holding ? { x: 0, z: 0 } : { x: input.x, z: input.z };
  const push = flightForces(body, steer, sim.throttle, sim.wind, sim.mission.assist);

  if (sim.holding) {
    push.force.x += -t.offX * 20 - v.x * 8;
    push.force.z += -t.offZ * 20 - v.z * 8;

    if (t.height <= 0) {
      const touchSpeed = Math.max(0, -t.verticalSpeed);
      if (touchSpeed <= sim.mission.limits.touch) {
        sim.phase = 'caught';
        sim.result = scoreCatch(sim.mission, {
          touchSpeed,
          offset: sim.holdOffset,
          tilt: sim.holdTilt,
          fuelLeft: sim.fuel / sim.mission.fuel,
          time: sim.time,
        });
      } else {
        fail(sim, 'touch');
      }
    }
  } else if (t.height < -1 && t.offset < 3) {
    fail(sim, 'missed');
  } else if (
    t.offset > WORLD.corridor.radius ||
    p.y > WORLD.corridor.ceiling
  ) {
    fail(sim, 'corridor');
  }

  return push;
}

/** 0..1, how close the booster is to the arms. Used by camera and effects. */
export const approach = (t: Telemetry) =>
  1 - clamp((Math.hypot(t.height, t.offset) - 3) / 16, 0, 1);
