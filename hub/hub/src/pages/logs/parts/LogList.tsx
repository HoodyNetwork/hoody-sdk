// The list: a windowed list of the Hub's message rows (kit MessageRowBody: icon, title + non-OK status, quiet second
// line, time) with day/live dividers, Show newer / Show older, and the floating "N new · Jump to newest" pill.
// Only the rows in view are drawn, so 2,000 rows stay light.
import { Button, CopyButton, Icon, PixelSign, Skeleton, cx, formatNumber, useBusyMark } from '@kit';
import { type CSSProperties, type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Snapshot } from '../controller';
import { broughtBy, durationOf, isData, leadOf, outcomeOf, seenRow, sourceHasVisitor, sourceOf, titleOf, toneOf, visitorOf, withSeen, type DataItem, type ListItem, type Presses } from '../logic';
import type { Marks } from '../marks';
import { IpBadge } from './IpBadge';
import s from './Logs.module.css';
import { rowSign } from './rowIcon';
import { useIpLookup } from './useIpLookup';
import { asTx, clockTime, dayLabel, formatDuration, shortClock, type T } from './words';

const ROW = 40;
const DIV = 28;
const OVER = 8;

export interface LogListProps {
  t: T;
  snap: Snapshot;
  selected: string | undefined;
  onSelect: (it: DataItem) => void;
  onOlder: () => void;
  onNewer: () => void;
  onJump: () => void;
  onReading: (reading: boolean) => void;
  /** The row that has keyboard focus (j/k), by key. */
  active: string | undefined;
  onActive: (key: string) => void;
  /** Marking lines for an agent (web only). Without it a press always opens the line. */
  marks?: Marks | undefined;
  /** Hands the marked lines to an agent; not there where none can be asked. */
  onMarkedToAgent?: (() => void) | undefined;
  /** The marked lines as text for another AI. */
  markedText?: (() => string) | undefined;
}

/** How many rows PageUp and PageDown move. */
const PAGE_ROWS = 10;

/** The row the j and k keys step from: the active row while it is still in the list. The web list draws no cursor
 *  before a key moved one (its terminal sibling draws one on the first row, and answers with that row). */
export function cursorKeyOf(active: string | undefined, data: readonly { k: string }[]): string | undefined {
  return active !== undefined && data.some((x) => x.k === active) ? active : undefined;
}

/** Where every item starts and where the last one ends, from the known heights (a guess for a row never drawn). Counted from
 *  the start of what scrolls, as scrollTop is: `lead` is the height of what stands above the rows (Show newer). */
interface Offsets { items: readonly ListItem[]; at: number[]; total: number; lead: number; revision: number }

/** A place in the list: the view starts `gap` px below the start of the row `key` (less than 0: above it). */
interface Place { key: string; gap: number }

/** A height with its fractions: rounded ones add up to a box some pixels short of its rows when the page is zoomed. */
const heightOf = (el: HTMLElement): number => el.getBoundingClientRect().height || el.offsetHeight;

/** The place of a view that starts at `y` and is `height` high: its first row that is still in the list keeps its spot. Where
 *  no row in view is left, the nearest one that is, before the view or after it, comes to its start. */
function placeAt(was: Offsets, now: Offsets, y: number, height: number): Place | null {
  let first = 0;
  while (first < was.items.length - 1 && (was.at[first + 1] ?? 0) <= y) first++;
  const left = was.items === now.items ? null : new Set(now.items.map((it) => it.k));
  const stays = (i: number): string | null => {
    const it = was.items[i];
    return it && isData(it) && (!left || left.has(it.k)) ? it.k : null;
  };
  let after = first;
  while (after < was.items.length && stays(after) === null) after++;
  const next = stays(after);
  const below = (was.at[after] ?? 0) - y;
  if (next !== null && below < height) return { key: next, gap: -below };
  let before = first - 1;
  while (before >= 0 && stays(before) === null) before--;
  const last = stays(before);
  const above = y - (was.at[before + 1] ?? 0);
  if (last !== null && (next === null || above < below)) return { key: last, gap: 0 };
  return next === null ? null : { key: next, gap: 0 };
}

