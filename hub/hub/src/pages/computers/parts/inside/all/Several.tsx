// Two changes for several computers at once: a snapshot of each, or one realm more for each.
// They go out one after the other, each once. A change whose end is not known stops the row: nothing after it is sent, and
// nothing is sent again.
import { capture } from '@core';
import { Dialog, errorSentence, showToast, SignText, TextField, useGo, useSearchParam, useStrings } from '@kit';
import { infoOf } from '@kit/states/errorDetails.pure';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PickField, PlainPick, RealmHelp } from '../../../../../kit/pick';
import { readRealmIds, useCaps, useSetRealms } from '../../../data';
import { links } from '../../../links';
import { allows, findByHandle, selOf } from '../../../logic';
import { SNAP_LOCK, useTakeSnapshot, type TakeVars } from '../../../snapshots/data';
import { canTakeNow, defaultSnapName, validSnapName } from '../../../snapshots/logic';
import type { Computer, Realm } from '../../../types';
import { useRunner } from '../../runner';
import strings from './strings.en.json';
import s from './all.module.css';

export type Step = 'wait' | 'now' | 'done' | 'had' | 'failed' | 'open' | 'left';
type Kind = 'snapshot' | 'realms';
const KINDS: readonly string[] = ['snapshot', 'realms'];

/** The address of the question for these computers (`?bulk=snapshot,atlas.00a1,cedar.00c3`). */
export const severalAddress = (kind: Kind, rows: readonly Computer[]) => [kind, ...rows.map(selOf)].join(',');

export function Several({ computers, realms, ready, onDone }: { computers: readonly Computer[] | undefined; realms: Realm[] | undefined; ready: boolean; onDone: () => void }) {
  const [asked, setAsked] = useSearchParam('bulk');
  const [kind, ...handles] = (asked ?? '').split(',');
  const isOurs = KINDS.includes(kind ?? '');
  const found = useMemo(() => (isOurs ? handles.flatMap((h) => findByHandle([...(computers ?? [])], h) ?? []) : []), [isOurs, computers, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // The computers stay the ones the question was opened on, whatever the list reads meanwhile.
  const [rows, setRows] = useState<{ asked: string; rows: Computer[] } | null>(null);
  useEffect(() => {
    if (!isOurs) setRows(null);
    else if (ready && asked && rows?.asked !== asked && found.length > 0) setRows({ asked, rows: found });
  }, [isOurs, ready, asked, rows, found]);
  const close = useCallback(() => setAsked(undefined, { replace: true, keepScroll: true }), [setAsked]);
  // An address opens it too: a sign-in without the right gets no question.
  const caps = useCaps();
  const list = useRef(computers);
  list.current = computers;
  const may = kind === 'snapshot' ? allows(caps, 'snapshot') && allows(caps, 'rename') : allows(caps, 'realms');
  if (!isOurs || !may || !rows || rows.asked !== asked) return null;
  // Each is sent as the list shows it by then: one that is gone or changed is not.
  const live = (c: Computer) => (list.current ?? rows.rows).find((x) => x.id === c.id);
  return kind === 'snapshot'
    ? <SnapshotSeveral key={rows.asked} rows={rows.rows} live={live} onClose={close} onDone={onDone} />
    : <RealmSeveral key={rows.asked} rows={rows.rows} live={live} realms={realms} onClose={close} onDone={onDone} />;
}

/** Each computer by its name and what came of it. `why`: the reason beside one that did not go through. */
export function Lines({ rows, steps, skipped, why }: {
  rows: readonly Computer[]; steps: Readonly<Record<string, Step>>;
  skipped?: ((c: Computer) => string | undefined) | undefined; why?: ((c: Computer) => string | undefined) | undefined;
}) {
  const t = useStrings(strings);
  return (
    <ul className={s.lines} aria-live="polite">
      {rows.map((c) => {
        const step = steps[c.id];
        return (
          <li key={c.id} data-step={step}>
            <bdi>{c.name}</bdi>
            <span><SignText sign={step === 'done' || step === 'had' ? { icon: 'check' } : undefined}>{step ? t(`several.${step}`) : skipped?.(c) ?? null}{why?.(c) ? <> · {why(c)}</> : null}</SignText></span>
          </li>
        );
      })}
    </ul>
  );
}

/** How one computer's change ended, with the reason of a refusal in words. */
interface End { step: Step; why?: string | undefined }
const endOf = (r: { outcome: string; code?: string | undefined }): End =>
  r.outcome === 'done' ? { step: 'done' }
    : r.outcome === 'failed' || r.outcome === 'not_sent' ? { step: 'failed', why: r.code ? errorSentence(infoOf({ outcome: r.outcome, error: { code: r.code } })) : undefined }
      : { step: 'open' };

/** Runs `send` for one computer after the other and keeps where each stands. Leaving the page ends the row, and a message then says
 *  by name what was done and what was not sent any more. */
function useOneByOne(send: (c: Computer) => Promise<End>, onDone: () => void) {
  const t = useStrings(strings);
  const go = useGo();
  const [steps, setSteps] = useState<Record<string, Step>>({});
  const [whys, setWhys] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // A second press can come before the first one is drawn.
  const began = useRef(false);
  const run = async (rows: readonly Computer[]) => {
    if (began.current) return;
    began.current = true;
    const from = capture();
    const ends = new Map<string, Step>();
    setBusy(true);
    setSteps(Object.fromEntries(rows.map((c) => [c.id, 'wait' as const])));
    for (const c of rows) {
      if (!alive.current) break;
      setSteps((x) => ({ ...x, [c.id]: 'now' }));
      const { step, why } = await send(c);
      ends.set(c.id, step);
      setSteps((x) => ({ ...x, [c.id]: step }));
      setWhys((x) => ({ ...x, [c.id]: why }));
      if (step === 'open') break;
    }
    if (alive.current) {
      setSteps((x) => Object.fromEntries(Object.entries(x).map(([id, step]) => [id, step === 'wait' ? 'left' as const : step])));
      setBusy(false);
    } else {
      const names = (...is: (Step | undefined)[]) => rows.filter((c) => is.includes(ends.get(c.id))).map((c) => c.name).join(', ');
      const [done, open, not] = [names('done', 'had'), names('open'), names('failed', undefined)];
      // After a switch of realm it is told by name, without the way to the list left.
      const look = { from, label: t('several.look'), onAction: () => go(links.list) };
      if (capture().account !== from.account) return;
      if (done && !not) showToast({ tone: 'ok', title: t('several.all', { names: done }) });
      if (open) showToast({ tone: 'unknown', title: t('several.maybe', { names: open }), body: t('several.maybe.body'), action: look });
      if (not) showToast({ tone: 'error', title: t('several.stopped', { names: not }), body: done ? t('several.through', { names: done }) : t('several.none'), action: look });
    }
    onDone();
  };
  return { steps, why: (c: Computer) => whys[c.id], busy, ran: Object.keys(steps).length > 0 && !busy, run };
}

type Live = (c: Computer) => Computer | undefined;

function SnapshotSeveral({ rows, live, onClose, onDone }: { rows: Computer[]; live: Live; onClose: () => void; onDone: () => void }) {
  const t = useStrings(strings);
  const [name, setName] = useState(() => defaultSnapName());
  const take = useRunner(useTakeSnapshot(), { lock: SNAP_LOCK, change: 'take', pick: () => false, vars: (i): TakeVars => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }) });
  const can = (c: Computer) => { const now = live(c); return !!now && canTakeNow(now.status) && !now.server_expired; };
  const fit = rows.filter(can);
  // No list is read before, so the change does not claim that the name was free (`fresh`).
  const row = useOneByOne(async (c) => (can(c) ? endOf(await take.run({ id: c.id, name })) : { step: 'failed', why: t('snap.cannot') }), onDone);
  const wrong = !validSnapName(name);
  return (
    <Dialog
      sign="disk"
      overlayId="computers-several-snapshot"
      isOpen
      onOpenChange={(o) => { if (!o && !row.busy) onClose(); }}
      title={t('snap.title', { count: fit.length })}
      why={t('snap.body')}
      safe={t('snap.safe')}
      {...(row.ran ? { hideCancel: true, primaryLabel: t('several.close'), onPrimary: onClose } : {
        busy: row.busy, primaryLabel: t('snap.go'), primaryDisabled: wrong || fit.length === 0, onPrimary: () => void row.run(fit),
      })}
    >
      <TextField label={t('snap.name')} value={name} onChange={setName} isDisabled={row.busy || row.ran} {...(wrong ? { errorMessage: t('snap.nameWrong') } : {})} />
      <Lines rows={rows} steps={row.steps} why={row.why} skipped={(c) => (fit.includes(c) ? undefined : t('snap.cannot'))} />
    </Dialog>
  );
}

