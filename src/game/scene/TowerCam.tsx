import { useFBO } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  ACESFilmicToneMapping,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
} from 'three';
import { WORLD } from '../config';
import { quality } from '../quality';
import { runtime } from '../runtime';
import { approach } from '../sim';
import { useGame } from '../store';

/** Size and place of the inset in CSS pixels; Hud draws the frame around it. */
export const INSET = { width: 288, height: 180, margin: 20 };

/** A small live view from the tower looking down between the arms. Drawn at
 *  low resolution, every few frames, and only while the booster is close. */
export function TowerCam() {
  const picture = useFBO(INSET.width * quality.insetScale, INSET.height * quality.insetScale, { samples: 2 });
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  const shown = useRef(false);

  const { camera, stage, flat } = useMemo(() => {
    const camera = new PerspectiveCamera(66, INSET.width / INSET.height, 0.2, 400);
    camera.position.set(-1.15, WORLD.armTopY + 4.6, 0);
    camera.lookAt(WORLD.catchX - 0.5, WORLD.armTopY - 0.5, 0);
    const stage = new Scene();
    stage.add(
      new Mesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial({
          depthTest: false,
          uniforms: { uPicture: { value: null } },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: `
            uniform sampler2D uPicture;
            varying vec2 vUv;
            void main() {
              vec3 color = texture2D(uPicture, vUv).rgb;
              color *= 0.96 + 0.04 * sin(vUv.y * 540.0);
              color *= 1.0 - 0.45 * pow(length(vUv - 0.5) * 1.35, 3.0);
              gl_FragColor = vec4(color, 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
        }),
      ),
    );
    return { camera, stage, flat: new OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  }, []);

  useFrame(({ scene }) => {
    const { screen } = useGame.getState();
    shown.current = screen !== 'menu' && approach(runtime.sim.telemetry) > 0;
    if (!shown.current || frame.current++ % quality.insetEvery) return;
    const shadows = gl.shadowMap.autoUpdate;
    const tone = gl.toneMapping;
    gl.shadowMap.autoUpdate = false;
    gl.toneMapping = 0;
    gl.setRenderTarget(picture);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = shadows;
    gl.toneMapping = tone;
  });

  // After the main picture (which renders at priority 1).
  useFrame(({ size }) => {
    if (!shown.current) return;
    ((stage.children[0] as Mesh).material as ShaderMaterial).uniforms.uPicture.value = picture.texture;
    const x = size.width - INSET.width - INSET.margin;
    const y = size.height - INSET.height - INSET.margin;
    const { autoClear, toneMapping } = gl;
    gl.autoClear = false;
    gl.toneMapping = ACESFilmicToneMapping;
    gl.setRenderTarget(null);
    gl.setViewport(x, y, INSET.width, INSET.height);
    gl.setScissor(x, y, INSET.width, INSET.height);
    gl.setScissorTest(true);
    gl.render(stage, flat);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.autoClear = autoClear;
    gl.toneMapping = toneMapping;
  }, 2);

  return null;
}
