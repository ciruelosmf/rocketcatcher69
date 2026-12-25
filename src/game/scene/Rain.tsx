import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, LineSegments, ShaderMaterial, Vector2 } from 'three';
import { quality } from '../quality';
import { runtime } from '../runtime';

const DROPS = quality.rain;

/** Streaks in a box that travels with the camera. */
export function Rain() {
  const { lines, material } = useMemo(() => {
    const seeds: number[] = [];
    for (let i = 0; i < DROPS; i++) {
      const drop = [Math.random(), Math.random(), Math.random()];
      seeds.push(...drop, 0, ...drop, 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('aDrop', new Float32BufferAttribute(seeds, 4));
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(DROPS * 6), 3));
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uWind: { value: new Vector2() } },
      vertexShader: /* glsl */ `
        attribute vec4 aDrop;
        uniform float uTime;
        uniform vec2 uWind;
        varying float vFade;
        void main() {
          vec3 size = vec3(46.0, 34.0, 46.0);
          vec3 fall = vec3(uWind.x * 5.0, -30.0, uWind.y * 5.0);
          vec3 p = aDrop.xyz * size + fall * uTime * (0.85 + aDrop.x * 0.3);
          p = mod(p - cameraPosition, size) - size * 0.5 + cameraPosition;
          p -= fall * 0.022 * aDrop.w;
          vec4 view = viewMatrix * vec4(p, 1.0);
          vFade = (1.0 - smoothstep(8.0, 26.0, -view.z)) * (1.0 - aDrop.w * 0.8);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        varying float vFade;
        void main() {
          gl_FragColor = vec4(vec3(0.62, 0.72, 0.88), vFade * 0.3);
        }`,
    });
    const lines = new LineSegments(geometry, material);
    lines.frustumCulled = false;
    lines.renderOrder = 20;
    return { lines, material };
  }, []);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uWind.value.set(runtime.sim.wind.x, runtime.sim.wind.z);
  });

  return <primitive object={lines} />;
}