function RealmSeveral({ rows, live, realms, onClose, onDone }: { rows: Computer[]; live: Live; realms: Realm[] | undefined; onClose: () => void; onDone: () => void }) {
  const t = useStrings(strings);
  const [realm, setRealm] = useState<string | undefined>(undefined);
  const set = useRunner<{ id: string; realmIds: string[]; expected?: string[] }>(useSetRealms(), { lock: 'computer.realms', change: 'setRealms', pick: () => false, vars: (i) => ({ id: String(i.computer ?? ''), realmIds: Array.isArray(i.realms) ? (i.realms as string[]) : [] }) });
  const row = useOneByOne(async (c) => {
    if (!realm) return { step: 'failed' };
    if (!live(c)) return { step: 'failed', why: t('several.gone') };
    // The whole set is saved, so it is read afresh first and saved only while it is still that one.
    const now = await readRealmIds(c.id, { own: true });
    if (now === null) return { step: 'failed', why: t('several.unread') };
    if (now.includes(realm)) return { step: 'had' };
    return endOf(await set.run({ id: c.id, realmIds: [...now, realm], expected: now }));
  }, onDone);
  return (
    <Dialog
      sign="office"
      overlayId="computers-several-realms"
      isOpen
      onOpenChange={(o) => { if (!o && !row.busy) onClose(); }}
      title={t('realm.title', { count: rows.length })}
      why={t('realm.body')}
      safe={t('realm.safe')}
      {...(row.ran ? { hideCancel: true, primaryLabel: t('several.close'), onPrimary: onClose } : {
        busy: row.busy, primaryLabel: t('realm'), primaryDisabled: !realm, onPrimary: () => void row.run(rows),
      })}
    >
      <PickField label={t('realm.pick')} help={<RealmHelp about="computer" />}>
        {(field) => <PlainPick {...field} value={realm} onChange={setRealm} isDisabled={row.busy || row.ran} options={realms?.map((r) => ({ value: r.id, label: r.name }))} />}
      </PickField>
      <Lines rows={rows} steps={row.steps} why={row.why} skipped={(c) => (realm && c.realm_ids?.includes(realm) ? t('several.had') : undefined)} />
    </Dialog>
  );
}
