// The time line: one clock for the whole window. The top line is everything that happened (a bar per slice of time, what
// failed at its foot in red), with the computer's own changes as marks on it. Under it each thing that keeps going wrong has
// its own line on the same clock, so one look says when it began, whether it still goes on, and what came just before.
import { hostEnv } from '@core';
import { ActionMenu, Button, Icon, Sparkline, cx, formatNumber } from '@kit';
import { type CSSProperties, type KeyboardEvent, type MouseEvent, useMemo, useState } from 'react';
import type { Bar, Overview } from '../controller';
import { cap, groupItem, outcomeOf, titleOf, type DataItem } from '../logic';
import { pathOnly } from '../address';
import type { ProblemGroup } from '../rules';
import s from './TimeLine.module.css';
import { asTx, axisClock, shortClock, type T } from './words';

/** How many kinds of problem have a line before "N more". */
export const LINES = 3;
/** A change counts as "just before" when it came at most this long before the first failure. */
const BEFORE_MS = 15 * 60_000;
/** Ticks closer than this share of the line are one tick: a thousand failures never make a thousand elements. */
const SLOTS = 240;
/** A terminal has no places on a line: there the bars are one line of blocks, and the hours follow each other. */
const WEB = hostEnv().browserPage === true;
/** Half a touch target (44 px): how far from a mark a finger still means it. */
const FINGER = 22;

export interface TimeLineProps {
  t: T;
  over: Overview;
  turns: readonly DataItem[];
  /** The kinds of problem are folded away (key P). */
  closed: boolean;
  /** A search is on: the bars are what it found, not everything. */
  searched: boolean;
  /** A line is open beside it: only the kind that happened most, the rest behind "N more". */
  brief: boolean;
  onToggle: (closed: boolean) => void;
  /** The kind the list shows now, by its path. */
  shown?: string | undefined;
  onGroup: (g: ProblemGroup) => void;
  /** Absent while the computer's reads are stopped. */
  onAround?: ((ms: number) => void) | undefined;
  onExplain: (g: ProblemGroup) => void;
  /** Absent where no agent can be asked. */
  onAgent?: ((g: ProblemGroup) => void) | undefined;
}

const pct = (n: number): string => `${Math.round(n * 100_000) / 1000}%`;

/** The last change shortly before this kind of failure began, if there is one. */
export function changeBefore(g: ProblemGroup, turns: readonly DataItem[]): DataItem | undefined {
  const times = g.times ?? [];
  if (times.length < 5) return undefined;
  const first = Math.min(...times);
  return turns.filter((x) => x.t <= first && first - x.t <= BEFORE_MS).at(-1);
}

function ticksOf(times: readonly number[], from: number, span: number): { at: number; n: number }[] {
  const by = new Map<number, number>();
  for (const ms of times) {
    const i = Math.floor(((ms - from) / span) * SLOTS);
    if (i >= 0 && i <= SLOTS) by.set(i, (by.get(i) ?? 0) + 1);
  }
  return [...by].map(([i, n]) => ({ at: i / SLOTS, n }));
}

