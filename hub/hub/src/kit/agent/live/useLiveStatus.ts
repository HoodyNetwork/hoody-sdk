// The live status of a Bot or a chat for a page: what it is doing in a short phrase, on what, and how long it may still take.
// The host hands in what it already knows (engine.ts LiveInput) and draws the words in its own line; this file reads nothing from the
// agent by itself. Rules decide first and for free. Hoody's decision model is asked only behind the brakes (brakes.ts), one request at
// a time over all tabs of this browser, and only while the person leaves "Live status" on (useLiveStatusOn).
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { agent, decisionsUsed, fixtureModeActive, hostEnv, localSetting, useLocalSetting, type LocalSetting, type Target } from '@core';
import { clean, scrubSecrets } from '../code';
import { useStrings, type Translate } from '../../strings';
import { useNow } from '../../useNow';
import type { Left } from './eta';
import { createLiveEngine, type AskResult, type LiveAsk, type LiveDeps, type LiveEngine, type LiveEta, type LiveInput, type LiveText, type LiveView } from './engine';
import strings from './LiveStatus.strings.en.json';

type T = Translate<typeof strings>;

export interface LiveStatus {
  /** What it does now ("Reading the website's files"); null: no words fit, the host's plain ones stay. */
  phrase: string | null;
  /** What it does it on: the task's own title, one line, keys hidden; '' for a task without one. */
  detail: string;
  /** null: when it began is not known, or it does nothing. */
  eta: LiveTimes | null;
}
export interface LiveTimes {
  /** How long it has run: "7 min". */
  running: string;
  /** About how long it still takes ("about 5 min left", "taking longer than usual"); null: not known well enough. */
  left: string | null;
  /** Where that comes from, one sentence for a press or a hover; null with no `left`. */
  why: string | null;
}

// ---- words ----

const TITLE_SHOWN = 80;
/** Minutes in words, as the Bots page says a running time: whole hours from 60 minutes, whole days from 24 hours. */
function minutesWords(t: T, m: number): string {
  if (m < 1) return t('ran.lessMinute');
  if (m < 60) return t('ran.minutes', { count: Math.floor(m) });
  const h = Math.floor(m / 60);
  return h < 24 ? t('ran.hours', { count: h }) : t('ran.days', { count: Math.floor(h / 24) });
}

export function leftWords(t: T, l: Left): string {
  switch (l.kind) {
    case 'about': return t('left.about', { time: minutesWords(t, l.m) });
    case 'range':
      if (l.hi < 60) return t('left.range', { from: l.lo, count: l.hi });
      // The ladder's times from an hour up are whole hours.
      return l.lo >= 60 && l.hi < 1440 ? t('left.rangeHours', { from: l.lo / 60, count: l.hi / 60 }) : t('left.rangeMixed', { from: minutesWords(t, l.lo), to: minutesWords(t, l.hi) });
    case 'under': return t('left.under', { time: minutesWords(t, l.hi) });
    case 'over': return t('left.over', { time: minutesWords(t, l.lo) });
    case 'late': return t('left.late');
  }
}

function whyWords(t: T, from: NonNullable<LiveEta['from']>): string {
  switch (from.by) {
    case 'steps': return t('why.steps', { done: from.n, total: from.of });
    case 'past': return t('why.past', { count: from.n });
    case 'guess': return t('why.guess');
  }
}

/** The words of a view. */
export function statusOf(t: T, view: LiveView, title: string): LiveStatus {
  const { activity, eta } = view;
  return {
    phrase: activity === null ? null : t(`a.${activity}`),
    detail: clean(scrubSecrets(title).replace(/\s+/g, ' ').trim(), TITLE_SHOWN).text,
    eta: eta && { running: minutesWords(t, eta.ranMin), left: eta.left && leftWords(t, eta.left), why: eta.left && eta.from ? whyWords(t, eta.from) : null },
  };
}

// ---- what the browser keeps ----

