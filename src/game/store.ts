// Things that change rarely: which screen is up, which mission, saved scores.

import { create } from 'zustand';
import type { CatchResult, Failure } from './catch';
import { MISSIONS } from './config';
import { runtime } from './runtime';
import { PARKED_SPAWN, parkedSim, startRun } from './sim';

export type Screen = 'menu' | 'flying' | 'paused' | 'result';

export interface Best {
  score: number;
  stars: number;
}

const SAVE_KEY = 'rocketcatcher69:v1';

function loadBest(): Record<string, Best> {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
    const best: Record<string, Best> = {};
    for (const { id } of MISSIONS) {
      const entry = saved?.best?.[id];
      if (Number.isFinite(entry?.score) && Number.isFinite(entry?.stars)) best[id] = entry;
    }
    return best;
  } catch {
    return {}; // Storage blocked or damaged: start fresh.
  }
}

function saveBest(best: Record<string, Best>) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ best }));
  } catch {
    // Storage blocked: scores last until the tab closes.
  }
}

interface GameStore {
  screen: Screen;
  /** Textures and shaders are ready, so the game can start. */
  ready: boolean;
  mission: number;
  best: Record<string, Best>;
  result: CatchResult | null;
  failure: Failure | null;
  newBest: boolean;
  setReady: () => void;
  selectMission: (index: number) => void;
  start: (index?: number) => void;
  finish: () => void;
  pause: () => void;
  resume: () => void;
  openMenu: () => void;
}

export const isUnlocked = (best: Record<string, Best>, index: number) =>
  index === 0 || Boolean(best[MISSIONS[index - 1].id]);

export const useGame = create<GameStore>((set, get) => ({
  screen: 'menu',
  ready: false,
  mission: 0,
  best: loadBest(),
  result: null,
  failure: null,
  newBest: false,

  setReady: () => set({ ready: true }),

  selectMission: (index) => {
    if (isUnlocked(get().best, index)) set({ mission: index });
  },

  start: (index = get().mission) => {
    if (!get().ready || !isUnlocked(get().best, index)) return;
    const { sim, spawn } = startRun(MISSIONS[index]);
    Object.assign(runtime, { sim, spawn, respawn: true, cutCamera: true, armKey: false });
    set({ screen: 'flying', mission: index, result: null, failure: null, newBest: false });
  },

  finish: () => {
    const { result, failure, mission } = runtime.sim;
    if (get().screen !== 'flying') return;
    if (!result) return set({ screen: 'result', result: null, failure });
    const previous = get().best[mission.id];
    const best = {
      ...get().best,
      [mission.id]: {
        score: Math.max(previous?.score ?? 0, result.total),
        stars: Math.max(previous?.stars ?? 0, result.stars),
      },
    };
    saveBest(best);
    set({
      screen: 'result',
      result,
      failure: null,
      best,
      newBest: !previous || result.total > previous.score,
    });
  },

  pause: () => {
    if (get().screen === 'flying' && runtime.sim.phase === 'flying') set({ screen: 'paused' });
  },

  resume: () => {
    if (get().screen === 'paused') set({ screen: 'flying' });
  },

  openMenu: () => {
    Object.assign(runtime, {
      sim: parkedSim(MISSIONS[get().mission]),
      spawn: PARKED_SPAWN,
      respawn: true,
      cutCamera: true,
    });
    set({ screen: 'menu', result: null, failure: null });
  },
}));
