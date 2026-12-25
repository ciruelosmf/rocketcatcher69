import { useProgress } from '@react-three/drei';
import { MISSIONS } from '../config';
import { isUnlocked, useGame } from '../store';
import { Stars } from './Stars';
import css from './ui.module.css';

const CONTROLS = [
  ['W A S D', 'Lean the booster. Let go and it brakes'],
  ['Space', 'Engine'],
  ['E', 'Close or open the arms'],
  ['R', 'Retry'],
  ['Mouse', 'Turn and zoom the camera'],
];

export function Menu() {
  const { ready, mission, best, selectMission, start } = useGame();
  const { progress } = useProgress();
  const chosen = MISSIONS[mission];

  return (
    <div className={css.menu}>
      <header className={css.welcome}>
        <div className={css.portrait}>
          <img src="/initialpopup.webp" alt="Flight controller holding a tablet" width={321} height={321} />
        </div>
        <div>
          <h1>RocketCatcher69</h1>
          <p>Bring the booster down between the arms, close them around it, and set it down gently.</p>
        </div>
      </header>

      <ol className={css.missions}>
        {MISSIONS.map((m, i) => {
          const open = isUnlocked(best, i);
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={i === mission}
                disabled={!open}
                onClick={() => selectMission(i)}
                onDoubleClick={() => start(i)}
              >
                <span className={css.number}>{i + 1}</span>
                <span className={css.name}>{m.name}</span>
                {open ? (
                  <>
                    <span className={css.mono}>{best[m.id]?.score.toLocaleString('en') ?? ''}</span>
                    <Stars count={best[m.id]?.stars ?? 0} />
                  </>
                ) : (
                  <span className={css.locked}>Catch mission {i} first</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <p className={css.brief}>{chosen.brief}</p>
      <button type="button" className={css.primary} disabled={!ready} onClick={() => start()}>
        {ready ? 'Start descent' : `Loading ${Math.round(progress)}%`}
      </button>

      <dl className={css.controls}>
        {CONTROLS.map(([key, what]) => (
          <div key={key}>
            <dt><kbd>{key}</kbd></dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
