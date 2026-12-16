// The list: a windowed body-font row list (title + non-OK status, body-font meta line, right-aligned time)
// with day/live dividers, Show newer / Show older, and the floating "N new · Jump to newest" pill.
// Only the rows in view are drawn, so 2,000 rows stay light.
import { Button, CutFrame, Skeleton, StatusPill, cx, formatNumber, useBusyMark } from '@kit';
import { Fragment, type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Snapshot } from '../controller';
import { durationOf, isData, leadOf, outcomeOf, sourceHasVisitor, sourceOf, titleOf, toneOf, visitorOf, type DataItem, type ListItem } from '../logic';
import { IpBadge } from './IpBadge';
import s from './Logs.module.css';
import { useIpLookup } from './useIpLookup';
import { asTx, clockTime, dayLabel, formatDuration, shortClock, type T } from './words';

const ROW = 52;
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
}

/** How many rows PageUp and PageDown move. */
const PAGE_ROWS = 10;

/** The row the j and k keys step from: the active row while it is still in the list. The web list draws no cursor
 *  before a key moved one (its terminal sibling draws one on the first row, and answers with that row). */
export function cursorKeyOf(active: string | undefined, data: readonly { k: string }[]): string | undefined {
  return active !== undefined && data.some((x) => x.k === active) ? active : undefined;
}

