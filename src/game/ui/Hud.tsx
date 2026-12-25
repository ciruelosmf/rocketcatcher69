import { useEffect, useRef } from 'react';
import { whyNotHold } from '../catch';
import { ARMS, FLIGHT, MISSIONS, WORLD } from '../config';
import { clamp } from '../flight';
import { runtime } from '../runtime';
import { approach, type Sim } from '../sim';
import { useGame } from '../store';
import { INSET } from '../scene/TowerCam';
import css from './ui.module.css';

/** Fastest fall that can still be stopped in time from this height. */
function safeSpeed(sim: Sim) {
  const brake = FLIGHT.gravity * (FLIGHT.thrustToWeight - 1) * 0.8;
  const room = Math.max(0, sim.telemetry.height - 1.5);
  return Math.sqrt(2 * brake * room + sim.mission.limits.touch ** 2);
}

/** One decimal, without ever showing "-0.0". */
const tenths = (v: number) => (Math.round(v * 10) / 10 || 0).toFixed(1);

type Cue = { text: string; tone: 'info' | 'good' | 'bad' };

function currentCue(sim: Sim): Cue | null {
  const { telemetry: t, mission, notice } = sim;
  if (sim.phase !== 'flying') return null;
  if (notice && sim.time - notice.time < 1.6) return { text: notice.text, tone: 'bad' };
  const fall = -t.verticalSpeed;
  if (sim.holding) {
    return fall > mission.limits.touch
      ? { text: 'Too fast, hold Space', tone: 'bad' }
      : { text: 'Arms holding. Ease it down', tone: 'good' };
  }
  if (sim.fuel <= 0) return { text: 'Out of fuel', tone: 'bad' };
  if (fall > safeSpeed(sim)) return { text: 'Hold Space to brake', tone: 'bad' };
  if (!sim.armsClosing && whyNotHold(t, mission.limits) === null) {
    return { text: 'Press E to close the arms', tone: 'good' };
  }
  if (sim.armsClosing && !sim.clamping && sim.arms >= 1) return { text: 'Arms are closed. Press E to open', tone: 'bad' };
  if (t.height < 10 && t.offset > mission.limits.offset) return { text: 'Line up before going lower', tone: 'info' };
  return null;
}

/** Flight instruments. The numbers change every frame, so they are written
 *  straight to the page instead of going through React. */