export function TimeLine({ t, over, turns, closed, searched, brief, onToggle, shown, onGroup, onAround, onExplain, onAgent }: TimeLineProps) {
  const tx = asTx(t);
  const [all, setAll] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const { sinceMs: from, untilMs: until, width, bars, stats, spike } = over;
  const span = Math.max(1, until - from);
  const top = useMemo(() => Math.max(1, ...bars.map((b) => b.all)), [bars]);
  const kinds = over.groups?.groups ?? [];
  const lines = closed ? [] : all ? kinds : kinds.slice(0, brief ? 1 : LINES);
  const more = closed ? kinds.length : kinds.length - lines.length;
  const hovered: Bar | undefined = at === null ? undefined : bars[at];
  // Only when every problem of the window was read: in a sample of the newest, the first one is not known.
  const cause = kinds[0] && over.groups?.exact ? changeBefore(kinds[0], turns) : undefined;
  const marks = turns.filter((x) => x.t >= from && x.t <= until);
  const axis = [0, 0.25, 0.5, 0.75, 1];

  // One stop for the Tab key: the arrows walk the bars, Enter opens the moment.
  const walk = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = at ?? bars.length;
    setAt(Math.min(bars.length - 1, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1))));
  };
  const said = hovered
    ? t(hovered.failed ? 'tl.barFailed' : hovered.problems ? 'tl.barProblems' : 'tl.bar', { from: axisClock(hovered.ms, span), all: formatNumber(hovered.all), failed: formatNumber(hovered.failed), problems: formatNumber(hovered.problems) })
    : spike ? t('tl.spike', { time: axisClock(spike.ms, span), n: formatNumber(spike.count) }) : t('tl.total', { n: formatNumber(stats.total) + (stats.atLeast ? '+' : '') });

  // A finger is wider than a mark: a touch near one takes the nearest mark, not the bar beside it.
  const touch = (e: MouseEvent<HTMLElement>): void => {
    if (!onAround || (e.nativeEvent as PointerEvent).pointerType !== 'touch') return;
    const away = [...e.currentTarget.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return Math.abs(e.clientX - (r.left + r.width / 2)); });
    const near = Math.min(...away);
    const mark = near <= FINGER ? marks[away.indexOf(near)] : undefined;
    if (!mark) return;
    e.stopPropagation();
    onAround(mark.t);
  };

  return (
    <div className={s.line} data-folded={closed ? '' : undefined}>
      <div className={s.lane} data-all="">
        <span className={s.name}><b>{t(searched ? 'tl.found' : 'tl.all')}</b><span className={s.said} data-bad={!hovered && spike ? '' : hovered?.failed ? '' : undefined} aria-live="polite">{said}</span></span>
        {!WEB ? <Sparkline points={bars.map((b) => b.all)} label={t('tl.all')} /> : <div
          className={s.plot} role="slider" tabIndex={0} aria-label={t('tl.label')} aria-valuemin={0} aria-valuemax={Math.max(0, bars.length - 1)} aria-valuenow={at ?? Math.max(0, bars.length - 1)} aria-valuetext={said}
          onKeyDown={(e) => { if (e.key === 'Enter' && hovered && onAround) onAround(hovered.ms + width / 2); else walk(e); }}
          onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onClickCapture={touch}
        >
          {bars.map((b, i) => (
            <span
              key={b.ms} className={s.slot} data-on={at === i ? '' : undefined} data-press={onAround && b.all ? '' : undefined}
              style={{ insetInlineStart: pct(Math.max(0, (b.ms - from) / span)), inlineSize: pct(Math.max(0, Math.min(b.ms + width, until) - Math.max(b.ms, from)) / span) } as CSSProperties}
              onPointerEnter={() => setAt(i)} onClick={() => { if (b.all && onAround) onAround(b.ms + width / 2); }}
            >
              {b.all > 0 && (
                <span className={s.bar} style={{ blockSize: pct(b.all / top) }}>
                  {b.problems > 0 && <span className={s.odd} style={{ blockSize: pct(b.problems / b.all) }} />}
                  {b.failed > 0 && <span className={s.bad} style={{ blockSize: pct(b.failed / b.all) }} />}
                </span>
              )}
            </span>
          ))}
          {marks.map((x) => (
            <button key={x.k} type="button" tabIndex={-1} className={s.turn} style={{ insetInlineStart: pct((x.t - from) / span) }} title={`${axisClock(x.t, span)} ${titleOf(x, tx)}`} aria-label={`${shortClock(x.t)} ${titleOf(x, tx)}`} onClick={() => onAround?.(x.t)} />
          ))}
        </div>}
      </div>
      {lines.map((g) => {
        const failed = g.cls === '5xx';
        const who = g.program ? cap(g.program) : t('row.web');
        const what = `${g.method} ${pathOnly(g.path)}`.trim();
        const word = t(`out.${failed ? 'failed' : outcomeOf(groupItem(g))}` as never);
        return (
          <div key={g.key} className={cx(s.lane, s.kind)} data-shown={shown !== undefined && shown === g.path ? '' : undefined}>
            <button type="button" className={s.open} onClick={() => onGroup(g)} aria-label={t('tl.kind', { who, what, word, n: formatNumber(g.count) })}>
              <span className={s.name}>
                <span className={s.words}><b>{who}</b><bdi dir="ltr" className={s.path}>{what}</bdi></span>
                <span className={s.count} data-bad={failed ? '' : undefined}>{failed && <span className={s.sign} aria-hidden="true" />}{word} <b>{formatNumber(g.count)}</b></span>
              </span>
              <span className={s.ticks} aria-hidden="true">
                {ticksOf(g.times ?? [], from, span).map((k) => <span key={k.at} className={s.tick} data-bad={failed ? '' : undefined} data-many={k.n > 2 ? '' : undefined} style={{ insetInlineStart: pct(k.at) }} />)}
              </span>
            </button>
            <span className={s.more}>
              <ActionMenu plain size="sm" label={t('tl.more', { what: `${who} ${what}` })} items={[
                ...(onAgent ? [{ id: 'agent', label: t('agent.look'), icon: 'agent' as const, onAction: () => onAgent(g) }] : []),
                { id: 'explain', label: t('act.explain'), icon: 'sparkle', opens: true, onAction: () => onExplain(g) },
                ...(onAround && typeof g.newest.tsMs === 'number' ? [{ id: 'around', label: t('act.around'), icon: 'clock' as const, onAction: () => onAround(g.newest.tsMs as number) }] : []),
              ]} />
            </span>
          </div>
        );
      })}
      <div className={s.axis} aria-hidden="true"><span />{/* the names' column */}
        <span className={s.hours}>{axis.map((x) => <span key={x} style={{ insetInlineStart: pct(x) }} data-end={x === 1 ? '' : undefined} data-start={x === 0 ? '' : undefined} data-between={x === 0.25 || x === 0.75 ? '' : undefined}>{x > 0 && !WEB ? '  ' : ''}{x === 1 && until > Date.now() - 120_000 ? t('tl.now') : axisClock(from + span * x, span)}</span>)}</span>
      </div>
      {(cause || more > 0 || (all && !closed)) && (
        <div className={s.foot}>
          {cause && (
            <button type="button" className={s.cause} onClick={() => onAround?.(cause.t)}>
              <span className={s.pin} aria-hidden="true" />
              <span>{t('tl.cause', { time: axisClock(cause.t, span), what: `${kinds[0]!.method} ${pathOnly(kinds[0]!.path)}`.trim() || (kinds[0]!.program ? cap(kinds[0]!.program) : t('row.web')) })} <b>{titleOf(cause, tx)}</b></span>
              <Icon name="chevron-right" size="sm" />
            </button>
          )}
          {(more > 0 || all || closed) && (
            <Button variant="ghost" size="sm" icon={closed || !all ? 'chevron-down' : 'chevron-up'} aria-expanded={all && !closed} onPress={() => { if (closed) onToggle(false); else setAll(!all); }}>
              {closed ? t('kinds.btn', { count: kinds.length, n: formatNumber(kinds.length) }) : all ? t('tl.fewer') : t('g.more', { count: more, n: formatNumber(more) })}
            </Button>
          )}
          {over.groups && !over.groups.exact && !closed && <span className={s.sample}>{over.groups.unfinished ? t('g.sampleNewest') : t('g.sample', { read: formatNumber(over.groups.read), total: formatNumber(over.groups.total) })}</span>}
        </div>
      )}
    </div>
  );
}
