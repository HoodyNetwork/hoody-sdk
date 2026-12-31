// The list behind "@" in every message box. The box keeps the focus and the keys (useMentionBox): the arrows move the marked row
// (aria-activedescendant), Enter or Tab takes it (Enter on a gray row the arrows went to: its way out), Escape closes. A press with the mouse or a finger does the same and never takes the
// focus from the box. A row that opens (a computer, a folder, a section) goes one step in; its other half, "This folder" or "The whole
// computer", stands first inside. A row that can't be used stays in sight, gray, with the reason and, where there is one, the way out.
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { hostEnv, type ComputerShownState } from '@core';
import { cx } from '../controls/Button';
import { ComputerLetter } from '../data/ComputerRow';
import { useComputerStateWord } from '../data/ComputerRow.pure';
import { Icon, type IconName } from '../icons';
import corner from '../overlays/cutCorner.module.css';
import { useStrings } from '../strings';
import strings from './strings.en.json';
import s from './mention.module.css';

export interface MentionRow {
  /** Stable among the rows. */
  key: string;
  name: string;
  /** A computer shows its letter and color, everything else its sign. */
  sign: IconName;
  computer?: { color?: string | null; state?: ComputerShownState };
  /** Where it is or what it is, quieter: the folder, the title's notebook. */
  line?: string;
  /** The computer it is on, where the list holds things of several. */
  on?: string;
  /** Under which heading it stands; rows of one heading follow each other. */
  group?: string;
  /** Goes one step in instead of being chosen. */
  opens?: boolean;
  /** Why it can't be used, in a few words, and the way out. */
  off?: { why: string; way?: { label: string; onPress: () => void; busy?: boolean } };
}

export interface MentionMenuProps {
  /** The list's id (the box's aria-controls); a row's id is `${id}-${index}`. */
  id: string;
  /** Where the list stands, from the start: ["borealis", "srv", "shop"]. Empty at the start. */
  trail: readonly string[];
  rows: readonly MentionRow[];
  active: number;
  /** A line under the rows: reading, nothing found, could not be read. */
  note: string | null;
  busy?: boolean;
  onPick: (index: number) => void;
  onActive: (index: number) => void;
  /** One step back, by mouse or finger (Backspace does it in the box). */
  onBack: () => void;
}

export const mentionRowId = (id: string, index: number): string => `${id}-${index}`;

const GAP = 8;
const TALL = 416;
const WIDE = 640;

/** Over the box; under it where the room above is too small and there is more below. In the top layer where the browser has one: it stays
 *  beside the box when that moves or the page scrolls. */
function Frame({ children }: { children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    const el = at.current;
    const box = el?.parentElement;
    if (!el || !box || hostEnv().browserPage !== true) return undefined;
    const room = () => {
      const r = box.getBoundingClientRect();
      const bar = Math.min(document.querySelector('header')?.getBoundingClientRect().bottom ?? 0, 120);
      return { r, over: r.top - bar, under: window.innerHeight - r.bottom };
    };
    const first = room();
    // Chosen once, by the height the full list may take: the first rows may still be on their way.
    const down = first.over < Math.min(TALL, window.innerHeight * 0.6) + 2 * GAP && first.under > first.over;
    setBelow(down);
    if (typeof el.showPopover !== 'function') return undefined;
    const place = () => {
      const { r, over, under } = room();
      Object.assign(el.style, {
        left: `${r.left}px`, width: `${Math.min(r.width, WIDE)}px`,
        top: down ? `${r.bottom + GAP}px` : 'auto', bottom: down ? 'auto' : `${window.innerHeight - r.top + GAP}px`,
        maxHeight: `${Math.max(120, Math.min(TALL, window.innerHeight * 0.6, (down ? under : over) - 2 * GAP))}px`,
      });
    };
    el.setAttribute('popover', 'manual');
    place();
    try { el.showPopover(); } catch { el.removeAttribute('popover'); el.removeAttribute('style'); return undefined; }
    const seen = new ResizeObserver(place);
    seen.observe(box);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      seen.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, []);
  return <div ref={at} className={s.menu} data-slash-menu="" data-mention-menu="" data-below={below || undefined}><div className={cx(s.frame, corner.outer)}><div className={cx(s.inside, corner.inner)}>{children}</div></div></div>;
}

