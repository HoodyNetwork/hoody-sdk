// Shared folders: the storage shares of the computer the Storage tab shows. Files' StoragePanel
// mounts it under the Storage tab while the sharesUi flag is on (flag.ts); links.ts hands it to the computer page for
// its own Storage tab. storage/ itself never imports it (storage/imports.test.ts). Two lists: the folders this computer
// shares and the folders shared with it; in Files a switch shows every computer's shares as one list instead
// (section.ts allRows). Shares live in the Hoody API, not on the computer, so they read while it is stopped too.
// Each row shows its folder path as the title, its peer and access in the meta line, a dot + word status in body font
// with its reason as a quieter line, and where it appears on hover/copy, never the API's own instruction text. With
// `canWrite` (an account session) the section also shares a folder and changes or stops a share (ShareDialog.tsx,
// manage.ts); a held change on a visible share sits on that row with Check again and Stop tracking.
import { readBeforeSend, refusal, useCore } from '@core';
import { AnatomySection, Band, ConfirmDialog, formatDate, HeldBand, hubLocale, ItemList, Outcome, RowNote, SegmentedControl, SubSection, openOutside, useIsPhone, useNow, useStopQuestion, useStrings, useWindow, type ActionSpec, type ItemProps, type MenuEntry, type RowAction, type RowActionEntry, type SectionState } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { stateOf, useFilesComputers, type FilesComputer } from '../data';
import { useBrowse } from '../reach/reach';
import { useFolderWays } from '../reach/ways';
import reachStrings from '../reach/strings.en.json';
import storageStrings from '../storage/strings.en.json';
import { useShares } from './data';
import { ShareDialog } from './ShareDialog';
import { NoShares, ShareTiles, type ShareTile } from './ShareTiles';
import { useHeldQuestion, useQuestionAddress } from '../questionAddress';
import { refusalOf } from './changes';
import { lastOn, useShareWrites, type ShareWrites } from './manage';
import { allRows, linkHandle, listKind, receiverOf, runningOf, shareLine, SHARE_PILL, showsFiles, type ShareComputer, type ShareScope } from './section';
import { mayBeHeld, restartsOf, type Restarts } from './restarts';
import { reasonOf, shareState, type ShareState } from './state';
import strings from './strings.en.json';
import { mountPathOk, type ShareList, type ShareRow } from './wire';

type T = ReturnType<typeof useStrings<typeof strings>>;
type TS = ReturnType<typeof useStrings<typeof storageStrings>>;
interface Shown { row: ShareRow; state: ShareState; from: FilesComputer | undefined; to: FilesComputer | undefined; fromHandle: string | null; toHandle: string | null }
type Side = 'given' | 'received' | 'all';
type RowHoldKind = 'enabled' | 'mode' | 'retry' | 'stop';
interface RowHeld {
  kind: RowHoldKind;
  shareId: string;
  hold: unknown;
  text: string;
  readOnly: boolean;
  onCheck: () => Promise<void>;
  onDismiss: () => unknown;
}

/** Clamp hover tips to InfoTip's 200-character budget. */
const clipTip = (s: string): string => (s.length > 200 ? `${s.slice(0, 199)}…` : s);

/** `scopes`: offer the switch to every computer's shares (Files only; the computer page shows its own computer).
 *  `canWrite`: the session may change shares (an account session); `sharePath`: open Share a folder for that folder. `quiet`: a
 *  list that is empty is left out, and with no share at all the section is a picture and its button. That is the Files page, with every computer's shares.
 *  `quiet.here`: on another page (a computer's Storage & snapshots): this computer's shares only, under their title, and the one
 *  sentence `none` when there are none. `quiet.draw`: that page draws the shares itself; every question and send stays here. */
