// The account's default computer on this page: its badge, the "Make default…" menu item, its confirm, and the guided
// delete of the default (pick a new default, make it the default, read again, then the normal typed delete as a
// separate confirmation). The rules are pure in defaultSwitch.logic.ts; the reads and the change are data.ts's
// (defaultCandidates, makeDefault). Both API routes answer only a sign-in session on the base host, so nothing here
// sends unless the session holds 'account' and All realms is shown (switchPlace); elsewhere the menu carries a static
// note and Delete on the default is off with it. Making a computer the default never touches the Hub's own "Current"
// computer (the top bar's, this browser's choice).
import { useCan, useCore } from '@core';
import { Band, Button, ConfirmDialog, Dialog, ErrorState, RadioGroup, Tag, showToast, useGo, useStrings, type MenuEntry, type OutcomeLike } from '@kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDefaultCandidates, useGuidedCandidates, useMakeDefault, useShownRealm } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';
import type { Computer, Project } from '../types';
import { colourInTitle } from './Bits';
import { Held } from './Held';
import type { ComputerAction, DefaultMenu } from './menu';
import { useRunner } from './runner';
import { deleteGate, guidedStep, liveDefault, menuDefault, ownershipOf, reasonOf, switchPlace, type Candidates, type DeleteGate, type GuidedStep } from './defaultSwitch.logic';

/** The computer's project is the signed-in account's own (its owner is known and is this account). */
export function ownComputer(c: Pick<Computer, 'project_id'>, projects: readonly Project[] | undefined, uid: string | null | undefined): boolean {
  return ownershipOf(c, projects, uid) === 'own';
}

/** The Default badge shows on the owner's own live default only (a member of a shared project sees none). */
export const showsDefault = (c: Computer, own: boolean): boolean => own && liveDefault(c);

/** The detail header adds the explanation to the same badge used in lists. */
export function DefaultBadge({ explain = false }: { explain?: boolean }) {
  const t = useStrings(strings);
  return <Tag {...(explain ? { tip: t('default.tip') } : {})}>{t('default.chip')}</Tag>;
}

const DELETE_OFF = { elsewhere: 'default.deleteElsewhere', checking: 'default.deleteChecking', notYours: 'default.deleteNotYours' } as const;

/** Where the person may change the default now: a sign-in session under All realms. */
export function useSwitchPlace(): boolean {
  return switchPlace(useCan('account'), useShownRealm());
}

/** Per computer: its default menu entry and why Delete is off (menu.ts DefaultMenu), and whether it shows the badge.
 *  The candidates are read once for the page, only where a switch can happen. */
export function useDefaultMenu(projects: readonly Project[] | undefined, onAction: (c: Computer, a: ComputerAction) => void): (c: Computer) => DefaultMenu & { badge: boolean } {
  const t = useStrings(strings);
  const place = useSwitchPlace();
  const uid = useCore().account;
  const read = useDefaultCandidates(place);
  const data = read.data;
  const isError = read.isError;
  return useCallback(
    (c: Computer) => {
      const ownership = ownershipOf(c, projects, uid);
      const own = ownership === 'own';
      const badge = showsDefault(c, own);
      // Delete on a live default is judged on the row's own flag and the place first: it is never the plain delete.
      const gate = deleteGate(c, ownership, place);
      const off = gate.kind === 'off' ? { deleteOff: t(DELETE_OFF[gate.why]) } : {};
      if (!own) return { badge, ...off };
      if (!place) {
        // A key session or a realm view: nothing about the default is sent from here. A note says where.
        const note: MenuEntry = { id: 'defaultNote', label: t('default.noteLabel'), icon: 'home', isDisabled: true, disabledReason: t('default.noteHere'), onAction: () => undefined };
        return { badge, entry: note, ...off };
      }
      const md = menuDefault(c, own, { data, isError });
      const item = { id: 'makeDefault', label: t('menu.makeDefault'), icon: 'check' as const, onAction: () => onAction(c, 'makeDefault') };
      if (md.kind === 'none') return { badge, ...off };
      // A check that failed does not lock the item: its window says so and has the button to try again.
      if (md.kind === 'on' || md.kind === 'unread') return { badge, entry: item, ...off };
      // In the menu the common reason is one short line; the window has the whole sentence.
      const why = md.kind === 'loading' ? t('mkdef.checking') : md.reason === 'DEFAULT_NOT_IN_FIRST_PROJECT' ? t('menu.makeDefault.notFirst') : (md.reason === 'NO_BASE_FREE_SERVER' ? t('mkdef.noBase') : t(`mkdef.why.${md.reason}`));
      return { badge, entry: { ...item, isDisabled: true, disabledReason: why }, ...off };
    },
    [projects, uid, place, data, isError, t, onAction],
  );
}