export function MentionMenu({ id, trail, rows, active, note, busy, onPick, onActive, onBack }: MentionMenuProps) {
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const groupId = useId();
  const keep = (e: MouseEvent) => { e.preventDefault(); };
  const activeKey = rows[active]?.key ?? null;
  useEffect(() => {
    if (activeKey === null || hostEnv().browserPage !== true) return;
    document.getElementById(mentionRowId(id, active))?.scrollIntoView?.({ block: 'nearest' });
  }, [id, active, activeKey]);

  const row = (r: MentionRow, i: number) => {
    const state = r.computer?.state;
    // The reason says more than the state does; without one the state stands there.
    const end = r.off?.why ?? (state && state !== 'running' ? word(state) : null);
    return (
      <li key={r.key} role="none" className={s.line} data-focused={i === active ? '' : undefined} onPointerMove={() => { if (i !== active) onActive(i); }}>
        <div
          id={mentionRowId(id, i)} role="option" aria-selected={i === active} aria-disabled={r.off ? true : undefined} tabIndex={-1}
          className={cx(s.row, r.off && s.rowOff)} onMouseDown={keep} onClick={() => onPick(i)}
        >
          <span className={s.sign}>{r.computer ? <ComputerLetter name={r.name} color={r.computer.color} /> : <Icon name={r.sign} />}</span>
          <span className={s.words}>
            <bdi className={s.name}>{r.name}</bdi>
            {r.line && <bdi className={s.where}>{r.line}</bdi>}
          </span>
          {r.on && <span className={s.on}><bdi>{t('chip.on', { computer: r.on })}</bdi></span>}
          {end && <span className={s.why}>{end}</span>}
          {r.off?.way && !r.off.way.busy && <span className={s.srOnly}>{t('key.way', { label: r.off.way.label })}</span>}
          {r.opens && !r.off && <><Icon name="chevron-right" size="sm" className={s.into} /><span className={s.srOnly}>{t('opens')}</span></>}
        </div>
        {r.off?.way && (
          <button type="button" tabIndex={-1} className={s.way} disabled={r.off.way.busy} onMouseDown={keep} onClick={r.off.way.onPress}>{r.off.way.label}</button>
        )}
      </li>
    );
  };

  const runs: { group: string | undefined; from: number; rows: MentionRow[] }[] = [];
  rows.forEach((r, i) => {
    const last = runs.at(-1);
    if (last && last.group === r.group) last.rows.push(r);
    else runs.push({ group: r.group, from: i, rows: [r] });
  });

  return (
    <Frame>
      {trail.length > 0 && (
        <div className={s.trail}>
          <button type="button" tabIndex={-1} className={s.back} onMouseDown={keep} onClick={onBack}><Icon name="arrow-left" size="sm" /><span className={s.srOnly}>{t('key.back')}</span></button>
          <span className={s.path}>{trail.map((x, i) => <Fragment key={i}>{i > 0 && <span className={s.slash}>/</span>}<bdi>{x}</bdi></Fragment>)}</span>
        </div>
      )}
      {rows.length > 0 && (
        <ul id={id} role="listbox" aria-label={t('list')} className={s.list}>
          {runs.map((g) => (g.group === undefined
            ? <Fragment key={`r${g.from}`}>{g.rows.map((r, j) => row(r, g.from + j))}</Fragment>
            : (
              <li key={`g${g.from}`} role="group" aria-labelledby={`${groupId}-${g.from}`} className={s.group}>
                <span id={`${groupId}-${g.from}`} className={s.header} aria-hidden="true">{g.group}</span>
                <ul role="none" className={s.rows}>{g.rows.map((r, j) => row(r, g.from + j))}</ul>
              </li>
            )))}
        </ul>
      )}
      {note && <p className={s.note} role="status" data-busy={busy || undefined}>{note}</p>}
    </Frame>
  );
}
