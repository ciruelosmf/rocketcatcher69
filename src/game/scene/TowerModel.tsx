import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CylinderGeometry, LatheGeometry, MeshStandardMaterial, Vector2, type MeshBasicMaterial } from 'three';
import { ARMS, WORLD } from '../config';
import { beam, box, merge, pipe } from './shapes';
import { hazardTexture } from './textures';

const HALF = WORLD.tower.half;
const TALL = WORLD.tower.height;

const paint = {
  frame: new MeshStandardMaterial({ color: '#858990', metalness: 0.4, roughness: 0.55 }),
  dark: new MeshStandardMaterial({ color: '#3d4148', metalness: 0.4, roughness: 0.5 }),
  rail: new MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.6, roughness: 0.42 }),
  concrete: new MeshStandardMaterial({ color: '#8b8780', roughness: 0.92 }),
};

function buildTower() {
  const frame = [];
  const dark = [];
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [x, z] of corners) {
    frame.push(box([0.2, TALL, 0.2], [x * HALF, TALL / 2, z * HALF]));
  }
  const levels = 9;
  const step = TALL / levels;
  for (let level = 0; level < levels; level++) {
    const low = level * step;
    const high = low + step;
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      frame.push(beam([x * HALF, high - 0.05, z * HALF], [nx * HALF, high - 0.05, nz * HALF], 0.13));
      frame.push(beam([x * HALF, low, z * HALF], [nx * HALF, high, nz * HALF], 0.075));
      frame.push(beam([nx * HALF, low, nz * HALF], [x * HALF, high, z * HALF], 0.075));
    });
    dark.push(box([HALF * 1.7, 0.05, HALF * 1.7], [0, high - 0.1, 0]));
  }
  // Lift shaft and fuel lines inside the frame.
  dark.push(box([0.62, TALL - 0.6, 0.62], [0.25, TALL / 2, -0.2]));
  for (const z of [0.35, 0.52, 0.69]) dark.push(pipe([0.55, 0, z], [0.55, TALL - 1, z], 0.06));
  // Rails the arm carriage rides on.
  for (const z of [-0.6, 0.6]) dark.push(box([0.12, TALL - 0.4, 0.14], [-HALF - 0.12, TALL / 2, z]));

  // Crown with the hoist and lightning rod.
  dark.push(box([2.1, 0.16, 2.1], [0, TALL + 0.08, 0]));
  dark.push(box([1.0, 0.62, 0.9], [0.2, TALL + 0.47, 0]));
  frame.push(beam([-1.5, TALL + 0.5, 0], [1.3, TALL + 0.5, 0], 0.16));
  frame.push(pipe([0.2, TALL + 0.7, 0.2], [0.2, TALL + 2.4, 0.2], 0.03));
  for (const [x, z] of corners) {
    frame.push(beam([x, TALL + 0.16, z], [x, TALL + 0.5, z], 0.03));
  }
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i];
    const [nx, nz] = corners[(i + 1) % 4];
    frame.push(beam([x, TALL + 0.5, z], [nx, TALL + 0.5, nz], 0.03));
  }
  // Hoist cables down to the carriage.
  for (const z of [-0.35, 0.35]) dark.push(pipe([-1.2, TALL + 0.45, z], [-1.2, WORLD.armTopY + 0.4, z], 0.025, 5));

  // The carriage wraps the tower and holds the hinges.
  const y = WORLD.armTopY - ARMS.height / 2;
  const carriage = [];
  for (const dy of [-0.75, 0.75]) {
    carriage.push(box([0.2, 0.22, 2.5], [-HALF - 0.22, y + dy, 0]));
    carriage.push(box([2.3, 0.18, 0.18], [0, y + dy, HALF + 0.24]));
    carriage.push(box([2.3, 0.18, 0.18], [0, y + dy, -HALF - 0.24]));
  }
  for (const z of [-1.15, -0.4, 0.4, 1.15]) {
    carriage.push(box([0.18, 1.6, 0.16], [-HALF - 0.22, y, z]));
  }
  carriage.push(beam([-HALF - 0.22, y - 0.7, -1.1], [-HALF - 0.22, y + 0.7, 0], 0.1));
  carriage.push(beam([-HALF - 0.22, y - 0.7, 1.1], [-HALF - 0.22, y + 0.7, 0], 0.1));
  for (const side of [1, -1]) {
    carriage.push(
      new CylinderGeometry(0.17, 0.17, 1.35, 18).translate(ARMS.hingeX, y, ARMS.hingeZ * side),
    );
  }
  return { frame: merge(frame), dark: merge([...dark, ...carriage]) };
}

