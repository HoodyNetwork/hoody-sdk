// The colors of the look Objects to choose: the ready ones as discs, and sliders for one's own. Each track shows
// what the slider gives where it is. A held slider keeps its own value and draws the whole Hub straight on <html>
// (tuneSheet.ts showTune); only its release hands the value on, to be kept. Web only.
import { type CSSProperties, memo, useEffect, useRef, useState } from 'react';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import { useStrings } from '../strings';
import { DEFAULTS, mainColour, sameTune, TEAL, TUNE_MOST, tuneSwatch, type Mode, type Tune } from '../theme/tune';
import { READY_TUNES } from './readyTunes';
import { showTune } from './tuneSheet';
import strings from './tune.strings.en.json';
import s from './TuneSliders.module.css';

interface TuneProps {
  value: Tune;
  /** A slider let go: draw and keep it. */
  onChange: (next: Tune) => void;
  /** A slider starts to move. */
  onHold?: (() => void) | undefined;
  mode: Mode;
}

/** The colors along a track, from its start to its end, as the slider gives them; the knob's half stays free at both ends. */
function along(from: (at: number) => string, most: number, stops = 24): string {
  const all = Array.from({ length: stops + 1 }, (_, i) => from(Math.round((i * most) / stops)));
  return `${all[0]} 12px, ${all.slice(1, -1).join(', ')}, ${all[stops]} calc(100% - 12px)`;
}

interface OneProps {
  name: string;
  label: string;
  value: number;
  most: number;
  colours: string;
  /** Every step of a move. */
  onMove: (v: number) => void;
  /** The knob let go, or a key's step. */
  onDone: () => void;
}
function One({ name, label, value, most, colours, onMove, onDone }: OneProps) {
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  // The browser's own "change", which comes once at the end of a move; React's onChange is every step.
  useEffect(() => {
    const el = input.current;
    const end = () => done.current();
    el?.addEventListener('change', end);
    return () => el?.removeEventListener('change', end);
  }, []);
  return (
    <div className={s.one}>
      <span className={s.label} aria-hidden="true">{label}</span>
      <input ref={input} type="range" className={s.track} aria-label={name} min={0} max={most} step={1} value={value}
        style={{ '--along': colours } as CSSProperties} onChange={(e) => onMove(e.currentTarget.valueAsNumber)} />
    </div>
  );
}

/** A disc of these colors: the ground's, and over its lower half the main one. */
function Disc({ tune, mode }: { tune: Tune; mode: Mode }) {
  const c = tuneSwatch(tune, mode);
  return (
    <svg className={s.disc} viewBox="0 0 28 28" aria-hidden="true">
      <circle fill={mode === 'light' ? c.strip : c.card} cx="14" cy="14" r="14" />
      <path fill={c.main} d="M4.100 23.900A14 14 0 0 0 23.900 4.100Z" />
    </svg>
  );
}

function ReadyColor({ id, name, tune, mode, onHover }: { id: string; name: string; tune: Tune; mode: Mode; onHover: (on: boolean) => void }) {
  const press = useDisabledPressRef<HTMLButtonElement>();
  return (
    <ToggleButton ref={press} id={id} className={s.pick!} aria-label={name} onHoverChange={onHover}>
      <Disc tune={tune} mode={mode} />
    </ToggleButton>
  );
}

/** The default and the ready colors, one disc each. The line over them names the one under the pointer, else the chosen. */
export const ReadyColors = memo(function ReadyColors({ own, mode, onPick }: { own: Tune | null; mode: Mode; onPick: (next: Tune | null) => void }) {
  const t = useStrings(strings);
  const [over, setOver] = useState<string | null>(null);
  const all = [{ id: 'default', name: t('default'), tune: DEFAULTS[mode] }, ...READY_TUNES.map((r) => ({ ...r, name: t(`c.${r.id}`) }))];
  const chosen = own ? READY_TUNES.find((r) => sameTune(r.tune, own))?.id : 'default';
  return (
    <div className={s.group}>
      <p className={s.head}><b>{t('title')}</b> <span>{all.find((r) => r.id === (over ?? chosen))?.name ?? t('own')}</span></p>
      <ToggleButtonGroup className={s.ready!} aria-label={t('ready')} selectionMode="single" selectedKeys={chosen ? [chosen] : []}
        onSelectionChange={([k]) => { if (k !== undefined) onPick(READY_TUNES.find((r) => r.id === k)?.tune ?? null); }}>
        {all.map((r) => (
          <ReadyColor key={r.id} id={r.id} name={r.name} tune={r.tune} mode={mode} onHover={(on) => setOver(on ? r.id : null)} />
        ))}
      </ToggleButtonGroup>
    </div>
  );
});

export function TuneSliders({ value, onChange, onHold, mode }: TuneProps) {
  const t = useStrings(strings);
  // What the held slider shows; null while none is held.
  const [moved, setMoved] = useState<Tune | null>(null);
  const last = useRef<Tune | null>(null);
  const keep = useRef(onChange);
  useEffect(() => { keep.current = onChange; });
  const done = () => {
    const next = last.current;
    last.current = null;
    setMoved(null);
    if (next) keep.current(next);
  };
  // Closed while a knob is held: what was shown is kept, so nothing half-drawn stays behind.
  useEffect(() => () => { if (last.current) keep.current(last.current); }, []);
  const at = moved ?? value;
  const move = (part: Partial<Tune>) => {
    if (!last.current) onHold?.();
    const next = { ...(last.current ?? value), ...part };
    last.current = next;
    setMoved(next);
    showTune(next, mode);
  };
  // By day the strip shows a ground's hue best, at night a line on it: the ground itself is nearly black there.
  const ground = (part: Partial<Tune>) => tuneSwatch({ ...at, ...part }, mode)[mode === 'light' ? 'strip' : 'line'];
  // The ground's track shows the hue clearly even where little of it is set.
  const seen = Math.max(at.tint, 70);
  // `also`: what moves with it, so a color chosen while none of it is set is seen at once.
  const one = (key: keyof Tune, label: string, name: string, from: (v: number) => string, also: Partial<Tune> = {}) => (
    <One label={label} name={name} value={at[key]} most={TUNE_MOST[key]} colours={along(from, TUNE_MOST[key])} onMove={(v) => move({ ...also, [key]: v })} onDone={done} />
  );
  return (
    <div className={s.all}>
      <div className={s.group}>
        {one('ground', t('ground'), t('ground.hue'), (v) => ground({ ground: v, tint: seen }), at.tint === 0 ? { tint: TEAL.tint } : {})}
        {one('tint', t('tint'), t('tint.name'), (v) => ground({ tint: v }))}
      </div>
      <div className={s.group}>
        {one('main', t('main'), t('main'), (v) => mainColour({ main: v, strength: Math.max(at.strength, 60) }, mode), at.strength === 0 ? { strength: 60 } : {})}
        {one('strength', t('strength'), t('strength.name'), (v) => mainColour({ main: at.main, strength: v }, mode))}
      </div>
      <div className={s.group}>
        {one('contrast', t('contrast'), t('contrast'), (v) => ground({ contrast: v }))}
        {mode === 'dark'
          ? one('night', t('night'), t('night.name'), (v) => tuneSwatch({ ...at, night: v }, mode).ground)
          : one('day', t('night'), t('night'), (v) => tuneSwatch({ ...at, day: v }, mode).ground)}
      </div>
    </div>
  );
}
