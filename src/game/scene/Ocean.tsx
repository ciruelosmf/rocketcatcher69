import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { ShaderMaterial, type Mesh } from 'three';
import { waveSlopes } from './noiseTextures';
import type { Palette } from './palettes';

export const SEA_LEVEL = -0.9;

export function Ocean({ palette }: { palette: Palette }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uWaves: { value: waveSlopes() },
          uSea: { value: palette.sea },
          uHorizon: { value: palette.horizon },
          uMiddle: { value: palette.middle },
          uZenith: { value: palette.zenith },
          uSun: { value: palette.sun },
          uSunDirection: { value: palette.sunDirection },
          uGlint: { value: Math.min(palette.sunDisc, 14) },
          uFog: { value: palette.horizon.clone().lerp(palette.middle, 0.35) },
          uHaze: { value: palette.haze },
          uChop: { value: palette.rain ? 1.7 : 1 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSea, uHorizon, uMiddle, uZenith, uSun, uSunDirection, uFog;
          uniform float uTime, uGlint, uHaze, uChop;
          uniform sampler2D uWaves;
          varying vec3 vWorld;
          void main() {
            vec3 toEye = cameraPosition - vWorld;
            float far = length(toEye);
            vec3 view = toEye / far;
            vec2 p = vWorld.xz;
            // The same small wave pattern at three sizes, drifting apart.
            vec3 big = texture2D(uWaves, p * 0.011 + uTime * vec2(0.004, 0.0025)).rgb;
            vec3 mid = texture2D(uWaves, p.yx * 0.037 + uTime * vec2(-0.008, 0.011)).rgb;
            vec3 small = texture2D(uWaves, p * 0.13 + uTime * vec2(0.03, -0.022)).rgb;
            vec2 slope = (big.rg - 0.5) * 0.55 + (mid.gr - 0.5) * 0.5 + (small.rg - 0.5) * 0.42;
            slope *= uChop / (1.0 + far * 0.004);
            float h = (big.b + mid.b - 1.0) * 1.4;
            vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

            float fresnel = 0.03 + 0.97 * pow(clamp(1.0 - dot(normal, view), 0.0, 1.0), 5.0);
            vec3 bounce = reflect(-view, normal);
            float up = abs(bounce.y);
            vec3 sky = mix(uHorizon, uMiddle, smoothstep(0.0, 0.22, up));
            sky = mix(sky, uZenith, smoothstep(0.15, 0.7, up));

            vec3 color = mix(uSea * (1.0 + h * 0.4), sky, clamp(fresnel, 0.0, 0.92));
            float facing = max(dot(bounce, uSunDirection), 0.0);
            color += uSun * (pow(facing, 380.0) * uGlint + pow(facing, 26.0) * 0.32);

            float haze = 1.0 - exp(-pow(uHaze * far, 2.0));
            gl_FragColor = vec4(mix(color, uFog, haze), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [palette],
  );

  // A disc that stays under the camera keeps the horizon level.
  const disc = useRef<Mesh>(null);
  useFrame(({ clock, camera }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    disc.current?.position.set(camera.position.x, SEA_LEVEL, camera.position.z);
  });

  return (
    <mesh ref={disc} material={material} position-y={SEA_LEVEL} rotation-x={-Math.PI / 2} frustumCulled={false}>
      <circleGeometry args={[1750, 96]} />
    </mesh>
  );
}
