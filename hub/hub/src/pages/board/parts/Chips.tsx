// Tile chips: one tile at a time. A chip per slot in reading order ("program-N · computer" with
// the live dot, "Empty" for an empty slot), the current one in the selected style; tap switches, long press (500 ms)
// or the menu key opens the tile menu; ＋ at the end adds a tile. On phones the Board menu button starts the row.
// A Board that pages (tiles past a page) also gets the pager: its page count and Previous and Next page, before the ＋.
// A tile header dragged onto a chip swaps the two: the chip under the pointer is drawn as the drop place.
// A tile whose Bot waits on an approval: its chip carries the Needs you mark and "waiting for you" in its name; the Board's
// Waiting control (BoardWaiting) sits after the chips that scroll, before the pager, so scrolling never hides it.
import { IconButton, NeedsMark, StripMore, Tag, useStripEdges, cx } from '@kit';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { DockWatch, useLayoutWatch } from './layoutWatch';
import { useT } from './text';
import s from './board.module.css';
import type { TileInfo } from './tileInfo';

export const LONG_PRESS_MS = 500;

export interface ChipsPager {
  page: number;
  pages: number;
  onStep: (step: 1 | -1) => void;
}

export interface ChipsProps {
  infos: readonly TileInfo[];
  current: string;
  canAdd: boolean;
  addReason: string;
  onSelect: (slot: string) => void;
  onMenu: (slot: string) => void;
  onAdd: () => void;
  pager?: ChipsPager | null;
  start?: ReactNode;
  end?: ReactNode;
  /** The slot whose chip a tile drag would drop on now, drawn as the drop place. */
  dropTarget?: string | null;
  /** Slots whose Bot waits on an approval: their chips carry the Needs you mark and say so in their name. */
  waiting?: ReadonlySet<string>;
  /** The Board's Waiting control (BoardWaiting), after the chips that scroll, so it never scrolls away. */
  waitingControl?: ReactNode;
}

/**
 * The tile chip under a point, for a tile drag: its slot, or null over anything else. jsdom and a browser both answer
 * from what is drawn (elementFromPoint), so a chip scrolled away under a still pointer is no longer under it.
 */
export function chipDropAt(x: number, y: number): string | null {
  const el = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
  return el?.closest('[data-chip-slot]')?.getAttribute('data-chip-slot') ?? null;
}

/**
 * Where the row must stay clear of what covers it, in px, measured as the kit's toasts measure the dock
 * (`[data-hub-dock]`, kit/states/Toast.tsx), re-measured by useLayoutWatch (the dock opening, closing, resizing or
 * sliding in; the window and the visual viewport resizing), never by a timer:
 *   - `cover`: how far an Ask dock drawn over the page (the 768-1279 overlay) covers the row at its end (0 when the dock
 *     sits beside the page, is closed, or covers the whole row: the phone's sheet is its own screen). Set as
 *     --board-dock-cover, which board.module.css adds to the row's end padding.
 *   - `lift`: how far the row's foot is below what the person sees (the phone keyboard shrinks the visual viewport
 *     only). Set as --board-keyboard-lift, the row's relative offset upward (the tiles keep their size), so a row kept
 *     under an open keyboard (a tile waits out of sight) is drawn above the keyboard and its Show can be pressed. Only
 *     while the row carries the Waiting control (`waiting`): a row without it stays where it is, behind a keyboard, so
 *     it never sits over the line being typed for nothing. While a tile waits the raised row may cover the foot of the
 *     tile being typed in (the approval is what the row is raised for).
 */
function useRowClearance(waiting: boolean): { rowRef: RefObject<HTMLDivElement | null>; cover: number; lift: number; poke: () => void } {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState({ cover: 0, lift: 0 });
  const poke = useLayoutWatch(true, waiting ? 'waiting' : '', () => {
    const row = rowRef.current;
    const dock = document.querySelector('[data-hub-dock]');
    let c = 0;
    let l = 0;
    if (row) {
      const a = row.getBoundingClientRect();
      if (dock) {
        const b = dock.getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && b.top < a.bottom && b.bottom > a.top) c = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        if (c >= a.width - 1) c = 0;
      }
      const vv = window.visualViewport;
      // Not while zoomed in (a pinch shrinks the visual viewport too, and the person pans to the row).
      const zoomed = vv && typeof vv.scale === 'number' && vv.scale > 1.01;
      if (waiting && vv && !zoomed && a.height > 0 && Number.isFinite(vv.height) && vv.height > 0) {
        // Where the row would sit without the lift it is drawn with now (a relative offset: its box moves, the layout does
        // not), against the bottom of what the person sees.
        const seenBottom = (Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0) + vv.height;
        const drawnLift = parseFloat(row.style.getPropertyValue('--board-keyboard-lift')) || 0;
        l = Math.max(0, a.bottom + drawnLift - seenBottom);
      }
    }
    const next = { cover: Math.round(c), lift: Math.round(l) };
    setRoom((was) => (was.cover === next.cover && was.lift === next.lift ? was : next));
  }, { sized: () => [rowRef.current, document.querySelector('[data-hub-dock]')].filter((el): el is Element => el !== null) });
  return { rowRef, ...room, poke };
}