interface Kept { on: LocalSetting; book: LocalSetting; notes: LocalSetting }
let made: Kept | null = null;
// Made at first use: the registry they are checked against is core's.
const kept = (): Kept => (made ??= {
  on: localSetting('hub.v3.live.on', { keepAtSignOut: true }),
  book: localSetting('hub.v3.live.book'),
  notes: localSetting('hub.v3.live.notes'),
});
const textOf = (s: LocalSetting): LiveText => ({ read: s.get, write: s.set });
const OFF = 'off';

/** The person's choice, on by default: [on, set]. Off, no question is ever sent; the free rules still speak. */
export function useLiveStatusOn(): [boolean, (on: boolean) => void] {
  const [v, set] = useLocalSetting(kept().on);
  return [v !== OFF, (on) => { set(on ? null : OFF); }];
}

// ---- the page's own clock, store, lock and asker ----

const LOCK = 'hub-live-status';
const two = (n: number): string => String(n).padStart(2, '0');

/** This browser's day. */
export function localDay(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Runs `fn` while no other tab of this browser runs one. A host without locks has one page (a terminal). */
async function alone<R>(fn: () => R): Promise<R | null> {
  const locks = hostEnv().locks;
  if (!locks) return fn();
  try { return await locks.request<R | null>(LOCK, { mode: 'exclusive', ifAvailable: true }, (lock) => (lock ? fn() : null)); } catch { return null; }
}

/** Asks the decision model of a computer's agent (default: the computer in view). */
export function liveAskOf(target?: Target): LiveAsk {
  return async (body): Promise<AskResult> => {
    const r = await agent.decideApi(target).decide(body);
    if (r.ok) return { ok: true, body: r.body };
    return { ok: false, gone: r.err.kind === 'stale', retryAfterMs: r.err.retryAfter === null ? null : r.err.retryAfter * 1000 };
  };
}

function pageDeps(ask: LiveAsk | null): LiveDeps {
  const k = kept();
  return {
    now: () => Date.now(), today: localDay,
    on: () => k.on.get() !== OFF, visible: () => hostEnv().visible(), used: decisionsUsed,
    book: textOf(k.book), notes: textOf(k.notes), alone, ask,
  };
}

// ---- the hook ----

/** The words are looked at again this often; nothing is read from the agent then. */
const TICK_MS = 5_000;

export interface LiveOptions {
  /** The computer whose agent is asked: the one the Bot or chat runs on. Stable, or the asker is made anew. */
  target?: Target;
  /** Asks in place of the agent's decision model; null: never asks. For tests and samples. */
  ask?: LiveAsk | null;
  /** Everything outside, for tests. */
  deps?: LiveDeps;
}

/**
 * The live status of `input`, or null for none. It moves by itself (the clock), and by the values in `input`, not by its identity.
 * One call follows one Bot or chat; another task in it starts the words anew.
 */
export function useLiveStatus(input: LiveInput | null, o: LiveOptions = {}): LiveStatus | null {
  const t = useStrings(strings);
  const { target, ask, deps } = o;
  const engine = useMemo<LiveEngine>(
    () => createLiveEngine(deps ?? pageDeps(ask !== undefined ? ask : fixtureModeActive() ? null : liveAskOf(target))),
    [target, ask, deps],
  );
  const text = input && JSON.stringify(input);
  const facts = useMemo(() => (text === null ? null : (JSON.parse(text) as LiveInput)), [text]);
  const now = useNow(facts !== null, TICK_MS);
  const [on] = useLiveStatusOn();
  const [answers, setAnswers] = useState(0);
  const [view, setView] = useState<LiveView | null>(() => (facts ? engine.look(facts) : null));

  // Before the frame is drawn, so words of the last task never stand beside the new one.
  useLayoutEffect(() => {
    const next = facts && engine.look(facts);
    setView((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [engine, facts, now, on, answers]);

  useEffect(() => {
    if (!facts) return undefined;
    let here = true;
    void engine.ask(facts).then((r) => { if (here && r === 'asked') setAnswers((n) => n + 1); });
    return () => { here = false; };
  }, [engine, facts, now, on]);

  return useMemo(() => (view && facts && view.task === facts.task ? statusOf(t, view, facts.title) : null), [t, view, facts]);
}