/** A refused make-default with a code the page has words for carries those words (a 409 says why); any other refusal
 *  keeps the dialog's own outcome line. */
function useRefusedWords(o: OutcomeLike | undefined): OutcomeLike | undefined {
  const t = useStrings(strings);
  if (!o || o.kind !== 'failed' || !o.code) return o;
  const r = reasonOf(o.code);
  return r === 'other' ? o : { ...o, message: (r === 'NO_BASE_FREE_SERVER' ? t('mkdef.noBase') : t(`mkdef.why.${r}`)) };
}

/** The one make-default runner: one default change at a time for the account, whichever computer it names. */
function useMakeDefaultRunner() {
  return useRunner(useMakeDefault(), { lock: 'computer.default', pick: () => true, vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }) });
}

/** "Make default…": asks first, for the computer it was opened on, then makes it the default. A 409 reads the
 *  candidates again and the dialog says why with what that read shows. Bound to its target: it closes when the
 *  place stops allowing a switch or the computer is the default already. */
export function MakeDefaultConfirm({ c, onClose }: { c: Computer | null; onClose: () => void }) {
  const t = useStrings(strings);
  const place = useSwitchPlace();
  const read = useDefaultCandidates(place && c !== null);
  const run = useMakeDefaultRunner();
  const data = read.data;
  const row = c ? data?.rows.find((r) => r.id === c.id) : undefined;
  const md = c ? menuDefault(c, true, { data, isError: read.isError }) : { kind: 'none' as const };
  const already = !!row?.isDefault;
  useEffect(() => {
    if (c && (!place || already)) onClose();
  }, [c, place, already, onClose]);
  useEffect(() => {
    if (c) run.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  const name = c?.name ?? '';
  const old = data?.current && data.current.id !== c?.id ? data.current : null;
  const oldRow = old ? data?.rows.find((r) => r.id === old.id) : undefined;
  const body = !old ? t('mkdef.bodyNone', { name }) : oldRow?.deleteBlocked ? t('mkdef.bodyKept', { old: old.name }) : t('mkdef.body', { old: old.name });
  const off = md.kind === 'off' ? (md.reason === 'NO_BASE_FREE_SERVER' ? t('mkdef.noBase') : t(`mkdef.why.${md.reason}`)) : md.kind === 'unread' ? t('mkdef.unread') : md.kind === 'loading' ? t('mkdef.checking') : undefined;
  const heldName = run.held ? String(run.held.name ?? '') : '';
  const refused = useRefusedWords(run.outcome);
  return (
    <ConfirmDialog sign="computer" overlayId="computers-default-make"
      isOpen={c !== null && place}
      onOpenChange={(o) => !o && onClose()}
      title={t('mkdef.title', { name })}
      {...colourInTitle(c)}
      {...(md.kind === 'unread' ? {} : { body })}
      confirmLabel={t('mkdef.go')}
      busy={run.busy}
      outcome={run.held ? undefined : refused}
      confirmDisabled={!!run.held || off !== undefined}
      // A failed check is said once, above, with its Try again.
      {...(off !== undefined && !run.held && md.kind !== 'unread' ? { confirmDisabledReason: off } : {})}
      onConfirm={() => {
        if (!c || run.held || off !== undefined) return;
        void run.run({ id: c.id, name: c.name }).then((r) => {
          if (r.outcome === 'done') {
            showToast({ tone: 'ok', title: t('mkdef.done', { name: c.name }) });
            onClose();
          } else if (r.outcome === 'failed') void read.refetch();
        });
      }}
    >
      {run.held ? <Held kind="makeDefault" name={heldName} elsewhere={run.elsewhere} onCheck={() => run.check()} onDismiss={run.dismiss} />
        : md.kind === 'unread' ? <ErrorState size="compact" title={t('mkdef.unread')} error={read.error} onRetry={() => void read.refetch()} /> : null}
    </ConfirmDialog>
  );
}

/** One read of this opening, for the computer `id`: a step is judged only from an answer for the computer shown. */
type Shown = { state: 'loading' } | { state: 'error'; error: unknown } | { state: 'ok'; id: string; data: Candidates; after: boolean };

/** The guided delete of the live default. `onDelete` opens the page's normal typed delete for the same computer once
 *  it is no longer the default and nothing blocks its delete; `onGet` opens Get a computer (absent: no such button).
 *  The page mounts it once per opening (keyed), so no answer of an earlier opening is ever judged. `refused`: the
 *  words of a typed delete this flow handed off to and the API refused; the dialog then reads again and, when the
 *  computer is free, asks before opening the typed delete again instead of opening it at once. */
export function DefaultDelete({ c, opening, onClose, onDelete, onGet, refused }: { c: Computer | null; opening: number; onClose: () => void; onDelete: (c: Computer) => void; onGet?: (server?: string) => void; refused?: string }) {
  const t = useStrings(strings);
  const open = useGo();
  const place = useSwitchPlace();
  const live = place && c !== null;
  const read = useGuidedCandidates(live, opening);
  const run = useMakeDefaultRunner();
  const switchRefused = useRefusedWords(run.outcome);
  const [shown, setShown] = useState<Shown>({ state: 'loading' });
  const [picked, setPicked] = useState<string | undefined>(undefined);
  // The newest read wins: a read started before another one finished is dropped.
  const seq = useRef(0);
  const refetch = read.refetch;
  const forId = c?.id;
  const reread = useCallback(async (after: boolean) => {
    // Closed, or out of the switch place: nothing is read (refetch() would send even for a disabled read).
    if (!live) return;
    const n = ++seq.current;
    setShown({ state: 'loading' });
    const r = await refetch();
    if (n !== seq.current || !forId) return;
    setShown(r.data && !r.isError ? { state: 'ok', id: forId, data: r.data, after } : { state: 'error', error: r.error ?? new Error('defaultCandidates: no answer') });
  }, [refetch, forId, live]);
  // Step 1: a fresh read each time the dialog opens on a computer.
  useEffect(() => {
    if (!c || !place) return;
    run.reset();
    setPicked(undefined);
    void reread(false);
    return () => { seq.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, place]);
  useEffect(() => {
    if (c && !place) onClose();
  }, [c, place, onClose]);
  const step: GuidedStep | null = c && shown.state === 'ok' && shown.id === c.id ? guidedStep(shown.data, c.id) : null;
  // Step 7: no longer the default and nothing blocks the delete: the normal typed delete, as its own confirmation.
  // After a refused typed delete it asks first (Continue to delete), so the refusal is read before another confirm.
  useEffect(() => {
    if (c && step?.kind === 'free' && !refused) onDelete(c);
  }, [c, step?.kind, onDelete, refused]);
  const rows = step?.kind === 'pick' ? step.rows : [];
  const choice = rows.find((r) => r.id === picked) ?? rows[0];
  const name = c?.name ?? '';
  // "No longer your default" only when this read says so (a dismissed hold reads again, still the default).
  const after = shown.state === 'ok' && shown.after && shown.data.rows.find((r) => r.id === c?.id)?.isDefault === false;
  const go = () => {
    if (!c || !choice || run.held) return;
    void run.run({ id: choice.id, name: choice.name }).then((r) => {
      if (r.outcome === 'done') {
        showToast({ tone: 'ok', title: t('mkdef.done', { name: choice.name }) });
        // Step 5: read again; step 6 or 7 follows from that read.
        void reread(true);
      } else if (r.outcome === 'failed') void reread(false);
    });
  };
  // A held switch that settles (proved by Check again or by any read back, or dismissed) reads again: steps 5 to 7
  // follow from that read, never from the answer read before the switch was sent.
  const wasHeld = useRef(false);
  const isHeld = !!run.held;
  useEffect(() => {
    if (wasHeld.current && !isHeld) void reread(true);
    wasHeld.current = isHeld;
  }, [isHeld, reread]);
  const check = () => run.check();
  const why = (s: GuidedStep | null): string | null => {
    if (!s || s.kind !== 'stop') return null;
    if ('delete' in s.why) return `${t(after ? 'gdel.after' : 'gdel.noDelete', { name })} ${t(`delblock.${s.why.delete}`)}`;
    return `${t('gdel.noSwitch')} ${(s.why.switch === 'NO_BASE_FREE_SERVER' ? t('mkdef.noBase') : t(`mkdef.why.${s.why.switch}`))}`;
  };
  const said =
    run.held ? null
      : shown.state === 'loading' ? t('gdel.loading')
      : shown.state === 'error' ? null
      : step?.kind === 'stop' ? why(step)
      : step?.kind === 'none' ? t('gdel.none')
      : step?.kind === 'gone' ? t('gdel.gone', { name })
      : step?.kind === 'free' ? t('gdel.free', { name })
      : t('gdel.lede');
  // The refusal's words lead only until the read after a switch answers, and never before a delete-block stop (which
  // says the same in the read's own words): they would contradict or repeat what the read shows.
  const switched = shown.state === 'ok' && shown.after;
  const blocked = step?.kind === 'stop' && 'delete' in step.why ? step.why.delete : null;
  const blockStop = blocked !== null;
  const body = refused && !run.held && said !== null && !switched && !blockStop ? `${refused} ${said}` : said;
  const canGo = step?.kind === 'pick' && !!choice && !run.held && !run.busy;
  return (
    <Dialog sign="computer" overlayId="computers-default-delete"
      isOpen={c !== null && place}
      onOpenChange={(o) => !o && onClose()}
      title={t('gdel.title', { name })}
      {...colourInTitle(c)}
      size="lg"
      body={body}
      busy={run.busy}
      // A done switch is step 4 of 7, not the end: the kit closes a dialog on a done outcome, so it is not passed.
      outcome={run.held || switchRefused?.kind === 'done' ? undefined : switchRefused}
      {...(step?.kind === 'pick' || run.held
        ? { primaryLabel: t('gdel.go'), onPrimary: go, primaryDisabled: !canGo }
        : (step?.kind === 'none' || blocked === 'LAST_COMPUTER_ON_FREE_SERVER') && onGet ? { primaryLabel: t('gdel.get'), onPrimary: () => { onClose(); onGet(blocked ? c?.server_id ?? undefined : undefined); } }
        : blocked === 'SUBSERVER_DORMANT' && c?.server_id ? { primaryLabel: t('wall.server'), onPrimary: () => { onClose(); open(links.server(c.server_id!)); } }
        : step?.kind === 'free' && c ? { primaryLabel: t('gdel.continue'), onPrimary: () => onDelete(c) }
        : {})}
      cancelLabel={step?.kind === 'pick' || step?.kind === 'free' || run.held ? undefined : t('gdel.close')}
    >
      {run.held ? (
        <Held kind="makeDefault" name={String(run.held.name ?? '')} elsewhere={run.elsewhere} onCheck={check} onDismiss={run.dismiss} />
      ) : shown.state === 'error' ? (
        <Band tone="warn" error={shown.error} actions={<Button size="sm" onPress={() => void reread(after)}>{t('gdel.retry')}</Button>}>
          {t('gdel.unread')}
        </Band>
      ) : step?.kind === 'pick' ? (
        <RadioGroup
          label={t('gdel.pick')}
          options={rows.map((r) => ({ value: r.id, label: r.name }))}
          value={choice?.id}
          onChange={setPicked}
          isDisabled={run.busy}
        />
      ) : null}
    </Dialog>
  );
}

/** What Delete does on this computer (defaultSwitch.logic.ts deleteGate), for the page's action handler. */
export function useDeleteGate(projects: readonly Project[] | undefined): (c: Computer) => DeleteGate {
  const place = useSwitchPlace();
  const uid = useCore().account;
  return useCallback((c: Computer) => deleteGate(c, ownershipOf(c, projects, uid), place), [projects, uid, place]);
}
