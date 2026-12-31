// A diagram of one thing and what hangs on it: its box at the left, a line to each of the others (a Bot and the tasks it gave work to).
// Many of them stand in frames by what they need. It opens with everything in sight; dragging the ground (or scrolling) moves it, Ctrl
// and the wheel or the buttons zoom. The boxes are the caller's (DiagramBox); the diagram measures and places them.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, IconButton } from '../controls/Button';
import { When } from '../data/When';
import { formatAge } from '../format';
import { Icon } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { motionOff } from '../perf';
import { EmptyState } from '../states/States';
import { useStrings } from '../strings';
import { ANSWER_W, CLOSE_H, fitOf, formOf, openAt, planOf, type DiagramGroup, type Size, type Spot } from './layout';
import strings from './Diagram.strings.en.json';
import s from './Diagram.module.css';

export interface DiagramItem {
  id: string;
  /** What it needs: it decides the colour of its line and, among many, its frame. */
  group: DiagramGroup;
  /** Its box holds an open request and takes more room. */
  wide?: boolean;
  /** When it was started: stands on its line. */
  started?: string;
  /** Its DiagramBox. */
  box: ReactNode;
}

export interface DiagramProps {
  /** Names the diagram for a screen reader. */
  label: string;
  root: DiagramItem;
  items: readonly DiagramItem[];
  /** Said beside the root while there are no items, with the one thing to do about it. */
  empty: { title: string; body: string; action: { label: string; onPress: () => void } };
  /** The finished ones, which are not drawn: how many (undefined: not known), and the way to them. */
  finished?: { count: number | undefined; onShow: () => void };
  /** Told before the first picture, and when it changes: whether there is room for the first request to stand open by itself. */
  onForm?: (opens: boolean) => void;
}