export function SharesSection({ computer, scopes = false, canWrite = false, sharePath, onShareClosed, quiet }: { computer: { id: string; name?: string }; scopes?: boolean; canWrite?: boolean; sharePath?: string; onShareClosed?: () => void; quiet?: { none: string; here?: boolean; draw?: (tiles: readonly ShareTile[]) => ReactNode } }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const [scope, setScope] = useState<ShareScope>('this');
  // The Files page draws every computer's shares in one list, this computer's first.
  const shown = quiet ? (quiet.here ? 'this' : 'all') : scopes ? scope : 'this';
  const [fast, setFast] = useState(false);
  const given = useShares('given', shown, computer.id, fast);
  const received = useShares('received', shown, computer.id, fast);
  const computers = useFilesComputers();
  const byId = useMemo(() => new Map((computers.rows ?? []).map((c) => [c.id, c] as const)), [computers.rows]);
  // Unix seconds for shareState: ticks each minute, so an end that passes while shown says so.
  const now = Math.floor(useNow(true, 60_000) / 1000);
  const regiven = useCallback(() => { void given.refetch(); }, [given]);
  const [rereads, setRereads] = useState(0);
  const rereceived = useCallback(() => { void received.refetch(); setRereads((n) => n + 1); }, [received]);
  const reboth = useCallback(() => { regiven(); rereceived(); }, [regiven, rereceived]);
  /** false once this section is left: Share a folder, still reading then, shares nothing. */
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => { isHere.current = false; };
  }, []);
  // Share a folder's read just before its send: what the list shown gives (this computer's, or every computer's), now.
  // Without a connection it fails at once: a read that waited would share the folder by itself when the connection is back.
  const readGiven = useCallback(async () => {
    let error: unknown;
    const r = await readBeforeSend(async () => {
      const answer = await given.refetch();
      error = answer.error ?? undefined;
      return answer;
    }, () => isHere.current);
    return r ? { list: r.data } : { error };
  }, [given]);
  const onScreen = useMemo(() => [...(given.data?.rows ?? []), ...(received.data?.rows ?? [])], [given.data, received.data]);
  const writes = useShareWrites({ rows: onScreen, computers: computers.rows ?? [], onChanged: reboth });
  const w = writes;
  const [sharing, setSharing] = useWindow('files-share');
  const [checkingKind, setCheckingKind] = useState<RowHoldKind | null>(null);
  const enabledWhy = refusalOf(w.enabled.outcome), modeWhy = refusalOf(w.mode.outcome), retryWhy = refusalOf(w.retry.outcome), stopWhy = refusalOf(w.stop.outcome);
  // The open question's words: about the share it was opened for, by its folder and its two computers.
  const asked = w.ask ? { path: w.ask.row.sourcePath, from: w.ask.from, to: w.ask.to } : { path: '', from: '', to: '' };
  const askKind = w.ask?.kind ?? 'off';
  const askTitle = askKind === 'stop' ? t('stop.title', asked) : askKind === 'rw' ? t('rw.title', asked) : askKind === 'ro' ? t('ro.title', asked) : t('off.title', asked);
  // The list is every computer of the account only when it is whole and of every realm (a project can reach past one).
  const everyListed = useCore().realm === 'all' && computers.complete === true;
  const restarts: Restarts = w.ask ? restartsOf(w.ask.row, { reason: reasonOf(w.ask.row.statusMessage), shown: computer.id, computers: computers.rows ?? [], whole: everyListed }) : { who: 'none' };
  // One receiver that restarts is "it" in the sentence after; every other question names who loses the folder.
  const then = restarts.who !== 'none' && w.ask?.row.targetType === 'computer';
  const both = w.ask?.row.mode === 'readwrite';
  const askEffect = askKind === 'stop' ? (then ? (both ? t('stop.thenRw', asked) : t('stop.then', asked)) : (both ? t('stop.bodyRw', asked) : t('stop.body', asked)))
    : askKind === 'ro' ? (then ? t('ro.then', asked) : t('ro.body', asked))
    : (then ? t('off.then', asked) : t('off.body', asked));
  const askBody = askKind === 'rw' ? t('rw.body', asked) : [...restartWords(t, restarts), askEffect].join(' ');
  const askGo = askKind === 'stop' ? t('stop.go') : askKind === 'rw' ? t('rw.go') : askKind === 'ro' ? t('ro.go') : t('off.go');
  const source = byId.get(computer.id);
  const name = source?.name || computer.name || t('computer.this');
  const startName = source?.name || computer.name || t('computer.thisStart');
  const view = useCallback((l: ShareList | undefined): Shown[] => (l?.rows ?? []).map((row) => {
    const from = byId.get(row.sourceComputerId);
    const to = row.targetComputerId ? byId.get(row.targetComputerId) : undefined;
    const listed = computers.rows ?? [];
    const whole = computers.complete === true;
    return {
      row, from, to,
      fromHandle: linkHandle(from, listed, whole),
      toHandle: linkHandle(to, listed, whole),
      state: shareState(row, { now, sourceRunning: runningOf(from), targetRunning: runningOf(to), ...(canWrite ? writes.contextOf(row) : {}) }),
    };
  }), [byId, computers.rows, computers.complete, now, canWrite, writes]);
  const givenRows = useMemo(() => view(given.data), [view, given.data]);
  const receivedRows = useMemo(() => view(received.data), [view, received.data]);
  const allShown = useMemo(() => {
    const rows = given.data && received.data ? view({ rows: allRows(given.data, received.data), dropped: 0 }) : [];
    if (!quiet) return rows;
    const ofHere = (s: Shown) => sideOf(s, source) !== 'all';
    return [...rows.filter(ofHere), ...rows.filter((s) => !ofHere(s))];
  }, [view, given.data, received.data, quiet, source]);
  // On the Files page the shares this computer has no part in stand under a heading of their own.
  const [hereRows, otherRows] = useMemo(() => {
    const apart = quiet && !quiet.here && source ? allShown.filter((s) => sideOf(s, source) === 'all') : [];
    return [apart.length ? allShown.filter((s) => !apart.includes(s)) : allShown, apart];
  }, [allShown, quiet, source]);
  // Only these actions open a question. In particular, a link can never
  // trigger the immediate Turn on or Try again actions.
  const questions = { off: 'turnOff', rw: 'readWrite', ro: 'readOnly', stop: 'stop' } as const;
  useQuestionAddress('files-access-', w.ask ? w.ask.kind + ':' + w.ask.row.id : null, (key) => {
    if (!canWrite || sharePath !== undefined || w.wait || (shown !== 'this' && !quiet)) return false;
    const kind = key.slice(0, key.indexOf(':'));
    if (kind !== 'off' && kind !== 'rw' && kind !== 'ro' && kind !== 'stop') return false;
    const id = key.slice(kind.length + 1);
    const s = givenRows.find((item) => item.row.id === id) ?? (kind === 'stop' ? receivedRows.find((item) => item.row.id === id) : undefined);
    if (!s || !s.from) return false;
    const actions = w.actionsOf(s.row, s.state, { from: nameOf(t, s.from), to: toName(t, s) }, true);
    const question = actions.find((a) => a !== '-' && a.id === questions[kind]);
    if (!question || question === '-' || question.isDisabled) return false;
    question.onAction();
    return true;
  }, w.closeAsk);
  const anyFast = [...givenRows, ...receivedRows].some((r) => r.state.poll === 'fast');
  useEffect(() => setFast(anyFast), [anyFast]);
  const dropped = (given.data?.dropped ?? 0) + (received.data?.dropped ?? 0);

  // Held changes on an existing share sit on that row when the share is visible; otherwise fall back to section notices.
  const visibleIds = useMemo(
    () => new Set((shown === 'all' ? allShown : [...givenRows, ...receivedRows]).map((r) => r.row.id)),
    [shown, allShown, givenRows, receivedRows],
  );
  const rowHelds = useMemo<RowHeld[]>(() => {
    if (!canWrite) return [];
    const out: RowHeld[] = [];
    const add = (kind: RowHoldKind, r: typeof w.enabled | typeof w.mode | typeof w.retry | typeof w.stop, text: string) => {
      if (!r.held) return;
      const shareId = typeof r.held.share === 'string' ? r.held.share : '';
      out.push({
        kind,
        shareId,
        hold: r.hold,
        text,
        readOnly: r.elsewhere !== null,
        onCheck: async () => { if (await r.check()) reboth(); },
        onDismiss: r.dismiss,
      });
    };
    if (w.enabled.held) add('enabled', w.enabled, w.enabled.held.enabled === true ? t('held.setEnabled.on', { path: w.heldPath(w.enabled.held) }) : t('held.setEnabled.off', { path: w.heldPath(w.enabled.held) }));
    if (w.mode.held) add('mode', w.mode, t('held.setMode', { path: w.heldPath(w.mode.held) }));
    if (w.retry.held) add('retry', w.retry, t('held.retry', { path: w.heldPath(w.retry.held) }));
    if (w.stop.held) add('stop', w.stop, t('held.stop', { path: w.heldPath(w.stop.held) }));
    return out;
  }, [canWrite, w, reboth, t]);
  const heldByRow = useMemo(() => {
    const m = new Map<string, RowHeld>();
    for (const h of rowHelds) if (h.shareId && visibleIds.has(h.shareId) && !m.has(h.shareId)) m.set(h.shareId, h);
    return m;
  }, [rowHelds, visibleIds]);
  const rowHeldVisible = (kind: RowHoldKind) => rowHelds.some((h) => h.kind === kind && h.shareId !== '' && visibleIds.has(h.shareId));
  const rowHeldAttempt = [...heldByRow.values()].map((h) => `${h.kind}:${String(h.hold)}`).join('|');
  const rowHeldCanStop = [...heldByRow.values()].some((h) => !h.readOnly);
  const rowStop = useStopQuestion(rowHeldAttempt || undefined, rowHeldCanStop);
  useHeldQuestion('share', rowStop.open, rowStop.close);
  const runRowCheck = useCallback((h: RowHeld) => {
    setCheckingKind(h.kind);
    void h.onCheck().finally(() => setCheckingKind((cur) => (cur === h.kind ? null : cur)));
  }, []);

  // Each list's state: an unreadable list fails with Retry, never "empty"; a whole empty list shows its empty state.
  const gk = listKind([given]);
  const rk = listKind([received]);
  const ak = listKind([given, received]);
  const listState = (k: ReturnType<typeof listKind>, count: number, error: unknown, busy: boolean, onRetry: () => void, emptyTitle: string, emptyBody: string): SectionState =>
    k === 'failed' ? { kind: 'failed', error, onRetry, busy }
      : k === 'loading' ? { kind: 'loading', variant: 'rows', rows: 2 }
      : k === 'stale' ? { kind: 'stale', shown: count, error, onRetry, busy }
      : count === 0 ? { kind: 'notHere', icon: 'share', title: emptyTitle, body: emptyBody }
      : { kind: 'ready' };
  const givenState = listState(gk, givenRows.length, given.error, given.isFetching, regiven, t('given.empty'), t('given.emptyBody', { name: startName }));
  const givenTitle = t('given.title', { name: startName });
  const receivedTitle = t('received.title', { name });
  const receivedState = listState(rk, receivedRows.length, received.error, received.isFetching, rereceived, t('received.empty'), t('received.emptyBody'));
  const allState = listState(ak, allShown.length, given.isError ? given.error : received.error, given.isFetching || received.isFetching, reboth, t('all.empty'), t('all.emptyBody'));

  const scopeItems = useMemo(
    () => [{ id: 'this' as const, label: t('scope.this', { name: startName }) }, { id: 'all' as const, label: t('scope.all') }],
    [t, startName],
  );
  // With `quiet`: which lists have nothing to show, and whether neither has.
  const none = !!quiet && ak === 'ready' && allShown.length === 0;
  // Secondary so Storage keeps one yuzu primary ("Add storage"); off with its reason while another share change holds
  // the list (a held create keeps it on: its dialog is the way to check that share). With no share here, the other
  // computers' are a button beside it, in place of the switch.
  // On the Files page the button stands in the page's head (places/PlacesPage.tsx).
  const actions = useMemo(() => (canWrite && source && !quiet
    ? { secondary: [{ id: 'share', label: t('act.share'), icon: 'plus' as const, opens: 'dialog' as const, onPress: () => setSharing(true), ...(writes.wait && !writes.create.held ? { disabledReason: writes.wait } : {}) }] as const }
    : undefined), [canWrite, source, quiet, writes.wait, writes.create.held, setSharing, t]);

  const hasNotices = dropped > 0 || (canWrite && (
    w.create.held !== null
    || (w.enabled.held !== null ? !rowHeldVisible('enabled') : w.enabled.outcome !== undefined)
    || (w.mode.held !== null ? !rowHeldVisible('mode') : w.mode.outcome !== undefined)
    || (w.retry.held !== null ? !rowHeldVisible('retry') : w.retry.outcome !== undefined)
    || (w.stop.held !== null ? !rowHeldVisible('stop') : w.stop.outcome !== undefined)
  ));

  return (
    <AnatomySection
      id="storage-shares"
      title={t('title')}
      // The Files page is called by it already.
      {...(quiet && !quiet.here ? { headless: true } : {})}
      description={quiet ? undefined : shown === 'all' ? t('ledeAll') : t('lede', { name })}
      {...(actions ? { actions } : {})}
      notices={hasNotices ? (
        <>
          {dropped > 0 ? <Band tone="warn" size="table" /* noDetails: the answers came; some rows in them could not be read */>{t('dropped', { count: dropped })}</Band> : null}
          {canWrite && w.create.held ? <HeldBand overlayId="files-shares-held-dismiss-create" text={t('held.create', { path: w.heldPath(w.create.held), to: w.heldTo(w.create.held) })} readOnly={w.create.elsewhere !== null} onCheck={async () => { if (await w.create.check()) reboth(); }} attempt={w.create.hold} onDismiss={w.create.dismiss} /> : null}
          {!canWrite ? null : w.enabled.held
            ? (!rowHeldVisible('enabled') ? <HeldBand overlayId="files-shares-held-dismiss-enabled" text={w.enabled.held.enabled === true ? t('held.setEnabled.on', { path: w.heldPath(w.enabled.held) }) : t('held.setEnabled.off', { path: w.heldPath(w.enabled.held) })} readOnly={w.enabled.elsewhere !== null} onCheck={async () => { if (await w.enabled.check()) reboth(); }} attempt={w.enabled.hold} onDismiss={w.enabled.dismiss} /> : null)
            : <Outcome outcome={w.enabled.outcome} doneText={lastOn(w.enabled.outcome) ? t('done.setEnabled.on') : t('done.setEnabled.off')} wrap {...(enabledWhy ? { detail: t(`err.${enabledWhy}`) } : {})} error={refusal(w.enabled.outcome)} />}
          {!canWrite ? null : w.mode.held
            ? (!rowHeldVisible('mode') ? <HeldBand overlayId="files-shares-held-dismiss-mode" text={t('held.setMode', { path: w.heldPath(w.mode.held) })} readOnly={w.mode.elsewhere !== null} onCheck={async () => { if (await w.mode.check()) reboth(); }} attempt={w.mode.hold} onDismiss={w.mode.dismiss} /> : null)
            : <Outcome outcome={w.mode.outcome} doneText={t('done.setMode')} wrap {...(modeWhy ? { detail: t(`err.${modeWhy}`) } : {})} error={refusal(w.mode.outcome)} />}
          {!canWrite ? null : w.retry.held
            ? (!rowHeldVisible('retry') ? <HeldBand overlayId="files-shares-held-dismiss-retry" text={t('held.retry', { path: w.heldPath(w.retry.held) })} readOnly={w.retry.elsewhere !== null} onCheck={async () => { if (await w.retry.check()) reboth(); }} attempt={w.retry.hold} onDismiss={w.retry.dismiss} /> : null)
            : <Outcome outcome={w.retry.outcome} doneText={t('done.retry')} wrap {...(retryWhy ? { detail: t(`err.${retryWhy}`) } : {})} error={refusal(w.retry.outcome)} />}
          {!canWrite ? null : w.stop.held
            ? (!rowHeldVisible('stop') ? <HeldBand overlayId="files-shares-held-dismiss-stop" text={t('held.stop', { path: w.heldPath(w.stop.held) })} readOnly={w.stop.elsewhere !== null} onCheck={async () => { if (await w.stop.check()) reboth(); }} attempt={w.stop.hold} onDismiss={w.stop.dismiss} /> : null)
            : <Outcome outcome={w.stop.outcome} doneText={t('done.stop')} wrap {...(stopWhy ? { detail: t(`err.${stopWhy}`) } : {})} error={refusal(w.stop.outcome)} />}
        </>
      ) : undefined}
    >
      {scopes && !quiet ? (
        <SegmentedControl<ShareScope>
          label={t('scope.label')}
          fit="content"
          value={scope}
          onChange={setScope}
          items={scopeItems}
        />
      ) : null}
      {quiet ? (none ? quiet.here ? <RowNote>{quiet.none}</RowNote> : <NoShares onShare={canWrite && source ? () => setSharing(true) : undefined} /> : (
          <AnatomySection id="storage-shares-all" title={t('all.title')} headless state={allState}>
            {hereRows.length === 0 && otherRows.length > 0 ? <RowNote>{t('here.none', { name: source?.name ?? '' })}</RowNote>
              : <ShareListRows tiles draw={quiet.draw} here={source} rereads={rereads} side="all" label={t('all.title')} writes={canWrite ? writes : null} rows={hereRows} heldByRow={heldByRow} checkingKind={checkingKind} onCheck={runRowCheck} onStop={(go) => rowStop.ask(go)} ts={ts} />}
            {otherRows.length > 0 && <ShareListRows tiles title={t('others.title')} draw={quiet.draw} here={source} rereads={rereads} side="all" label={t('others.title')} writes={canWrite ? writes : null} rows={otherRows} heldByRow={heldByRow} checkingKind={checkingKind} onCheck={runRowCheck} onStop={(go) => rowStop.ask(go)} ts={ts} />}
          </AnatomySection>
      )) : shown === 'all' ? (
        <SubSection id="storage-shares-all" title={t('all.title')} state={allState}>
          <ShareListRows side="all" label={t('all.title')} writes={canWrite ? writes : null} rows={allShown} heldByRow={heldByRow} checkingKind={checkingKind} onCheck={runRowCheck} onStop={(go) => rowStop.ask(go)} ts={ts} />
        </SubSection>
      ) : (
        <>
          <SubSection id="storage-shares-given" title={givenTitle} state={givenState}>
            <ShareListRows side="given" label={givenTitle} writes={canWrite ? writes : null} rows={givenRows} heldByRow={heldByRow} checkingKind={checkingKind} onCheck={runRowCheck} onStop={(go) => rowStop.ask(go)} ts={ts} />
          </SubSection>
          <SubSection id="storage-shares-received" title={receivedTitle} state={receivedState}>
            <ShareListRows side="received" here={source} rereads={rereads} label={receivedTitle} writes={canWrite ? writes : null} rows={receivedRows} heldByRow={heldByRow} checkingKind={checkingKind} onCheck={runRowCheck} onStop={(go) => rowStop.ask(go)} ts={ts} />
          </SubSection>
        </>
      )}
      {canWrite && source ? (
        <ShareDialog
          isOpen={sharing || sharePath !== undefined}
          onClose={() => { if (sharing) setSharing(false); onShareClosed?.(); }}
          source={source}
          path={sharePath ?? ''}
          computers={computers.rows ?? []}
          given={given.data?.rows ?? []}
          readGiven={readGiven}
          create={writes.create}
          wait={writes.wait}
          own={writes.create.elsewhere === null}
          onShared={reboth}
        />
      ) : null}
      {canWrite ? (
        <ConfirmDialog sign="share"
          overlayId="files-shares-ask"
          isOpen={w.ask !== null}
          onOpenChange={(o) => { if (!o) w.closeAsk(); }}
          title={askTitle}
          body={askBody}
          confirmIcon={w.ask?.kind === 'stop' ? 'stop' : 'check'}
          confirmLabel={askGo}
          tone={w.ask?.kind === 'stop' || w.ask?.kind === 'rw' ? 'danger' : 'default'}
          busy={w.busy}
          onConfirm={w.confirm}
        />
      ) : null}
      {canWrite ? (
        <ConfirmDialog sign="share"
          overlayId="files-shares-held-dismiss-row"
          isOpen={rowStop.open}
          onOpenChange={(o) => { if (!o) rowStop.close(); }}
          title={ts('held.dismissTitle')}
          body={ts('held.dismissBody')}
          confirmLabel={ts('held.dismissGo')}
          onConfirm={rowStop.confirm}
        />
      ) : null}
    </AnatomySection>
  );
}

