import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  CylinderGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  RingGeometry,
  Vector2,
  type MeshBasicMaterial,
} from 'three';
import { BOOSTER } from '../config';
import { runtime } from '../runtime';
import { beam, box, merge, pipe } from './shapes';
import { steelTextures } from './textures';

const H = BOOSTER.height;
const R = BOOSTER.radius;
const TOP = H / 2;
const BASE = -H / 2;
const FIN_Y = BOOSTER.pinOffset + 0.26;

/** Engine layout of a Super Heavy: 3 in the middle, then 10, then 20. */
const ENGINES = [
  { count: 3, ring: 0.075, bell: 0.036 },
  { count: 10, ring: 0.21, bell: 0.036 },
  { count: 20, ring: 0.375, bell: 0.046 },
].flatMap(({ count, ring, bell }) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return { x: Math.cos(angle) * ring, z: Math.sin(angle) * ring, bell };
  }),
);

function gridFin() {
  const long = 0.78;
  const wide = 0.72;
  const deep = 0.2;
  const start = R + 0.08;
  const parts = [
    beam([0, 0, R - 0.05], [0, 0, start + 0.05], 0.14),
    box([wide, deep, 0.035], [0, 0, start]),
    box([wide * 0.7, deep, 0.035], [0, 0, start + long]),
    beam([-wide / 2, 0, start], [-wide * 0.35, 0, start + long], 0.035, deep),
    beam([wide / 2, 0, start], [wide * 0.35, 0, start + long], 0.035, deep),
  ];
  // The lattice: crossed blades standing on edge.
  const cells = 6;
  for (let i = 1; i < cells; i++) {
    const at = i / cells;
    const half = (wide / 2) * (1 - 0.3 * at);
    parts.push(box([half * 2, deep * 0.9, 0.014], [0, 0, start + long * at]));
    const side = at - 0.5;
    parts.push(
      box([0.014, deep * 0.9, long], [side * wide * 0.85, 0, start + long / 2]),
    );
  }
  return merge(parts);
}

function build() {
  const hull = new CylinderGeometry(R, R, H - 0.42, 64, 1, true).translate(0, -0.21, 0);
  const cap = new LatheGeometry(
    [
      [R, TOP - 0.42],
      [R * 0.985, TOP - 0.4],
      [R * 0.8, TOP - 0.3],
      [R * 0.45, TOP - 0.2],
      [0, TOP - 0.16],
    ].map(([x, y]) => new Vector2(x, y)),
    48,
  );

  // Vented hot-staging ring.
  const ring: BufferGeometry[] = [
    new CylinderGeometry(R, R, 0.07, 48, 1, true).translate(0, TOP - 0.035, 0),
    new CylinderGeometry(R - 0.03, R - 0.03, 0.07, 48, 1, true).scale(-1, 1, 1).translate(0, TOP - 0.035, 0),
    new RingGeometry(R - 0.03, R, 48).rotateX(-Math.PI / 2).translate(0, TOP, 0),
  ];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = ((i + 0.5) / 24) * Math.PI * 2;
    ring.push(
      beam(
        [Math.cos(a) * (R - 0.015), TOP - 0.42, Math.sin(a) * (R - 0.015)],
        [Math.cos(b) * (R - 0.015), TOP - 0.06, Math.sin(b) * (R - 0.015)],
        0.024,
      ),
    );
  }

  // Chines, the raceway and the pins the arms catch.
  const extras = [];
  for (const angle of [0, 90, 180, 270]) {
    const a = (angle * Math.PI) / 180;
    const chine = merge([
      box([0.11, 2.1, 0.12], [R + 0.03, BASE + 1.35, 0]),
      beam([R + 0.03, BASE + 2.4, 0], [R - 0.02, BASE + 2.75, 0], 0.1),
      pipe([R + 0.09, BASE + 0.4, 0], [R + 0.09, BASE + 2.2, 0], 0.045),
    ]);
    extras.push(chine.rotateY(a + Math.PI / 4));
  }
  extras.push(box([0.05, H - 0.9, 0.09], [-R - 0.01, 0, 0]));
  const pins = [1, -1].map((side) =>
    merge([
      pipe([0, BOOSTER.pinOffset + 0.05, side * (R - 0.02)], [0, BOOSTER.pinOffset + 0.05, side * (R + 0.3)], 0.05, 14),
      box([0.24, 0.24, 0.06], [0, BOOSTER.pinOffset + 0.05, side * (R + 0.02)]),
    ]),
  );

  const fins = merge([45, 135, 225, 315].map((d) => gridFin().rotateY((d * Math.PI) / 180).translate(0, FIN_Y, 0)));
  const skirt = merge([
    new CylinderGeometry(R + 0.012, R + 0.02, 0.34, 64, 1, true).translate(0, BASE + 0.17, 0),
    new CylinderGeometry(R + 0.02, R - 0.02, 0.05, 64, 1, true).translate(0, BASE - 0.02, 0),
  ]);
  const bell = new LatheGeometry(
    [
      [0.35, 0.2],
      [0.4, 0.13],
      [0.72, 0.06],
      [0.92, 0],
      [1, -0.06],
      [0.93, -0.06],
      [0.66, 0.05],
      [0.3, 0.13],
    ].map(([x, y]) => new Vector2(x, y)),
    14,
  );

  return { hull, cap, ring: merge(ring), extras: merge(extras), pins: merge(pins), fins, skirt, bell };
}

