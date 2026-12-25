import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, ShaderMaterial, type Group, type PointLight } from 'three';
import { BOOSTER } from '../config';
import { runtime } from '../runtime';
import { cloudNoise } from './noiseTextures';

/** One nested cone of flame. Bright where you look through the most of it. */
function flame(root: Color, tail: Color, softness: number, reach: number) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uNoise: { value: cloudNoise() },
      uThrottle: { value: 0 },
      uRoot: { value: root },
      uTail: { value: tail },
      uSoftness: { value: softness },
      uReach: { value: reach },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uThrottle;
      varying vec2 vUv;
      varying vec3 vNormalView, vToEye;
      void main() {
        vUv = uv;
        float down = 1.0 - uv.y;
        vec3 p = position;
        p.y *= 0.35 + 0.65 * uThrottle;
        p.xz *= 1.0 + down * 0.10 * sin(uTime * 41.0 + down * 9.0);
        p.x += down * down * 0.05 * sin(uTime * 23.0);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vToEye = normalize(-view.xyz);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uThrottle, uSoftness, uReach;
      uniform vec3 uRoot, uTail;
      varying vec2 vUv;
      varying vec3 vNormalView, vToEye;
      uniform sampler2D uNoise;
      void main() {
        // Clamped because pow() of a negative number breaks the bloom pass.
        float down = clamp(1.0 - vUv.y, 0.0, 1.0);
        float depth = pow(abs(dot(normalize(vNormalView), normalize(vToEye))), uSoftness);
        float streaks = texture2D(uNoise, vec2(vUv.x * 2.0, down * 0.6 - uTime * 1.3)).g;
        float fade = pow(max(1.0 - smoothstep(0.0, 1.0, down * (1.0 + (streaks - 0.5) * 0.7)), 0.0), uReach);
        float shock = 1.0 + 0.45 * sin(down * 46.0) * exp(-down * 5.0);
        vec3 color = mix(uRoot, uTail, smoothstep(0.0, 0.55, down));
        gl_FragColor = vec4(color * depth * fade * shock * (0.65 + streaks * 0.7) * uThrottle, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const cone = (top: number, bottom: number, length: number) =>
  new CylinderGeometry(top, bottom, length, 40, 24, true).translate(0, -length / 2, 0);

export function Plume() {
  const root = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const layers = useMemo(
    () => [
      {
        shape: cone(0.3, 0.05, 4.2),
        material: flame(new Color(3.4, 2.9, 3), new Color(5, 2.4, 0.8), 2.2, 1.2),
      },
      {
        shape: cone(0.42, 0.3, 6.8),
        material: flame(new Color(1.3, 0.8, 1.05), new Color(2.6, 0.85, 0.18), 2.6, 1.5),
      },
      {
        shape: cone(0.46, 0.95, 9),
        material: flame(new Color(0.6, 0.35, 0.5), new Color(0.75, 0.24, 0.06), 2.4, 1.7),
      },
    ],
    [],
  );

  useFrame(({ clock }) => {
    const { throttle } = runtime.sim;
    if (!root.current || !light.current) return;
    const lit = throttle > 0.01;
    root.current.visible = lit;
    light.current.intensity = throttle * (150 + 35 * Math.sin(clock.elapsedTime * 47));
    if (!lit) return;
    root.current.position.set(0, -BOOSTER.height / 2 - 0.08, 0).applyQuaternion(runtime.rotation).add(runtime.position);
    root.current.quaternion.copy(runtime.rotation);
    light.current.position.set(0, -BOOSTER.height / 2 - 1.8, 0).applyQuaternion(runtime.rotation).add(runtime.position);
    for (const { material } of layers) {
      material.uniforms.uTime.value = clock.elapsedTime;
      material.uniforms.uThrottle.value = throttle;
    }
  });

  return (
    <>
      <group ref={root}>
        {layers.map(({ shape, material }, i) => (
          <mesh key={i} geometry={shape} material={material} renderOrder={12 - i} frustumCulled={false} />
        ))}
      </group>
      <pointLight ref={light} color="#ff9b52" distance={48} decay={2} intensity={0} />
    </>
  );
}
