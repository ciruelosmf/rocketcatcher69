// Flight model: turns what the pilot asks for into a force and a torque.
// Pure functions, no engine imports, so the playtest script runs the same code.

import { BOOSTER, FLIGHT, type Mission } from './config.ts';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat extends Vec3 {
  w: number;
}

export interface BodyState {
  position: Vec3;
  velocity: Vec3;
  rotation: Quat;
  spin: Vec3;
}

export interface Push {
  force: Vec3;
  torque: Vec3;
}

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Moment of inertia of the booster, treated as a solid cylinder. */
export const INERTIA = {
  lean: (BOOSTER.mass * (3 * BOOSTER.radius ** 2 + BOOSTER.height ** 2)) / 12,
  roll: (BOOSTER.mass * BOOSTER.radius ** 2) / 2,
};

/** The direction the nose points, in world space. */
export function noseDirection(q: Quat): Vec3 {
  return {
    x: 2 * (q.x * q.y - q.w * q.z),
    y: 1 - 2 * (q.x * q.x + q.z * q.z),
    z: 2 * (q.y * q.z + q.w * q.x),
  };
}

export function windAt(mission: Mission, angle: number, seed: number, time: number) {
  const burst = Math.max(0, Math.sin(time * 0.9 + seed) * Math.sin(time * 2.3));
  const strength = mission.wind + mission.gust * burst;
  return { x: Math.cos(angle) * strength, z: Math.sin(angle) * strength };
}

export function stepThrottle(throttle: number, wanted: number, dt: number) {
  return throttle + clamp(wanted - throttle, -FLIGHT.spoolDown * dt, FLIGHT.spoolUp * dt);
}

/** Torque that turns the nose towards (leanX, leanZ) and stops any roll. */
export function holdAttitude(body: BodyState, leanX: number, leanZ: number): Vec3 {
  const nose = noseDirection(body.rotation);
  const stiffness = FLIGHT.attitude ** 2;
  const damping = 2 * FLIGHT.attitude;
  const yaw = 2 * body.rotation.y * Math.sign(body.rotation.w || 1);
  return {
    x: INERTIA.lean * (stiffness * (leanZ - nose.z) - damping * body.spin.x),
    y: INERTIA.roll * (-9 * yaw - 6 * body.spin.y),
    z: INERTIA.lean * (stiffness * (nose.x - leanX) - damping * body.spin.z),
  };
}

/**
 * @param steer  wanted direction on the ground plane, each axis -1..1
 */
export function flightForces(
  body: BodyState,
  steer: { x: number; z: number },
  throttle: number,
  wind: { x: number; z: number },
  assist: number,
): Push {
  const v = body.velocity;

  // Autopilot: a held key asks for a drift speed, no key asks for zero drift.
  const wanted = (key: number, speed: number) =>
    clamp(
      (1 - assist) * key + assist * FLIGHT.driftGain * (key * FLIGHT.driftSpeed - speed),
      -1,
      1,
    );
  let leanX = wanted(steer.x, v.x);
  let leanZ = wanted(steer.z, v.z);
  const length = Math.max(1, Math.hypot(leanX, leanZ));
  leanX = (leanX / length) * Math.sin(FLIGHT.maxLean);
  leanZ = (leanZ / length) * Math.sin(FLIGHT.maxLean);

  const nose = noseDirection(body.rotation);
  const thrust = throttle * FLIGHT.thrustToWeight * FLIGHT.gravity * BOOSTER.mass;
  const fins = FLIGHT.finSteering * Math.abs(v.y) * FLIGHT.gravity;

  return {
    force: {
      x: nose.x * (thrust + fins) - v.x * FLIGHT.dragHorizontal + wind.x,
      y: nose.y * thrust - FLIGHT.dragVertical * v.y * Math.abs(v.y),
      z: nose.z * (thrust + fins) - v.z * FLIGHT.dragHorizontal + wind.z,
    },
    torque: holdAttitude(body, leanX, leanZ),
  };
}
