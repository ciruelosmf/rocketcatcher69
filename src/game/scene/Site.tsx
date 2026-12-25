import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  CylinderGeometry,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Material,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Texture,
} from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { WORLD } from '../config';
import { quality } from '../quality';
import { cloudNoise } from './noiseTextures';
import { SEA_LEVEL } from './Ocean';
import type { Palette } from './palettes';
import { beam, box, merge, pipe } from './shapes';
import { padTexture, wallTexture } from './textures';

function seededNoise() {
  let a = 20;
  return new SimplexNoise({
    random: () => {
      a = (a * 16807) % 2147483647;
      return a / 2147483647;
    },
  });
}

const smooth = (low: number, high: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Flat around the pad, dunes and low hills inland, sinking into the sea. */
function buildTerrain() {
  const noise = seededNoise();
  const size = 1100;
  const geometry = new PlaneGeometry(size, size, 260, 260).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const sand = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    // Finer mesh near the pad, coarser far away.
    const stretch = (v: number) => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 1.7 * (size / 2);
    const x = stretch(position.getX(i));
    const z = stretch(position.getZ(i));
    const shore = 27 + noise.noise(z * 0.012, 3) * 9 + noise.noise(z * 0.05, 9) * 2.5;
    const beach = shore - x;
    const away = Math.hypot(x + 14, z + 8);
    const wild = smooth(38, 110, away) * smooth(4, 40, beach);
    const dunes = (noise.noise(x * 0.018, z * 0.018) + 0.5 * noise.noise(x * 0.05, z * 0.05)) * 1.6;
    const hills =
      Math.max(0, noise.noise(x * 0.0052 + 4, z * 0.0052) + 0.35 + 0.3 * noise.noise(x * 0.016, z * 0.016)) *
      34 *
      smooth(120, 330, away) *
      smooth(30, 160, beach);
    const slope = beach < 7 ? (smooth(-14, 7, beach) - 1) * 5 : 0;
    position.setXYZ(i, x, -0.03 + dunes * wild + hills + slope, z);
    sand[i] = 1 - smooth(4, 15 + noise.noise(x * 0.08, z * 0.08) * 6, beach);
  }
  geometry.setAttribute('aSand', new BufferAttribute(sand, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function groundMaterial(map: Texture) {
  const material = new MeshLambertMaterial({ map });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: cloudNoise() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSand;\nvarying float vSand;\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = aSand;\nvGround = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nvarying float vSand;\nvarying vec3 vGround;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // The same photo at two sizes and angles, under soft patches of light
        // and dark, hides that it repeats.
        vec2 at = vGround.xz;
        vec3 clouds = texture2D(uNoise, at * 0.0088).rgb;
        float patches = clouds.r;
        vec3 near = texture2D(map, at * 0.085).rgb;
        vec3 mid = texture2D(map, vec2(at.y, -at.x) * 0.023 + 0.37).rgb;
        vec3 grass = mix(near, mid, 0.45) * (0.45 + clouds.g * 1.1);
        grass = mix(grass, vec3(0.20, 0.155, 0.10) * (0.7 + near * 1.6), smoothstep(0.42, 0.66, patches) * 0.75);
        vec3 beach = vec3(0.46, 0.36, 0.25) * (0.82 + 0.36 * clouds.b);
        beach *= mix(1.0, 0.42, 1.0 - smoothstep(${(SEA_LEVEL + 0.05).toFixed(2)}, ${(SEA_LEVEL + 0.75).toFixed(2)}, vGround.y));
        diffuseColor.rgb = mix(grass, beach, smoothstep(0.25, 0.8, vSand + (patches - 0.5) * 0.5));`,
      );
  };
  return material;
}

const steel = new MeshStandardMaterial({ color: '#d4d6d8', metalness: 0.85, roughness: 0.34 });
const white = new MeshStandardMaterial({ color: '#d9d6cf', metalness: 0.1, roughness: 0.55 });
const dark = new MeshStandardMaterial({ color: '#3b3d42', metalness: 0.6, roughness: 0.6 });

function buildFarm() {
  const bright: BufferGeometry[] = [];
  const painted: BufferGeometry[] = [];
  const pipes: BufferGeometry[] = [];
  const tank = (list: BufferGeometry[], x: number, z: number, r: number, h: number) => {
    list.push(new CylinderGeometry(r, r, h, 32).translate(x, h / 2 + 0.25, z));
    list.push(
      new SphereGeometry(r, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(1, 0.38, 1)
        .translate(x, h + 0.25, z),
    );
    pipes.push(pipe([x + r + 0.08, 0, z + 0.2], [x + r + 0.08, h + 0.4, z + 0.2], 0.05));
    pipes.push(new CylinderGeometry(r + 0.06, r + 0.1, 0.3, 32).translate(x, 0.15, z));
    for (let y = 1.4; y < h; y += 1.5) {
      pipes.push(new CylinderGeometry(r + 0.025, r + 0.025, 0.06, 32, 1, true).translate(x, y, z));
    }
  };
  for (let i = 0; i < 5; i++) tank(bright, -13 - i * 3.3, -19, 1.25, 5.6);
  for (let i = 0; i < 4; i++) tank(painted, -14.5 - i * 3.3, -23, 1.25, 4.6);
  // Horizontal storage bottles.
  for (let i = 0; i < 6; i++) {
    const x = -33 - i * 1.5;
    painted.push(new CylinderGeometry(0.55, 0.55, 5, 20).rotateX(Math.PI / 2).translate(x, 0.95, -18));
    for (const end of [-1, 1]) {
      painted.push(new SphereGeometry(0.55, 20, 10).scale(1, 1, 0.5).translate(x, 0.95, -18 + end * 2.5));
      pipes.push(box([0.9, 0.5, 0.16], [x, 0.25, -18 + end * 1.6]));
    }
  }
  // Pipe rack from the farm to the tower.
  for (const [dy, dz] of [[0, 0], [0, 0.22], [0.2, 0.1]]) {
    pipes.push(pipe([-30, 0.95 + dy, -16.4 + dz], [2, 0.95 + dy, -16.4 + dz], 0.07));
    pipes.push(pipe([2 + dz, 0.95 + dy, -16.4 + dz], [2 + dz, 0.95 + dy, -1], 0.07));
  }
  for (let x = -29; x <= 2; x += 3.1) pipes.push(box([0.1, 0.9, 0.5], [x, 0.45, -16.3]));
  for (let z = -14; z <= -2; z += 3) pipes.push(box([0.5, 0.9, 0.1], [2.1, 0.45, z]));
  return { bright: merge(bright), painted: merge(painted), pipes: merge(pipes) };
}

const LAMPS: [number, number, number][] = [
  [-19, 9, -3],
  [8.5, 9, 8.5],
  [-12, 9, -9.5],
  [8.5, 9, -9.5],
];

function buildMasts() {
  const parts: BufferGeometry[] = [];
  const heads: BufferGeometry[] = [];
  for (const [x, y, z] of LAMPS) {
    for (const [dx, dz] of [[-0.16, -0.16], [0.16, -0.16], [0, 0.2]]) {
      parts.push(beam([x + dx * 1.8, 0, z + dz * 1.8], [x + dx, y, z + dz], 0.05));
    }
    for (let h = 0.8; h < y; h += 0.8) {
      parts.push(beam([x - 0.2, h, z - 0.2], [x + 0.2, h + 0.5, z - 0.1], 0.03));
      parts.push(beam([x + 0.2, h, z - 0.1], [x, h + 0.5, z + 0.24], 0.03));
    }
    const turn = Math.atan2(WORLD.catchX - x, -z);
    parts.push(box([1.5, 0.62, 0.12], [0, 0, 0]).rotateX(0.2).rotateY(turn).translate(x, y + 0.3, z));
    for (let i = 0; i < 4; i++) {
      for (const dy of [-0.14, 0.14]) {
        heads.push(
          box([0.24, 0.2, 0.04], [-0.54 + i * 0.36, dy, 0.08]).rotateX(0.2).rotateY(turn).translate(x, y + 0.3, z),
        );
      }
    }
  }
  return { masts: merge(parts), heads: merge(heads) };
}

export function Site({ palette }: { palette: Palette }) {
  const grass = useTexture('/grass_diffuse.webp', (t) => {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = quality.level === 'high' ? 8 : 2;
  });
  const shapes = useMemo(
    () => ({ terrain: buildTerrain(), farm: buildFarm(), lamps: buildMasts() }),
    [],
  );
  const ground = useMemo(() => groundMaterial(grass), [grass]);
  const surfaces = useMemo(() => {
    const wall = wallTexture();
    wall.repeat.set(4, 1);
    return {
      pad: new MeshLambertMaterial({ map: padTexture() }),
      road: new MeshLambertMaterial({ color: '#37373a' }),
      wall: new MeshLambertMaterial({ map: wall }),
    };
  }, []);
  const lampTarget = useMemo(() => {
    const o = new Object3D();
    o.position.set(WORLD.catchX, WORLD.armTopY - 2, 0);
    return o;
  }, []);
  useEffect(() => () => ground.dispose(), [ground]);

  const glow = palette.lamps;
  return (
    <group>
      <mesh geometry={shapes.terrain} material={ground} receiveShadow />
      <mesh material={surfaces.pad} position={[-1.8, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[23, 21]} />
      </mesh>
      <Road from={[-13, 0]} to={[-150, -34]} material={surfaces.road} />
      <Road from={[-24, -2.8]} to={[-24, -15]} material={surfaces.road} />

      <mesh geometry={shapes.farm.bright} material={steel} castShadow receiveShadow />
      <mesh geometry={shapes.farm.painted} material={white} castShadow receiveShadow />
      <mesh geometry={shapes.farm.pipes} material={dark} castShadow receiveShadow />
      <mesh position={[-24, 0.02, -20]} rotation-x={-Math.PI / 2} material={surfaces.pad} receiveShadow>
        <planeGeometry args={[40, 11]} />
      </mesh>

      {/* Assembly bays on the horizon. */}
      <mesh material={surfaces.wall} position={[-96, 8, -74]} rotation-y={0.35}>
        <boxGeometry args={[14, 17, 14]} />
      </mesh>
      <mesh material={surfaces.wall} position={[-76, 6, -84]} rotation-y={0.35}>
        <boxGeometry args={[20, 12, 13]} />
      </mesh>
      <mesh material={surfaces.wall} position={[-120, 3.5, -66]} rotation-y={0.35}>
        <boxGeometry args={[28, 7, 16]} />
      </mesh>

      <mesh geometry={shapes.lamps.masts} material={dark} castShadow />
      <mesh geometry={shapes.lamps.heads}>
        <meshBasicMaterial color={[0.25 + glow * 9, 0.25 + glow * 8.2, 0.24 + glow * 6.6]} />
      </mesh>
      <primitive object={lampTarget} />
      {glow > 0.3 &&
        [LAMPS[0], LAMPS[1], LAMPS[2]].map((at, i) => (
          <spotLight
            key={i}
            position={[at[0], at[1] + 0.5, at[2]]}
            target={lampTarget}
            color="#ffe6bf"
            intensity={glow * 520}
            angle={0.75}
            penumbra={0.8}
            distance={60}
            decay={2}
          />
        ))}
    </group>
  );
}

function Road({
  from,
  to,
  material,
}: {
  from: [number, number];
  to: [number, number];
  material: Material;
}) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  return (
    <group position={[(from[0] + to[0]) / 2, 0.008, (from[1] + to[1]) / 2]} rotation-y={-Math.atan2(dz, dx)}>
      <mesh rotation-x={-Math.PI / 2} material={material} receiveShadow>
        <planeGeometry args={[Math.hypot(dx, dz), 3]} />
      </mesh>
    </group>
  );
}
