// The Bot's places as the head of its page: Messages, Tasks, Files, Feed, Chat apps, Link and keys. Role, keys and address as the
// kit's Tabs; each has its sign, so a place is found by its picture too. On a phone the same line stands under the head in words only and
// is pushed sideways, and its edge fades where more follows.
import { Icon, PixelSign, joinedTabs, useStripEdges, type PixelSignName, type TabMark } from '@kit';
import { useTabAir, withoutAir } from '@kit/controls/tabAir';
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import s from './desk.module.css';

export interface Place<K extends string = string> {
  id: K;
  label: string;
  sign: PixelSignName;
  /** Something here waits for the person: how many. */
  waits?: number;
  /** A plain count (open tasks). */
  count?: number;
  /** The unit of the count that waits, for its name. */
  unit?: string;
  marks?: { items: readonly TabMark[]; says: string };
}

interface Props<K extends string> {
  label: string;
  places: readonly Place<K>[];
  value: K;
  onChange: (id: K) => void;
  /** After the places: Settings, which opens over the page. */
  settings?: { label: string; name: string; onPress: () => void };
  /** At the end of the line: its computer. */
  end?: ReactNode;
}

export function Places<K extends string>({ label, places, value, onChange, settings, end }: Props<K>) {
  const list = useRef<HTMLDivElement>(null);
  // Each place keeps its sign while the whole line fits, in every language; without that room the places are words only
  // (desk.module.css). Before the air between the tabs, which takes what is left.
  useLayoutEffect(() => {
    const row = list.current?.parentElement;
    if (!row) return;
    const fit = () => withoutAir(row, () => {
      delete row.dataset.words;
      if (row.scrollWidth > row.clientWidth + 1) row.dataset.words = '';
    });
    fit();
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    seen?.observe(row);
    for (const part of row.children) seen?.observe(part);
    return () => seen?.disconnect();
  }, []);
  useTabAir(list);
  // The open place in view, and at which end more follows, as in every row of tabs; the fade is drawn in desk.module.css.
  const { ref: line, edges } = useStripEdges<HTMLDivElement>(value, '[aria-selected="true"]');
  const more = edges.start && edges.end ? 'both' : edges.start ? 'start' : edges.end ? 'end' : undefined;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const now = places.findIndex((x) => x.id === value);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? places.length - 1 : (now + (rtl ? -step : step) + places.length) % places.length;
    const to = places[next];
    if (!to) return;
    e.preventDefault();
    onChange(to.id);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  return (<>
    <div ref={line} className={`${s.places} ${joinedTabs.row} ${joinedTabs.over}`} data-sticky-tabs="" data-more={more}>
      <div ref={list} role="tablist" aria-label={label} className={s.list} onKeyDown={onKeyDown} tabIndex={-1}>
        {places.map((x) => {
          const on = x.id === value;
          const marks = x.marks?.items.filter((m) => !m.quiet).slice(0, 3) ?? [];
          return (
            <button
              key={x.id} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className={`${s.place} ${joinedTabs.tab}`} data-tab-id={x.id}
              title={x.marks?.says} onClick={() => onChange(x.id)}
            >
              <PixelSign name={x.sign} size={20} />
              <span>{x.label}</span>
              {!!x.count && !x.waits && <span className={s.count}>{x.count}</span>}
              {!!x.waits && <span className={s.waits}>{x.waits}{x.unit && <span className={s.unseen}> {x.unit}</span>}</span>}
              {marks.length > 0 && (
                <span className={s.marks} aria-hidden="true">
                  {marks.map((m) => <span key={m.id} data-mark={m.id} data-dot={m.dot}><Icon name={m.icon} size="sm" /></span>)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {settings && (
        <button type="button" className={s.place} data-header-fold="settings" aria-label={settings.name} aria-keyshortcuts="S" onClick={settings.onPress}>
          <PixelSign name="sign" size={20} />
          <span>{settings.label}</span>
        </button>
      )}
      {end && <div className={s.end}>{end}</div>}
    </div>
    <span className={`${s.corner} ${joinedTabs.corner}`} aria-hidden="true" />
  </>);
}
