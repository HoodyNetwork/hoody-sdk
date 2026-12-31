// Start, stop or restart of several computers from any page: one question that names them, then one window that says of each by its
// name what came of it. Closing the window stops nothing; what did not go through is then told by name when the last one is through.
import { isGone, restartedSince, restartSilent, restartView, type Ctx } from '@core';
import { closeToast, ConfirmDialog, Dialog, errorSentence, showToast, useGo, useStrings } from '@kit';
import type { ComputersAsk } from '@kit/quick/ask';
import { infoOf } from '@kit/states/errorDetails.pure';
import { useEffect, useRef, useState } from 'react';
import { links } from '../links';
import { allowedOps, bucket, type Caps, type Op } from '../logic';
import { Lines, type Step } from '../parts/inside/all/Several';
import { isOut, type OpState, type PressEnd } from '../parts/ops';
import page from '../strings.en.json';
import type { Computer } from '../types';
import strings from './strings.en.json';

export type TogetherAct = Exclude<ComputersAsk['act'], 'snapshot'>;

/** So many restarts are followed until each computer answers again: each one is asked every few seconds. */
const FOLLOWED_MAX = 10;
/** Its restart is still watched, also after it took long. */
const isAwaited = (id: string): boolean => { const { at } = restartView(id); return at === 'working' || at === 'slow'; };
const isSilent = (id: string): boolean => restartSilent(id) || restartView(id).at === 'slow';

