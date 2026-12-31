// Remove a program the person added: the page's one hook (the ask, the send, Check again, Dismiss), the confirm
// dialog and the note of a removal that is not settled. The rules of the send are remove.ts's.
import { useChangesVersion, type Target } from '@core';
import { ConfirmDialog, Outcome, OutcomeBanner, Spinner, Switch, showToast, useStrings } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Row } from '../logic';
import { readKept, volumesOf } from '../runwin/docker/docker.pure';
import { dropVolumes } from '../runwin/docker/reads';
import dockerStrings from '../runwin/docker/strings.en.json';
import strings from '../strings.en.json';
import { readEditable } from './edit';
import { opKey } from './ops';
import { lifecycleOut, removalOut } from '../sandbox/busy';
import { checkRemove, dismissRemoveAttempt, removeBusy, removeHolds, removeStore, runRemove, useRemoveAttempts, type RemoveAttempt } from './remove';

/** The confirm, bound to what it was asked for: the partition (account, realm, computer), the computer itself and
 *  the program by id and name. Any of them changing closes it and refuses the confirm. */
export interface RemoveAsk {
  part: string;
  target: Target;
  key: string;
  id: string;
  name: string;
  running: boolean;
}

/** What a Docker image that Run a program keeps leaves behind: its container's name, and the volumes with its data. */
export interface DockerData {
  container: string;
  volumes: string[];
  /** Folders of the computer it kept data in: never deleted from here. */
  folders: string[];
}

export interface RemoveApi {
  /** Remove is offered for this row at all: a program the person added, never a system or a temporary one. */
  offers: (row: Row) => boolean;
  /** The row's removal that is being sent, not known yet, refused or not sent. */
  attempt: (rowKey: string) => RemoveAttempt | undefined;
  /** A removal of the row is being sent or is not known yet (this tab's, or out or held in any tab): every action of
   *  the program waits. */
  busy: (rowKey: string) => boolean;
  ask: (row: Row) => void;
  asked: RemoveAsk | null;
  /** `drop`: a Docker image's data goes too, once the removal is known. */
  confirm: (drop?: DockerData) => void;
  cancel: () => void;
  check: (rowKey: string, shown: RemoveAttempt) => void;
  dismiss: (rowKey: string, shown: RemoveAttempt) => Promise<boolean>;
}

export interface RemoveOptions {
  part: string;
  target: Target | null;
  /** The rows of the last overview read (undefined: none read yet). */
  rows: readonly Row[] | undefined;
  /** Reads the list again (after a removal that is known, and after a check). */
  refetch: () => void;
  /** Another change of the row is held or being sent (a start or stop, a sandbox save): no removal is asked or sent. */
  blocked: (row: Row) => boolean;
}

const sameComputer = (a: Target, b: Target) => a.container.id === b.container.id && a.project.id === b.project.id;
export const removable = (row: Row): boolean => row.scope === 'yours';
/** A removal stops it: it runs, is starting, or one of its copies does. */
const runs = (row: Row): boolean => row.state === 'running' || row.state === 'starting' || row.partsUp > 0;
/** The program's name as a removal asks about it: whole, never the list's 80 characters (two programs may share those),
 *  without the control and direction characters the list leaves out too. */
export const wholeName = (row: Pick<Row, 'name' | 'fullName'>): string =>
  (row.fullName ?? row.name).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();

