// Plays the real game logic with a simulated pilot and prints how often it wins.
// Use it after changing numbers in src/game/config.ts:  npm run playtest
//
// The pilot sees the booster late, only presses keys fully on or off, and
// misjudges distances, so its win rate says how hard a mission is.
//
//   npm run playtest              all missions, 50 runs each
//   npm run playtest -- 20        fewer runs
//   npm run playtest -- average   only one pilot (good, average or beginner)
//   npm run playtest -- --steps   check that frame rate does not change a flight
//   npm run playtest -- --set FLIGHT.driftSpeed=2.5   try a value without editing

import RAPIER from '@dimforge/rapier3d-compat';
import { ARMS, BOOSTER, DT, FLIGHT, MISSIONS, WORLD } from '../src/game/config.ts';
import { INERTIA } from '../src/game/flight.ts';
import { armAngle, armsAreSolid, hit, startRun, stepSim } from '../src/game/sim.ts';

const PILOTS = [
  { name: 'good', delay: 0.2, error: 0.2 },
  { name: 'average', delay: 0.3, error: 0.5 },
  { name: 'beginner', delay: 0.4, error: 0.8 },
];

function seededRandom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildWorld(spawn) {
  const world = new RAPIER.World({ x: 0, y: -FLIGHT.gravity, z: 0 });
  world.timestep = DT;
  const kinds = new Map();
  const solid = (desc, kind, body) => {
    const collider = world.createCollider(desc, body);
    kinds.set(collider.handle, kind);
    return collider;
  };

  const { tower, mount } = WORLD;
  solid(RAPIER.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.5, 0), 'ground');
  solid(
    RAPIER.ColliderDesc.cuboid(tower.half, tower.height / 2, tower.half).setTranslation(0, tower.height / 2, 0),
    'tower',
  );
  solid(
    RAPIER.ColliderDesc.cylinder(mount.height / 2, mount.radius).setTranslation(WORLD.catchX, mount.height / 2, 0),
    'mount',
  );

  const arms = [1, -1].map((side) => {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        ARMS.hingeX,
        WORLD.armTopY - ARMS.height / 2,
        ARMS.hingeZ * side,
      ),
    );
    const collider = solid(
      RAPIER.ColliderDesc.cuboid(ARMS.length / 2, ARMS.height / 2, ARMS.thickness / 2)
        .setTranslation(-ARMS.length / 2, 0, 0)
        .setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL),
      'arms',
      body,
    );
    return { side, body, collider };
  });

  const booster = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.position.x, spawn.position.y, spawn.position.z)
      .setLinvel(spawn.velocity.x, spawn.velocity.y, spawn.velocity.z)
      .setCanSleep(false),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cylinder(BOOSTER.height / 2, BOOSTER.radius)
      .setMassProperties(
        BOOSTER.mass,
        { x: 0, y: 0, z: 0 },
        { x: INERTIA.lean, y: INERTIA.roll, z: INERTIA.lean },
        { x: 0, y: 0, z: 0, w: 1 },
      )
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    booster,
  );
  return { world, booster, arms, kinds, events: new RAPIER.EventQueue(true) };
}

function moveArms(arms, sim) {
  for (const { side, body, collider } of arms) {
    const half = (armAngle(sim) * side) / 2;
    body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    collider.setEnabled(armsAreSolid(sim));
  }
}

function physicsStep(game, sim, input) {
  const { world, booster, arms, kinds, events } = game;
  const push = stepSim(
    sim,
    input,
    { position: booster.translation(), velocity: booster.linvel(), rotation: booster.rotation(), spin: booster.angvel() },
    DT,
  );
  booster.resetForces(true);
  booster.resetTorques(true);
  booster.addForce(push.force, true);
  booster.addTorque(push.torque, true);
  moveArms(arms, sim);
  world.step(events);
  events.drainCollisionEvents((a, b, started) => {
    if (started) hit(sim, kinds.get(a) ?? kinds.get(b));
  });
}