export function Hud() {
  const root = useRef<HTMLDivElement>(null);
  const mission = MISSIONS[useGame((s) => s.mission)];

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const get = <T extends Element = HTMLElement>(name: string) => el.querySelector<T>(`[data-id="${name}"]`)!;
    const parts = {
      height: get('height'),
      speed: get('speed'),
      speedBar: get('speedBar'),
      safe: get('safe'),
      drift: get('drift'),
      tilt: get('tilt'),
      fuel: get('fuel'),
      fuelBar: get('fuelBar'),
      time: get('time'),
      arms: get('arms'),
      cue: get('cue'),
      inset: get('inset'),
      world: get<SVGGElement>('world'),
      limit: get<SVGCircleElement>('limit'),
      dot: get<SVGGElement>('dot'),
      stop: get<SVGCircleElement>('stop'),
      lead: get<SVGLineElement>('lead'),
      offset: get('offset'),
      wind: get<SVGGElement>('wind'),
      windText: get('windText'),
    };
    let zoom = 12;
    let frame = 0;
    const write = (node: Element, text: string) => {
      if (node.textContent !== text) node.textContent = text;
    };
    const tone = (node: Element, over: boolean) => node.setAttribute('data-over', String(over));

    const draw = () => {
      frame = requestAnimationFrame(draw);
      const { sim, cameraYaw } = runtime;
      const { telemetry: t } = sim;
      const { limits } = sim.mission;
      const close = t.height < 6;

      write(parts.height, tenths(t.height));
      const fall = -t.verticalSpeed;
      const safe = safeSpeed(sim);
      write(parts.speed, `${fall > -0.05 ? '↓' : '↑'} ${tenths(Math.abs(fall))}`);
      tone(parts.speed, fall > safe);
      parts.speedBar.style.transform = `scaleX(${clamp(fall / 14, 0, 1)})`;
      tone(parts.speedBar, fall > safe);
      parts.safe.style.left = `${clamp(safe / 14, 0, 1) * 100}%`;
      write(parts.drift, t.drift.toFixed(1));
      tone(parts.drift, close && t.drift > limits.drift);
      write(parts.tilt, `${t.tilt.toFixed(0)}°`);
      tone(parts.tilt, close && t.tilt > limits.tilt);
      const fuel = sim.fuel / sim.mission.fuel;
      write(parts.fuel, `${Math.ceil(fuel * 100)}%`);
      parts.fuelBar.style.transform = `scaleX(${fuel})`;
      tone(parts.fuelBar, fuel < 0.2);
      write(parts.time, sim.time.toFixed(1));

      const arms = sim.holding
        ? 'Holding'
        : sim.armsClosing
          ? sim.arms < 1
            ? 'Closing'
            : 'Closed'
          : sim.arms > 0
            ? 'Opening'
            : 'Open';
      write(parts.arms, arms);

      const cue = currentCue(sim);
      parts.cue.dataset.tone = cue?.tone ?? 'none';
      if (cue) write(parts.cue, cue.text);
      parts.inset.style.opacity = approach(t) > 0 ? '1' : '0';

      // Target seen from above, turned so that up is where W pushes.
      const wantedZoom = clamp(74 / Math.max(t.offset * 1.25, 2.6), 6, 28);
      zoom += (wantedZoom - zoom) * 0.08;
      const cos = Math.cos(cameraYaw);
      const sin = Math.sin(cameraYaw);
      const place = (x: number, z: number) => {
        const px = (x * cos - z * sin) * zoom;
        const py = (x * sin + z * cos) * zoom;
        const length = Math.hypot(px, py);
        const fit = length > 88 ? 88 / length : 1;
        return [px * fit, py * fit] as const;
      };
      parts.world.setAttribute('transform', `rotate(${(cameraYaw * 180) / Math.PI}) scale(${zoom})`);
      parts.limit.setAttribute('r', String(limits.offset * zoom));
      const good = t.offset <= limits.offset;
      tone(parts.limit, !good);
      const [bx, by] = place(t.offX, t.offZ);
      parts.dot.setAttribute('transform', `translate(${bx} ${by})`);
      // Where the booster ends up if every key is released now.
      const [sx, sy] = place(t.offX + t.driftX * 0.9, t.offZ + t.driftZ * 0.9);
      parts.stop.setAttribute('cx', String(sx));
      parts.stop.setAttribute('cy', String(sy));
      parts.lead.setAttribute('x1', String(bx));
      parts.lead.setAttribute('y1', String(by));
      parts.lead.setAttribute('x2', String(sx));
      parts.lead.setAttribute('y2', String(sy));
      write(parts.offset, t.offset.toFixed(1));

      const wind = Math.hypot(sim.wind.x, sim.wind.z);
      const wx = sim.wind.x * cos - sim.wind.z * sin;
      const wy = sim.wind.x * sin + sim.wind.z * cos;
      parts.wind.style.opacity = wind > 0.02 ? '1' : '0';
      parts.wind.setAttribute(
        'transform',
        `rotate(${(Math.atan2(wy, wx) * 180) / Math.PI}) scale(${0.7 + wind})`,
      );
      write(parts.windText, wind > 0.02 ? (wind * 10).toFixed(0) : 'none');
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);

  const armX = ARMS.hingeX - WORLD.catchX;
  const towerX = -WORLD.catchX;
  return (
    <div ref={root} className={css.hud}>
      <div className={css.heading}>
        <strong>{mission.name}</strong>
        <span className={css.mono}>
          <span data-id="time">0.0</span> s
        </span>
      </div>

      <div className={css.keys} aria-hidden>
        <span><kbd>WASD</kbd> lean</span>
        <span><kbd>Space</kbd> engine</span>
        <span><kbd>E</kbd> arms</span>
        <span><kbd>R</kbd> retry</span>
        <span><kbd>Esc</kbd> pause</span>
      </div>

      <section className={css.gauges} aria-label="Flight data">
        <div className={css.big}>
          <span className={css.label}>Above the arms</span>
          <span className={css.value} data-id="height">0</span>
        </div>
        <div className={css.big}>
          <span className={css.label}>Fall speed</span>
          <span className={css.value} data-id="speed">0</span>
        </div>
        <div className={css.bar} title="The mark is the fastest speed you can still brake from">
          <i data-id="speedBar" />
          <b data-id="safe" />
        </div>
        <div className={css.small}>
          <span className={css.label}>Drift</span>
          <span className={css.value} data-id="drift">0</span>
          <span className={css.max}>max {mission.limits.drift}</span>
        </div>
        <div className={css.small}>
          <span className={css.label}>Lean</span>
          <span className={css.value} data-id="tilt">0</span>
          <span className={css.max}>max {mission.limits.tilt}°</span>
        </div>
        <div className={css.fuel}>
          <span className={css.label}>Fuel</span>
          <span className={css.bar}><i data-id="fuelBar" /></span>
          <span className={css.mono} data-id="fuel">100%</span>
        </div>
      </section>

      <div className={css.cue} data-id="cue" role="status" />

      <section className={css.target} aria-label="Position over the arms, seen from above">
        <svg viewBox="-100 -100 200 200">
          <circle className={css.dial} r="92" />
          <path className={css.cross} d="M-92 0H92M0-92V92" />
          <g data-id="world" className={css.plan}>
            <rect x={towerX - WORLD.tower.half} y={-WORLD.tower.half} width={WORLD.tower.half * 2} height={WORLD.tower.half * 2} />
            <path d={`M${armX} ${-ARMS.hingeZ}h${-ARMS.length}M${armX} ${ARMS.hingeZ}h${-ARMS.length}`} />
          </g>
          <circle data-id="limit" className={css.limit} r="12" />
          <line data-id="lead" className={css.lead} />
          <circle data-id="stop" className={css.stop} r="4" />
          <g data-id="dot">
            <circle className={css.dot} r="6" />
          </g>
          <g transform="translate(74 -74)">
            <g data-id="wind" className={css.wind}>
              <path d="M-14 0H10M4-6L11 0L4 6" />
            </g>
          </g>
        </svg>
        <dl>
          <div><dt>Off centre</dt><dd data-id="offset">0</dd></div>
          <div><dt>Wind</dt><dd data-id="windText">none</dd></div>
          <div><dt>Arms</dt><dd data-id="arms">Open</dd></div>
        </dl>
      </section>

      <div
        data-id="inset"
        className={css.inset}
        style={{ width: INSET.width, height: INSET.height, top: INSET.margin, right: INSET.margin }}
      >
        <span>Tower camera</span>
      </div>
    </div>
  );
}