export function Together({ act, from, asked, lacking, whole, live, known, caps, ops, run, onSent, onBehind, onEnd }: {
  act: TogetherAct;
  /** Where it was pressed: what is told after a switch of realm has no way to the list left. */
  from: Ctx;
  /** The computers it was asked for. They stay the ones the question names, whatever the list reads meanwhile. */
  asked: readonly Computer[];
  /** So many more were asked for and are not in the list. */
  lacking: number;
  /** The list was read to its end: one that is not in it is gone. */
  whole: boolean;
  /** All computers as the list shows them now. */
  live: readonly Computer[];
  /** Whether the list can say of this one that it is there or not. */
  known: (id: string) => boolean;
  caps: Caps;
  ops: Readonly<Record<string, OpState>>;
  run: (c: Computer, op: Op, follow?: boolean) => Promise<PressEnd>;
  onSent: (() => void) | undefined;
  /** Its window was closed while it goes on: another question may be asked now. */
  onBehind: () => void;
  onEnd: () => void;
}) {
  const go = useGo();
  const t = useStrings(strings);
  const tp = useStrings(page);
  const [rows] = useState(asked);
  const [left] = useState(lacking);
  const [out, setOut] = useState<ReadonlySet<string> | null>(null);
  const [ends, setEnds] = useState<Readonly<Record<string, PressEnd>>>({});
  const [closed, setClosed] = useState(false);
  // Judged as each is at the press: the question may have stood for a while.
  const opOf = (c: Computer): Op | undefined => {
    const now = live.find((x) => x.id === c.id);
    return !now || isOut(ops[c.id]) ? undefined : allowedOps(now, caps).find((o) => (act === 'start' ? o === 'start' || o === 'resume' : o === act));
  };

  // The question is about those it was possible for when it opened. One of them that left the list, or whose state or rights no
  // longer allow the change, closes it: a Yes would be about something else than was asked.
  const [fit] = useState(() => asked.filter((c) => opOf(c)));
  const moved = act !== 'start' && out === null && rows.length > 0 && (fit.length === 0 || fit.some((c) => !opOf(c)));
  useEffect(() => {
    if (!moved) return;
    showToast({ tone: 'error', title: t(`all.not.${act}`, { names: rows.map((c) => c.name).join(', ') }), body: t(fit.length ? 'all.moved' : 'all.cannot'), action: { from, label: t('all.look'), onAction: () => go(links.list) } });
    onEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said once
  }, [moved]);

  // A restart is over when the computer answers again: its list says "running" all along.
  const pressed = useRef(0);
  const follows = useRef(false);
  /** Those that gave no answer for long. */
  const silent = useRef(new Set<string>());
  /** Those that ran when their restart was sent and that are watched, also by a watch that was there before. */
  const watched = useRef(new Set<string>());
  const send = () => {
    const these = rows.flatMap((c) => { const op = opOf(c); return op ? [{ c, op }] : []; });
    setOut(new Set(these.map((x) => x.c.id)));
    pressed.current = Date.now();
    follows.current = act === 'restart' && these.length <= FOLLOWED_MAX;
    for (const { c, op } of these) void run(c, op, follows.current).catch((): PressEnd => ({ outcome: 'pending' })).then((end) => setEnds((x) => ({ ...x, [c.id]: end })));
    if (follows.current) for (const { c } of these) if (isAwaited(c.id) && bucket((live.find((x) => x.id === c.id) ?? c).status) === 'running') watched.current.add(c.id);
    onSent?.();
  };
  // A start asks nothing.
  const began = useRef(false);
  useEffect(() => {
    if (act !== 'start' || began.current) return;
    began.current = true;
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sent once
  }, []);

  // What this press came to, and not what the computer does since: a later change of the same computer says nothing about it.
  const [kept, setKept] = useState<Readonly<Record<string, Step>>>({});
  const stepOf = (c: Computer): Step | undefined => {
    if (!out?.has(c.id)) return undefined;
    if (kept[c.id]) return kept[c.id];
    const end = ends[c.id];
    if (!end) return 'now';
    if (end.outcome !== 'done') return end.outcome === 'pending' || end.outcome === 'stale' ? 'open' : 'failed';
    const now = ops[c.id];
    if (follows.current) {
      if (restartedSince(c.id, pressed.current)) return 'done';
      if (isAwaited(c.id)) return isSilent(c.id) ? 'open' : 'now';
      // Nobody watches it any more and it was not seen back: "running" in the list is no proof for one that ran before. The watch can
      // have been an older one, which ended with the restart before this one.
      if (silent.current.has(c.id) || watched.current.has(c.id)) return 'open';
    }
    // Another realm's list says nothing about it.
    const row = live.find((x) => x.id === c.id);
    if (!row) return known(c.id) ? 'open' : 'now';
    if (now?.kind === 'busy') return now.late ? 'open' : 'now';
    // It can have come to another state than was asked for (failed).
    const is = bucket(row.status);
    return is === (act === 'stop' ? 'stopped' : 'running') ? 'done' : is === 'starting' ? 'now' : 'open';
  };
  useEffect(() => { if (follows.current) for (const { id } of rows) if (isAwaited(id) && isSilent(id)) silent.current.add(id); });
  const steps: Record<string, Step> = {};
  for (const c of rows) { const step = stepOf(c); if (step) steps[c.id] = step; }
  // One that is only late can still get there while the window is open.
  const settled = Object.entries(steps).filter(([id, step]) => step !== 'now' && !(step === 'open' && ends[id]?.outcome === 'done') && !kept[id]);
  useEffect(() => { if (settled.length) setKept((x) => ({ ...Object.fromEntries(settled), ...x })); });
  const named = (...is: Step[]) => rows.filter((c) => { const step = steps[c.id]; return step !== undefined && is.includes(step); }).map((c) => c.name);
  const goes = out !== null && named('now').length > 0;
  const done = named('done');
  // Those it was not possible for were not sent, and count as not done.
  const not = [...named('failed'), ...(out ? rows.filter((c) => !out.has(c.id)).map((c) => c.name) : [])];
  const whyOf = (c: Computer) => {
    const end = ends[c.id];
    if (steps[c.id] !== 'failed' || !end) return undefined;
    return end.outcome === 'none' ? tp('menu.lifecycleWait') : errorSentence(infoOf({ outcome: end.outcome, error: { code: end.code, ...end.facts } }));
  };

  // None of them is in the list any more: there is nothing to ask about.
  const none = rows.length === 0;
  useEffect(() => {
    if (!none) return;
    showToast({ tone: 'error', title: t(whole ? 'all.gone' : 'all.unlisted'), action: { from, label: t('all.look'), onAction: () => go(links.list) } });
    onEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said once
  }, []);

  const over = out !== null && closed && !goes;
  // Those that are only late, and those that the list of another realm does not have, are watched on, and each is told when it got
  // there. One that came to another state is not waited for: its message stays. One that was deleted since is over.
  const late = rows.filter((c) => { const now = ops[c.id]; return steps[c.id] === 'open' && !kept[c.id] && !isGone(c) && ends[c.id]?.outcome === 'done' && ((now?.kind === 'busy' && !!now.late) || (follows.current && isAwaited(c.id)) || !live.some((x) => x.id === c.id)); });
  const lateIds = late.map((c) => c.id).join(' ');
  const told = useRef(false);
  const waits = useRef<{ message: string; of: readonly Computer[] } | null>(null);
  useEffect(() => () => { if (waits.current) closeToast(waits.current.message); }, []);
  useEffect(() => {
    if (!over) return;
    const names = (of: readonly Computer[]) => of.filter((c) => !isGone(c)).map((c) => c.name);
    const at = (step: Step, of: readonly Computer[]) => names(of.filter((c) => steps[c.id] === step));
    const look = { from, label: t('all.look'), onAction: () => go(links.list) };
    const tellDone = (done: string[]) => showToast({ tone: 'ok', title: t(`all.did.${act}`, { names: done.join(', ') }) });
    const tellOpen = (open: string[]) => showToast({ tone: 'unknown', title: t('maybe', { name: open.join(', ') }), body: t('maybe.body'), action: look });
    if (!told.current) {
      told.current = true;
      const reasons = new Set(rows.flatMap((c) => whyOf(c) ?? []));
      const lost = at('open', rows.filter((c) => !late.includes(c)));
      if (done.length) tellDone(done);
      if (not.length) showToast({ tone: 'error', title: t(`all.not.${act}`, { names: not.join(', ') }), body: reasons.size === 1 ? [...reasons][0]! : t('maybe.body'), action: look });
      if (lost.length) tellOpen(lost);
    } else if (waits.current) {
      const { message, of } = waits.current;
      closeToast(message);
      waits.current = null;
      const through = of.filter((c) => !late.includes(c));
      const [there, elsewhere] = [at('done', through), at('open', through)];
      if (there.length) tellDone(there);
      if (elsewhere.length) tellOpen(elsewhere);
    }
    if (late.length) waits.current = { message: tellOpen(names(late)), of: late };
    else onEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once, and again when one of the late ones is through
  }, [over, lateIds]);

  const lack = left ? ` ${t('all.lack', { count: left })}` : '';
  if (none || moved) return null;
  if (out === null) {
    return act === 'start' ? null : (
      <ConfirmDialog sign="computer" overlayId="computers-together-confirm" isOpen onOpenChange={(o) => { if (!o && !began.current) onEnd(); }}
        title={tp(`bulk.${act}.title`, { count: fit.length })} body={`${tp('bulk.body')}${lack}`} consequences={fit.map((c) => c.name)}
        confirmIcon={act === 'stop' ? 'stop' : 'reload'} confirmLabel={tp(`menu.${act}`)} onConfirm={() => { began.current = true; send(); }} />
    );
  }
  // Closed after the last one was through: it was all read in the window. Closed before, or while one is late: the toast above says it.
  const close = () => { if (goes || late.length) { setClosed(true); onBehind(); } else onEnd(); };
  return (
    <Dialog sign="computer" overlayId="computers-together" isOpen={!closed} onOpenChange={(o) => { if (!o) close(); }}
      title={t(`all.${act}`, { count: rows.length })} why={`${goes ? t('all.goes') : t(follows.current ? 'all.back' : 'all.end',{ done: done.length, all: rows.length })}${lack}`}
      hideCancel primaryLabel={t('all.close')} onPrimary={close}>
      <Lines rows={rows} steps={steps} skipped={() => t('all.cannot')}
        why={whyOf} />
    </Dialog>
  );
}
