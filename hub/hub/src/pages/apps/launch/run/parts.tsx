// The drawn parts of "Run a program" that every way in uses: the four large cards, the small tiles under a field, two
// fields side by side, and the line that says where one sees what was started. The terminal draws them in parts.term.tsx.
import { Icon, PixelSign, type PixelSignName } from '@kit';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { RUN_WAYS, type RunFound, type RunTile, type RunWay, type WayWords } from './run.pure';
import s from './run.module.css';

/** Docker's own mark, in its own blue. */
function DockerMark() {
  return (
    <svg viewBox="-2.56 -38.19 261.12 261.12" className={s.docker} aria-hidden="true">
      <path fill="currentColor" d="M250.716 70.497c-5.765-4-18.976-5.5-29.304-3.5c-1.2-10-6.725-18.749-16.333-26.499l-5.524-4l-3.844 5.75c-4.803 7.5-7.205 18-6.485 28c.24 3.499 1.441 9.749 5.044 15.249c-3.362 2-10.328 4.5-19.455 4.5H1.155l-.48 2c-1.682 9.999-1.682 41.248 18.014 65.247c14.892 18.249 36.99 27.499 66.053 27.499c62.93 0 109.528-30.25 131.386-84.997c8.647.25 27.142 0 36.51-18.75c.24-.5.72-1.5 2.401-5.249l.961-2zM139.986 0h-26.42v24.999h26.42zm0 29.999h-26.42v24.999h26.42zm-31.225 0h-26.42v24.999h26.42zm-31.225 0H51.115v24.999h26.421zM46.311 59.998H19.89v24.999h26.42zm31.225 0H51.115v24.999h26.421zm31.225 0h-26.42v24.999h26.42zm31.226 0h-26.422v24.999h26.422zm31.225 0H144.79v24.999h26.422z" />
    </svg>
  );
}

const PICTURE: Record<RunWay, ReactNode> = {
  app: <PixelSign name="apps" size={32} />,
  github: <span className={s.github}><Icon name="github" tone="ink" /></span>,
  image: <DockerMark />,
  command: <PixelSign name="terminal" size={32} />,
};

/** The window's first choice: one card for each way in, its picture above its name. */
export function WayCards({ label, words, value, onChange, isDisabled = false }: { label: string; words: Record<RunWay, WayWords>; value: RunWay; onChange: (w: RunWay) => void; isDisabled?: boolean }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={s.ways}>
      {RUN_WAYS.map((w) => (
        <label key={w} className={s.way} data-selected={w === value ? '' : undefined} data-way={w}>
          <input type="radio" name={id} value={w} checked={w === value} disabled={isDisabled} onChange={() => onChange(w)} aria-label={words[w].name} aria-describedby={`${id}-${w}`} />
          <span className={s.wayPicture} aria-hidden="true">{PICTURE[w]}</span>
          <span className={s.wayName}>{words[w].name}</span>
          <span id={`${id}-${w}`} className={s.wayLine}>{words[w].line}</span>
          <span className={s.tick} aria-hidden="true"><Icon name="check" size="sm" /></span>
        </label>
      ))}
    </div>
  );
}

/** What had the focus went away with the list or the way it stood in: `selector` in here takes it as this appears. Left
 *  alone, the window hands it to its Close, and the next Enter throws everything away. `always`: whatever has it by then. */
function useTakesFocus(selector: string | undefined, always = false) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (selector && (always || document.activeElement === document.body)) box.current?.querySelector<HTMLElement>(selector)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only as it appears: a later press keeps its own focus
  }, []);
  return box;
}

/** Up to four things one press fills the field with. */
export function RunTiles({ label, items, picked, onPick, isDisabled = false }: { label: string; items: readonly RunTile[]; picked?: string | undefined; onPick: (id: string) => void; isDisabled?: boolean }) {
  const box = useTakesFocus('[aria-pressed="true"]');
  if (!items.length) return null;
  return (
    <div ref={box} role="group" aria-label={label} className={s.tiles}>
      {items.map((x) => (
        <button key={x.id} type="button" className={s.tile} data-mono={x.mono ? '' : undefined} aria-pressed={x.id === picked} disabled={isDisabled} onClick={() => onPick(x.id)}>
          {x.mark ? <span className={s.tileMark} aria-hidden="true">{x.mark}</span> : null}
          <span className={s.tileName}>{x.name}</span>
        </button>
      ))}
    </div>
  );
}

/** What was found, one row each; a press on the row takes it: the rows go, and the field above, which now says it, has the focus. */
export function RunRows({ label, items, onPick }: { label: string; items: readonly RunFound[]; onPick: (id: string) => void }) {
  return (
    <ul className={s.rows} aria-label={label}>
      {items.map((x) => (
        <li key={x.id}>
          <button type="button" className={s.row} onClick={(e) => { e.currentTarget.closest(`.${s.field}`)?.querySelector('input')?.focus(); onPick(x.id); }}>
            <bdi className={s.rowName}>{x.name}</bdi>
            {x.line ? <span className={s.rowLine}>{x.line}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One quiet line under a field. */
export function RunNote({ children }: { children: ReactNode }) {
  return <p className={s.note} role="status" /* reason: what the field above found, read once */>{children}</p>;
}

/** The parts of the form, one under the other. `broad`: the window's own form, which keeps the window at one width (that of two
 *  columns, kit/overlays/WindowColumns) while its ways and lists change. */
export function RunForm({ children, broad = false }: { children: ReactNode; broad?: boolean }) {
  return <div className={s.form} data-window-broad={broad ? '' : undefined}>{children}</div>;
}

/** A field and what belongs right under it. */
export function RunField({ children, takesFocus = false }: { children: ReactNode; /** Its input takes the focus the way before it left behind (an address typed there leads here). */ takesFocus?: boolean }) {
  const box = useTakesFocus(takesFocus ? 'input' : undefined, true);
  return <div ref={box} className={s.field}>{children}</div>;
}

/** Two short fields side by side; one under the other where the window is narrow. */
export function RunTwo({ children }: { children: ReactNode }) {
  return <div className={s.two}>{children}</div>;
}

/** The AI and its thinking level, as one field as large as Computer. A press on it opens the list of models; the level at its
 *  end has a menu of its own (none for a model without levels). */
export function RunModel({ label, name, onPress, level }: { label: string; name: string; onPress: () => void; level?: ReactNode }) {
  return (
    <div className={s.framed}>
      <button type="button" className={s.model} aria-label={`${label}: ${name}`} aria-haspopup="dialog" onClick={onPress}>
        <span className={s.modelName}>{name}</span>
        <Icon name="chevron-down" size="sm" />
      </button>
      {level ? <div className={s.level}>{level}</div> : null}
    </div>
  );
}

/** A part's name, with its one quiet action at the end of the line. */
export function RunLabel({ children, action }: { children: string; action?: ReactNode }) {
  return <div className={s.label}><span>{children}</span>{action ?? null}</div>;
}

/** Where one sees it once it runs. */
export function RunSeen({ title, sign, name, line }: { title: string; sign: PixelSignName; name: string; line: string }) {
  return (
    <div className={s.field}>
      <RunLabel>{title}</RunLabel>
      <div className={s.seen}>
        <PixelSign name={sign} size={24} />
        <span><b>{name}</b><span>{line}</span></span>
      </div>
    </div>
  );
}

/** The parts a page outside this folder draws its own way in with (Programs: a command). */
export const RUN_PARTS = { RunForm, RunField, RunTwo, RunLabel, RunNote, RunTiles, RunSeen };
export type RunParts = typeof RUN_PARTS;
