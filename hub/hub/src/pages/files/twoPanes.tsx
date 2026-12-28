// Two Files panes side by side with the kit Splitter between them (view.tsx draws it when both fit). Its own module
// so the terminal draws the split with its own sibling (twoPanes.term.tsx): the share lives in an inline style here,
// which the terminal Hub does not read.
import { Splitter, useStrings } from '@kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { watchPaneRoom } from './paneRoom.web';
import { splitBounds } from './twoPanes.pure';
import s from './files.module.css';
import strings from './strings.en.json';

const HIDDEN = { display: 'none' } as const;

/** Two panes side by side. The grid draws the same share the splitter announces: the share is held inside the
 *  bounds the panes' measured room allows, so a pane is never squeezed below PANE_MIN by the split and a step the
 *  grid cannot show is never announced.
 *    `show`: one side alone, where the page has room for one. The other one stays as it is, out of sight: what is picked in it, the
 *  dialog open over it and what was typed there outlive a window that gets narrow and wide again. */
export function TwoPanes({ a, b, show = 'both' }: { a: ReactNode; b: ReactNode; show?: 'a' | 'b' | 'both' }) {
  const t = useStrings(strings);
  const slotA = useRef<HTMLDivElement>(null);
  const slotB = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [split, setSplit] = useState(50);
  // Read again too when a pane comes or goes: the grid keeps its width then, and says nothing.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    return watchPaneRoom(el, () => setRoom((slotA.current?.clientWidth ?? 0) + (slotB.current?.clientWidth ?? 0)));
  }, [show]);
  const [lo, hi] = splitBounds(room);
  const value = Math.min(hi, Math.max(lo, split));
  const both = show === 'both';
  return (
    <div ref={grid} className={s.panes} style={{ gridTemplateColumns: both ? `minmax(0, ${value}fr) auto minmax(0, ${100 - value}fr)` : 'minmax(0, 1fr)' }}>
      <div ref={slotA} id="files-pane-a" className={s.paneSlot} style={show === 'b' ? HIDDEN : undefined}>{a}</div>
      {both ? (
        <Splitter
          orientation="vertical"
          value={value}
          min={lo}
          max={hi}
          label={t('split.label')}
          controls="files-pane-a"
          onStep={(d) => setSplit(Math.min(hi, Math.max(lo, value + d)))}
          onEqualise={() => setSplit(50)}
        />
      ) : null}
      <div ref={slotB} id="files-pane-b" className={s.paneSlot} style={show === 'a' ? HIDDEN : undefined}>{b}</div>
    </div>
  );
}
