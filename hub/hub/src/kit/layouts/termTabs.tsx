// A row of tabs in the terminal (DetailPage's tabs): Tab reaches the strip, ←/→ (h/l) move between items and open
// them (the web's automatic tab activation), Home/End jump to the ends; a click opens. The strip is the kit's tab
// strip (prims TabFace and TabRule, as Tabs.term draws it): the open item is bold over the heavy run of the rule, the
// others muted, so the choice reads in mono and opening a tab moves nothing; the focused one is on the focus plate
// (focusInk; bold and underlined in mono). One row, never wrapped: a strip
// wider than its room shows the run of tabs around the open one, with "‹ n" / "n ›" counting the tabs out of view.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Box, Text, useBoxSize, useFocusable, type Key } from '../../term/prim';
import { hubKey } from '../../term/shell/hubKey';
import { jumpTakes } from '../jumpWait';
import { TAB_MORE_CELLS, tabWindow } from '../controls/Tabs.pure';
import { useFocusSem } from './termParts';
import { TabRule, TAB_LEAD_CELLS, TabFace, tabUnder, tabFaceCells, useHoverFill } from '@term/kit';

export interface TabStripItem { id: string; label: string; badge?: ReactNode; isDisabled?: boolean }

/** A badge's words; null for none, or for a badge that is not words (drawn as one dot). */
const badgeWords = (b: ReactNode): string | null => (typeof b === 'string' || typeof b === 'number' ? String(b) : null);
const hasBadge = (b: ReactNode): boolean => b !== undefined && b !== null && b !== false;

function Tab({ item, open, onOpen, onKey, register, wanted }: {
  item: TabStripItem; open: boolean; onOpen: () => void; onKey: (k: Key) => boolean; register: (focus: (() => void) | null) => void;
  /** The tab a key move went to while it was out of view: it takes the focus once it is drawn. */
  wanted: { current: string | null };
}): ReactNode {
  const f = useFocusable({ disabled: item.isDisabled, onKey: (k) => (k.name === 'return' || k.name === 'space' ? (onOpen(), true) : onKey(k)) });
  // Registered while drawn: a tab that leaves the view (the strip folds around the open one) is no longer a place to
  // move the focus to.
  useLayoutEffect(() => { register(f.focus); return () => register(null); });
  // Only as the open tab: a move whose selection was refused (the value stayed) leaves nothing to follow.
  useEffect(() => { if (open && wanted.current === item.id) { wanted.current = null; f.focus(); } });
  // Any other tab taking the focus (a press, a key move, the focus coming back) ends a move still waiting.
  useEffect(() => { if (f.focused && wanted.current !== null && wanted.current !== item.id) wanted.current = null; }, [f.focused, wanted, item.id]);
  const ref = useFocusSem(f, { role: 'tab', name: item.label, selected: open, ...(item.isDisabled ? { disabled: true } : {}) });
  const hover = useHoverFill(item.isDisabled === true, f.focused);
  return (
    <Box dir="row" boxRef={ref} shrink={0} {...hover} onPress={item.isDisabled ? undefined : () => { f.focus(); onOpen(); }}>
      <TabFace label={item.label} badge={badgeWords(item.badge)} dot={hasBadge(item.badge)} open={open} focused={f.focused} off={item.isDisabled === true} />
    </Box>
  );
}

export function TabStrip({ items, value, onChange, label }: { items: readonly TabStripItem[]; value: string | undefined; onChange: (id: string) => void; label?: string }): ReactNode {
  const focusers = useRef(new Map<string, () => void>());
  const wanted = useRef<string | null>(null);
  const usable = items.filter((x) => !x.isDisabled);
  // The focus goes with the move: to the tab at once when it is drawn, else (a folded strip, the tab out of view until
  // the strip folds around it) as soon as it is.
  const go = (to: TabStripItem | undefined) => {
    if (!to) return;
    onChange(to.id);
    const fn = focusers.current.get(to.id);
    if (fn) { wanted.current = null; fn(); } else wanted.current = to.id;
  };
  // A later selection of another tab (the page's own, or the page replacing the move's) ends a move still waiting.
  useEffect(() => { if (wanted.current !== null && value !== wanted.current) wanted.current = null; }, [value]);
  const onKey = (from: string) => (k: Key): boolean => {
    // `g` came just before: `l` and `h` name the page to go to (Logs, Home), and move no tab.
    if (jumpTakes(hubKey(k).key)) return false;
    const i = usable.findIndex((x) => x.id === from);
    if (k.name === 'right' || k.name === 'l') { go(usable[(i + 1) % usable.length]); return true; }
    if (k.name === 'left' || k.name === 'h') { go(usable[(i - 1 + usable.length) % usable.length]); return true; }
    if (k.name === 'home') { go(usable[0]); return true; }
    if (k.name === 'end') { go(usable[usable.length - 1]); return true; }
    return false;
  };
  // The room is the strip's own box (its parent's width), never its folded tabs. Before the first layout: every tab.
  const [size, onSize] = useBoxSize();
  const widths = items.map((x) => tabFaceCells(x.label, badgeWords(x.badge), hasBadge(x.badge)));
  const openAt = items.findIndex((x) => x.id === value);
  const win = size ? tabWindow(widths, Math.max(0, openAt), Math.max(0, size.width - TAB_LEAD_CELLS)) : { from: 0, to: items.length };
  const before = win.from;
  const after = items.length - win.to;
  // "‹ n" / "n ›" open the nearest tab out of view on their side (a click; the keys reach it with ←/→).
  const nearest = (from: number, step: 1 | -1): TabStripItem | undefined => { for (let i = from; i >= 0 && i < items.length; i += step) if (!items[i]!.isDisabled) return items[i]; return undefined; };
  return (
    <Box dir="column" shrink={0} onSize={onSize}>
      <Box dir="row" shrink={0} sem={{ role: 'tablist', ...(label ? { name: label } : {}) }}>
        {TAB_LEAD_CELLS > 0 ? <Text>{' '.repeat(TAB_LEAD_CELLS)}</Text> : null}
        {before > 0 ? <Box dir="row" shrink={0} onPress={() => go(nearest(win.from - 1, -1))}><Text colour="muted">{`‹ ${before} `.padEnd(TAB_MORE_CELLS)}</Text></Box> : null}
        {items.slice(win.from, win.to).map((x) => (
          <Tab key={x.id} item={x} open={x.id === value} onOpen={() => onChange(x.id)} onKey={onKey(x.id)}
            register={(fn) => { if (fn) focusers.current.set(x.id, fn); else focusers.current.delete(x.id); }} wanted={wanted} />
        ))}
        {after > 0 ? <Box dir="row" shrink={0} onPress={() => go(nearest(win.to, 1))}><Text colour="muted">{` ${after} ›`.padStart(TAB_MORE_CELLS)}</Text></Box> : null}
      </Box>
      <TabRule under={size && openAt >= 0 ? tabUnder(widths, openAt, win.from, win.to, TAB_LEAD_CELLS + (before > 0 ? TAB_MORE_CELLS : 0)) : null} />
    </Box>
  );
}