/** Render the windowed log stream as compact body-font rows with day and live dividers. */
export function LogList({ t, snap: given, selected, onSelect, onOlder, onNewer, onJump, onReading, active, onActive, marks, onMarkedToAgent, markedText }: LogListProps) {
  const tx = asTx(t);
  const marking = !!marks?.on;
  // Show newer was pressed: a mark stands above the row that was the first then, and `bring` waits for the lines to show.
  const [presses, setPresses] = useState<Presses>({});
  const bring = useRef(false);
  const items = useMemo(() => withSeen(given.items, seenRow(given.items, presses)), [given.items, presses]);
  const snap = { ...given, items };
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(640);
  const [width, setWidth] = useState(0);
  const pendingFocus = useRef<string | null>(null);

  const rowHeight = !width ? ROW : width <= 640 ? 60 : ROW;
  // The last known height of every row, by key, and the list's width it was read at. Never thrown away for a new width: a
  // row that is drawn is measured again there, and one that is not drawn keeps what it had, nearer than the guess.
  const [measured] = useState(() => new Map<string, { size: number; width: number }>());
  const [revision, setRevision] = useState(0);
  // The heights of Show newer above the rows and of Show older below them (0: not there).
  const newerEdge = useRef<HTMLDivElement>(null);
  const olderEdge = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ newer: 0, older: 0 });
  const offsets = useMemo<Offsets>(() => {
    const out: number[] = [];
    let y = edges.newer;
    for (const it of snap.items) { out.push(y); y += it.kind === 'div' ? DIV : measured.get(it.k)?.size ?? rowHeight; }
    return { items: snap.items, at: out, total: y, lead: edges.newer, revision };
  }, [snap.items, rowHeight, measured, revision, edges.newer]);

  // The loading skeleton has no scroller: the list is measured (and watched) again once the scroller mounts.
  const skeleton = snap.loading && !snap.items.length;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // The outer width, the scrollbar's room included. The list's height follows its rows (--stream-fit), so its own
    // scrollbar comes and goes with them: a width that counted the scrollbar would answer the list's own change with
    // another one, without end.
    const read = () => { setHeight(el.clientHeight || 640); setWidth(el.offsetWidth || el.clientWidth); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [skeleton]);
  // The two edges are measured before the paint in which one comes or goes, and watched: a button takes two lines in a
  // narrow list or in another language.
  useLayoutEffect(() => {
    const read = () => {
      const newer = newerEdge.current ? heightOf(newerEdge.current) : 0;
      const older = olderEdge.current ? heightOf(olderEdge.current) : 0;
      setEdges((was) => (was.newer === newer && was.older === older ? was : { newer, older }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    for (const el of [newerEdge.current, olderEdge.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [snap.moreNewer, snap.moreOlder, snap.liveOn, skeleton]);

  // Everything that scrolls the list from here goes through the three refs below and one effect, so nothing here pulls it
  // against anything else here: the scroll position last known, the place the reader has (null: read it from that
  // position), and the row the keys brought into view, for as long as nobody scrolls away from it.
  const seenTop = useRef(0);
  const place = useRef<Place | null>(null);
  const following = useRef<string | undefined>(undefined);
  const onScroll = (y: number): void => {
    // The list's own scrolling is known already; another position is the person's.
    if (Math.abs(y - seenTop.current) >= 1) { place.current = null; following.current = undefined; bring.current = false; }
    seenTop.current = y;
    setTop(y);
  };
  // Reading means scrolled away from the top, a row is open or lines are being marked: Live rows wait behind the pill.
  useEffect(() => { onReading(top > ROW || selected !== undefined || marking); }, [top, selected, marking, onReading]);

  let from = 0;
  while (from < snap.items.length - 1 && (offsets.at[from + 1] ?? 0) < top - OVER * rowHeight) from++;
  let to = from;
  while (to < snap.items.length && (offsets.at[to] ?? 0) < top + height + OVER * rowHeight) to++;
  const slice = snap.items.slice(from, to);
  const before = (offsets.at[from] ?? offsets.lead) - offsets.lead;
  const after = Math.max(0, offsets.total - (to < snap.items.length ? (offsets.at[to] ?? offsets.total) : offsets.total));

  // The drawn rows are measured before the paint, so the box has its rows' height in the first frame it shows. Only a row
  // that has no height at this width yet: each is read once per width here, so this can never answer itself. What changes
  // later (a country that arrives, a font) is told by the observer.
  useLayoutEffect(() => {
    const rows = box.current?.querySelectorAll<HTMLElement>('[data-key]');
    if (!rows) return;
    const take = (els: Iterable<HTMLElement>) => {
      let changed = false;
      for (const el of els) {
        const key = el.dataset.key;
        const size = heightOf(el);
        if (!key || !size) continue;
        const known = measured.get(key);
        measured.set(key, { size, width });
        if ((known?.size ?? rowHeight) !== size) changed = true;
      }
      if (changed) setRevision((n) => n + 1);
    };
    take([...rows].filter((el) => measured.get(el.dataset.key ?? '')?.width !== width));
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries = []) => take(entries.map((entry) => entry.target as HTMLElement)));
    for (const el of rows) observer.observe(el);
    return () => observer.disconnect();
  }, [from, to, measured, rowHeight, snap.items, width]);
  // Drop heights of events removed by a refresh or the live buffer limit.
  useEffect(() => {
    const keys = new Set(snap.items.map((it) => it.k));
    for (const key of measured.keys()) if (!keys.has(key)) measured.delete(key);
  }, [measured, snap.items]);

  // The reading place: once the person has scrolled away from the newest line, the first row in view keeps its spot
  // whatever happens above it by itself (lines that come in, a gap mark, a row that turns out taller than guessed, a new
  // width). The browser's own scroll anchoring gives up when the room above the drawn rows changes, and Safari has none, so
  // it is off here (Logs.module.css .list) and this is the only one.
  const drawnAt = useRef<Offsets | null>(null);
  const activeSeen = useRef<string | undefined>(undefined);
  const jumped = useRef(snap.jump);
  useLayoutEffect(() => {
    const el = box.current;
    const was = drawnAt.current;
    drawnAt.current = offsets;
    // A key or a press moved the active row: that brings it into view, once. The same row in a list built anew does not.
    if (active !== activeSeen.current) following.current = active;
    activeSeen.current = active;
    const jump = jumped.current !== snap.jump;
    jumped.current = snap.jump;
    // A new search draws a new box, at its top.
    if (!el) { seenTop.current = 0; place.current = null; return; }
    const go = (y: number): void => {
      if (Math.abs(y - el.scrollTop) >= 1) el.scrollTop = y;
      seenTop.current = el.scrollTop;
      setTop(seenTop.current);
    };
    const { mark, none } = bring.current ? broughtBy(offsets.items, presses, given) : { mark: -1, none: false };
    if (jump || none) {
      // "Jump to newest": the top, whatever was read or active. So does Show newer when the newest line is here already.
      place.current = null;
      following.current = undefined;
      bring.current = false;
      go(0);
    } else if (mark > 0) {
      // The lines Show newer asked for: they fill the pane down to the mark and the row that was the first, which stays at
      // the pane's end while the rows above it are measured. Fewer lines than that: from the top.
      bring.current = false;
      following.current = undefined;
      const start = offsets.at[mark + 1] ?? 0;
      const y = (offsets.at[mark + 2] ?? offsets.total) - (el.clientHeight || height);
      place.current = y > 0 ? { key: offsets.items[mark + 1]!.k, gap: y - start } : null;
      go(Math.max(0, y));
    } else if (was && was !== offsets) {
      const now = el.scrollTop;
      // A list that got shorter than the reader was far down: the browser has cut the position by the time it is read here.
      const cut = now < seenTop.current && now >= el.scrollHeight - el.clientHeight - 1;
      let y = cut ? seenTop.current : now;
      if (y <= ROW && was.lead === 0) {
        // At the newest line, that line is the place: what comes in stands above the rows, and nothing scrolls.
        place.current = null;
        go(now);
      } else {
        if (Math.abs(y - seenTop.current) >= 1) place.current = null;
        const kept = place.current;
        if (kept) {
          // Asked for again from where the row wanted to be, which the end of the list may have cut short.
          const i = was.items.findIndex((it) => it.k === kept.key);
          if (i >= 0) y = (was.at[i] ?? 0) + kept.gap;
        }
        if (!kept || !offsets.items.some((it) => it.k === kept.key)) place.current = placeAt(was, offsets, y, el.clientHeight || height);
        const to = place.current;
        go(to ? Math.max(0, (offsets.at[offsets.items.findIndex((it) => it.k === to.key)] ?? 0) + to.gap) : now);
      }
    }
    // The row the keys are on stays whole in the pane until the person scrolls: its own height, or that of the rows before
    // it, may be known only now that they are drawn.
    const i = active !== undefined && following.current === active ? offsets.items.findIndex((it) => it.k === active) : -1;
    if (i < 0) return;
    const start = offsets.at[i] ?? 0;
    const end = offsets.at[i + 1] ?? offsets.total;
    if (el.scrollHeight <= el.clientHeight + 1) { if (start < top - rowHeight || start > top + height) setTop(start); return; }
    let y = el.scrollTop;
    if (end > y + el.clientHeight) y = end - el.clientHeight;
    if (start < y + ROW) y = Math.max(0, start - ROW);
    go(y);
    place.current = { key: active as string, gap: seenTop.current - start };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- answers to the rows, the active one, a jump and the pane's height; `top` is what it sets
  }, [offsets, active, height, snap.jump, snap.moreNewer]);

  // The active row holds focus when the keys (j/k, the shell's) moved it: Enter, Home, End act on it. Where the list stands is
  // not the focus's to say: coming near the row again by scrolling must not pull the list to it.
  useEffect(() => {
    if (!active) return;
    const row = Array.from(box.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []).find((el) => el.dataset.key === active);
    const at = document.activeElement;
    if (row && at !== row && (at === document.body || box.current?.contains(at))) row.focus({ preventScroll: true });
  }, [active, from, to]);

  const move = (e: KeyboardEvent, it: ListItem) => {
    const data = snap.items.filter(isData);
    const i = data.findIndex((x) => x.k === it.k);
    const nextIdx = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'PageDown' ? i + PAGE_ROWS : e.key === 'PageUp' ? i - PAGE_ROWS : e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : null;
    if (nextIdx === null) return;
    const next = data[Math.min(data.length - 1, Math.max(0, nextIdx))];
    if (next) { e.preventDefault(); pendingFocus.current = next.k; onActive(next.k); if (e.shiftKey && isData(it)) marks?.extend(next.k, it.k); }
  };
  // A press opens the line; while lines are being marked it marks it, and with Shift every line up to it.
  const press = (it: DataItem, shift: boolean): void => {
    onActive(it.k);
    if (marks && shift) marks.extend(it.k);
    else if (marks?.on) marks.toggle(it.k);
    else onSelect(it);
  };
  // The bar goes with its buttons: where one of them had the focus, it is back on the line the keys are on.
  const wasMarking = useRef(false);
  useEffect(() => {
    if (wasMarking.current && !marking && document.activeElement === document.body) box.current?.querySelector<HTMLElement>('[data-key][tabindex="0"]')?.focus({ preventScroll: true });
    wasMarking.current = marking;
  }, [marking]);

  // Visitor addresses only appear on sources whose rows can carry one; From only appears on Everything (multi-source).
  const visitor = sourceHasVisitor(snap.v.source);
  const showSource = snap.v.source === 'everything';
  const shown = visitor ? slice.filter(isData).map(visitorOf).filter(Boolean) : [];
  const geoOf = useIpLookup(shown);
  useBusyMark(box, snap.loading);
  // The list's own height when it is short: its rows plus the Show newer / Show older edges (measured), so the frame ends
  // with the last row; a longer list is bounded by the pane and scrolls inside (Logs.module.css .stream).
  const fit = snap.items.length > 0 ? { '--stream-fit': `calc(${Math.ceil(offsets.total + edges.older)}px + 32px)` } as CSSProperties : undefined;

  if (skeleton) {
    return <div className={s.stream}><Skeleton variant="table" rows={10} columns={3} immediate /></div>;
  }

  return (
    <>
    <div className={s.stream} style={fit} data-visitor={visitor ? '' : undefined}>
    <div className={s.heads} aria-hidden="true">
      <span>{t('col.time')}</span><span /><span>{t('col.what')}</span>{visitor && <span className={s.cFrom}>{t('col.visitor')}</span>}<span className={s.cTook}>{t('col.duration')}</span><span className={s.cOut}>{t('col.outcome')}</span>
    </div>
    <div className={s.list} data-bar-in="area" data-list-fade="" ref={box} onScroll={(e) => onScroll(e.currentTarget.scrollTop)} data-rows={snap.items.filter(isData).length} data-visitor={visitor ? 'on' : 'off'} role="region" aria-label={t('list')}>
      {snap.newCount > 0 && (
        <div className={s.pill}>
          <Button size="sm" variant="primary" icon="arrow-up" onPress={onJump}>
            {t('pill.new', { count: snap.newCount, n: formatNumber(snap.newCount) })}
          </Button>
        </div>
      )}
      {snap.moreNewer && !snap.liveOn && (
        <div ref={newerEdge} className={s.edge}><Button size="sm" variant="secondary" busy={!!snap.newerBusy} onPress={() => { setPresses({ now: given.items.find(isData)?.k, was: seenRow(given.items, presses) }); bring.current = true; onNewer(); }}>{t('act.newer')}</Button></div>
      )}
      {/* The virtual window: the rows not drawn above and below it are its block padding (the measured heights). */}
      <div className={s.window} style={{ '--win-before': `${before}px`, '--win-after': `${after}px`, '--win-all': `${offsets.total - offsets.lead}px` } as CSSProperties}>
        {slice.map((it) => {
          if (it.kind === 'div') {
            return (
              <div key={it.k} className={s.divider} role="separator">
                {it.div === 'day' ? dayLabel(it.t ?? 0, t) : t(`live.${it.div}`)}
              </div>
            );
          }
          const o = outcomeOf(it);
          const tone = toneOf(o);
          const d = durationOf(it);
          const ip = visitorOf(it);
          const lead = leadOf(it);
          const isSel = selected === it.k;
          const marked = marking && !!marks?.keys.has(it.k);
          // "Files: opened" is who, then what they did; a line without a colon is one sentence.
          const title = titleOf(it, tx);
          const cut = title.indexOf(': ');
          const who = cut > 0 ? title.slice(0, cut) : title;
          const did = cut > 0 ? title.slice(cut + 2) : '';
          const bad = tone === 'danger' || tone === 'warn';
          return (
            <button
              key={it.k}
              type="button"
              className={cx(s.row, isSel && s.rowSelected, it.fresh && s.rowFresh)}
              aria-current={isSel ? 'true' : undefined}
              data-key={it.k}
              data-level={tone}
              data-active={active === it.k ? 'true' : undefined}
              tabIndex={active === it.k || (!active && it === snap.items.find(isData)) ? 0 : -1}
              ref={(el) => { if (el && pendingFocus.current === it.k) { pendingFocus.current = null; el.focus({ preventScroll: true }); } }}
              aria-pressed={marking ? marked : undefined}
              data-marked={marked ? '' : undefined}
              // With Shift the browser would mark the words between two presses; without its answer the line takes the focus here.
              onMouseDown={(e) => { if (marks && e.shiftKey) { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); } }}
              onClick={(e) => press(it, e.shiftKey)}
              onKeyDown={(e) => move(e, it)}
              title={new Date(it.t).toISOString()}
            >
              {/* One line, the same places in every row: when, who, what, from where, how long, how it went. */}
              <time className={s.cTime} title={shortClock(it.t)}>{clockTime(it.t)}</time>
              <span className={s.cIcon}>{marked ? <Icon name="check" size="sm" /> : <PixelSign name={rowSign(it)} size={18} />}</span>
              <span className={s.cWhat}>
                <b>{who}</b>
                {/* One verb for every request, true whoever asked and however it went: "App received POST /api/search". A Bot's row names the Bot. */}
                {did && <span>{lead && it.row.serviceName !== 'bots' ? t('row.received') : did}</span>}
                {lead ? <bdi dir="ltr" className={s.cPath}>{lead.method} {lead.path}</bdi> : showSource && <span className={s.muted}>{t(`src.${sourceOf(it)}`)}</span>}
              </span>
              {visitor && <span className={s.cFrom}>{ip ? <IpBadge t={t} ip={ip} geo={geoOf(ip)} /> : null}</span>}
              <span className={s.cTook}>{d !== null ? formatDuration(d, t) : null}</span>
              <span className={s.cOut} data-tone={tone}>
                {tone === 'danger' && <span className={s.failSign} aria-hidden="true" />}
                {bad && <span>{t(`out.${o}` as never)}</span>}
                {lead?.status != null && <span className={s.code}>{lead.status}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {snap.moreOlder && (
        <div ref={olderEdge} className={s.edge}>
          <Button size="sm" variant="secondary" busy={snap.olderBusy} onPress={onOlder}>{t('act.older')}</Button>
        </div>
      )}
    </div>
    </div>
    {marks && marking && (
      <div className={s.markBar} role="group" aria-label={t('mark.start')}>
        <span role="status">{marks.keys.size > 0 ? t('mark.count', { count: marks.keys.size, n: formatNumber(marks.keys.size) }) : <>{t('mark.hint')} <span className={s.withShift}>{t('mark.shift')}</span></>}</span>
        <Button size="sm" variant="ghost" onPress={marks.stop}>{t('mark.stop')}</Button>
        {marks.keys.size > 0 && markedText && <CopyButton variant="secondary" label={t('mark.copy')} getValue={markedText} />}
        {marks.keys.size > 0 && onMarkedToAgent && <Button size="sm" variant="primary" icon="agent" onPress={onMarkedToAgent}>{t('agent.look')}</Button>}
      </div>
    )}
    </>
  );
}