const nameOf = (t: T, c: ShareComputer | undefined): string => c?.name ?? t('computer.unknown');
const toName = (t: T, s: Shown): string => (s.row.targetType === 'project' ? t('with.project') : nameOf(t, s.to));

/** On which end of a share the computer shown stands: 'all' for neither. */
const sideOf = (s: Shown, here: FilesComputer | undefined): Side =>
  !here ? 'all' : receiverOf(s.row, s.to, here)?.id === here.id && s.row.sourceComputerId !== here.id ? 'received' : s.row.sourceComputerId === here.id ? 'given' : 'all';

/** Who restarts, said before what the change does (restarts.ts); nothing when nobody does. */
function restartWords(t: T, r: Restarts): string[] {
  switch (r.who) {
    case 'none': return [];
    case 'one': return [t('restart.one', { to: r.name })];
    case 'here': return [t('restart.here', { to: r.name || t('computer.thisStart') })];
    case 'unlisted': return [t('restart.unlisted')];
    default: {
      const who = r.who === 'named' ? t('restart.named', { names: new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).format(r.names) })
        : r.who === 'counted' ? t('restart.counted', { n: r.count })
        : t('restart.project');
      // Named, the computer shown is already among the names.
      return r.here === null || r.who === 'named' ? [who] : [who, t('restart.among', { to: r.here || t('computer.thisStart') })];
    }
  }
}

