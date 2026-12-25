import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  CubeCamera,
  FogExp2,
  HalfFloatType,
  Mesh,
  Object3D,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  WebGLCubeRenderTarget,
  type DirectionalLight,
} from 'three';
import { WORLD } from '../config';
import { quality } from '../quality';
import { NOISE } from './glsl';
import type { Palette } from './palettes';

/** The full sky. Too heavy to draw every frame, so it is painted once. */
function paintedSky(p: Palette) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: p.zenith },
      uMiddle: { value: p.middle },
      uHorizon: { value: p.horizon },
      uBounce: { value: p.bounce },
      uSun: { value: p.sun },
      uCloud: { value: p.cloud },
      uSunDirection: { value: p.sunDirection },
      uCover: { value: p.cloudCover },
      uStars: { value: p.stars },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 at = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = at.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uMiddle, uHorizon, uBounce, uSun, uCloud, uSunDirection;
      uniform float uCover, uStars;
      varying vec3 vDirection;
      ${NOISE}
      void main() {
        vec3 d = normalize(vDirection);
        float up = max(d.y, 0.0);
        float facing = max(dot(d, uSunDirection), 0.0);

        vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, 0.2, up));
        color = mix(color, uZenith, smoothstep(0.12, 0.65, up));
        color += uSun * (pow(facing, 6.0) * 0.22 + pow(facing, 60.0) * 0.5) * (1.0 - up);

        if (uStars > 0.0) {
          vec2 cell = floor(vec2(atan(d.x, d.z) * 160.0, d.y * 190.0));
          float star = step(0.9965, hash(cell)) * smoothstep(0.08, 0.4, up);
          color += star * uStars * (0.4 + 0.6 * hash(cell + 3.0));
        }

        // High, thin cloud sheets stretched by the wind.
        vec2 sheet = d.xz / (up + 0.14);
        float shape = fbm(sheet * vec2(0.9, 1.9));
        shape += 0.35 * fbm(sheet * 4.0) - 0.17;
        float cover = smoothstep(1.02 - uCover, 1.42 - uCover, shape) * smoothstep(0.015, 0.16, up);
        vec3 lit = mix(uCloud * 0.55 + uMiddle * 0.25, uCloud + uSun * 0.9, pow(facing, 3.0));
        color = mix(color, lit, cover * 0.72);

        color = mix(color, uBounce, 1.0 - smoothstep(-0.06, 0.0, d.y));
        gl_FragColor = vec4(color, 1.0 - cover * 0.85);
      }`,
  });
}

/** What is drawn each frame: the painted sky plus a sharp sun. */
function displayedSky(p: Palette, cube: WebGLCubeRenderTarget) {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSky: { value: cube.texture },
      uSun: { value: p.sun },
      uSunDirection: { value: p.sunDirection },
      uSunDisc: { value: p.sunDisc },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 at = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = at.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform samplerCube uSky;
      uniform vec3 uSun, uSunDirection;
      uniform float uSunDisc;
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        vec4 sky = textureCube(uSky, vec3(-d.x, d.yz));
        float facing = dot(d, uSunDirection);
        float glow = 0.02 * pow(max(facing, 0.0), 220.0) * smoothstep(0.0, 0.1, d.y);
        float disc = smoothstep(0.99955, 0.99985, facing) + glow;
        gl_FragColor = vec4(sky.rgb + uSun * disc * uSunDisc * sky.a * step(0.0, d.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Sky dome, sun or moon, haze, and the reflections all metal picks up. */
export function Sky({ palette }: { palette: Palette }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const sun = useRef<DirectionalLight>(null);
  const cube = useMemo(
    () => new WebGLCubeRenderTarget(quality.level === 'high' ? 1024 : 512, { type: HalfFloatType }),
    [],
  );
  const material = useMemo(() => displayedSky(palette, cube), [palette, cube]);
  const target = useMemo(() => {
    const object = new Object3D();
    object.position.set(WORLD.catchX, 7, 0);
    return object;
  }, []);

  useEffect(() => {
    const stage = new Scene();
    const shape = new SphereGeometry(10, 48, 32);
    const paint = paintedSky(palette);
    stage.add(new Mesh(shape, paint));
    new CubeCamera(0.1, 100, cube).update(gl, stage);
    const generator = new PMREMGenerator(gl);
    const environment = generator.fromScene(stage, 0, 0.1, 100);
    generator.dispose();
    shape.dispose();
    paint.dispose();
    scene.environment = environment.texture;
    scene.environmentIntensity = palette.environment;
    scene.fog = new FogExp2(palette.horizon.clone().lerp(palette.middle, 0.35), palette.haze);
    return () => {
      scene.environment = null;
      environment.dispose();
    };
  }, [gl, scene, palette, cube]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => cube.dispose(), [cube]);

  // Keep shadows readable when the sun is almost on the horizon.
  const light = palette.sunDirection.clone();
  light.y = Math.max(light.y, 0.24);
  light.normalize().multiplyScalar(70).add(target.position);

  return (
    <>
      <mesh material={material} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1, 48, 32]} />
      </mesh>
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        position={light}
        color={palette.sun}
        intensity={palette.sunLight}
        castShadow
        shadow-mapSize={[quality.shadowMap, quality.shadowMap]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={10}
        shadow-camera-far={150}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* Soft light from all around and from the side away from the sun, so
          the faces turned to the camera never go black. */}
      <hemisphereLight args={['#cfdcf5', palette.bounce, palette.fill]} />
      <directionalLight
        position={[-palette.sunDirection.x * 50, 30, -palette.sunDirection.z * 50]}
        color="#d5dcf0"
        intensity={palette.fill * 0.9}
      />
    </>
  );
}
