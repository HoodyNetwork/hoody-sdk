// Starts an agent on a task in browsers of the person's computers (AskAgent.tsx): one agent for all of them, or one for each. Several are
// started one after the other: a place takes one start at a time, and one that is not proven stops the rest.
import { computerHandle } from '@core';
import { useStartModel, useStarter, useStrings, type StartPhase } from '@kit';
import type { ShownComputer } from '@kit/agent/conversations';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StarterNote } from '../../ai/settings/rules/StarterBand';
import type { Item } from '../logic';
import { firstMessage } from './firstMessage';
import strings from './strings.en.json';
import { useWorkers, type Worker } from './workers';

/** The one reason that is no fault: nothing was typed yet. */
export const EmptyWords = 'empty';
/** The agent every computer has. */
const AGENT = 'general';

export interface Asked {
  /** The browsers it is about; none: it opens its own. */
  rows: readonly Item[];
  /** An agent for each browser, not one for all. */
  each?: boolean;
  /** The computer the agent runs on. */
  at: ShownComputer;
  /** One realm: the computer's own. '' while it is not known. */
  realm: string;
  /** The choice among its realms is offered above the message box. */
  choice?: boolean;
  /** Every agent of this press has started. */
  onStarted?: (last: Worker) => void;
}

/** What is still to start of one press, first the one on its way. */
interface Run { left: (readonly Item[])[]; all: number; words: string; opts: ReturnType<typeof useStartModel>['opts'] }

export function useTask({ rows, each = false, at, realm, choice = false, onStarted, words, clear }: Asked & { words: string; clear: () => void }) {
  const t = useStrings(strings);
  const workers = useWorkers();
  const { id, name, project, server } = at;
  const place = useMemo(() => (realm ? { computer: { id, name, project, ...(server ? { server } : {}) }, realm } : null), [id, name, project, server, realm]);
  const { starter, state } = useStarter(place, 'browser');
  const phase: StartPhase = state.phase;
  const [said, setNote] = useState<StarterNote>('none');
  const note: StarterNote = said === 'none' && phase.k === 'none' && phase.stopped === true ? 'untracked' : said;
  const run = useRef<Run | null>(null);
  // `next`: the start before is proven and another one waits for the open door.
  const [progress, setProgress] = useState<{ done: number; all: number; next: boolean } | null>(null);
  const busy = phase.k === 'waiting' || phase.k === 'starting' || phase.k === 'unknown' || progress?.next === true;
  // The Board's own pick on this computer: both are "an agent beside a program", and the kit has no name for this page yet.
  const model = useStartModel(place, { place: 'board', busy });

  const startFirst = useCallback(() => {
    const r = run.current;
    const mine = r?.left[0];
    if (!r || !mine || !starter) return;
    const one = mine.length === 1 ? mine[0] : undefined;
    const whole = firstMessage(r.words, mine, { id, name }, one ? t('context', { n: one.index, computer: one.computer.name }) : t('contextMany'));
    setProgress({ done: r.all - r.left.length, all: r.all, next: false });
    if (whole === null || !starter.start(whole, { ...r.opts, agent: AGENT, strict: false })) setNote('refused');
  }, [starter, id, name, t]);

  useEffect(() => {
    if (!starter || phase.k !== 'opened') return;
    const r = run.current;
    if (!starter.settle(phase)) return;
    const mine = r?.left.shift();
    if (!r || !mine) return;
    const worker: Worker = { sid: phase.ref.sid, computer: computerHandle({ id, name }), realm: phase.ref.realm, id, name: r.words.split('\n')[0]?.slice(0, 80) ?? '', at: Date.now() };
    if (mine.length) workers.keep(mine, worker);
    if (r.left.length) { setProgress({ done: r.all - r.left.length, all: r.all, next: true }); return; }
    run.current = null;
    setProgress(null);
    clear();
    onStarted?.(worker);
  }, [starter, phase, id, name, workers, clear, onStarted]);
  const door = state.door.ok;
  useEffect(() => { if (progress?.next && phase.k === 'none' && door) startFirst(); }, [progress, phase, door, startFirst]);

  const text = words.trim();
  // A chat runs in one realm. While none is known (All realms, a computer in several or not listed) nothing is asked of the agent.
  const why = !realm ? t(choice ? 'chooseRealm' : 'needRealm', { computer: name }) : !starter ? t('unavailable', { computer: name })
    : busy ? t('waiting', { computer: name })
      : !state.door.ok ? state.door.why || t('unavailable', { computer: name })
        : text === '' ? EmptyWords : '';
  const send = () => {
    if (!starter || why !== '') return;
    model.request((now) => {
      setNote('none');
      // Pressed again after a start that was not made: only the browsers without their agent, whatever was changed in the words meanwhile.
      const old = run.current;
      const done = old ? old.all - old.left.length : 0;
      const rest = old && done > 0 ? old.left.flat() : rows;
      const left = each && rest.length > 1 ? rest.map((row) => [row]) : [rest];
      run.current = { left, all: done + left.length, words: text, opts: now.opts };
      startFirst();
    });
  };
  return {
    model, phase, note, why, busy, send, progress,
    check: () => starter?.check(),
    // Those that started before it stay started: the next press leaves them out.
    stop: () => { if (starter?.settle(phase)) setNote('untracked'); },
  };
}