/** On a share that ends by itself, and is not over or off: its receiver restarts then. Conditional on purpose: the Hub
 *  cannot know today whether that computer runs on that day. */
function endWords(t: T, s: Shown, side: Side): string[] {
  if (s.row.expiresAt === null || s.state.kind === 'expired' || !mayBeHeld(s.row, s.state.reason)) return [];
  if (s.row.targetType === 'project') return [t('ends.project')];
  if (side === 'received') return [t('ends.here', { to: s.to?.name || t('computer.this') })];
  return [s.to ? t('ends.one', { to: s.to.name }) : t('ends.unlisted')];
}

/** A share that is on, and was last set longer ago than it takes to appear: its line would speak of a minute long past. One
 *  whose answer doesn't say when keeps the line. */
const SETTLES_MS = 5 * 60_000;
const settledIn = (s: Shown, now = Date.now()): boolean => shareLine(s.state, s.row) === 'on' && typeof s.row.setAt === 'number' && now - s.row.setAt > SETTLES_MS;

/** The menu entry that ends a state in which the share doesn't work: a phone's row shows it as its button. An old share is ended first:
 *  neither the Hub nor the API shares a folder again with a computer it is still shared with. */
const wayOut = (s: Shown, change: readonly RowActionEntry[]): RowAction | undefined => {
  const id = s.state.kind === 'pausedRw' ? null : s.state.action === 'shareAgain' ? 'stop' : s.state.action;
  return id === 'turnOn' || id === 'tryAgain' || id === 'readOnly' || id === 'stop' ? change.find((a): a is RowAction => a !== '-' && a.id === id && !a.isDisabled) : undefined;
};

