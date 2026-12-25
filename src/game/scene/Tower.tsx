import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useRef } from 'react';
import { ARMS, WORLD } from '../config';
import { runtime } from '../runtime';
import { armAngle, armsAreSolid } from '../sim';
import { ArmModel, MountModel, TowerModel } from './TowerModel';

/** Everything the booster can hit, with the visible models attached. */
export function Tower() {
  const { tower, mount } = WORLD;
  return (
    <>
      <RigidBody type="fixed" colliders={false} userData={{ kind: 'ground' }}>
        <CuboidCollider args={[100, 0.5, 100]} position={[0, -0.5, 0]} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} userData={{ kind: 'tower' }}>
        <CuboidCollider
          args={[tower.half, tower.height / 2, tower.half]}
          position={[0, tower.height / 2, 0]}
        />
        <TowerModel />
      </RigidBody>
      <RigidBody
        type="fixed"
        colliders={false}
        userData={{ kind: 'mount' }}
        position={[WORLD.catchX, 0, WORLD.catchZ]}
      >
        <CylinderCollider args={[mount.height / 2, mount.radius]} position={[0, mount.height / 2, 0]} />
        <MountModel />
      </RigidBody>
      <Arm side={1} />
      <Arm side={-1} />
    </>
  );
}

function Arm({ side }: { side: 1 | -1 }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);

  useBeforePhysicsStep(() => {
    const half = (armAngle(runtime.sim) * side) / 2;
    body.current?.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    const solid = armsAreSolid(runtime.sim);
    if (collider.current && collider.current.isEnabled() !== solid) {
      collider.current.setEnabled(solid);
    }
  });

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[ARMS.hingeX, WORLD.armTopY - ARMS.height / 2, ARMS.hingeZ * side]}
      userData={{ kind: 'arms' }}
    >
      <CuboidCollider
        ref={collider}
        args={[ARMS.length / 2, ARMS.height / 2, ARMS.thickness / 2]}
        position={[-ARMS.length / 2, 0, 0]}
      />
      <ArmModel side={side} />
    </RigidBody>
  );
}
