import { useEffect } from 'react';
import { runtime } from './runtime';
import { useGame } from './store';

const FLIGHT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

/** One set of listeners for the whole session. Uses key positions
 *  (event.code), so Caps Lock and other keyboard layouts don't matter. */
export function useControls() {
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const game = useGame.getState();
      const inRun = game.screen === 'flying';

      if (FLIGHT_KEYS.has(event.code) && inRun) {
        event.preventDefault(); // no page scroll, no pressing a focused button
        runtime.keys.add(event.code);
        return;
      }
      if (event.repeat) return;

      if (event.code === 'KeyE' && inRun) {
        runtime.armKey = true;
      } else if (event.code === 'KeyR' && game.screen !== 'menu') {
        game.start();
      } else if (event.code === 'Escape') {
        if (inRun) game.pause();
        else if (game.screen === 'paused') game.resume();
        else if (game.screen === 'result') game.openMenu();
      }
    };
    const up = (event: KeyboardEvent) => runtime.keys.delete(event.code);
    const away = () => {
      runtime.keys.clear();
      useGame.getState().pause();
    };
    const hidden = () => {
      if (document.hidden) away();
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', hidden);
      runtime.keys.clear();
    };
  }, []);

  // Keys held while a menu opens must not carry over into the next run.
  const screen = useGame((s) => s.screen);
  useEffect(() => {
    if (screen !== 'flying') runtime.keys.clear();
  }, [screen]);
}