/** So much of a box has to be in sight for its title to be read. */
const TITLE_H = 40;
const MIN = 0.3;
const MAX = 1.6;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A line from the root's right edge to a box's left edge; `down`: from under the root, along the left, to the box. */
function wire(a: Spot, b: Spot, at: number, down: boolean): string {
  if (down) { const x = a.x + 12, y = b.y + at; return `M${x} ${a.y + a.h}V${y - 10}Q${x} ${y} ${x + 10} ${y}H${b.x}`; }
  const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + at, mid = (x1 + x2) / 2;
  return `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
}

export function Diagram({ label, root, items, empty, finished, onForm }: DiagramProps) {
  const t = useStrings(strings);
  const view = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Size | null>(null);
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const nodes = useRef(new Map<string, HTMLElement>());
  const watch = useRef<ResizeObserver | null>(null);
  const measure = useCallback(() => {
    const el = view.current;
    if (el) setRoom((r) => (r && r.w === el.clientWidth && r.h === el.clientHeight ? r : { w: el.clientWidth, h: el.clientHeight }));
    setHeights((was) => {
      const now = Object.fromEntries([...nodes.current].map(([id, n]) => [id, n.offsetHeight]));
      const ids = Object.keys(now);
      return ids.length === Object.keys(was).length && ids.every((id) => was[id] === now[id]) ? was : now;
    });
  }, []);
  useLayoutEffect(() => {
    const o = new ResizeObserver(measure);
    watch.current = o;
    if (view.current) o.observe(view.current);
    for (const n of nodes.current.values()) o.observe(n);
    measure();
    return () => o.disconnect();
  }, [measure]);
  useLayoutEffect(measure);
  const hold = (id: string) => (el: HTMLElement | null) => {
    const old = nodes.current.get(id);
    if (old && old !== el) { watch.current?.unobserve(old); nodes.current.delete(id); }
    if (el) { nodes.current.set(id, el); if (old !== el) watch.current?.observe(el); }
  };

  // The richest form that fits whole (layout.ts). Of many, those that work or rest are folded to as many as there is room for.
  const groups = items.map((x) => x.group).join(' ');
  const form = useMemo(() => formOf((groups === '' ? [] : groups.split(' ')) as DiagramGroup[], root.group === 'needs', room ?? { w: 1200, h: 700 }), [groups, root.group, room]);
  const { framed, close, opens } = form;
  const known = room !== null;
  useLayoutEffect(() => { if (known) onForm?.(opens); }, [known, opens, onForm]);
  const [all, setAll] = useState<Readonly<Partial<Record<DiagramGroup, boolean>>>>({});
  const firstOf = (g: DiagramGroup): number => (g === 'needs' ? Infinity : form[g] ?? Infinity);
  const shown = useMemo(() => {
    const seen = { needs: 0, works: 0, done: 0 };
    return items.filter((x) => { const n = seen[x.group]++; return x.group === 'needs' || all[x.group] === true || n < (form[x.group] ?? Infinity); });
  }, [items, form, all]);

  const plan = useMemo(() => planOf(
    { id: root.id, group: root.group, w: root.wide ? ANSWER_W : form.root, h: heights[root.id] ?? 120 },
    shown.map((x) => ({ id: x.id, group: x.group, w: x.wide ? Math.max(ANSWER_W, form.box) : form.box, h: heights[x.id] ?? (form.close ? CLOSE_H[x.group] : 132) })),
    room ?? { w: 1200, h: 700 }, form.framed, form,
  ), [root.id, root.group, root.wide, shown, heights, room, form]);
  const countOf = (g: DiagramGroup): number => items.filter((x) => x.group === g).length;
  const spots = new Map([plan.root, ...plan.items].map((x) => [x.id, x]));

  // null: everything in sight, also as items come and go; a number once the person zoomed.
  const [zoom, setZoom] = useState<number | null>(null);
  const start = room ? openAt(plan, room) : 1;
  const scale = zoom ?? start;
  const whole = plan.down ? start : room ? Math.min(start, fitOf(plan, room)) : 1;
  const now = useRef(scale);
  /** The place of the plan that stays under the pointer while the scale changes. */
  const keep = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  useLayoutEffect(() => {
    now.current = scale;
    const el = view.current, k = keep.current;
    keep.current = null;
    if (el && k) el.scrollTo(k.x * scale - k.px, k.y * scale - k.py);
  }, [scale]);
  const zoomTo = useCallback((next: number, at?: { x: number; y: number }) => {
    const el = view.current;
    if (!el) return;
    const px = at?.x ?? el.clientWidth / 2, py = at?.y ?? el.clientHeight / 2;
    keep.current = { x: (el.scrollLeft + px) / now.current, y: (el.scrollTop + py) / now.current, px, py };
    setZoom(clamp(next, MIN, MAX));
  }, []);
  useEffect(() => {
    const el = view.current;
    if (!el) return undefined;
    // Not passive: Ctrl and the wheel would zoom the whole page.
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomTo(now.current * Math.exp(-e.deltaY * 0.002), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomTo]);

  // Where the others stand under the root (a phone), those whose title is still out of sight below, the nearest first.
  const under = (): Spot[] => {
    const el = view.current;
    return el && plan.down ? plan.items.filter((x) => x.y * scale + TITLE_H > el.scrollTop + el.clientHeight).sort((a, b) => a.y - b.y) : [];
  };
  const [below, setBelow] = useState(0);
  // The folded ones stand last, so they are below as long as any other is.
  const look = (): void => { const n = under().length; setBelow(n > 0 ? n + items.length - shown.length : 0); };
  useLayoutEffect(look);
  const goBelow = (): void => {
    const next = under()[0];
    if (!next) return;
    view.current?.scrollTo({ top: next.y * scale - 12, behavior: motionOff() ? 'auto' : 'smooth' });
    // The button may go once nothing is below: the keyboard goes on at the box it led to.
    nodes.current.get(next.id)?.querySelector('a')?.focus({ preventScroll: true });
  };
  const fits = Math.abs(scale - whole) < 0.01;

  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const place = (x: Spot) => ({ transform: `translate(${x.x}px, ${x.y}px)`, inlineSize: x.w });
  const lines = plan.frames.length > 0 ? plan.frames.map((f) => ({ to: f, at: 22 })) : plan.items.map((x) => ({ to: x, at: Math.min(36, x.h / 2) }));

  return (
    <section className={s.map} aria-label={label} data-diagram-close={close ? '' : undefined}>
      <div
        ref={view} className={s.view} data-dragging={dragging ? '' : undefined} onScroll={look}
        onPointerDown={(e) => {
          if (e.button !== 0 || e.pointerType === 'touch' || (e.target as HTMLElement).closest('article, button')) return;
          const el = e.currentTarget, box = el.getBoundingClientRect();
          // Its own scroll bars move it by themselves.
          if (e.clientX - box.left - el.clientLeft >= el.clientWidth || e.clientY - box.top - el.clientTop >= el.clientHeight) return;
          drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
          el.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={(e) => {
          // The end of a press is not always told.
          if (drag.current && !(e.buttons & 1)) { drag.current = null; setDragging(false); }
          const d = drag.current;
          if (d) e.currentTarget.scrollTo(d.left - (e.clientX - d.x), d.top - (e.clientY - d.y));
        }}
        onPointerUp={() => { drag.current = null; setDragging(false); }}
        onPointerCancel={() => { drag.current = null; setDragging(false); }}
      >
        <div className={s.sizer} style={{ inlineSize: plan.w * scale, blockSize: plan.h * scale, visibility: room ? undefined : 'hidden' }}>
          <div className={s.plan} style={{ inlineSize: plan.w, blockSize: plan.h, transform: `scale(${scale})` }}>
            {plan.frames.map((f) => (
              <div key={f.id} className={s.frame} data-group={f.group} style={{ ...place(f), blockSize: f.h }}>
                <div className={s.title}><Heading>{t(`group.${f.group}`)}</Heading><span className={s.count}>{items.filter((x) => x.group === f.group).length}</span></div>
                {countOf(f.group) > firstOf(f.group) && <Button size="sm" variant="ghost" onPress={() => setAll({ ...all, [f.group]: !all[f.group] })}>{all[f.group] ? t('fewer') : t('all', { count: countOf(f.group) })}</Button>}
              </div>
            ))}
            <svg className={s.wires} width={plan.w} height={plan.h} aria-hidden="true">
              {lines.map(({ to, at }) => (
                <g key={to.id} data-group={to.group}>
                  <path d={wire(plan.root, to, at, !!plan.down)} />
                </g>
              ))}
            </svg>
            <div ref={hold(root.id)} className={s.node} style={place(plan.root)}>{root.box}</div>
            {items.map((x) => {
              const at = spots.get(x.id);
              return at && <div key={x.id} ref={hold(x.id)} className={s.node} style={{ ...place(at), ...(close && !x.wide ? { blockSize: CLOSE_H[x.group] } : {}) }}>{x.box}</div>;
            })}
            {/* The joints lie over the boxes' edges; on the line of a single one stands when it was started. */}
            <svg className={`${s.wires} ${s.joints}`} width={plan.w} height={plan.h} aria-hidden="true">
              {lines.map(({ to, at }) => <g key={to.id} data-group={to.group}><circle cx={to.x} cy={to.y + at} r={5} /></g>)}
              {lines.length > 0 && (plan.down ? <circle cx={plan.root.x + 12} cy={plan.root.y + plan.root.h} r={6} /> : <circle cx={plan.root.x + plan.root.w} cy={plan.root.y + plan.root.h / 2} r={6} />)}
            </svg>
            {!framed && !plan.down && lines.map(({ to, at }) => {
              const x = items.find((k) => k.id === to.id);
              const from = plan.root.y + plan.root.h / 2;
              return x?.started && (
                <span key={to.id} className={s.chip} data-group={to.group} style={{ transform: `translate(${(plan.root.x + plan.root.w + to.x) / 2}px, ${from + (to.y + at - from) * 0.65}px) translate(-50%, -50%)` }}>
                  <Icon name="clock" size="sm" label={t('started')} /><When at={x.started} text={formatAge(x.started)} />
                </span>
              );
            })}
          </div>
        </div>
        {items.length === 0 && (
          <div className={s.empty}>
            <EmptyState size="sm" icon="programs" title={empty.title} body={empty.body} action={<Button variant="primary" onPress={empty.action.onPress}>{empty.action.label}</Button>} />
          </div>
        )}
      </div>
      <div className={s.tools}>
        <IconButton icon="minus" size="sm" label={t('zoomOut')} onPress={() => zoomTo(scale / 1.2)} />
        <span className={s.percent}>{t('zoom', { pct: Math.round(scale * 100) })}</span>
        <IconButton icon="plus" size="sm" label={t('zoomIn')} onPress={() => zoomTo(scale * 1.2)} />
        {/* A phone has room for one: back to the whole width once it is zoomed, else what waits below, and at the end the finished ones. */}
        {!(plan.down && fits) && <Button size="sm" variant="ghost" isDisabled={fits} onPress={() => setZoom(whole === start ? null : Math.max(MIN, whole))}>{t('fit')}</Button>}
        {fits && below > 0 && <span className={s.finished}><Button size="sm" variant="ghost" icon="arrow-down" onPress={goBelow}>{t('below', { count: below })}</Button></span>}
        {!!finished?.count && !(plan.down && (!fits || below > 0)) && <span className={s.finished}><Button size="sm" variant="ghost" onPress={finished.onShow}>{t('finished', { count: finished.count })}</Button></span>}
      </div>
    </section>
  );
}