export function TowerModel() {
  const shapes = useMemo(buildTower, []);
  const beacon = useRef<MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const on = clock.elapsedTime % 1.6 < 0.22 ? 1 : 0.06;
    beacon.current?.color.setRGB(9 * on, 0.5 * on, 0.3 * on);
  });
  return (
    <group>
      <mesh geometry={shapes.frame} material={paint.frame} castShadow receiveShadow />
      <mesh geometry={shapes.dark} material={paint.dark} castShadow receiveShadow />
      <mesh position={[0.2, TALL + 2.45, 0.2]}>
        <sphereGeometry args={[0.07, 12, 8]} />
        <meshBasicMaterial ref={beacon} />
      </mesh>
    </group>
  );
}

function buildArm() {
  const L = ARMS.length;
  const top = ARMS.height / 2;
  const w = ARMS.thickness / 2;
  const frame = [];
  for (const z of [-w + 0.05, w - 0.05]) {
    frame.push(beam([0, -top + 0.05, z], [-L * 0.7, -top + 0.05, z], 0.09));
    frame.push(beam([-L * 0.7, -top + 0.05, z], [-L + 0.1, top - 0.2, z], 0.08));
    const bays = 8;
    for (let i = 0; i < bays; i++) {
      const a = -(i / bays) * L * 0.96;
      const b = -((i + 1) / bays) * L * 0.96;
      const floor = (x: number) => (-x < L * 0.7 ? -top + 0.05 : MathLerp(-top + 0.05, top - 0.2, (-x - L * 0.7) / (L * 0.3)));
      frame.push(beam([a, floor(a), z], [b, top - 0.12, z], 0.045));
      frame.push(beam([b, floor(b), z], [b, top - 0.12, z], 0.045));
    }
  }
  frame.push(box([0.5, ARMS.height + 0.15, ARMS.thickness], [-0.2, 0, 0]));
  const rail = merge([
    box([L, 0.14, ARMS.thickness], [-L / 2, top - 0.07, 0]),
    box([L * 0.62, 0.04, 0.1], [-L * 0.6, top + 0.015, 0]),
  ]);
  const tip = box([0.55, 0.16, ARMS.thickness + 0.02], [-L + 0.26, top - 0.07, 0]);
  return { frame: merge(frame), rail, tip };
}

const MathLerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));

export function ArmModel({ side }: { side: 1 | -1 }) {
  const shapes = useMemo(buildArm, []);
  const hazard = useMemo(
    () => new MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7, metalness: 0.2 }),
    [],
  );
  return (
    <group scale-z={side}>
      <mesh geometry={shapes.frame} material={paint.dark} castShadow receiveShadow />
      <mesh geometry={shapes.rail} material={paint.rail} castShadow receiveShadow />
      <mesh geometry={shapes.tip} material={hazard} castShadow />
    </group>
  );
}

function buildMount() {
  const { radius, height } = WORLD.mount;
  const table = new LatheGeometry(
    [
      [0.62, height - 0.5],
      [radius, height - 0.5],
      [radius, height - 0.06],
      [radius - 0.06, height],
      [0.68, height],
      [0.62, height - 0.06],
      [0.62, height - 0.5],
    ].map(([x, y]) => new Vector2(x, y)),
    48,
  );
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const b = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const r = radius - 0.2;
    const foot: [number, number, number] = [Math.cos(a) * (r + 0.12), 0, Math.sin(a) * (r + 0.12)];
    legs.push(pipe(foot, [Math.cos(a) * r, height - 0.45, Math.sin(a) * r], 0.13, 14));
    legs.push(pipe([foot[0], 0.35, foot[2]], [Math.cos(b) * r, height - 0.6, Math.sin(b) * r], 0.04, 8));
  }
  const clamps = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    clamps.push(box([0.16, 0.14, 0.08], [0.78, height + 0.05, 0]).rotateY(a));
  }
  return { table, legs: merge(legs), clamps: merge(clamps) };
}

export function MountModel() {
  const shapes = useMemo(buildMount, []);
  return (
    <group>
      <mesh geometry={shapes.table} material={paint.frame} castShadow receiveShadow />
      <mesh geometry={shapes.legs} material={paint.concrete} castShadow receiveShadow />
      <mesh geometry={shapes.clamps} material={paint.dark} castShadow />
    </group>
  );
}
