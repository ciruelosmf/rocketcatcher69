// State that changes every frame. It lives outside React on purpose, so that
// flying never causes a re-render and held keys are never dropped.

import { Quaternion, Vector3 } from 'three';
import { MISSIONS } from './config';
import { PARKED_SPAWN, parkedSim, type PilotInput, type Sim, type Spawn } from './sim';

/** Where the camera sits by default: seaward side in view, arms side-on. */
export const HOME_YAW = Math.atan2(-21, 40);

export const runtime = {
  sim: parkedSim(MISSIONS[0]) as Sim,
  spawn: PARKED_SPAWN as Spawn,
  /** Set to move the physics body to `spawn` on the next step. */
  respawn: true,
  /** Set to cut the camera instead of gliding to its new place. */
  cutCamera: true,
  keys: new Set<string>(),
  armKey: false,
  cameraYaw: HOME_YAW,
  /** Smoothed position and rotation of the booster as drawn on screen. */
  position: new Vector3(PARKED_SPAWN.position.x, PARKED_SPAWN.position.y, PARKED_SPAWN.position.z),
  rotation: new Quaternion(),
};

const pressed = (...codes: string[]) => codes.some((code) => runtime.keys.has(code));

/** Reads the keyboard and turns camera-relative keys into world directions. */
export function readPilot(): PilotInput {
  const right = Number(pressed('KeyD', 'ArrowRight')) - Number(pressed('KeyA', 'ArrowLeft'));
  const ahead = Number(pressed('KeyW', 'ArrowUp')) - Number(pressed('KeyS', 'ArrowDown'));
  const scale = right && ahead ? Math.SQRT1_2 : 1;
  const sin = Math.sin(runtime.cameraYaw);
  const cos = Math.cos(runtime.cameraYaw);
  const toggleArms = runtime.armKey;
  runtime.armKey = false;
  return {
    x: (right * cos - ahead * sin) * scale,
    z: (-right * sin - ahead * cos) * scale,
    thrust: pressed('Space'),
    toggleArms,
  };
}
