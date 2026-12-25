import { useEffect, useRef } from 'react';
import { MISSIONS } from '../config';
import { useGame } from '../store';
import { Stars } from './Stars';
import css from './ui.module.css';

/** Puts the keyboard on the main button as soon as a panel opens. */
function useFocus() {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return button;
}

export function PausePanel() {
  const { resume, start, openMenu } = useGame();
  const main = useFocus();
  return (
    <div className={css.panel} role="dialog" aria-label="Paused">
      <h2>Paused</h2>
      <div className={css.actions}>
        <button ref={main} type="button" className={css.primary} onClick={resume}>Resume</button>
        <button type="button" onClick={() => start()}>Retry</button>
        <button type="button" onClick={openMenu}>Missions</button>
      </div>
    </div>
  );
}

export function ResultPanel() {
  const { result, failure, mission, newBest, best, start, openMenu } = useGame();
  const main = useFocus();
  const next = mission + 1 < MISSIONS.length ? mission + 1 : null;

  if (failure) {
    return (
      <div className={css.panel} data-tone="bad" role="dialog" aria-label="Run failed">
        <h2>{failure.title}</h2>
        <p>{failure.detail}</p>
        <p className={css.tip}>{failure.tip}</p>
        <div className={css.actions}>
          <button ref={main} type="button" className={css.primary} onClick={() => start()}>
            Try again <kbd>R</kbd>
          </button>
          <button type="button" onClick={openMenu}>Missions</button>
        </div>
      </div>
    );
  }
  if (!result) return null;

  return (
    <div className={css.panel} data-tone="good" role="dialog" aria-label="Booster caught">
      <div className={css.resultHead}>
        <h2>Booster caught</h2>
        <Stars count={result.stars} large />
      </div>
      <table className={css.score}>
        <tbody>
          {result.parts.map((p) => (
            <tr key={p.label}>
              <th scope="row">{p.label}</th>
              <td>{p.note}</td>
              <td className={css.mono}>{p.points}<small> / {p.max}</small></td>
            </tr>
          ))}
          <tr>
            <th scope="row">Mission bonus</th>
            <td />
            <td className={css.mono}>×{result.multiplier}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{newBest ? 'New best' : `Best ${best[MISSIONS[mission].id]?.score.toLocaleString('en')}`}</td>
            <td className={css.mono}>{result.total.toLocaleString('en')}</td>
          </tr>
        </tfoot>
      </table>
      <div className={css.actions}>
        {next !== null ? (
          <button ref={main} type="button" className={css.primary} onClick={() => start(next)}>
            Next: {MISSIONS[next].name}
          </button>
        ) : (
          <button ref={main} type="button" className={css.primary} onClick={openMenu}>All missions caught</button>
        )}
        <button type="button" onClick={() => start()}>Again <kbd>R</kbd></button>
        {next !== null && <button type="button" onClick={openMenu}>Missions</button>}
      </div>
    </div>
  );
}