/** A received folder opens here only while the computer runs and its files are available. */
function ShareListRows({ tiles = false, title, draw,side: listed, here, rereads = 0, label, rows, writes, heldByRow, checkingKind, onCheck, onStop, ts }: {
  /** Drawn as folders between computers (the Files page); each row then has the side of its own share. */
  tiles?: boolean;
  /** With `tiles`: the card's title in place of the count. */
  title?: string | undefined;
  /** With `tiles`: the page draws them itself. */
  draw?: ((tiles: readonly ShareTile[]) => ReactNode) | undefined;
  side: Side;
  here?: FilesComputer | undefined;
  /** Counts the refreshes a person asked for: with each, the folders that couldn't be checked are checked again. */
  rereads?: number;
  label: string;
  rows: readonly Shown[];
  writes: ShareWrites | null;
  heldByRow: ReadonlyMap<string, RowHeld>;
  checkingKind: RowHoldKind | null;
  onCheck: (h: RowHeld) => void;
  onStop: (go: () => unknown) => void;
  ts: TS;
}) {
  const t = useStrings(strings);
  const tr = useStrings(reachStrings);
  const browse = useBrowse();
  const phone = useIsPhone();
  // A received folder that works, on the computer shown while that runs: only there is it looked for.
  const sideFor = (s: Shown): Side => (tiles ? sideOf(s, here) : listed);
  const pathHere = (s: Shown): string | null =>
    sideFor(s) === 'received' && here && showsFiles(s.state) && receiverOf(s.row, s.to, here)?.id === here.id && stateOf(here) === 'running' ? s.row.mountPath : null;
  const ways = useFolderWays(here, useMemo(() => rows.flatMap((s) => { const p = pathHere(s); return p === null ? [] : [p]; }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathHere reads these
    [rows, listed, tiles, here]));
  const rereadDone = useRef(rereads);
  useEffect(() => {
    if (rereadDone.current === rereads) return;
    rereadDone.current = rereads;
    ways.again();
  });
  const drawn: ShareTile[] = [];
  const items: ItemProps[] = rows.map((s) => {
    const { from, to } = s;
    const side = sideFor(s);
    // The folder it is of, on its own computer, named by its id: no other computer of that name opens.
    const original = from && s.fromHandle ? () => browse(from, s.row.sourcePath) : null;
    // Where the folder appears, only when the answer says it and the servers mount that path (an older share's never).
    const mountPath = s.row.mountPath !== null && mountPathOk(s.row.mountPath) ? s.row.mountPath : null;
    const at = mountPath !== null && to && s.toHandle ? () => browse(to, mountPath) : null;
    const name = toName(t, s);
    const fromName = nameOf(t, s.from);
    const arrived = pathHere(s);
    const way = arrived === null ? undefined : ways.to(arrived);
    // The computer a received folder is on, by name: for a share with a whole project, the one shown.
    const host = side === 'received' ? receiverOf(s.row, s.to, here) : undefined;
    // A share that works, and still no way to its files: the share's own line can't say why.
    const noWay = side !== 'received' || !showsFiles(s.state) ? null
      : !host ? tr('why.receiver') : stateOf(host) !== 'running' ? tr('why.notRunning', { name: host.name }) : way?.why ?? null;
    const change = writes?.actionsOf(s.row, s.state, { from: fromName, to: name }, s.from !== undefined) ?? [];
    const menu: MenuEntry[] = [];
    if (side === 'received') {
      if (way?.browse && way.url) menu.push({ id: 'outside', label: tr('outside'), icon: 'external', onAction: () => { openOutside(way.url); } });
      if (original) menu.push({ id: 'original', label: t('act.openOriginal', { name: fromName }), onAction: original });
    } else if (at) menu.push({ id: 'openOn', label: t('act.openOn', { name }), onAction: at });
    const whereHost = side === 'received' ? host?.name ?? nameOf(t, s.to) : name;
    if (s.row.mountPath !== null && (side !== 'received' || s.row.mountPath)) menu.push({ id: 'copyAt', label: t('act.copyAt', { name: whereHost }), copy: s.row.mountPath, onAction: () => undefined });
    // Only Stop sharing applies at the receiving end. Disabled changes keep their reasons in the menu. The one list of the
    // Files page is no end of its own: there every change stands on the share.
    for (const action of change) if (action !== '-' && (tiles || side !== 'received' || action.id === 'stop')) menu.push(action);
    const who = side === 'given'
      ? t('meta.with', { to: name })
      : side === 'received'
        ? t('meta.from', { from: fromName })
        : t('meta.pair', { from: fromName, to: name });
    const headParts = [
      who,
      t(`access.${s.row.mode}`),
      ...(s.row.expiresAt !== null ? [t('meta.ends', { date: formatDate(s.row.expiresAt * 1000) })] : []),
    ];
    const rowHeld = heldByRow.get(s.row.id);
    const words = { from: fromName, to: name };
    const k = s.state.kind;
    const reason = rowHeld
      ? (rowHeld.readOnly ? `${rowHeld.text} ${ts('held.elsewhere')}` : rowHeld.text)
      : [...(settledIn(s) ? [] : [t(`line.${shareLine(s.state, s.row)}`, words)]), ...(s.state.mayHaveLost ? [t('line.lost', words)] : []), ...(noWay ? [noWay] : []), ...endWords(t, s, side)].join(' ');
    const tip = s.row.mountPath !== null ? clipTip(t('at.tip', { path: s.row.mountPath, name: whereHost })) : undefined;
    // A press on the row opens the folder; the row has a button only for a way out.
    const byTitle = !!way?.browse;
    const openIt = side === 'received' ? (way?.browse ?? null) : original;
    let first: ActionSpec | undefined;
    let second: ActionSpec | undefined;
    if (rowHeld) {
      first = { id: 'check', label: ts('held.check'), busy: checkingKind === rowHeld.kind, onPress: () => onCheck(rowHeld) };
      if (!rowHeld.readOnly) {
        const dismiss = () => onStop(rowHeld.onDismiss);
        if (phone) menu.push({ id: 'dismiss', label: ts('held.dismiss'), onAction: dismiss });
        else second = { id: 'dismiss', label: ts('held.dismiss'), dismiss: true, onPress: dismiss };
      }
    } else if (phone || (k === 'legacy' && side !== 'received' && wayOut(s, change) !== undefined)) {
      // One button beside the menu: what makes the share work again, else the computer it is on. An old share has it on every
      // screen: its words ask for exactly that press.
      const fix = side === 'received' ? undefined : wayOut(s, change);
      if (fix) first = { id: fix.id, label: fix.id === 'readOnly' ? t('ro.go') : fix.id === 'stop' ? t('stop.go') : fix.label, onPress: fix.onAction };
      else if (way?.again) first = { id: 'again', label: ts('held.check'), onPress: way.again };
      else if (original && !byTitle && (side === 'received' || runningOf(from) === false)) first = { id: 'original', label: t('act.openOn', { name: fromName }), onPress: original };
    } else if (way?.again) {
      first = { id: 'again', label: ts('held.check'), onPress: way.again };
    }
    const inline: [ActionSpec] | [ActionSpec, ActionSpec] | undefined = first ? (second ? [first, second] : [first]) : second ? [second] : undefined;
    if (tiles) {
      drawn.push({
        id: s.row.id, path: s.row.sourcePath, mode: s.row.mode, from, fromName, to, toName: name, whole: s.row.targetType === 'project',
        onOpen: openIt, tip,
        state: rowHeld ? { tone: 'warn', label: t('pill.unsure') } : k === 'on' ? null : { tone: SHARE_PILL[k].tone, label: t(`pill.${k}`) },
        // A change on its way and a state the Hub can't read don't say that the folder isn't reached.
        still: !showsFiles(s.state) && k !== 'sending' && k !== 'unsure' && k !== 'unclear' && k !== 'unreadable',
        reason: k === 'on' && !rowHeld && !noWay && s.row.expiresAt === null && !s.state.mayHaveLost ? '' : reason,
        ends: s.row.expiresAt !== null ? t('meta.ends', { date: formatDate(s.row.expiresAt * 1000) }) : undefined,
        buttons: inline ?? [],
        menu: menu.filter((e) => e === '-' || e.id !== first?.id),
      });
    }
    return {
      id: s.row.id,
      title: s.row.sourcePath,
      ...(byTitle ? { name: tr('browse.name', { name: s.row.sourcePath }) } : {}),
      mono: true,
      ...(openIt ? { onOpen: openIt } : {}),
      status: { tone: rowHeld ? 'warn' : SHARE_PILL[k].tone, label: t(`pill.${rowHeld ? 'unsure' : k}`), ...(tip ? { tip } : {}) },
      meta: reason ? [headParts.join(' · '), reason] as const : [headParts.join(' · ')] as const,
      actions: { ...(inline ? { inline } : {}), menu: menu.filter((e) => e === '-' || e.id !== first?.id) },
    };
  });

  return tiles ? draw ? <>{draw(drawn)}</> : <ShareTiles label={label} title={title} tiles={drawn} /> : <ItemList label={label} items={items} />;
}