/** Render the windowed log stream as compact body-font rows with day and live dividers. */
export function LogList({ t, snap, selected, onSelect, onOlder, onNewer, onJump, onReading, active, onActive }: LogListProps) {
  const tx = asTx(t);
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(640);
  const [width, setWidth] = useState(0);
  const pendingFocus = useRef<string | null>(null);

  const rowHeight = !width ? ROW : width <= 640 ? 60 : 52;
  const measured = useMemo(() => ({ width, heights: new Map<string, number>() }), [width]);
  const [revision, setRevision] = useState(0);
  const offsets = useMemo(() => {
    const out: number[] = [];
    let y = 0;
    for (const it of snap.items) { out.push(y); y += it.kind === 'div' ? DIV : measured.heights.get(it.k) ?? rowHeight; }
    return { at: out, total: y, revision };
  }, [snap.items, rowHeight, measured, revision]);

  // The loading skeleton has no scroller: the list is measured (and watched) again once the scroller mounts.
  const skeleton = snap.loading && !snap.items.length;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => { setHeight(el.clientHeight || 640); setWidth(el.clientWidth); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [skeleton]);

  // "Jump to newest" scrolls to the top.
  useEffect(() => { if (snap.jump && box.current) { box.current.scrollTop = 0; setTop(0); } }, [snap.jump]);
  // Reading means scrolled away from the top or a row is open: Live rows wait behind the pill.
  useEffect(() => { onReading(top > ROW || selected !== undefined); }, [top, selected, onReading]);
  useEffect(() => {
    const el = box.current;
    if (!el || !active) return;
    const i = snap.items.findIndex((x) => x.k === active);
    if (i < 0) return;
    const y = offsets.at[i] ?? 0;
    const bottom = offsets.at[i + 1] ?? offsets.total;
    if (el.scrollHeight <= el.clientHeight + 1) { if (y < top - rowHeight || y > top + height) setTop(y); return; }
    if (y < el.scrollTop + ROW) el.scrollTop = Math.max(0, y - ROW);
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    else return;
    setTop(el.scrollTop);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the active row and the rows only
  }, [active, snap.items, rowHeight]);

  let from = 0;
  while (from < snap.items.length - 1 && (offsets.at[from + 1] ?? 0) < top - OVER * rowHeight) from++;
  let to = from;
  while (to < snap.items.length && (offsets.at[to] ?? 0) < top + height + OVER * rowHeight) to++;
  const slice = snap.items.slice(from, to);
  const before = offsets.at[from] ?? 0;
  const after = Math.max(0, offsets.total - (to < snap.items.length ? (offsets.at[to] ?? offsets.total) : offsets.total));

  useLayoutEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries = []) => {
      let changed = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const key = el.dataset.key;
        const size = el.offsetHeight;
        if (!key || !size || (measured.heights.get(key) ?? rowHeight) === size) continue;
        measured.heights.set(key, size);
        changed = true;
      }
      if (changed) setRevision((n) => n + 1);
    });
    for (const el of box.current.querySelectorAll('[data-key]')) observer.observe(el);
    return () => observer.disconnect();
  }, [from, to, measured, rowHeight, snap.items]);
  // Drop heights of events removed by a refresh or the live buffer limit.
  useEffect(() => {
    const keys = new Set(snap.items.map((it) => it.k));
    for (const key of measured.heights.keys()) if (!keys.has(key)) measured.heights.delete(key);
  }, [measured, snap.items]);

  // The active row holds focus when the keys (j/k, the shell's) moved it: Enter, Home, End act on it.
  useEffect(() => {
    if (!active) return;
    const row = Array.from(box.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []).find((el) => el.dataset.key === active);
    const at = document.activeElement;
    if (row && at !== row && (at === document.body || box.current?.contains(at))) row.focus();
  }, [active, from, to]);

  const move = (e: KeyboardEvent, it: ListItem) => {
    const data = snap.items.filter(isData);
    const i = data.findIndex((x) => x.k === it.k);
    const nextIdx = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'PageDown' ? i + PAGE_ROWS : e.key === 'PageUp' ? i - PAGE_ROWS : e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : null;
    if (nextIdx === null) return;
    const next = data[Math.min(data.length - 1, Math.max(0, nextIdx))];
    if (next) { e.preventDefault(); pendingFocus.current = next.k; onActive(next.k); }
  };

  // Visitor addresses only appear on sources whose rows can carry one; From only appears on Everything (multi-source).
  const visitor = sourceHasVisitor(snap.v.source);
  const showSource = snap.v.source === 'everything';
  const shown = visitor ? slice.filter(isData).map(visitorOf).filter(Boolean) : [];
  const geoOf = useIpLookup(shown);
  useBusyMark(box, snap.loading);
  // The list's own height when it is short: its rows plus the Show newer / Show older edges (measured), so the frame ends
  // with the last row; a longer list is bounded by the pane and scrolls inside (Logs.module.css .stream).
  const [edges, setEdges] = useState(0);
  useLayoutEffect(() => {
    let h = 0;
    for (const el of box.current?.querySelectorAll<HTMLElement>(':scope > .' + s.edge) ?? []) h += el.offsetHeight;
    setEdges(h);
  }, [snap.moreNewer, snap.moreOlder, snap.liveOn, skeleton]);
  const fit = offsets.total > 0 ? { '--stream-fit': `calc(${Math.ceil(offsets.total + edges)}px + var(--sp-2))` } as CSSProperties : undefined;

  if (skeleton) {
    return <div className={s.stream}><CutFrame><Skeleton variant="table" rows={10} columns={3} immediate /></CutFrame></div>;
  }

  return (
    <div className={s.stream} style={fit}><CutFrame>
    <div className={s.list} ref={box} onScroll={(e) => setTop(e.currentTarget.scrollTop)} data-rows={snap.items.filter(isData).length} data-visitor={visitor ? 'on' : 'off'} role="region" aria-label={t('list')}>
      {snap.newCount > 0 && (
        <div className={s.pill}>
          <Button size="sm" variant="primary" icon="arrow-up" onPress={onJump}>
            {t('pill.new', { count: snap.newCount, n: formatNumber(snap.newCount) })}
          </Button>
        </div>
      )}
      {snap.moreNewer && !snap.liveOn && (
        <div className={s.edge}><Button size="sm" variant="secondary" onPress={onNewer}>{t('act.newer')}</Button></div>
      )}
      {/* The virtual window: the rows not drawn above and below it are its block padding (the measured heights). */}
      <div className={s.window} style={{ '--win-before': `${before}px`, '--win-after': `${after}px` } as CSSProperties}>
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
          const tag = lead ? [lead.method, lead.status].filter((x) => x !== null).join(' ') : '';
          const isSel = selected === it.k;
          const meta: ReactNode[] = [];
          if (lead) meta.push(<bdi key="lead" dir="ltr">{tag} {lead.path}</bdi>);
          if (showSource) meta.push(<span key="src">{t(`src.${sourceOf(it)}`)}</span>);
          if (visitor && ip) meta.push(<IpBadge key="ip" t={t} ip={ip} geo={geoOf(ip)} />);
          if (d !== null) meta.push(<span key="dur" className={s.tabular}>{formatDuration(d, t)}</span>);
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
              ref={(el) => { if (el && pendingFocus.current === it.k) { pendingFocus.current = null; el.focus(); } }}
              onClick={() => { onActive(it.k); onSelect(it); }}
              onKeyDown={(e) => move(e, it)}
              title={new Date(it.t).toISOString()}
            >
              <span className={s.rowMain}>
                <span className={s.rowHead}>
                  <bdi className={s.rowTitle}>{titleOf(it, tx)}</bdi>
                  {o !== 'neutral' && o !== 'ok' && (
                    <StatusPill tone={tone === 'danger' ? 'danger' : 'warn'} dot>{t(`out.${o}`)}</StatusPill>
                  )}
                </span>
                {meta.length > 0 && (
                  <span className={s.rowMeta}>
                    {meta.map((part, idx) => (
                      <Fragment key={idx}>
                        {idx > 0 && <span aria-hidden="true"> · </span>}
                        {part}
                      </Fragment>
                    ))}
                  </span>
                )}
              </span>
              <span className={s.rowTime} title={shortClock(it.t)}>{clockTime(it.t)}</span>
            </button>
          );
        })}
      </div>
      {snap.moreOlder && (
        <div className={s.edge}>
          <Button size="sm" variant="secondary" busy={snap.olderBusy} onPress={onOlder}>{t('act.older')}</Button>
        </div>
      )}
    </div>
    </CutFrame></div>
  );
}
