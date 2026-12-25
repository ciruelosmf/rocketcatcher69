import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MathUtils, Vector3, type PerspectiveCamera as Camera } from 'three';
import { WORLD } from '../config';
import { HOME_YAW, runtime } from '../runtime';
import { useGame } from '../store';

const FOV = 40;
const focus = new Vector3();
const right = new Vector3();

/** Keeps the booster and the arms in frame, moving in as they get close.
 *  Dragging turns it, the wheel zooms. */
export function CameraRig() {
  const camera = useRef<Camera>(null);
  const element = useThree((s) => s.gl.domElement);
  const user = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const view = useRef({ x: 0, y: 12, z: 0, distance: 40, yaw: HOME_YAW, pitch: 0.12 });

  useEffect(() => {
    let dragging = false;
    const down = (e: PointerEvent) => {
      dragging = true;
      element.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const u = user.current;
      u.yaw -= e.movementX * 0.005;
      u.pitch = MathUtils.clamp(u.pitch + e.movementY * 0.004, -0.12, 0.9);
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (e: WheelEvent) => {
      user.current.zoom = MathUtils.clamp(user.current.zoom * Math.exp(e.deltaY * 0.001), 0.6, 1.8);
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('wheel', wheel, { passive: true });
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('wheel', wheel);
    };
  }, [element]);

  useFrame(({ clock, size }, delta) => {
    const cam = camera.current;
    if (!cam) return;
    const { screen } = useGame.getState();
    const { sim, position: booster } = runtime;
    const u = user.current;
    const v = view.current;
    const aspect = size.width / size.height;

    let distance: number;
    let yaw = HOME_YAW + u.yaw;
    let pitch = 0.13 + u.pitch;
    if (screen === 'menu') {
      yaw += Math.sin(clock.elapsedTime * 0.08) * 0.3;
      pitch = 0.05 + u.pitch;
      focus.set(WORLD.catchX, 9.2, 0);
      distance = 27;
    } else {
      // While falling the arms matter as much as the booster. After a miss,
      // follow the booster down.
      const share = sim.phase === 'failed' ? 0.8 : 0.5;
      focus.set(WORLD.catchX, WORLD.armTopY - 1.5, WORLD.catchZ).lerp(booster, share);
      const tall = Math.abs(booster.y - (WORLD.armTopY - 1.5)) + 11;
      const wide = (Math.hypot(booster.x - WORLD.catchX, booster.z) * 2 + 10) / Math.min(aspect, 1.6);
      distance = Math.max(tall, wide) / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
      distance = MathUtils.clamp(distance * 1.06, 17, 90);
      // The score panel covers the lower half, so lift the caught booster.
      if (screen === 'result' && sim.phase === 'caught') {
        distance = 25;
        focus.y -= 4.5;
      }
    }
    if (aspect < 1.1) distance *= 1.1 / aspect;
    distance *= u.zoom;

    const cut = runtime.cutCamera;
    runtime.cutCamera = false;
    const ease = (from: number, to: number, speed: number) =>
      cut ? to : MathUtils.damp(from, to, speed, delta);
    v.x = ease(v.x, focus.x, 5);
    v.y = ease(v.y, focus.y, 6);
    v.z = ease(v.z, focus.z, 5);
    v.distance = ease(v.distance, distance, 2.5);
    v.yaw = ease(v.yaw, yaw, 10);
    v.pitch = ease(v.pitch, pitch, 10);
    runtime.cameraYaw = v.yaw;

    const flat = Math.cos(v.pitch) * v.distance;
    cam.position.set(
      v.x + Math.sin(v.yaw) * flat,
      Math.max(1.5, v.y + Math.sin(v.pitch) * v.distance),
      v.z + Math.cos(v.yaw) * flat,
    );
    cam.lookAt(v.x, v.y, v.z);
    // Leave room for the menu on the left on wide screens.
    if (screen === 'menu' && aspect > 1.1) {
      right.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      cam.position.addScaledVector(right, -v.distance * 0.2);
    }
  });

  return <PerspectiveCamera ref={camera} makeDefault fov={FOV} near={0.5} far={1800} />;
}
