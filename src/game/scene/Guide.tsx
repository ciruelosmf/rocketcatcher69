import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  type Group,
  type Mesh,
} from 'three';
import { whyNotHold } from '../catch';
import { BOOSTER, CATCH_WINDOW, WORLD } from '../config';
import { runtime } from '../runtime';
import { useGame } from '../store';

const AMBER = new Color('#ffb257');
const GREEN = new Color('#6dffa0');

/** Shows where the catch pins have to be, and where the booster is above it. */
export function Guide() {
  const root = useRef<Group>(null);
  const zone = useRef<Mesh>(null);
  const drop = useRef<Group>(null);
  const stem = useRef<Group>(null);
  const uniforms = useMemo(
    () => ({ uColor: { value: AMBER.clone() }, uStrength: { value: 0 }, uTime: { value: 0 } }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const { sim, position: booster } = runtime;
    const flying = sim.phase === 'flying' && useGame.getState().screen !== 'menu';
    if (root.current) root.current.visible = flying && !sim.holding;
    if (!flying || !zone.current || !drop.current || !stem.current) return;

    const { telemetry: t, mission } = sim;
    const canHold = whyNotHold(t, mission.limits) === null;
    uniforms.uColor.value.lerp(canHold ? GREEN : AMBER, 1 - Math.exp(-12 * delta));
    uniforms.uStrength.value = canHold ? 1 : 0.55;
    uniforms.uTime.value = clock.elapsedTime;
    const radius = mission.limits.offset + BOOSTER.radius;
    zone.current.scale.set(radius, 1, radius);

    // A plumb line from the pins down to the height of the arms.
    const pins = booster.y + BOOSTER.pinOffset;
    const above = Math.max(0, pins - WORLD.armTopY);
    drop.current.visible = above > 0.3;
    drop.current.position.set(booster.x, WORLD.armTopY, booster.z);
    stem.current.scale.y = Math.max(0.01, above - BOOSTER.pinOffset - BOOSTER.height / 2 - 0.3);
    stem.current.visible = stem.current.scale.y > 0.1;
  });

  const height = CATCH_WINDOW.max - CATCH_WINDOW.min;
  return (
    <group ref={root}>
      <mesh
        ref={zone}
        position={[WORLD.catchX, WORLD.armTopY + CATCH_WINDOW.min + height / 2, WORLD.catchZ]}
        renderOrder={5}
      >
        <cylinderGeometry args={[1, 1, height, 48, 1, true]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={DoubleSide}
          blending={AdditiveBlending}
          uniforms={uniforms}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`}
          fragmentShader={`
            uniform vec3 uColor;
            uniform float uStrength, uTime;
            varying vec2 vUv;
            void main() {
              // Smoothed edges can read just past 0..1, and pow() of a negative
              // number would blank the whole screen once bloom spreads it.
              float up = clamp(vUv.y, 0.0, 1.0);
              float bottom = 1.0 - smoothstep(0.0, 0.035, up);
              float top = smoothstep(0.98, 1.0, up) * 0.6;
              float wall = 0.10 * pow(1.0 - up, 1.5);
              float ticks = step(0.5, fract(vUv.x * 24.0 + uTime * 0.15));
              gl_FragColor = vec4(uColor * (bottom * 1.6 + top * ticks + wall) * uStrength, 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`}
        />
      </mesh>
      <group ref={drop}>
        <group ref={stem}>
          <mesh position-y={0.5} renderOrder={5}>
            <cylinderGeometry args={[0.018, 0.018, 1, 6, 1, true]} />
            <meshBasicMaterial color="#fff3dc" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </group>
        <mesh rotation-x={-Math.PI / 2} renderOrder={5}>
          <ringGeometry args={[BOOSTER.radius - 0.06, BOOSTER.radius, 40]} />
          <meshBasicMaterial color="#fff3dc" transparent opacity={0.75} depthWrite={false} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
