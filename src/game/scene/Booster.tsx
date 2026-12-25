import { useFrame } from '@react-three/fiber';
import {
  CylinderCollider,
  RigidBody,
  useBeforePhysicsStep,
  type CollisionEnterPayload,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useRef } from 'react';
import type { Group } from 'three';
import { BOOSTER, DT } from '../config';
import { INERTIA } from '../flight';
import { readPilot, runtime } from '../runtime';
import { hit, PARKED_SPAWN, stepSim } from '../sim';
import { useGame } from '../store';
import { BoosterModel } from './BoosterModel';

const massProperties = {
  mass: BOOSTER.mass,
  centerOfMass: { x: 0, y: 0, z: 0 },
  principalAngularInertia: { x: INERTIA.lean, y: INERTIA.roll, z: INERTIA.lean },
  angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 },
};
const start = PARKED_SPAWN.position;

/** Seconds between the end of a run and the result panel, to see what happened. */
const RESULT_DELAY = 1.3;

export function Booster() {
  const body = useRef<RapierRigidBody>(null);
  const model = useRef<Group>(null);
  const endedFor = useRef(0);

  // Runs exactly 60 times per simulated second whatever the screen does.
  useBeforePhysicsStep(() => {
    const b = body.current;
    if (!b) return;
    if (runtime.respawn) {
      runtime.respawn = false;
      endedFor.current = 0;
      b.setTranslation(runtime.spawn.position, true);
      b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      b.setLinvel(runtime.spawn.velocity, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    const { sim } = runtime;
    const push = stepSim(
      sim,
      readPilot(),
      { position: b.translation(), velocity: b.linvel(), rotation: b.rotation(), spin: b.angvel() },
      DT,
    );
    // Rapier keeps added forces until they are cleared, so clear them first.
    b.resetForces(true);
    b.resetTorques(true);
    b.addForce(push.force, true);
    b.addTorque(push.torque, true);

    if (sim.phase === 'caught' || sim.phase === 'failed') {
      endedFor.current += DT;
      if (endedFor.current > RESULT_DELAY) useGame.getState().finish();
    }
  });

  useFrame(() => {
    model.current?.getWorldPosition(runtime.position);
    model.current?.getWorldQuaternion(runtime.rotation);
  });

  const onHit = ({ other }: CollisionEnterPayload) => {
    const kind = (other.rigidBodyObject?.userData as { kind?: Parameters<typeof hit>[1] })?.kind;
    if (kind) hit(runtime.sim, kind);
  };

  return (
    <RigidBody
      ref={body}
      colliders={false}
      canSleep={false}
      ccd
      position={[start.x, start.y, start.z]}
      onCollisionEnter={onHit}
    >
      <CylinderCollider
        args={[BOOSTER.height / 2, BOOSTER.radius]}
        massProperties={massProperties}
        friction={0.6}
        restitution={0.1}
      />
      <group ref={model}>
        <BoosterModel />
      </group>
    </RigidBody>
  );
}
