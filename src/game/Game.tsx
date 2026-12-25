'use client';

import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Suspense, useEffect, useState } from 'react';
import { DT, FLIGHT, MISSIONS } from './config';
import { quality } from './quality';
import { Booster } from './scene/Booster';
import { CameraRig } from './scene/CameraRig';
import { Effects } from './scene/Effects';
import { Guide } from './scene/Guide';
import { Ocean } from './scene/Ocean';
import { PALETTES } from './scene/palettes';
import { Plume } from './scene/Plume';
import { Rain } from './scene/Rain';
import { Site } from './scene/Site';
import { Sky } from './scene/Sky';
import { Smoke } from './scene/Smoke';
import { Tower } from './scene/Tower';
import { TowerCam } from './scene/TowerCam';
import { useGame } from './store';
import { Hud } from './ui/Hud';
import { Menu } from './ui/Menu';
import { PausePanel, ResultPanel } from './ui/Panels';
import { useControls } from './useControls';

export default function Game() {
  useControls();
  const screen = useGame((s) => s.screen);
  const palette = PALETTES[MISSIONS[useGame((s) => s.mission)].sky];
  const sharpest = Math.min(window.devicePixelRatio, quality.maxDpr);
  const [dpr, setDpr] = useState(sharpest);

  return (
    <>
      <Canvas
        shadows
        dpr={dpr}
        gl={{ antialias: !quality.effects, powerPreference: 'high-performance' }}
        style={{ position: 'fixed', inset: 0, touchAction: 'none', background: '#141a26' }}
      >
        {/* Lower the resolution on slow machines, raise it back when it can. */}
        <PerformanceMonitor
          onChange={({ factor }) => setDpr(Math.round((quality.minDpr + (sharpest - quality.minDpr) * factor) * 10) / 10)}
          factor={1}
          flipflops={4}
        />
        <CameraRig />
        <Suspense fallback={null}>
          <Physics gravity={[0, -FLIGHT.gravity, 0]} timeStep={DT} paused={screen === 'paused'}>
            <Booster />
            <Tower />
          </Physics>
          <Sky palette={palette} />
          <Ocean palette={palette} />
          <Site palette={palette} />
          <Plume />
          <Smoke palette={palette} />
          {palette.rain && <Rain />}
          <Guide />
          <TowerCam />
          <Effects palette={palette} />
          <Warmup />
        </Suspense>
      </Canvas>

      {screen === 'menu' ? <Menu /> : <Hud />}
      {screen === 'paused' && <PausePanel />}
      {screen === 'result' && <ResultPanel />}
    </>
  );
}

/** Lets the player start only once everything is loaded and compiled. */
function Warmup() {
  const { gl, scene, camera } = useThree();
  const setReady = useGame((s) => s.setReady);
  useEffect(() => {
    let live = true;
    gl.compileAsync(scene, camera)
      .catch(() => undefined) // Compiling early only avoids a stutter.
      .then(() => live && setReady());
    return () => {
      live = false;
    };
  }, [gl, scene, camera, setReady]);
  return null;
}