export function Chips(p: ChipsProps) {
  const t = useT();
  const { ref, edges, fadeClassName } = useStripEdges<HTMLDivElement>(p.current, '[aria-current="true"]');
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);
  const down = (slot: string) => {
    const st = { fired: false, timer: setTimeout(() => { st.fired = true; p.onMenu(slot); }, LONG_PRESS_MS) };
    press.current = st;
  };
  const up = () => { if (press.current) clearTimeout(press.current.timer); };
  const { rowRef, cover, lift, poke } = useRowClearance(!!p.waitingControl);
  const room: Record<string, string> = {};
  if (cover > 0) room['--board-dock-cover'] = `${cover}px`;
  if (lift > 0) room['--board-keyboard-lift'] = `${lift}px`;
  return (
    <div
      ref={rowRef}
      className={s.chips}
      // The row keeps clear of an Ask dock drawn over the page (768-1279) and of the phone keyboard: its controls stay
      // where they can be seen and pressed.
      style={cover > 0 || lift > 0 ? room : undefined}
      // A waiting tile out of sight keeps the row while the phone keyboard is open (board.module.css .keyboardOpen).
      data-waiting={p.waitingControl ? '' : undefined}
      // The row Show keeps a revealed control above (outOfView revealInSeen), raised over the tiles by an open keyboard.
      data-board-row=""
    >
      <DockWatch onChange={poke} />
      {p.start}
      <span className={s.stripMore}><StripMore side="start" edges={edges} scroller={ref} /></span>
      <div ref={ref} className={cx(s.chipScroller, fadeClassName)} role="toolbar" aria-label={t('chips')}>
        {p.infos.map((i) => (
          <button
            key={i.slot}
            type="button"
            className={cx(s.chipBtn, !i.tile && s.chipEmpty)}
            aria-current={i.slot === p.current ? 'true' : undefined}
            aria-label={p.waiting?.has(i.slot) ? t('chip.waiting', { label: i.label }) : undefined}
            data-chip-slot={i.slot}
            data-own-hold=""
            data-drop-target={p.dropTarget === i.slot ? '' : undefined}
            onPointerDown={() => down(i.slot)}
            onPointerUp={up}
            onPointerLeave={up}
            onPointerCancel={up}
            onContextMenu={(e) => { e.preventDefault(); p.onMenu(i.slot); }}
            onKeyDown={(e) => { if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); p.onMenu(i.slot); } }}
            onClick={() => { if (press.current?.fired) { press.current = null; return; } p.onSelect(i.slot); }}
          >
            {i.tile && <span className={cx(s.dot, i.state === 'live' ? s.dotLoaded : s.dotStopped)} aria-hidden="true" />}
            <span className={s.chipsText} dir="auto">{i.label}</span>
            {p.waiting?.has(i.slot) && <NeedsMark />}
          </button>
        ))}
      </div>
      <span className={s.stripMore}><StripMore side="end" edges={edges} scroller={ref} /></span>
      {p.waitingControl}
      {p.pager && <Tag>{t('pager.count', { page: p.pager.page + 1, pages: p.pager.pages })}</Tag>}
      {p.pager && <IconButton icon="chevron-left" label={t('pager.prev')} isDisabled={p.pager.page <= 0} onPress={() => p.pager?.onStep(-1)} />}
      {p.pager && <IconButton icon="chevron-right" label={t('pager.next')} isDisabled={p.pager.page >= p.pager.pages - 1} onPress={() => p.pager?.onStep(1)} />}
      <IconButton icon="plus" label={p.canAdd ? t('board.addProgram') : p.addReason} onPress={p.onAdd} isDisabled={!p.canAdd} />
      {p.end}
    </div>
  );
}