export function useRemoveProgram({ part, target, rows, refetch, blocked: blockedHere }: RemoveOptions): RemoveApi {
  const t = useStrings(strings);
  const td = useStrings(dockerStrings);
  const all = useRemoveAttempts();
  const changes = useChangesVersion();
  const [asked, setAsked] = useState<RemoveAsk | null>(null);

  const said = useCallback(
    (end: 'removed' | 'already' | 'leftover', name: string) => {
      const v = { name: name || t('unnamed') };
      if (end === 'leftover') showToast({ tone: 'warn' /* noDetails: the program was removed; remove.ts keeps only that the cleanup did not finish, never the rejection */, title: t('rm.leftoverT', v), body: t('rm.leftover') }, 12000);
      else if (end === 'removed') showToast({ tone: 'ok', title: t('rm.done', v) });
      else showToast({ tone: 'info', title: t('rm.already', v) });
    },
    [t],
  );

  // What holds a removal back: the page's own reasons (`blockedHere`) and a start, stop, restart or boot change of the
  // program out or held in any tab (core's lists; `changes` re-renders). A removal of it held elsewhere is core's own
  // refusal at the send, shown as not known yet (remove.ts runRemove).
  const blocked = useCallback(
    (row: Row) => blockedHere(row) || lifecycleOut(target, row.key, row.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `changes` is the change signal for core's lists read inside
    [blockedHere, target, changes],
  );
  // The confirm belongs to the program it was asked for: another computer, realm or account, the program leaving the
  // list, another name under its id, or another change of it starting closes it: a removal of it out or held in any
  // tab too (core's lists, removalOut; `changes` re-renders), as `busy` refuses a new ask. A program that runs now and did
  // not when it was asked about closes it as well: the question did not say that it would be stopped.
  const askedRow = asked ? rows?.find((r) => r.key === asked.key) : undefined;
  const startedSince = !!asked && !asked.running && !!askedRow && runs(askedRow);
  const askedOk = !!asked && !startedSince && asked.part === part && !!target && sameComputer(asked.target, target) && !!askedRow && removable(askedRow) && wholeName(askedRow) === asked.name && !blocked(askedRow) && !removeBusy(all.get(opKey(part, asked.key))) && !removalOut(target, asked.id);
  useEffect(() => {
    if (asked && !askedOk) setAsked(null);
  }, [asked, askedOk]);

  // Core's holds of this page's removals on this computer, with no attempt here (a reload, a realm switch, another
  // tab): shown held with their token, so Check again and the warned Dismiss stay reachable. An unknown attempt whose
  // hold core let go elsewhere is over: the list says where it stands.
  useEffect(() => {
    void changes;
    if (!target) return;
    const holds = removeHolds(target).filter((h) => h.own);
    for (const h of holds) {
      const k = opKey(part, `prog:${h.id}`);
      if (!removeBusy(removeStore.get(k))) removeStore.set(k, { id: h.id, name: h.name, target, status: 'unknown', ...(h.hold ? { hold: h.hold } : {}) });
    }
    const pre = `${part}|`;
    for (const [k, a] of removeStore.snapshot()) {
      if (k.startsWith(pre) && a.status === 'unknown' && a.hold !== undefined && !a.checking && !holds.some((h) => h.id === a.id && h.hold === a.hold)) {
        removeStore.clear(k);
        refetch();
      }
    }
  }, [changes, all, part, target, refetch]);

  const check = useCallback(
    (rowKey: string, shown: RemoveAttempt) => {
      void checkRemove(opKey(part, rowKey), shown).then((gone) => {
        if (gone) said('removed', shown.name);
        refetch();
      });
    },
    [part, said, refetch],
  );

  // A removal that is not known yet whose program a later read no longer lists: a read-back of its own proves it
  // (the row is gone, so nobody could press Check again on it). One per list read: a read-back that proves nothing
  // (it could not be made, or still listed the program) is tried again when the list is next read, and reads the list
  // again itself only once the program is proven gone, so a read that keeps failing never turns into polling.
  const autoChecked = useRef(new Map<string, readonly Row[]>());
  useEffect(() => {
    if (!rows) return;
    const pre = `${part}|`;
    for (const [k, a] of all) {
      if (!k.startsWith(pre) || a.status !== 'unknown') { autoChecked.current.delete(k); continue; }
      const rowKey = k.slice(pre.length);
      if (rows.some((r) => r.key === rowKey)) { autoChecked.current.delete(k); continue; }
      if (a.checking || autoChecked.current.get(k) === rows) continue;
      autoChecked.current.set(k, rows);
      void checkRemove(k, a).then((gone) => {
        if (!gone) return;
        said('removed', a.name);
        refetch();
      });
    }
  }, [rows, all, part, said, refetch]);

  return useMemo<RemoveApi>(() => {
    void changes; // the change signal for core's lists read by removalOut
    const attempt = (rowKey: string) => all.get(opKey(part, rowKey));
    // This tab's attempt, or a removal of the program out or held in any tab (core's lists: another tab's send has
    // no attempt here, and its outcome is as unknown): every action of the program waits, Remove included.
    const busy = (rowKey: string) => {
      if (removeBusy(attempt(rowKey))) return true;
      const row = rows?.find((r) => r.key === rowKey);
      return !!row && removable(row) && removalOut(target, row.id);
    };
    return {
      offers: removable,
      attempt,
      busy,
      ask: (row) => {
        if (!target || !removable(row) || blocked(row) || busy(row.key)) return;
        // A definite earlier outcome on the row (refused, not sent) gives way to the new ask.
        removeStore.clear(opKey(part, row.key));
        setAsked({ part, target, key: row.key, id: row.id, name: wholeName(row), running: runs(row) });
      },
      asked: askedOk ? asked : null,
      cancel: () => setAsked(null),
      confirm: (drop) => {
        const a = asked;
        setAsked(null);
        // The captured target, checked again at the press: nothing is sent for a confirm that no longer fits.
        if (!a || !askedOk) return;
        void runRemove(opKey(a.part, a.key), { id: a.id, name: a.name, target: a.target }).then((end) => {
          if (end) said(end, a.name);
          refetch();
          if (!drop) return;
          const volumes = drop.volumes.join(', ');
          // A removal that isn't known, or whose cleanup didn't finish, may have left it running: its data is not touched.
          const others = (rows ?? []).filter((r) => r.id !== a.id && removable(r)).map((r) => r.id);
          void (end === 'removed' || end === 'already' ? dropData(a.target, drop, others) : Promise.resolve(false)).then((gone) => {
            if (gone) showToast({ tone: 'ok', title: td('remove.deleted', { volumes }) });
            else showToast({ tone: 'warn', title: td('remove.left', { volumes }) /* noDetails: Docker's exit code only; reads.ts keeps no rejection */ }, 12000);
          });
        });
      },
      check,
      dismiss: (rowKey, shown) => dismissRemoveAttempt(opKey(part, rowKey), shown),
    };
  }, [all, changes, part, target, rows, blocked, asked, askedOk, check, said, refetch, td]);
}

/** Deletes the data, unless another program of the person's names it: Docker itself keeps a volume only while a container
 *  has it, and a program that is stopped has none. One that can't be read counts as such a program. */
async function dropData(target: Target, data: DockerData, others: readonly string[]): Promise<boolean> {
  const programs = await Promise.all(others.map((id) => readEditable(id, target)));
  if (programs.some((p) => !p || data.volumes.some((v) => p.command.includes(v)))) return false;
  return dropVolumes(target, data.container, data.volumes);
}

/** What the program asked about leaves behind; null while it is read, and for anything that is no Docker image. */
function useDockerData(asked: RemoveAsk | null): DockerData | null {
  const [got, setGot] = useState<{ of: RemoveAsk; data: DockerData } | null>(null);
  useEffect(() => {
    if (!asked) return undefined;
    let live = true;
    void readEditable(asked.id, asked.target).then((p) => {
      const form = p?.docker ? readKept(p.command)?.form : null;
      if (live && form) setGot({ of: asked, data: { container: form.name, volumes: volumesOf(form), folders: (form.folders ?? []).filter((v) => v.kind === 'folder' && v.from).map((v) => v.from) } });
    });
    return () => { live = false; };
  }, [asked]);
  return got && got.of === asked ? got.data : null;
}

/** The confirm (a plain danger confirm: a program is not a computer, so no name is typed). */
/** `rowKey`: the program whose inspector draws the dialog. An ask made for another program is never drawn here, not
 *  even for the one render before the page cancels it (Back to another program). */
export function RemoveDialog({ api, computer, rowKey }: { api: RemoveApi; computer: string; rowKey: string }) {
  const t = useStrings(strings);
  const asked = api.asked && api.asked.key === rowKey ? api.asked : null;
  // The words stay those of the last ask while the dialog closes (it is never drawn without its title).
  const last = useRef(asked);
  if (asked) last.current = asked;
  const a = last.current;
  const v = { name: a?.name || t('unnamed'), computer };
  const td = useStrings(dockerStrings);
  const data = useDockerData(asked);
  // Off for every new question.
  const [dropFor, setDropFor] = useState<RemoveAsk | null>(null);
  const drop = !!asked && dropFor === asked;
  const volumes = data?.volumes.join(', ') ?? '';
  const stays = !data ? undefined
    : [
      ...(volumes && !drop ? [td('remove.keeps', { volumes, computer })] : []),
      ...(data.folders.length ? [td('remove.folder', { folders: data.folders.join(', ') })] : []),
    ].join(' ');
  return (
    <ConfirmDialog sign="program"
      overlayId="programs-remove"
      confirmIcon="trash"
      consequenceIcons={a?.running ? ['stop', 'trash'] : ['trash']}
      isOpen={asked !== null}
      onOpenChange={(open) => !open && api.cancel()}
      title={a ? t('rm.title', v) : ''}
      body={a ? (computer ? t('rm.body', v) : t('rm.bodyHere', v)) : ''}
      {...(a ? { consequences: [...(a.running ? [t('rm.running')] : []), t('rm.forGood')] } : {})}
      {...(stays ? { stays } : {})}
      confirmLabel={t('rm.go')}
      tone="danger"
      onConfirm={() => api.confirm(drop && data ? data : undefined)}
    >
      {volumes ? <Switch label={td('remove.too')} description={td('remove.too.d', { volumes })} isSelected={drop} onChange={(on) => setDropFor(on ? asked : null)} /> : undefined}
    </ConfirmDialog>
  );
}

export interface RemoveNoteProps {
  askDismiss?: boolean;
  attempt: RemoveAttempt;
  compact?: boolean;
  /** Each control names the attempt it showed: a Check or Dismiss acts on exactly that send. */
  onCheck: (shown: RemoveAttempt) => void;
  onDismiss: (shown: RemoveAttempt) => Promise<boolean>;
}

/** A removal that is not settled: working, "may have gone through" with Check again (reads only), refused, not sent. */
export function RemoveNote({ attempt: a, askDismiss, compact, onCheck, onDismiss }: RemoveNoteProps) {
  const t = useStrings(strings);
  // Dismissing a held removal frees it, so the next confirm sends again: asked first, for the attempt it was raised on.
  const [askedFor, setAskedFor] = useState<RemoveAttempt | null>(askDismiss && a.status === 'unknown' ? a : null);
  const [moved, setMoved] = useState(false);
  const v = { name: a.name || t('unnamed') };

  if (a.status === 'working') {
    // The kit Spinner is the status announcement (role status, labelled).
    return <Spinner label={t('rm.working', v)} />;
  }
  if (compact) {
    if (a.status === 'unknown') return <Outcome outcome="pending" title={t('op.pendingRow')} onCheck={() => onCheck(a)} checking={a.checking} /* noDetails: nothing failed; the outcome is not known yet and Check again reads the list */ />;
    if (a.status === 'notSent') return <Outcome outcome="not_sent" title={t('op.refusedShort')} onDismiss={() => void onDismiss(a)} /* noDetails: nothing was sent, so there is no rejection */ />;
    return <Outcome outcome="failed" title={t('rm.refusedShort')} onDismiss={() => void onDismiss(a)} /* noDetails: the row's short line; the panel's banner for this attempt carries the rejection (error=) */ />;
  }
  if (a.status === 'unknown') {
    return (
      <>
        <OutcomeBanner
          kind="pending"
          known={a.accepted ? t('rm.accepted', v) : t('rm.unk', v)}
          checkLine={a.stuck ? t('rm.stuck') : t('rm.checkLine')}
          stopLine={moved ? t('op.moved') : undefined}
          onCheck={() => onCheck(a)}
          checking={a.checking}
          onDismiss={() => {
            setMoved(false);
            // Asked first for every removal that is not known, held by core or not: it may have gone through.
            setAskedFor(a);
          }}
          dismissWarned
          /* noDetails: nothing failed; the outcome is not known yet and Check again reads the list */
        />
        <ConfirmDialog sign="program"
          overlayId="programs-remove-dismiss" confirmIcon="x"
          isOpen={askedFor === a}
          onOpenChange={(o) => !o && setAskedFor(null)}
          title={t('op.dismissTitle')}
          body={t('rm.dismissBody')}
          confirmLabel={t('op.dismissGo')}
          onConfirm={() => {
            const shown = askedFor;
            setAskedFor(null);
            if (shown) void onDismiss(shown).then((freed) => !freed && setMoved(true));
          }}
        />
      </>
    );
  }
  const close = () => void onDismiss(a);
  if (a.status === 'notSent') return <OutcomeBanner kind="not_sent" body={t('op.refused')} onDismiss={close} /* noDetails: nothing was sent, so there is no rejection */ />;
  // The kit maps the rejection to its words and keeps the facts under Details; the daemon's text is never page text.
  if (a.error) return <OutcomeBanner kind="failed" title={t('rm.refused', v)} error={a.error} attempt={a} onDismiss={close} />;
  return <OutcomeBanner kind="failed" title={t('rm.refused', v)} body={t('rm.nothing')} onDismiss={close} /* noDetails: remove.ts kept no rejection for this refusal */ />;
}