function makePilot({ delay, error }, random) {
  const lag = Math.round(delay / DT);
  const seen = [];
  const keys = { x: 0, z: 0, thrust: false };
  const brake = 1 / (2 * FLIGHT.gravity * Math.tan(FLIGHT.maxLean));
  const wobble = () => 1 + error * (random() - 0.5);

  return (sim, step, velocity) => {
    const t = sim.telemetry;
    seen.push({ ...t, vx: velocity.x, vz: velocity.z, arms: sim.arms });
    let toggleArms = false;
    if (step % 6 === 0) {
      const s = seen[Math.max(0, seen.length - 1 - lag)];
      // Push towards the target, then let go and trust the autopilot to brake.
      const steer = (distance, speed) => {
        const short = distance * wobble() - speed * (delay + 0.25) - speed * Math.abs(speed) * brake;
        return Math.abs(short) > 0.45 && Math.sign(short) === Math.sign(distance) ? Math.sign(short) : 0;
      };
      keys.x = steer(-s.offX, s.vx);
      keys.z = steer(-s.offZ, s.vz);

      let speed = -Math.min(10, 0.3 * Math.max(0, s.height - 1.8) + 0.8) * wobble();
      if (!sim.holding) {
        // Line up while the engines are still above the arms.
        if (s.height > 6.5) speed = -Math.min(10, 0.45 * Math.max(0, s.height - 9) + (s.offset > 0.7 ? -0.1 : 0.9)) * wobble();
        else if (s.offset > 1.1) speed = 0.3;
        if (s.height < 1) speed = 0.5;
      }
      keys.thrust = s.verticalSpeed < speed;

      const good =
        s.height < 2.1 && s.height > 0.3 && s.offset < 0.8 && s.drift < 0.9 && s.verticalSpeed > -1.4;
      if (!sim.armsClosing && sim.arms <= 0 && good) toggleArms = true;
      if (sim.armsClosing && !sim.clamping && sim.arms >= 1) toggleArms = true;
    }
    return { x: keys.x, z: keys.z, thrust: keys.thrust, toggleArms };
  };
}

function play(mission, pilotSpec, seed) {
  const random = seededRandom(seed * 7919 + 13);
  const { sim, spawn } = startRun(mission, random);
  const game = buildWorld(spawn);
  const pilot = makePilot(pilotSpec, random);
  let retries = 0;
  let wasClosing = false;
  for (let i = 0; i < 90 / DT && sim.phase === 'flying'; i++) {
    physicsStep(game, sim, pilot(sim, i, game.booster.linvel()));
    if (wasClosing && !sim.armsClosing) retries++;
    wasClosing = sim.armsClosing;
  }
  game.world.free();
  game.events.free();
  return { sim, retries };
}

function report(runs, pilots) {
  for (const pilot of pilots) {
    console.log(`\n${pilot.name} pilot (reacts in ${pilot.delay} s)`);
    for (const mission of MISSIONS) {
      const wins = [];
      const losses = {};
      for (let i = 0; i < runs; i++) {
        const { sim, retries } = play(mission, pilot, i);
        if (sim.result) wins.push({ ...sim.result, retries });
        else losses[sim.failure?.code ?? 'timeout'] = (losses[sim.failure?.code ?? 'timeout'] ?? 0) + 1;
      }
      const mean = (f) => (wins.length ? wins.reduce((s, w) => s + f(w), 0) / wins.length : 0);
      const stars = [1, 2, 3].map((s) => wins.filter((w) => w.stars === s).length).join('/');
      console.log(
        `  ${mission.name.padEnd(13)}${String(Math.round((100 * wins.length) / runs)).padStart(4)}%` +
          `  ${mean((w) => w.time).toFixed(1)}s  score ${Math.round(mean((w) => w.subtotal))}` +
          `  stars ${stars}  reopened ${mean((w) => w.retries).toFixed(1)}  lost ${JSON.stringify(losses)}`,
      );
    }
  }
}

/** Replays one flight at several screen refresh rates, as the browser would. */
function compareFrameRates() {
  const script = (time) => ({
    x: time > 1 && time < 2.2 ? 1 : 0,
    z: time > 3 && time < 3.6 ? -1 : 0,
    thrust: time > 2.5 && time < 5,
    toggleArms: false,
  });
  const ends = [30, 60, 144].map((fps) => {
    const { sim, spawn } = startRun(MISSIONS[1], seededRandom(5));
    const game = buildWorld(spawn);
    let clock = 0;
    let steps = 0;
    for (let frame = 0; steps < 330; frame++) {
      clock += 1 / fps;
      while (clock >= DT && steps < 330) {
        physicsStep(game, sim, script(steps * DT));
        clock -= DT;
        steps++;
      }
    }
    const p = game.booster.translation();
    return `${fps} fps -> x ${p.x.toFixed(4)}  y ${p.y.toFixed(4)}  z ${p.z.toFixed(4)}`;
  });
  console.log(ends.join('\n'));
  const same = new Set(ends.map((e) => e.split('->')[1])).size === 1;
  console.log(same ? 'Same flight at every frame rate.' : 'FLIGHTS DIFFER');
  if (!same) process.exitCode = 1;
}

await RAPIER.init();
const args = process.argv.slice(2);
args.forEach((arg, i) => {
  if (arg !== '--set') return;
  const [path, value] = args[i + 1].split('=');
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], { FLIGHT, ARMS, MISSIONS, WORLD });
  if (typeof target?.[last] !== 'number') throw new Error(`No number called ${path} in config.ts`);
  target[last] = Number(value);
});
if (args.includes('--steps')) compareFrameRates();
else {
  const chosen = PILOTS.filter((p) => args.includes(p.name));
  report(Number(args.find((a) => /^\d+$/.test(a))) || 50, chosen.length ? chosen : PILOTS);
}
