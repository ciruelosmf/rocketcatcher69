import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { BOOSTER, WORLD } from '../config';
import { quality } from '../quality';
import { runtime } from '../runtime';
import { useGame } from '../store';
import { cloudNoise } from './noiseTextures';
import type { Palette } from './palettes';

const COUNT = 620;
const nozzle = new Vector3();
const down = new Vector3();

/** Exhaust trail and the steam it kicks up. Puffs are only written once, when
 *  they appear; the graphics card moves them from then on. */
export function Smoke({ palette }: { palette: Palette }) {
  const { mesh, start, motion, look, material } = useMemo(() => {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.attributes.position = quad.attributes.position;
    geometry.attributes.uv = quad.attributes.uv;
    const attribute = (name: string) => {
      const a = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
      a.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    const start = attribute('aStart'); // position, birth
    const motion = attribute('aMotion'); // velocity, lifetime
    const look = attribute('aLook'); // first size, last size, seed, opacity
    for (let i = 0; i < COUNT; i++) start.setW(i, -1000);
    geometry.instanceCount = COUNT;
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uNoise: { value: cloudNoise() },
        uWind: { value: new Vector3() },
        uLight: { value: new Color() },
        uShade: { value: new Color() },
        uSunView: { value: new Vector3() },
        uFire: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aStart, aMotion, aLook;
        uniform float uTime;
        uniform vec3 uWind;
        varying vec2 vUv;
        varying float vAge, vSeed, vOpacity, vSeconds;
        void main() {
          float seconds = uTime - aStart.w;
          float age = seconds / aMotion.w;
          vUv = uv * 2.0 - 1.0;
          vAge = age;
          vSeconds = seconds;
          vSeed = aLook.z;
          vOpacity = aLook.w;
          if (age < 0.0 || age > 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          vec3 world = aStart.xyz + aMotion.xyz * (1.0 - exp(-1.7 * seconds)) / 1.7;
          world += uWind * seconds * seconds * 0.5;
          world.y += seconds * seconds * 0.10;
          world.y = max(world.y, 0.15);
          float size = mix(aLook.x, aLook.y, 1.0 - exp(-3.0 * age));
          float turn = aLook.z * 6.283 + seconds * (aLook.z - 0.5) * 0.7;
          vec2 corner = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xy * size;
          vec4 view = viewMatrix * vec4(world, 1.0);
          view.xy += corner;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight, uShade, uSunView;
        uniform float uFire;
        varying vec2 vUv;
        varying float vAge, vSeed, vOpacity, vSeconds;
        uniform sampler2D uNoise;
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float billow = texture2D(uNoise, vUv * 0.21 + vSeed * 7.0 + vSeconds * 0.015).r;
          float shape = 1.0 - smoothstep(0.15, 1.0, r + (billow - 0.5) * 1.1);
          float fade = smoothstep(0.0, 0.06, vAge) * pow(clamp(1.0 - vAge, 0.0, 1.0), 1.4);
          vec3 normal = normalize(vec3(vUv + (billow - 0.5) * 0.8, 0.75));
          float lit = 0.5 + 0.5 * dot(normal, uSunView);
          vec3 color = mix(uShade, uLight, lit * (0.55 + billow * 0.7));
          color += vec3(2.2, 0.8, 0.2) * exp(-vSeconds * 7.0) * uFire;
          gl_FragColor = vec4(color, shape * fade * vOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    return { mesh, start, motion, look, material };
  }, []);

  useEffect(() => {
    material.uniforms.uLight.value.copy(palette.sun).multiplyScalar(0.28 * palette.sunLight + palette.lamps * 0.3);
    material.uniforms.uShade.value.copy(palette.middle).multiplyScalar(0.42).add(new Color(0.03, 0.03, 0.035));
  }, [material, palette]);

  const emit = useMemo(() => ({ next: 0, trail: 0, steam: 0, time: 0 }), []);

  useFrame(({ camera }, delta) => {
    if (useGame.getState().screen === 'paused') return;
    const dt = Math.min(delta, 0.05);
    emit.time += dt;
    const { sim, rotation, position } = runtime;
    const u = material.uniforms;
    u.uTime.value = emit.time;
    u.uWind.value.set(sim.wind.x, 0, sim.wind.z);
    u.uFire.value = sim.throttle;
    u.uSunView.value.copy(palette.sunDirection).transformDirection(camera.matrixWorldInverse);

    const puff = (
      at: [number, number, number],
      velocity: [number, number, number],
      life: number,
      sizes: [number, number],
      opacity: number,
    ) => {
      const i = emit.next;
      emit.next = (i + 1) % COUNT;
      start.setXYZW(i, ...at, emit.time);
      motion.setXYZW(i, ...velocity, life);
      look.setXYZW(i, ...sizes, Math.random(), opacity);
      start.needsUpdate = motion.needsUpdate = look.needsUpdate = true;
    };

    if (sim.throttle < 0.12) return;
    const r = () => Math.random() - 0.5;
    nozzle.set(0, -BOOSTER.height / 2, 0).applyQuaternion(rotation).add(position);
    down.set(0, -1, 0).applyQuaternion(rotation);

    emit.trail += dt * 42 * quality.smoke * sim.throttle;
    while (emit.trail > 1) {
      emit.trail--;
      const ahead = 4.5 + Math.random() * 2;
      puff(
        [nozzle.x + down.x * ahead + r() * 0.5, nozzle.y + down.y * ahead, nozzle.z + down.z * ahead + r() * 0.5],
        [down.x * 9 + r() * 2, down.y * 9 + r() * 2, down.z * 9 + r() * 2],
        1.5 + Math.random(),
        [0.7, 3.2],
        0.2,
      );
    }

    // Close to the ground the exhaust hits the water-cooled pad.
    const near = Math.max(0, 1 - (nozzle.y - 1.5) / 13);
    emit.steam += dt * 85 * quality.smoke * near * sim.throttle;
    while (emit.steam > 1) {
      emit.steam--;
      const angle = Math.random() * Math.PI * 2;
      const speed = 6 + Math.random() * 8;
      const over = Math.hypot(nozzle.x - WORLD.catchX, nozzle.z) < 2;
      puff(
        [nozzle.x + Math.cos(angle) * 0.8, over ? 0.6 : 0.4, nozzle.z + Math.sin(angle) * 0.8],
        [Math.cos(angle) * speed, 0.8 + Math.random() * 2, Math.sin(angle) * speed],
        2.4 + Math.random() * 2,
        [1.2, 5.5 + Math.random() * 2],
        0.34,
      );
    }
  });

  return <primitive object={mesh} />;
}