export function BoosterModel() {
  const shapes = useMemo(build, []);
  const bells = useRef<InstancedMesh>(null);
  const glow = useRef<MeshBasicMaterial>(null);
  const materials = useMemo(() => {
    const steel = steelTextures();
    return {
      hull: new MeshStandardMaterial({ ...steel, metalness: 0.82, roughness: 0.85, bumpScale: 0.6 }),
      plain: new MeshStandardMaterial({ color: '#a9acb1', metalness: 0.8, roughness: 0.42 }),
      dark: new MeshStandardMaterial({ color: '#3a3a3e', metalness: 0.9, roughness: 0.5 }),
      fins: new MeshStandardMaterial({ color: '#5d5a58', metalness: 0.95, roughness: 0.45 }),
      burnt: new MeshStandardMaterial({ color: '#2a2423', metalness: 0.7, roughness: 0.7 }),
      bell: new MeshStandardMaterial({ color: '#4c4037', metalness: 1, roughness: 0.38, emissive: '#ff6a1e', emissiveIntensity: 0 }),
      pin: new MeshStandardMaterial({ color: '#d8d9db', metalness: 1, roughness: 0.25 }),
    };
  }, []);

  useEffect(() => {
    const at = new Matrix4();
    ENGINES.forEach(({ x, z, bell }, i) => {
      bells.current?.setMatrixAt(i, at.makeScale(bell, 1, bell).setPosition(x, BASE - 0.05, z));
    });
    if (bells.current) bells.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(() => {
    const { throttle } = runtime.sim;
    materials.bell.emissiveIntensity = throttle * 2.5;
    if (glow.current) glow.current.color.setRGB(throttle * 9, throttle * 4.4, throttle * 1.6);
  });

  return (
    <group>
      <mesh geometry={shapes.hull} material={materials.hull} castShadow receiveShadow />
      <mesh geometry={shapes.cap} material={materials.dark} />
      <mesh geometry={shapes.ring} material={materials.dark} castShadow />
      <mesh geometry={shapes.extras} material={materials.plain} castShadow receiveShadow />
      <mesh geometry={shapes.pins} material={materials.pin} castShadow />
      <mesh geometry={shapes.fins} material={materials.fins} castShadow receiveShadow />
      <mesh geometry={shapes.skirt} material={materials.burnt} castShadow />
      <mesh position-y={BASE + 0.1} rotation-x={Math.PI / 2}>
        <circleGeometry args={[R, 48]} />
        <meshStandardMaterial color="#1c1a1b" roughness={0.9} />
      </mesh>
      <mesh position-y={BASE + 0.02} rotation-x={Math.PI / 2}>
        <circleGeometry args={[R - 0.05, 48]} />
        <meshBasicMaterial ref={glow} color="#000000" transparent blending={2} depthWrite={false} />
      </mesh>
      <instancedMesh ref={bells} args={[shapes.bell, materials.bell, ENGINES.length]} castShadow frustumCulled={false} />
    </group>
  );
}
