// Who has the browser: one button, always at the same place in its head. It takes control, and gives it back.
// After giving back the agent goes on: one that still works notices it by itself (its skill looks at GET /handoff). One whose turn has
// ended does not, so its chat gets one sentence (GoOn). Nothing is sent when the person did not press the button here.
import { Button, showToast, useStrings } from '@kit';
import { useActiveConversationHold } from '@kit/agent/conversationsActive';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { check, openAgain } from '../data';
import type { Item } from '../logic';
import { useAct } from '../useAct';
import { backText } from './brief';
import strings from './strings.en.json';
import type { Worker } from './workers';
import { stepsNow, tellNow, useSayWork } from './working';

/** The hand-overs ended with the button, until their agent was told. */
const given = new Set<string>();
/** Hand-overs whose page is being opened again: their agent is told after that. */
const opening = new Map<string, Promise<void>>();

export function Control({ at }: { at: Item }) {
  const t = useStrings(strings);
  const { act, locked, running } = useAct(at);
  const session = at.entry?.session;
  const hand = session?.handoff;
  // "Hand back": the page is opened again once the browser is given back, never before.
  const again = useRef<{ generation: string; tab: number; sent: boolean; end: () => void } | null>(null);
  const mine = hand?.id;
  useEffect(() => {
    const plan = again.current;
    if (!plan) return;
    if (mine && locked) { plan.sent = true; return; }
    if (mine && !plan.sent) return;
    again.current = null;
    // Still taken over: giving back did not go through, and nothing is opened.
    if (mine || !running) { plan.end(); return; }
    openAgain(at, plan.generation, plan.tab).catch(() => false)
      .then((done) => { if (!done) showToast({ tone: 'warn', title: t('againNot') }); })
      .finally(() => { plan.end(); void check(at); });
  }, [mine, locked, running, at, t]);
  useEffect(() => () => again.current?.end(), []);
  if (!running || at.entry?.hold || (!hand && !session?.visible)) return null;
  if (!hand) return <Button size="sm" isDisabled={locked} onPress={() => act('take')}>{t('take')}</Button>;
  const give = () => { given.add(hand.id); act('give'); };
  const giveAgain = () => {
    if (!session.generation) return;
    let end = () => {};
    opening.set(hand.id, new Promise<void>((done) => { end = done; }));
    again.current = { generation: session.generation, tab: hand.tab, sent: false, end };
    give();
  };
  // A "Hand back" that never went out leaves its plan: it is dropped, so that this press opens nothing.
  const keepPrivate = () => {
    again.current?.end();
    again.current = null;
    give();
  };
  // Only a page the person had to themselves stays closed to the agent, until it is opened again. The line under the head says before
  // the press what that costs (Stage.tsx).
  if (!hand.private) return <Button size="sm" variant="primary" isDisabled={locked} onPress={give}>{t('give')}</Button>;
  return <>
    <Button size="sm" variant="ghost" isDisabled={locked} onPress={keepPrivate}>{t('keepPrivate')}</Button>
    <Button size="sm" variant="primary" isDisabled={locked} onPress={giveAgain}>{t('give')}</Button>
  </>;
}

const NOTHING = () => () => undefined;

/** Tells the agent's chat that it has the browser again. Draws nothing. */
export function GoOn({ at, worker }: { at: Item; worker: Worker }) {
  const { computer } = at;
  const ref = useMemo(() => ({ computer: worker.computer, realm: worker.realm, sid: worker.sid }), [worker.computer, worker.realm, worker.sid]);
  // The chat runs on the computer it was started on; only that one is reached from here.
  const here = worker.id === computer.id;
  const shown = useMemo(() => (here ? { project: computer.project_id, id: computer.id, name: computer.name, ...(computer.server_name ? { server: computer.server_name } : {}) } : null),
    [here, computer.project_id, computer.id, computer.name, computer.server_name]);
  const { source } = useActiveConversationHold(shown ? ref : null, shown);
  const snap = useSyncExternalStore(source ? source.subscribe : NOTHING, () => source?.snapshot() ?? null);
  const last = useRef<string | null>(null);
  const [due, setDue] = useState(false);
  const session = at.entry?.session;
  const hand = session?.handoff?.id ?? null;
  const free = session?.state === 'running' && !hand;
  useEffect(() => {
    if (hand) { last.current = hand; return; }
    if (!free || !last.current) return;
    const id = last.current;
    last.current = null;
    if (given.delete(id)) void Promise.resolve(opening.get(id)).then(() => { opening.delete(id); setDue(true); });
  }, [hand, free]);
  const state = snap?.facts.state;
  useSayWork(worker, state, snap?.blocks);
  /** Its steps when it got the browser back while it worked. */
  const from = useRef<number | null>(null);
  // `snap` too: whether a message can be sent changes without a new state.
  useEffect(() => {
    // Taken over once more meanwhile: told after that.
    if (!due || !source || hand) return;
    const steps = stepsNow(snap?.blocks ?? []);
    if (state === 'running') from.current ??= steps;
    const what = tellNow({ state, steps, from: from.current, canSend: source.can('send').ok });
    if (what === 'later') return;
    from.current = null;
    setDue(false);
    if (what === 'send') void source.send({ text: backText(at) });
  }, [due, source, snap, state, at, hand]);
  return null;
}
