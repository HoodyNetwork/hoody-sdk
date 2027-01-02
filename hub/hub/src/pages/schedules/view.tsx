// The schedules page: everything that runs by time on the selected computer, in one list with its next
// run and last result. The selection, the filter and the search live in the URL, so Back and deep
// links work. Commands and web requests can be created or edited here; scripts, agent timers and loops
// are changed where they were made.
import {
  ActionMenu, AgentHint, Band, Button, CellLines, ComputerMark, Disclosure, Row, RowNote, Stack, ConfirmDialog, DataTable, Drawing, EmptyState, FirstUseState, Icon, InfoTip, ListDetailPage, RestartLine, ShutOutBand, ShutOutState, useShutOut, Switch, Tag, ComputerRequired, type ComputerRequiredProps, LinkedComputerPage, useLinkedComputer, TextButton, When, artSchedule, askOn, createColumnHelper, followPageLink, openOutside, showToast, startAgentConversation, useAskDock, useDataView, useGo, useMedia, usePageLink, useSearchParam, useWindow, useWindowTitleDetail, type MenuEntry, useStrings, hubLocale, useShellData, type AskStartOutcome, Skeleton, PixelSign, IconButton, useIsPhone } from '@kit';
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { alive, capture, chooseComputer, computerDisplayState, computerSel, hostEnv, useCurrentComputer, useAgentScopeFacts } from '@core';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ActArgs, type ActResult, type SaveArgs, dismissAct, dismissSave, holdAct, holdSave, realmNow, settleAct, settleSave, useAct, showSampleComputer, useComputer, useComputerKey, useOthers, usePlaceHere, useSave, useSchedules, useStartWebRequests } from './data';
import { useScheduleFailAlert } from './failAlert';
import { KIND_FILTERS, NEW_LOOP, type SchedRow, type SourceKey, SHOW_FILTERS, SOURCE_KEYS, actFor, attentionRank, chatIn, commandOf, confirmStands, countCreated, createBaseline, createProven, editProven, loopIn, merge, model, nameForCommand, nextAt, proofOf, searchWords, statusOf, storedName, type RawSchedules } from './logic';
import { links as botsLinks } from '../bots/links';
import { links as computerLinks } from '../computers/links';
import { useLogsEntry } from '../logs/links';
import { pageFaq } from './faq';
import { links as schedulesLinks } from './links';
import { links as scriptsLinks, scriptTerminal } from '../scripts/links';
import { Detail } from './parts/Detail';
import { Editor } from './parts/Editor';
import { LastPill } from './parts/LastPill';
import { LastWhen, NameCell, NextCell, NextLine, ScheduleCell, termNameCell } from './parts/NameCell';
import { New } from './parts/New';
import type { AiChoice, Made } from './parts/NewParts';
import { SchedulesPitch } from './parts/SchedulesPitch';
import { SummaryLine } from './parts/SummaryLine';
import { Brief, PlaceName } from './parts/ahead/Brief';
import { Area, Areas, EmptyScene, LookPage, PageLead, ThingTiles } from '@kit/look';
import { EXAMPLES, type ExampleId, whenWords } from './parts/newForm';
import { type Listed, type Place, listedOf,otherModels } from './parts/ahead/rows';
import a from './parts/ahead/Brief.module.css';
import { OpNote, stillOffered } from './parts/OpNote';
import { useListRetry } from './parts/listRetry';
import { isHeld, onOffUnknown, opsStore, savedArgs, useOps } from './parts/ops';
import { ScheduleFooter, hasFooter, rowEntries } from './parts/RowActions';
import { EMPTY_ACTION_FOCUSED } from './parts/stateFocus';
import { type Zone, agoText, labelText, lastShort, lastTone, nextShort, onYours, ruleClock, ruleTip, ruleZone, scheduleText, sourceNote, whenText } from './parts/words';
import s from './parts/SummaryLine.module.css';
import strings from './strings.en.json';

const col = createColumnHelper<Listed>();


/** A source that did not answer: its plain sentence. `again`: reading it once more may list it (a read that failed or
 *  came back cut), so its line offers that; a program that is too old, turned off or closed to the Hub is not helped by it. */
type SourceLine = { key: SourceKey; text: string; again: boolean; start?: boolean; /** Too old: the computer's restart helps. */ old?: boolean };
const READ_AGAIN: ReadonlySet<string> = new Set(['failed', 'down', 'ok', 'not_checked', 'absent']);

/** Saved web requests that do not run because their program stands still: the way to start it, then the list is read
 *  again. A start that failed is said in its place, and may be tried again. */
function StartWebRequests({ onStarted }: { onStarted: () => Promise<unknown> }) {
  const t = useStrings(strings);
  const start = useStartWebRequests();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const press = async () => {
    setState('busy');
    const ok = await start();
    if (ok) await onStarted();
    setState(ok ? 'idle' : 'failed');
  };
  return (
    <>
      <TextButton isDisabled={state === 'busy'} onPress={() => void press()}>{t('n.curlStart')}</TextButton>
      {state === 'failed' ? <RowNote>{t('n.curlFailed')}</RowNote> : null}
    </>
  );
}

/** Sources that did not answer: one quiet line (or a single expandable summary when multiple sources are missing). */
function SourceSummary({ lines, onAgain }: { lines: SourceLine[]; onAgain: () => Promise<unknown> }) {
  const t = useStrings(strings);
  if (lines.length === 1) {
    const l = lines[0]!;
    return (
      <Row gap={2} wrap align="center">
        {l.old ? <RestartLine onReady={onAgain}>{l.text}</RestartLine> : <RowNote>{l.text}</RowNote>}
        {l.start ? <StartWebRequests onStarted={onAgain} /> : null}
        {l.again && <TextButton onPress={() => void onAgain()}>{t('band.retry')}</TextButton>}
      </Row>
    );
  }
  const names = lines.map((l) => t(`src.${l.key}` as 'src.exec')).join(', ');
  const anyAgain = lines.some((l) => l.again);
  return (
    <Stack gap={1}>
      <Row gap={2} wrap align="center">
        <RowNote>{t('band.notListed', { what: names })}</RowNote>
        {anyAgain && <TextButton onPress={() => void onAgain()}>{t('band.retry')}</TextButton>}
      </Row>
      <Disclosure title={t('band.why')}>
        <Stack gap={1}>
          {lines.map((l) => (l.start ? (
            <Row key={l.key} gap={2} wrap align="center">
              <RowNote>{l.text}</RowNote>
              <StartWebRequests onStarted={onAgain} />
            </Row>
          ) : l.old ? (
            <Row key={l.key} gap={2} wrap align="center"><RestartLine onReady={onAgain}>{l.text}</RestartLine></Row>
          ) : (
            <RowNote key={l.key}>{l.text}</RowNote>
          )))}
        </Stack>
      </Disclosure>
    </Stack>
  );
}

// A question belongs to the computer whose row it was asked about: a switch under it (the URL, the back button) closes
// it, and it never resolves its key against another computer's rows (a schedule of the same name there).
// `variant`: the loop question asked (resume or once); a poll that changes it closes the dialog rather than rewording it.
type Confirm = { kind: 'delete' | 'loop'; key: string; computer: string; variant?: SchedRow['confirm'] };
// A loop change is sent in a realm (the agent's): its op keeps that realm. The other changes go to a computer only.
const inRealm = (a: string): boolean => a === 'loop.pause' || a === 'loop.run' || a === 'loop.del';
const RUN_ACTS: ReadonlySet<string> = new Set(['run', 'exec.run', 'loop.run']);

/** A link that names its computer (schedulesHref) shows that computer's schedules, or says why not: Run, Pause and Delete act on
 *  the computer shown, so nothing of the page is drawn before that is the link's. */
export default function SchedulesPage() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle') }} /> : <Schedules />;
}

function Schedules() {
  const t = useStrings(strings);
  const go = useGo();
  const computer = useComputer();
  const agentFacts = useAgentScopeFacts();
  const [agentOpen, setAgentOpen] = useWindow('agent-help');
  // The person's Try again on a computer list not known keeps its button, busy, through its own read (parts/listRetry).
  const { askedAgain, retry: retryList } = useListRetry(computer.read);
  const scriptsLink = usePageLink('scripts');
  const programsLink = usePageLink('programs');
  // A stopped computer shows its stopped state below: its sources are neither read nor polled meanwhile.
  const data = useSchedules(!computer.data || computer.data.status.toLowerCase() === 'running');
  const act = useAct();
  const save = useSave();
  const ops = useOps();
  // A held change belongs to the computer it was sent to: it stays held across a switch, and shows again when
  // the person comes back. Keys carry the computer.
  const computerKey = useComputerKey();
  const shut = useShutOut(computerKey || undefined, () => data.refetch());
  // The computer now selected, read after an await: a save that waited on a read must not go to another computer.
  const computerNow = useRef(computerKey);
  computerNow.current = computerKey;
  const ok = useCallback((k: string) => `${computerKey}\u0001${k}`, [computerKey]);
  const [edit, setEdit] = useSearchParam('edit');
  // The editor closes: it has asked by then (its `guardParams`), or the schedule is saved.
  const closeEdit = useCallback(() => setEdit(undefined, { gone: true }), [setEdit]);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  // The person's Refresh of the list also reads the open schedule's history again.
  const [historyTick, setHistoryTick] = useState(0);
  // A Run now that ended reads that schedule's history again, whatever the list summary says (a run the list does not
  // show yet still has its history row). Counted per row, so another row's open history is not read for it.
  const [runTicks, setRunTicks] = useState<Record<string, number>>({});
  // A save's busy state and outcome belong to the editor that sent it (its save key): another editor never shows them.
  // `saved`: a new schedule sent from exactly that opening of the window is saved, so the window says so instead of the form;
  // `made` is its row's key when the answer named one. A Check again pressed there proves an earlier opening's save too: `words` is
  // what that one sent.
  const [saving, setSaving] = useState<{ key: string; busy: boolean; outcome?: 'pending' | 'failed' | 'not_sent'; code?: string; checking?: boolean; saved?: { opening: string; made?: string; words?: Made } }>({ key: '', busy: false });

  // Your own zone: the day "failed today" counts in and the history's dates use when the computer's offset is unknown.
  const mine = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const m = useMemo(() => (data.data ? model(data.data, mine) : null), [data.data, mine]);
  // A schedule that fails while the page is open: a browser alert for a person who has looked away (failAlert). Scoped by
  // the computer the rows were read from, never the one selected now (its rows may not have come yet).
  useScheduleFailAlert(m?.rows, data.data?.computer ?? '', data.data?.computer === computerKey ? computer.data?.name : undefined);
  const now = data.data?.now ?? Date.now();
  const zone: Zone = useMemo(() => ({ offset: data.data?.utcOffset ?? null, mine }), [data.data?.utcOffset, mine]);
  // Every other running computer of the realm: its schedules stand in the same lists, and a press on one moves there.
  const others = useOthers();
  const elsewhere = useMemo(() => otherModels(others.list, mine), [others.list, mine]);
  const shell = useShellData();
  const mark = usePlaceHere(computerKey, computer.data?.name ?? '');
  const here: Place = useMemo(() => ({
    id: computerKey, name: computer.data?.name ?? '', sel: '', here: true, zone,
    ...(mark.color ? { color: mark.color } : {}), ...(mark.flag ? { flag: mark.flag } : {}),
  }), [computerKey, computer.data?.name, zone, mark.color, mark.flag]);
  const rows: Listed[] | undefined = useMemo(
    () => (m ? merge([...m.rows.map((r) => ({ ...r, own: r.key, place: here })), ...(termNameCell ? [] : elsewhere.flatMap(listedOf))]) as Listed[] : undefined),
    [m, here, elsewhere],
  );
  const isPhone = useIsPhone();
  // The sentence written in the head, handed to the window that opens on it.
  const [say, setSay] = useState('');
  const sayStart = useRef('');
  const sayExample = useRef<ExampleId | undefined>(undefined);
  // Only a schedule the page can edit opens the editor, however its key got into the URL.
  const editable = edit && edit !== 'new' ? m?.rows.find((r) => r.key === edit && r.can.edit) : undefined;
  // Once open it stays, with what was typed, while a read lacks its row: deleted meanwhile, or its program did not answer.
  const openRow = useRef<{ key: string; row: SchedRow } | null>(null);
  if (editable) openRow.current = { key: ok(editable.key), row: editable };
  else if (openRow.current?.key !== ok(edit ?? '')) openRow.current = null;
  const editing: 'new' | SchedRow | undefined = edit === 'new' ? 'new' : editable ?? openRow.current?.row;
  // The editor shown now, read after an await: a save or check that ends after its editor closed (and maybe another one
  // opened) never closes or clears the editor shown then.
  // Each opening of an editor is its own: closing and opening the same row (or New) again counts once more, so a save or
  // check of the earlier opening never closes the one shown now. Its schedule key still admits one send per key.
  const editShown = useRef('');
  const editOpening = useRef({ key: '', n: 0 });
  const shownKey = editing ? ok(`save:${editing === 'new' ? 'new' : editing.key}`) : '';
  if (editOpening.current.key !== shownKey) editOpening.current = { key: shownKey, n: editOpening.current.n + 1 };
  editShown.current = shownKey ? `${shownKey}#${editOpening.current.n}` : '';
  // The editor the page has drawn (its schedule key), '' while none is: one that only a link asks for is not up yet.
  const editorUp = useRef('');

  // ── Actions (one request per press, never resent) ──────────────────────────────

  const send = useCallback(
    async (row: SchedRow, args: ActArgs, extra?: { enabled?: boolean }) => {
      if (isHeld(opsStore.get(ok(row.key)))) return;
      opsStore.set(ok(row.key), { act: args.act, status: 'working', row, ...(extra?.enabled !== undefined ? { enabled: extra.enabled } : {}), ...(inRealm(args.act) ? { realm: realmNow() } : {}) });
      const res = await act(args);
      if (res.outcome === 'done' || res.outcome === 'stale') opsStore.clear(ok(row.key));
      else if (res.outcome === 'pending') opsStore.patch(ok(row.key), { status: 'unknown', ...(res.hold ? { hold: res.hold } : {}) });
      // READ_BACK_FIRST: an earlier try on this may have gone through; it is not "not sent".
      else if (res.outcome === 'not_sent' && res.code === 'READ_BACK_FIRST') opsStore.patch(ok(row.key), { status: 'unknown', earlier: true, ...(res.hold ? { hold: res.hold } : {}) });
      else if (res.outcome === 'not_sent') opsStore.patch(ok(row.key), { status: 'refused', ...(res.code ? { code: res.code } : {}) });
      else opsStore.patch(ok(row.key), { status: 'failed', ...(res.code ? { code: res.code } : {}) });
      if (RUN_ACTS.has(args.act)) setRunTicks((p) => ({ ...p, [ok(row.key)]: (p[ok(row.key)] ?? 0) + 1 }));
      void data.refetch();
    },
    [act, data, ok],
  );

  const onRun = useCallback(
    (row: SchedRow) => {
      if (row.confirm) setConfirm({ kind: 'loop', key: row.key, computer: computerKey, variant: row.confirm });
      else void send(row, { act: actFor(row, 'run'), row });
    },
    [send, computerKey],
  );
  const onPause = useCallback((row: SchedRow, on: boolean) => void send(row, { act: actFor(row, 'pause'), row, enabled: on }, { enabled: on }), [send]);
  const onDelete = useCallback((row: SchedRow) => setConfirm({ kind: 'delete', key: row.key, computer: computerKey }), [computerKey]);
  // The question asked on another computer is closed for good: coming back does not open it again.
  if (confirm && confirm.computer !== computerKey) setConfirm(null);
  const onEdit = useCallback((row: SchedRow) => setEdit(row.key), [setEdit]);
  // A script row opens that script selected on the Scripts page: the selected computer's handle and the row's path. With
  // either unknown there is no link at all, never one to the bare list or to another computer's script. A row read for another
  // computer (the first render after a switch still holds the old list) gets no link either.
  const handle = computer.data?.name && computerKey ? computerSel({ id: computerKey, name: computer.data.name }) : '';
  const onScriptsFor = useCallback(
    (row: SchedRow): (() => void) | undefined => {
      if (!scriptsLink) return undefined;
      if (scriptsLink.kind !== 'hub') return () => followPageLink(scriptsLink, go);
      if (row.ref.computer !== undefined && row.ref.computer !== computerKey) return undefined;
      const href = scriptsLinks.script(handle, typeof row.ref.script === 'string' ? row.ref.script : '');
      return href ? () => go(href) : undefined;
    },
    [scriptsLink, go, handle, computerKey],
  );
  // The runs of its script, or what its web request got back, in Logs. What a command wrote is kept nowhere: the entry says so. A
  // loop writes into its chat, which has an entry of its own.
  const logsEntry = useLogsEntry();
  const logsOf = useCallback(
    (row: SchedRow, at = handle) => {
      if (row.src === 'cron') return logsEntry({ none: 'command' });
      if (row.src === 'raw') return logsEntry({ none: 'line' });
      if (row.src === 'curl') return logsEntry(at && typeof row.ref.job === 'string' ? { computer: at, call: row.ref.job, from: schedulesLinks.item(row.key, at) } : null);
      return logsEntry(row.src === 'exec' && at && typeof row.ref.handoff === 'string' && row.ref.handoff
        ? { computer: at, script: row.ref.handoff, window: '24h', from: schedulesLinks.item(row.key, at) } : null);
    },
    [logsEntry, handle],
  );
  const botsLink = usePageLink('bots');
  const computersLink = usePageLink('computers');
  const guideLink = usePageLink('guide');
  const aiLink = usePageLink('ai');
  const dock = useAskDock();
  // With Ask on, an AI task of the New window starts a NEW Agent conversation on the computer shown, with the AI chosen in the
  // window (the panel opens beside the list with it); onAskPanel closes the window and shows that panel. With Ask off, Bots
  // (onBots) is the only way to the agent. The window may close while a start waits for the panel: a
  // start that then did not leave has lost its place, so a toast names its computer, and its one way puts the words in that
  // computer's panel composer (not sent), showing that computer first when another one is shown by then, as a start for another
  // computer does. One that may have gone through is the panel's (its conversation, its Check).
  const onAskSend = askOn()
    ? (text: string, ai: AiChoice, onStart: (o: AskStartOutcome) => boolean) => {
        // The start goes to the computer shown now (kit startAgentConversation binds it there): its words go back to that one.
        const from = capture();
        const was = from.target;
        const name = computer.data?.name ?? '';
        void startAgentConversation({
          text,
          source: t('title'),
          model: ai.model,
          level: ai.level,
          onStart: (o) => {
            // A switch of realm closes the window a moment after it ends the start: the words told to it then would go with it.
            const kept = onStart(o) && alive(from);
            if (kept || o !== 'notSent') return;
            const tell = (): string => showToast({
              // noDetails: a start that did not leave carries no rejection (kit startAgentConversation tells only notSent).
              title: t('new.agentLate', { computer: name }),
              body: t('new.agentLateBody'),
              tone: 'error',
              action: {
                label: t('new.agentLateGo'),
                from: 'any', // the action checks the context by itself
                onAction: () => {
                  // The toast outlives a switch of realm: the computer of the realm left is never shown again by it. The words
                  // are the person's own, so they go, unsent, to the panel of what is shown now; never to another account. With no
                  // computer shown the panel cannot take them: the toast stays.
                  if (!alive(from)) {
                    if (capture().account !== from.account) return;
                    if (capture().target) dock.open({ text, source: t('title') });
                    else tell();
                    return;
                  }
                  if (was && capture().target?.container.id !== was.container.id) {
                    chooseComputer({ id: was.container.id, project_id: was.project.id, ...(was.container.server_name !== undefined ? { server_name: was.container.server_name } : {}) });
                  }
                  dock.open({ text, source: t('title'), ...(was ? { computer: was.container.id } : {}) });
                },
              },
            });
            tell();
          },
        });
      }
    : undefined;
  const onAskPanel = askOn() ? () => { closeEdit(); dock.open({ text: '', source: t('title') }); } : undefined;
  const onBots = useCallback(
    () => botsLink && (botsLink.kind === 'hub' ? go(computerKey ? botsLinks.byComputer(computerKey) : botsLink.href) : followPageLink(botsLink, go)),
    [go, botsLink, computerKey],
  );
  // A loop runs in a chat, and its action opens that chat on the AI page. Where the row does not name it for certain, or this load
  // has no AI page, the action is "Open Bots" and opens this computer's Bots (parts/RowActions.tsx has the one or the other).
  const computerName = computer.data?.name ?? '';
  const agentOf = useCallback(
    (row: SchedRow): { onChat?: () => void; onBots?: () => void } => {
      const chat = aiLink ? chatIn(row, computerKey && computerName ? { id: computerKey, name: computerName } : null) : '';
      return chat ? { onChat: () => go(chat) } : botsLink ? { onBots } : {};
    },
    [aiLink, botsLink, computerKey, computerName, go, onBots],
  );

  // A signed-out agent (its loops not read): the shared sign-in, its own button, here. Its proof is this page's own
  // read: signed in only while the loops answer ('ok'); any other state (failed, private, not read yet) proves nothing, so the
  // box shows no "signed in" then. An older agent does not say whether it is signed out: the box says so and has Check again too.
  const loopUnsure = m?.sources.loop.state === 'sign_in_unsure';
  const loopOut = loopUnsure || m?.sources.loop.state === 'signed_out';
  const loopOk = m?.sources.loop.state === 'ok';
  const signInComp = useMemo<SignInComp | undefined>(
    () => (computerKey && computer.data ? {
      id: computerKey, name: computer.data.name,
      agent: loopOk ? { writer: true } : loopOut ? { writer: false, writerWhy: 'login', signIn: 'offer', unsure: loopUnsure } : { writer: false, writerWhy: 'unread' },
    } : undefined),
    [computerKey, computer.data, loopOk, loopOut, loopUnsure],
  );
  const reread = useCallback(async () => {
    const r = await data.refetch();
    return !!r.data && model(r.data).sources.loop.state === 'ok';
  }, [data]);
  const signIn = useAgentSignIn(signInComp, null, reread);

  const onConfirm = useCallback(() => {
    const c = confirm;
    setConfirm(null);
    const row = c && c.computer === computerNow.current ? m?.rows.find((r) => r.key === c.key) : undefined;
    if (!c || !row) return;
    if (c.kind === 'delete') void send(row, { act: actFor(row, 'del'), row });
    else void send(row, { act: actFor(row, 'run'), row });
  }, [confirm, m, send]);

  // Check again reads only: it never sends the action a second time. Only an ok, complete read proves, and it proves
  // the send it is about: the pending answer's hold, else the one held before this read, never one held when the read
  // comes back (another tab may have proved an older send and sent the same change again meanwhile). An earlier
  // send (READ_BACK_FIRST) is never proven by this press's values, and a loop change only by a read of its realm.
  const onCheck = useCallback(
    async (row: SchedRow) => {
      const op = opsStore.get(ok(row.key));
      if (!op || op.status !== 'unknown' || op.act === 'save') return;
      if (op.earlier) {
        opsStore.patch(ok(row.key), { checking: false, stuck: true });
        return;
      }
      opsStore.patch(ok(row.key), { checking: true });
      const args: ActArgs = { act: op.act, row, ...(op.enabled !== undefined ? { enabled: op.enabled } : {}) };
      const hold = op.hold ?? (await holdAct(args));
      // Checked in the same synchronous step that starts the read: the read takes the realm shown then.
      if (op.realm !== undefined && realmNow() !== op.realm) {
        opsStore.patch(ok(row.key), { checking: false, stuck: true });
        return;
      }
      const fresh = await data.refetch();
      const next = fresh.data ? model(fresh.data) : null;
      const proof = next ? proofOf(next, row, { act: op.act, ...(op.enabled !== undefined ? { enabled: op.enabled } : {}) }) : 'unreadable';
      if (proof === 'proven') {
        if (hold !== undefined) settleAct(args, hold);
        opsStore.clear(ok(row.key));
      } else opsStore.patch(ok(row.key), { checking: false, stuck: true });
    },
    [data, ok],
  );
  // Dismissing a held change that nothing could prove releases core's lock: a press after it replays the same key.
  // Only the send the note was shown for (its recorded hold) is let go, through core's warned dismiss; the note goes only
  // when that worked. A note with no recorded hold frees nothing (the send held now may be another tab's newer one) and
  // goes: a later press refused by an earlier send records that send's hold. A refused dismiss keeps the note.
  const onDismiss = useCallback(async (row: SchedRow) => {
    const key = ok(row.key);
    const op = opsStore.get(key);
    if (op?.status === 'unknown' && op.act !== 'save' && op.hold !== undefined) {
      const freed = await dismissAct({ act: op.act, row, ...(op.enabled !== undefined ? { enabled: op.enabled } : {}) }, op.hold);
      if (opsStore.get(key) !== op) return;
      if (!freed) { opsStore.patch(key, { checking: false, stuck: true }); return; }
    }
    opsStore.clear(key);
  }, [ok]);
  // An action that did not happen, pressed again from its note: as from the row itself, so Delete asks again first. Its
  // note stays until the new press is sent.
  const onAgain = useCallback((row: SchedRow) => {
    const op = opsStore.get(ok(row.key));
    if (!op || (op.status !== 'failed' && op.status !== 'refused') || !stillOffered(op.act, row.can)) return;
    // Run first: a script's schedule has no other action, so every verb of it reads as its run (actFor).
    if (op.act === actFor(row, 'run')) onRun(row);
    else if (op.act === actFor(row, 'del')) onDelete(row);
    else if (op.act === actFor(row, 'pause') && op.enabled !== undefined) onPause(row, op.enabled);
  }, [ok, onDelete, onRun, onPause]);

  const saveKey = (target: 'new' | SchedRow | undefined): string => ok(`save:${target === 'new' || !target ? 'new' : target.key}`);
  const onSave = useCallback(
    async (a: Omit<SaveArgs, 'computer'>, words?: Made) => {
      // Only blanks are no name (the program refuses them too).
      let d = { ...a, name: a.name.trim() };
      const row = d.row;
      const expr = d.schedule;
      const key = ok(`save:${row ? row.key : 'new'}`);
      if (isHeld(opsStore.get(key))) return;
      setSaving({ key, busy: true });
      // The editor opening that sent this save (the one shown at the press).
      const mine = editShown.current;
      // The end of this save: its own editor, if still shown, takes the outcome; otherwise its busy state goes, and another
      // editor's state is never touched.
      const end = (next: { busy: false; outcome?: 'failed' | 'not_sent'; code?: string; saved?: { opening: string; made?: string } }) =>
        setSaving((p) => (editShown.current === mine ? { key, ...next } : p.key === key ? { key: '', busy: false } : p));
      opsStore.set(key, { act: 'save', status: 'working', expr });
      // What a fresh read shows of this create just before it is sent: the proof is a rise above it. Not the cached
      // list, which may be minutes old; a read that cannot be taken leaves no baseline, so nothing can prove it.
      let before: number | null = null;
      const named = (raw: RawSchedules | null | undefined) => {
        const shown = raw?.cron.items.filter((e) => !row || e.user !== row.ref.user || e.id !== row.ref.entry) ?? [];
        d = { ...d, name: nameForCommand(d.command.trim() || (raw && row ? commandOf(raw, row) ?? '' : ''), t('label.unnamed'), shown) };
      };
      // A name taken out of an entry that had one: the program takes no empty name. One that never had a name keeps none.
      if (row?.src === 'cron' && !d.name && storedName(row)) named(data.data);
      if (!row) {
        const base = await data.refetch();
        if (!d.web && !d.name) named(base.data ?? data.data);
        before = createBaseline(base.data, { user: d.runAs, schedule: expr, command: d.command, name: d.name, ...(d.web ? { web: d.web } : {}) });
      }
      if (computerNow.current !== computerKey) {
        // The context changed during the read: nothing was sent, and the held key is for the old computer.
        opsStore.clear(key);
        end({ busy: false, outcome: 'not_sent' });
        return;
      }
      const args: SaveArgs = { ...d, computer: computerKey };
      savedArgs.set(key, { args, before, words });
      const res: ActResult = await save(args);
      const shows = editShown.current === mine;
      if (res.outcome === 'done' || res.outcome === 'stale') {
        opsStore.clear(key);
        // A new one stays open and says what was saved and when it runs next; an edit closes, and so does an answer that came
        // after the context changed (it proves nothing to say).
        const says = !row && res.outcome === 'done';
        end({ busy: false, ...(says ? { saved: { opening: mine, ...(res.made ? { made: res.made } : {}) } } : {}) });
        if (shows && !says) closeEdit();
        void data.refetch();
      } else if (res.outcome === 'pending' || (res.outcome === 'not_sent' && res.code === 'READ_BACK_FIRST')) {
        // An earlier try may have gone through: held until a read proves it (the send named by the answer's hold).
        // READ_BACK_FIRST: an earlier send of the lock is held, maybe with other values: only allowing another try frees it.
        const earlier = res.outcome === 'not_sent';
        if (res.hold || earlier) savedArgs.set(key, { args, before, words, ...(res.hold ? { hold: res.hold } : {}), ...(earlier ? { earlier } : {}) });
        opsStore.patch(key, { status: 'unknown', ...(earlier ? { earlier } : {}) });
        end({ busy: false });
      } else {
        opsStore.clear(key);
        end({ busy: false, outcome: res.outcome === 'not_sent' ? 'not_sent' : 'failed', ...(res.code ? { code: res.code } : {}) });
      }
    },
    [save, data, closeEdit, computerKey, ok, t],
  );
  // Check again for a save reads the list fresh. An edit is proven by every field sent reading back (editProven); a create by
  // a matching command (same user, schedule and command) that was not in the list before. Only an ok, complete
  // read proves; anything else leaves it held, and the person may allow another try knowing it may add a second.
  const onCheckSave = useCallback(
    async (key: string) => {
      const held = savedArgs.get(key);
      const sent = held?.args as SaveArgs | undefined;
      const op = opsStore.get(key);
      if (!held || !sent || !op || op.status !== 'unknown') return;
      if (held.earlier) {
        opsStore.patch(key, { checking: false, stuck: true });
        return;
      }
      opsStore.patch(key, { checking: true });
      // The editor opening the Check was pressed in: only it closes when the read proves the save.
      const mine = editShown.current;
      // The send this read is about: the answer's hold, else the one held before the read (as onCheck).
      const hold = held.hold ?? (await holdSave(sent));
      const fresh = await data.refetch();
      const next = fresh.data ? model(fresh.data) : null;
      let proven = false;
      if (sent.row) {
        const kind = sent.row.src === 'curl' ? 'curl' : 'cron';
        const readable = !!next && next.sources[kind].state === 'ok' && next.sources[kind].complete;
        const after = readable ? next.rows.find((r) => r.key === sent.row?.key) : undefined;
        proven = editProven({ row: sent.row, name: sent.name, command: sent.command, schedule: sent.schedule }, after, readable && fresh.data ? commandOf(fresh.data, sent.row) : null);
      } else if (fresh.data) {
        const now = countCreated(fresh.data, { user: sent.runAs, schedule: sent.schedule, command: sent.command, name: sent.name, ...(sent.web ? { web: sent.web } : {}) });
        proven = createProven(held.before, now);
      }
      if (proven) {
        if (hold !== undefined) settleSave(sent, hold);
        opsStore.clear(key);
        // Only the editor this check was for: another one opened meanwhile (the same row's too) keeps its edits.
        if (editShown.current === mine && mine.startsWith(`${key}#`)) {
          setSaving({ key, busy: false, ...(sent.row ? {} : { saved: { opening: mine, ...(held.words ? { words: held.words as Made } : {}) } }) });
          if (sent.row) closeEdit();
        }
      } else opsStore.patch(key, { checking: false, stuck: true });
    },
    [data, closeEdit],
  );
  // Allowing another try is the person's explicit call, made after the Check again found nothing. It lets go only the held save
  // the question was opened for (`asked`, its savedArgs record): when another send's record took its place, nothing.
  // Through core's warned dismiss of that record's hold only (never the one held now); the band goes only when that worked.
  const onAllowAgain = useCallback(async (key: string, asked: unknown) => {
    const held = savedArgs.get(key);
    if (held !== asked) return;
    const sent = held?.args as SaveArgs | undefined;
    const op = opsStore.get(key);
    if (sent && held?.hold !== undefined) {
      const freed = await dismissSave(sent, held.hold);
      if (savedArgs.get(key) !== held || opsStore.get(key) !== op) return;
      if (!freed) return;
    }
    opsStore.clear(key);
  }, []);

  // ── Table ───────────────────────────────────────────────────────────────────────────

  // A change's note (its words, and Check again or Try again) needs the room: only a listed row of this computer that has
  // one (ops are kept across computers, and a held save shows in its editor).
  const noteShown = !!m?.rows.some((r) => ops.has(ok(r.key)));
  const [selected] = useSearchParam('sel');
  const [viewParam, setViewParam] = useSearchParam('view');
  const [, setStatusParam] = useSearchParam('status');
  const [, setKindParam] = useSearchParam('kind');
  const roomy = useMedia('(min-width: 700px)');
  const manyPlaces = !termNameCell && elsewhere.some((o) => o.model !== null);
  const onPhone = isPhone && !termNameCell;
  const columns = useMemo(() => {
    const where = manyPlaces ? [col.accessor((r) => r.place.name, {
      id: 'computer',
      header: t('ah.computer'),
      meta: { width: '124px', priority: 2, list: 'meta' as const, listWraps: true },
      cell: (c) => <PlaceName place={c.row.original.place} />,
    })] : [];
    // The second lines of Next run, Name and Last result, in words of their own: columns where the table has room for all three.
    const clockOf = (r: Listed) => nextShort(t, onYours(r), now, r.place.zone)?.clock ?? '';
    // In the terminal the next run stands on the program's clock, so its rule does too, named; everywhere else both on the reader's.
    const clockFor = (r: Listed) => (termNameCell ? { own: ruleZone(r.place.zone, r, now) } : ruleClock(r.place.zone, r, now));
    const ruleOf = (r: Listed) => scheduleText(t, r, clockFor(r));
    const kindOf = (r: Listed) => t(r.src === 'loop' ? 'kind.loopEnds' : (`kind.${r.src}` as 'kind.cron'));
    const stampOf = (r: Listed, clock: Listed['sched']['zone'] = 'mine') => r.last.at != null && r.last.k !== 'started' && r.last.k !== 'ended_at'
      ? whenText(t, r.last.at, now, r.place.zone, clock) : '';
    return [
      col.accessor((r) => nextAt(r), {
        id: 'next',
        header: t('col.next'),
        meta: { width: '172px', priority: 1, list: false, wraps: true },
        cell: (c) => {
          return <NextCell row={termNameCell ? c.row.original : onYours(c.row.original)} now={now} zone={c.row.original.place.zone} />;
        },
      }),
      col.accessor(clockOf, {
        id: 'time',
        header: t('e.time'),
        enableSorting: false,
        meta: { lineOf: 'next', list: false, size: 'fit', fitText: clockOf },
        cell: (c) => ('at' in c.row.original.next ? <When at={c.row.original.next.at} text={c.getValue()} /> : null),
      }),
      col.accessor((r) => labelText(t, r.label), {
        id: 'name',
        header: t('col.name'),
        // 48: the kind's sign and the gap beside it, and the mark of a row that needs a look.
        // 190: beside the menu on a laptop the schedule stands next to it, instead of an empty half of this column.
        meta: { pinned: true, minWidth: 190, list: 'primary', wraps: true, listWraps: true, fitText: (r) => labelText(t, r.label), fitType: 'strong', fitPad: 48 },
        cell: (c) => {
          const r = c.row.original;
          if (termNameCell) return termNameCell({ attention: !!r.attention, attentionLabel: t('f.attention'), name: labelText(t, r.label), after: <Tag>{t(`kind.${r.src}` as 'kind.cron')}</Tag> });
          return <NameCell row={r} showKind={!isPhone}>{labelText(t, r.label)}</NameCell>;
        },
      }),
      col.accessor(kindOf, {
        id: 'kind',
        header: t('f.kind'),
        meta: { lineOf: 'name', list: false, size: 'fit', fitText: kindOf },
      }),
      // On a phone the name has its line to itself, and under it stand the next run with its schedule, then the last result
      // with the computer: three lines, and beside the name nothing that would cut it short.
      ...(isPhone ? [] : where),
      // List rows (phone, or beside a detail): a held change's note leads line 2 so the name keeps line 1; then the next
      // run and the schedule, as before. Tables show the note in Last result and the next run in its own column.
      col.display({
        id: 'op',
        header: t('col.last'),
        enableHiding: false,
        meta: { list: 'meta', table: false },
        cell: (c) => {
          const r = c.row.original;
          const op = ops.get(ok(r.key));
          return op ? <OpNote op={op} compact narrow can={r.can} onCheck={() => void onCheck(r)} onDismiss={() => void onDismiss(r)} onAgain={() => onAgain(r)} /> : null;
        },
      }),
      col.accessor(ruleOf, {
        id: 'schedule',
        header: t('col.schedule'),
        // The words are short (kit/cronWords.ts); on a wide screen the column shares the spare room with the name.
        meta: { minWidth: 170, grow: 1, priority: 2, list: onPhone ? false : 'meta', wraps: true, listWraps: true },
        cell: (c) => <ScheduleCell tip={ruleTip(t, c.row.original, clockFor(c.row.original))}>{c.getValue()}</ScheduleCell>,
      }),
      col.display({
        id: 'nextList',
        header: t('col.next'),
        enableHiding: false,
        meta: { list: 'meta', table: false, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const rule = onPhone && <ScheduleCell tip={ruleTip(t, r, clockFor(r))}>{ruleOf(r)}{r.src === 'loop' ? `, ${t('loop.until')}` : ''}</ScheduleCell>;
          return <NextLine row={termNameCell ? r : onYours(r)} now={now} zone={r.place.zone} oneLine={isPhone} rule={rule} />;
        },
      }),
      col.accessor((r) => attentionRank(r), {
        id: 'last',
        header: t('col.last'),
        meta: { width: noteShown ? '346px' : '150px', priority: 1, list: false, wraps: true }, // 346: Check again as a chip button
        cell: (c) => {
          const r = c.row.original;
          const op = ops.get(ok(r.key));
          if (op) return <OpNote op={op} compact can={r.can} onCheck={() => void onCheck(r)} onDismiss={() => void onDismiss(r)} onAgain={() => onAgain(r)} />;
          const clock = termNameCell ? r.sched.zone : 'mine';
          const stamp = stampOf(r, clock);
          const word = lastShort(t, r.last, (at) => whenText(t, at, now, r.place.zone, clock));
          // "Ran" is not "Worked": pointing at it says what is not known.
          const badge = <LastPill fullWidth tone={lastTone(r.last)}>{r.last.k === 'chat' && !termNameCell ? <InfoTip text={t('last.chat')} subject={word}>{word}</InfoTip> : word}</LastPill>;
          return stamp && !termNameCell ? <CellLines>{badge}<LastWhen row={r} now={now} zone={r.place.zone} /></CellLines> : badge;
        },
      }),
      col.accessor((r) => stampOf(r), {
        id: 'lastAt',
        header: t('e.when'),
        enableSorting: false,
        meta: { lineOf: 'last', list: false, size: 'fit', fitText: (r) => stampOf(r) },
        cell: (c) => (c.getValue() ? <When at={c.row.original.last.at!} text={c.getValue()} /> : null),
      }),
      col.display({
        id: 'lastList',
        header: t('col.last'),
        enableHiding: false,
        meta: { list: isPhone ? 'meta' : 'status', table: false, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const rel = !termNameCell && r.last.at != null && r.last.k !== 'started' && r.last.k !== 'ended_at'
            ? agoText(r.last.at, now)
            : null;
          const badge = <LastPill tone={lastTone(r.last)}>{lastShort(t, r.last, (at) => whenText(t, at, now, r.place.zone, r.sched.zone))}</LastPill>;
          if (onPhone) return <Row gap={2} align="center" wrap>{badge}{rel && <RowNote><When at={r.last.at!} text={rel} /></RowNote>}{manyPlaces && <PlaceName place={r.place} bare />}</Row>;
          return rel ? <CellLines>{badge}<RowNote><When at={r.last.at!} text={rel} /></RowNote></CellLines> : badge;
        },
      }),
      col.display({
        id: 'on',
        header: t('col.on'),
        meta: { width: '64px', align: 'end', priority: 1, list: false },
        cell: (c) => {
          const r = c.row.original;
          const canToggle = r.can.pause;
          // Table mode: a script or hand-written line carries a mark with its reason, never an empty cell.
          if (!canToggle) {
            const why = r.src === 'exec' ? t('on.inScripts') : r.src === 'raw' ? t('detail.readOnly') : !r.place.here ? t('on.there', { name: r.place.name }) : null;
            // The title says it to the mouse, the icon's own label to a screen reader.
            return why === null ? null : <span title={why}><Icon name="minus" size="sm" label={why} /></span>;
          }
          if (onOffUnknown(ops.get(ok(r.key)))) return <Icon name="hourglass" size="sm" label={t('on.unknown')} />;
          const name = labelText(t, r.label);
          return <Switch aria-label={r.paused ? t('action.resumeName', { name }) : t('action.pauseName', { name })} label="" isSelected={!r.paused} isDisabled={isHeld(ops.get(ok(r.key)))} onChange={(on) => onPause(r, on)} />;
        },
      }),
    ];
  }, [t, now, manyPlaces, isPhone, ops, ok, onCheck, onDismiss, onAgain, onPause, noteShown]);

  const view = useDataView<Listed>({
    rows,
    columns,
    getRowId: (r) => r.key,
    pageSize: 50,
    // The rule as its row says it: who reads "Every day at 08:00" finds it by 08:00.
    search: (r) => searchWords(r, `${labelText(t, r.label)} ${scheduleText(t, r, termNameCell ? { own: ruleZone(r.place.zone, r, now) } : ruleClock(r.place.zone, r, now))}`),
    filters: [
      {
        id: 'kind',
        label: t('f.kind'),
        display: 'segmented',
        value: (r) => r.kind,
        options: KIND_FILTERS.map((f) => ({ value: f, label: t(`f.${f}` as 'f.commands') })),
      },
      {
        id: 'status',
        label: t('f.status'),
        value: (r) => statusOf(r),
        options: SHOW_FILTERS.map((f) => ({ value: f, label: t(`f.${f}` as 'f.paused') })),
      },
      ...(manyPlaces ? [{
        id: 'computer-name',
        label: t('ah.computer'),
        value: (r: Listed) => r.place.id,
        options: [here, ...elsewhere.filter((o) => o.model).map((o) => o.place)].map((p) => ({ value: p.id, label: p.name, mark: <ComputerMark color={p.color} /> })),
      }] : []),
    ],
    sort: 'next',
    isLoading: data.isPending,
    error: data.error,
  });
  const current = m?.rows.find((r) => r.key === view.activeId);
  // The way back names what was open.
  useWindowTitleDetail(current ? labelText(t, current.label) : undefined);
  const currentToScript = current ? onScriptsFor(current) : undefined;
  // A link may ask the question once. Only a press on that question can send.
  const [question, setQuestion] = useSearchParam('win');
  useEffect(() => {
    if ((question === 'allow-save' && editing) || (question === 'stop-schedule' && m)) {
      setQuestion(undefined, { replace: true });
      return;
    }
    if (!m || !computerKey || (question !== 'delete-schedule' && question !== 'run-loop')) return;
    setQuestion(undefined, { replace: true });
    if (!current || edit || confirm || isHeld(ops.get(ok(current.key)))) return;
    if (current.ref.computer !== undefined && current.ref.computer !== computerKey) return;
    if (question === 'delete-schedule' && current.can.del) onDelete(current);
    if (question === 'run-loop' && current.can.run && current.confirm) {
      setConfirm({ kind: 'loop', key: current.key, computer: computerKey, variant: current.confirm });
    }
  }, [m, computerKey, question, setQuestion, current, edit, editing, confirm, ops, ok, onDelete]);
  // A held action whose schedule left the list (deleted, or gone from a later read) keeps its note, with Check and Dismiss.
  const orphans = [...ops.entries()].filter(
    ([k, op]) => !!m && op.row && k.startsWith(`${computerKey}\u0001`) && isHeld(op) && op.status === 'unknown' && !m?.rows.some((r) => ok(r.key) === k),
  );

  // ── Page ────────────────────────────────────────────────────────────────────────────

  const name = computer.data?.name ?? '';
  const target = useCurrentComputer();
  const terminal = computer.data?.status.toLowerCase() === 'running' ? scriptTerminal(target, computerKey) : '';
  // In a browser the computer's name at the top leads to its terminal, desktop and programs; a menu here holds what belongs to
  // schedules only, so there is none. The terminal has no such name to press.
  const headerMenu: MenuEntry[] = hostEnv().browserPage === true ? [] : [
    ...(terminal ? [{ id: 'terminal', label: t('computer.terminal'), icon: 'terminal' as const, onAction: () => openOutside(terminal) }] : []),
    ...(handle && computersLink?.kind === 'hub' ? [
      { id: 'desktop', label: t('computer.desktop'), icon: 'computer' as const, onAction: () => go(computerLinks.desktop(handle)) },
      { id: 'computer', label: t('computer.open', { name }), icon: 'computer' as const, onAction: () => go(computerLinks.item(handle)) },
    ] : []),
    ...(computersLink ? [{ id: 'computers', label: t('menu.computers'), icon: 'computer' as const, onAction: () => followPageLink(computersLink, go) }] : []),
    ...(programsLink && m && m.programsRunning > 0
      ? [{ id: 'programs', label: t('menu.programs', { count: m.programsRunning }), icon: 'apps' as const, onAction: () => followPageLink(programsLink, go) }]
      : []),
  ];
  const header = (summary?: React.ReactNode) => ({
    title: t('title'),
    subtitle: t('subtitle'),
    ...(summary ? { context: summary } : {}),
    actions: <AgentHint page="schedules" facts={agentFacts} {...(agentOpen ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />,
    ...(headerMenu.length > 0 ? { menu: <ActionMenu label={t('action.more')} items={headerMenu} /> } : {}),
    // The empty state owns New schedule. A filter with no matches keeps the header action.
    ...(!m || m.rows.length || view.isFiltered || data.error ? { primary: { label: t('action.new'), icon: 'plus' as const, onPress: openNew } } : {}),
  });

  // A page without a running computer draws the shared state as Programs, Tunnels and Logs do: the centred card under the header.
  const stateHeader = { title: t('title'), subtitle: t('subtitle') };
  const calm = !termNameCell;
  // On the web a state stands where the list would, under the page's own head.
  const whole = (state: ReactNode, card = true) => (
    <LookPage>
      <PageLead scene="schedules" title={t('title')} why={t('subtitle')} />
      {card ? <Area sign="clock" title={t('ah.next')} flush><div className={a.inside}>{state}</div></Area> : state}
    </LookPage>
  );
  const required = (p: Omit<ComputerRequiredProps, 'header' | 'inline' | 'line'>) => (calm ? whole(<ComputerRequired inline {...p} />, p.state === 'failed') : <ComputerRequired header={stateHeader} {...p} />);

  // No computer chosen: "none" only on a known list. A list still loading reads as loading; one not loaded says
  // so, with Try again, never "No computer selected".
  const chosen = !!computer.data;
  const listRetry = computer.retry;
  if (!chosen && (computer.read === 'unknown' || (computer.read === 'loading' && askedAgain))) {
    return required({
      state: 'failed',
      title: t('st.title.computersUnknown'),
      body: t('st.computersUnknown'),
      ...(listRetry ? { onRetry: () => retryList(listRetry) } : {}),
      retrying: computer.read === 'loading',
    });
  }
  if (!chosen && computer.read === 'loading') {
    if (calm) return whole(<div className={a.wait}><Skeleton rows={6} /></div>);
    return (
      <ListDetailPage
        emptyAsFrame
        header={stateHeader}
        state={{ kind: 'loading', rows: 4 }}
        list={null}
        detail={null}
      />
    );
  }
  if (computer.data === null) {
    const none = { state: 'none', title: t('st.title.noComputer'), body: t('st.pick') } as const;
    // On the web the pitch has a ground of its own; the page's state keeps the card of the list.
    return calm ? whole(<SchedulesPitch before={<Area sign="clock" title={t('ah.next')} flush><div className={a.inside}>{/* With no computer in the account there is none to pick: the state's own words. */}<ComputerRequired inline {...(shell.computers.length ? none : { state: 'none' as const })} /></div></Area>} />, false) : required(none);
  }
  // An editor opened while it ran stays open over the list as last read, also before the first read has answered: what was typed is
  // not lost with the computer.
  const stopped = !!computer.data && computer.data.status.toLowerCase() !== 'running';
  if (computer.data && stopped && !(editing && (m || editorUp.current === shownKey))) {
    return required({ state: 'stopped', computerId: computerKey, lifecycle: computer.data.lifecycle ?? computerDisplayState(computer.data.status), name, title: t('st.title.stopped', { name: name?.trim() || t('computer.thisStart') }), body: calm ? t('st.stoppedWeb') : t('st.stopped', { name }) });
  }

  const errCode = (data.error as { kind?: string } | null | undefined)?.kind;
  if (data.error && !m) {
    // A refusal keeps the page's own words ("doesn't let the Hub in"), whoever refused: never "sign in again".
    // The list pane's read-failure state, in the same full-width card frame as the other whole-page states.
    const refused = t('st.private', { name });
    const unread = (
      <ListDetailPage
        emptyAsFrame
        {...(calm ? {} : { header: stateHeader })}
        state={{
          kind: 'readFailed',
          failures: [{
            id: computerKey, error: data.error, retry: data.refetch,
            reason: errCode === 'forbidden' && !(data.error as { status?: number }).status ? 'access' : undefined,
            context: t(errCode === 'forbidden' ? 'st.title.private' : 'st.title.failed'),
          }],
          words: { locked: refused, password: refused, access: refused, signIn: refused },
        }}
        list={null}
        detail={null}
      />
    );
    return calm ? whole(unread) : unread;
  }

  editorUp.current = shownKey;

  // A signed-out agent gets the shared sign-in box below in place of its line, when this session may sign it in (else the line
  // stays, and the box's shared-access note says who can). A stopped Curl's line says that its schedules can't be listed (sourceNote), and offers Start only when saved web requests wait for it.
  const signInOwnsLoop = loopOut && signIn.offered;
  // The box while the agent is signed out, and its result (signed in, may have been) after the loops answer again.
  const signInShows = loopOut || signIn.shown !== null;
  const locked = shut && !!m && SOURCE_KEYS.some((k) => m.sources[k].state === 'private');
  const notes: SourceLine[] = m ? SOURCE_KEYS.flatMap((k) => {
    if (k === 'loop' && signInOwnsLoop) return [];
    // The computer's access rules: said once for all of its sources, with the way out.
    if (locked && (m.sources[k].state === 'private' || m.sources[k].state === 'not_checked')) return [];
    const text = sourceNote(t, k, m.sources[k]);
    if (!text) return [];
    // The agent's line offers no Check again while the sign-in box below shows: the box has its own. Without the box (this session
    // may not sign the agent in) an unsure agent's line keeps it: asking again may be all it takes.
    return [{ key: k, text, again: k === 'loop' && loopUnsure ? signIn.box === null : READ_AGAIN.has(m.sources[k].state) && !(k === 'loop' && signInShows),start: k === 'curl' && !!m.sources[k].saved, old: m.sources[k].state === 'old' }];
  }) : [];
  // Every missing schedule is a saved web request that does not run, which its line says: nothing "couldn't be read" then.
  const onlySaved = !!m && m.unchecked.length > 0 && m.unchecked.every((k) => m.sources[k].saved);
  // The header's facts, in its context row under the sentence that says what the page is for; omit while loading or on a clean empty list, and don't repeat "At least N schedules"
  // when the toolbar count already carries it.
  const summary = m && (m.total > 0 || (m.atLeast && !locked)) ? (
    <SummaryLine
      lead={[
        m.atLeast
          ? (m.total === 0 ? t('sum.lineNoneSoFar', { name }) : t('sum.onComputer', { name }))
          : t('sum.line', { count: m.total, name }),
        m.next && 'at' in m.next.next ? t('sum.nextIs', { name: labelText(t, m.next.label), when: nextShort(t, m.next, now, zone)?.rel ?? '' }) : '',
        m.failedToday > 0 ? t('sum.failedToday', { count: m.failedToday }) : '',
      ].filter(Boolean).join(' · ')}
      {...(m.failedToday > 0 ? { danger: t('sum.failedToday', { count: m.failedToday }) } : {})}
      after={[]}
    />
  ) : undefined;

  // The empty list's one action starts focused where stateFocus says so (the terminal: nothing else on the page would be).
  const emptyAction = (
    // eslint-disable-next-line jsx-a11y/no-autofocus -- off in the browser (stateFocus); in the terminal an empty list would leave nothing focused
    <Button variant="primary" icon="plus" autoFocus={EMPTY_ACTION_FOCUSED} onPress={() => setEdit('new')}>{t('action.new')}</Button>
  );
  const shutState = locked ? <ShutOutState size="sm" computers={[{ computer: computerKey, name }]} /> : null;
  const empty = shutState ?? (m && m.atLeast ? (
    <EmptyState icon="schedules" title={t('empty.title')} {...(onlySaved ? {} : { body: t('st.incomplete') })} size="sm" action={emptyAction} />
  ) : (
    <FirstUseState
      icon="schedules"
      picture={<Drawing art={artSchedule} />}
      title={t('empty.title2', { name })}
      body={t('empty.body2')}
      action={emptyAction}
      {...(guideLink ? { learn: <TextButton onPress={() => followPageLink(guideLink, go)}>{t('empty.guide')}</TextButton> } : {})}
    />
  ));

  const confirmFound = confirm && confirm.computer === computerKey ? m?.rows.find((r) => r.key === confirm.key) : undefined;
  const confirmRow = confirm && confirmFound && confirmStands(confirm, confirmFound) ? confirmFound : undefined;
  if (confirmFound && !confirmRow) setConfirm(null);
  const confirmName = confirmRow ? labelText(t, confirmRow.label) : '';
  const editKey = saveKey(editing);
  const editOp = ops.get(editKey);
  // Only the save this editor sent: a save of another editor (still out, or answered late) shows nothing here.
  const editSaving = saving.key === editKey ? saving : { key: editKey, busy: false };
  // Why the open editor can't be saved now: its computer does not run (the shared words say how it stands: the page's `status`
  // says "stopped" for each), or a complete read lists the schedule as one the page does not edit, or not at all. A command
  // whose name makes it the agent's timer now has another key: its crontab entry is still the one opened.
  const openRef = editing && editing !== 'new' && !editable ? editing : undefined;
  const editSource = openRef ? m?.sources[openRef.src === 'curl' ? 'curl' : 'cron'] : undefined;
  const stillListed = !!openRef && !!m?.rows.some((r) => r.key === openRef.key || (openRef.ref.entry != null && r.ref.entry === openRef.ref.entry && r.ref.user === openRef.ref.user));
  const editLost = computer.data && stopped
    ? <ComputerRequired inline line state="stopped" computerId={computerKey} lifecycle={computer.data.lifecycle ?? computerDisplayState(computer.data.status)} name={name} title={t('st.title.stopped', { name: name?.trim() || t('computer.thisStart') })} />
    : editSource?.state === 'ok' && editSource.complete
      ? <Band tone="warn" size="table" /* noDetails: what the last read lists, not a rejection */>{t(stillListed ? 'st.noEdit' : 'detail.notFound')}</Band>
      : undefined;

  const currentOp = current ? ops.get(ok(current.key)) : undefined;
  // What the New and the Edit window share: this save's state and its ways on.
  const windowProps = {
    now,
    zone,
    busy: editSaving.busy,
    ...(editLost ? { lost: editLost } : {}),
    outcome: editOp?.status === 'unknown' ? { kind: 'pending' as const } : editSaving.outcome ? { kind: editSaving.outcome, ...(editSaving.code ? { code: editSaving.code } : {}) } : undefined,
    ...(editOp?.earlier ? {} : { onCheck: () => void onCheckSave(editKey) }),
    checking: !!editOp?.checking,
    stuck: !!editOp?.stuck,
    earlier: !!editOp?.earlier,
    onForget: (asked: unknown) => void onAllowAgain(editKey, asked),
    held: savedArgs.get(editKey),
    askOnOpen: question === 'allow-save',
    onClose: () => {
      setSaving({ key: '', busy: false });
      closeEdit();
      sayStart.current = '';
      sayExample.current = undefined;
    },
  };
  const sentNew = editOp?.status === 'unknown' ? (savedArgs.get(editKey)?.words as Made | undefined) : undefined;
  const savedNew = editing === 'new' && editSaving.saved?.opening === editShown.current ? editSaving.saved : undefined;
  const savedRow = savedNew?.made ? m?.rows.find((r) => r.key === savedNew.made) : undefined;

  // Another computer's row opens on that computer, where it can be run, changed and read.
  const openListed = (r: Listed): void => {
    // A loop has a page of its own. One with a change of this page still unconfirmed opens here, where it can be checked again.
    const loop = aiLink?.kind === 'hub' && !(r.place.here && isHeld(ops.get(ok(r.key)))) ? loopIn(r, { id: r.place.id, name: r.place.name }) : '';
    if (loop) { go(loop); return; }
    if (r.place.here) { view.open(r.own); return; }
    if (showSampleComputer(r.place.id)) view.open(r.own);
    else go(schedulesLinks.item(r.own, r.place.sel));
  };
  // The keyboard walks over another computer's row beside an open one: it says where it opens.
  const foreign = current ? undefined : rows?.find((r) => !r.place.here && r.key === view.activeId);
  const entriesOf = (r: Listed) => {
    if (!r.place.here) return [{ id: 'there', label: t('ah.goTo', { name: r.place.name }), icon: 'computer' as const, onAction: () => openListed(r) }, ...logsOf(r, r.place.sel)];
    const toScript = onScriptsFor(r);
    return rowEntries(t, r, isHeld(ops.get(ok(r.key))), { onRun: () => onRun(r), onPause: () => onPause(r, r.paused), onEdit: () => onEdit(r), onDelete: () => onDelete(r), ...(toScript ? { onScripts: toScript } : {}), ...agentOf(r), logs: logsOf(r) });
  };
  const refresh = () => {
    setHistoryTick((n) => n + 1);
    others.again();
    void data.refetch();
  };
  const openNew = () => { sayStart.current = say.trim(); sayExample.current = undefined; setEdit('new'); };
  // What a sentence names is one press away: the script, the chat or the Bots behind it, its computer.
  const hrefsOf = (r: Listed): { script?: string; chat?: string } => {
    const at = r.place.here ? handle : r.place.sel;
    const script = r.src === 'exec' && scriptsLink?.kind === 'hub' && typeof r.ref.script === 'string' ? scriptsLinks.script(at, r.ref.script) : null;
    const chat = r.src === 'loop' && aiLink ? chatIn(r, { id: r.place.id, name: r.place.name }) : '';
    return { ...(script ? { script } : {}), ...(chat ? { chat } : {}) };
  };
  const placeHref = (place: Place) => (computersLink?.kind === 'hub' ? computerLinks.item(place.here ? handle : place.sel) : undefined);
  const phone = isPhone && calm;
  // Beside an opened schedule the lead is one line: the list keeps the room.
  const beside = selected !== undefined && roomy;
  const nothing = !!m && rows?.length === 0;
  const showAll = !calm || viewParam === 'all' || view.isFiltered;
  const chooseView = (v: 'next' | 'all', filter?: { status?: 'attention' | 'paused'; kind?: string }) => {
    if (v === 'all') {
      setViewParam('all');
      if (filter?.status) setStatusParam(filter.status);
      if (filter?.kind) setKindParam(filter.kind);
      return;
    }
    view.clearAll();
    setViewParam(undefined);
  };
  // The one press between the sentences and the table.
  const viewSwitch = rows?.length ? (
    <Button variant="ghost" onPress={() => chooseView(showAll ? 'next' : 'all')}>{t(!showAll ? 'bf.table' : phone || beside ? 'ah.next' : 'bf.back')}</Button>
  ) : null;
  const wentWrong = rows?.filter((r) => r.attention).length ?? 0;
  const places = new Set(rows?.map((r) => r.place.id)).size;
  const silent = elsewhere.filter((o) => o.failed).map((o) => o.place.name);
  // Answered only in part. Where all that is missing is saved web requests that stand still, nothing failed: said as that.
  const partly = elsewhere.filter((o) => o.model?.atLeast);
  const saves = (o: (typeof partly)[number]) => !!o.model?.unchecked.every((k) => o.model?.sources[k].saved);
  const halted = partly.filter(saves).map((o) => o.place.name);
  const lacking = partly.filter((o) => !saves(o)).map((o) => o.place.name);
  const short = !!m?.atLeast || silent.length > 0 || partly.length > 0;
  // A one-time timer whose time has come, and how it ended is not known (its file is being read, or could not be).
  const unsaid = (r: SchedRow) => r.sched.once !== undefined && r.last.k === 'unknown' && !('k' in r.next && r.next.k === 'expired');
  // The Bots' reports come from every computer of the list: theirs are whole only when the list is, and each has answered.
  const heard = elsewhere.some((o) => !o.model && !o.failed) ? null
    : !short && others.reports?.atLeast === false && !rows?.some(unsaid);
  // "What went wrong" while it is read: the same before the first answer and until the last one.
  const wrongWaits = <div className={a.wait}><Skeleton rows={6} /></div>;
  const names = (list: string[]) => new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).format(list);
  const reports = others.reports?.rows ?? [];
  // With schedules to list, the empty place does not say it.
  const lockedBand = locked && !nothing;
  const hasNotices = notes.length > 0 || orphans.length > 0 || signInShows || silent.length > 0 || partly.length > 0 || lockedBand;
  const notices = (
    <>
      {lockedBand ? <ShutOutBand size="table" computer={computerKey} /> : null}
      {signInShows ? <AgentSignIn comp={signInComp} state={signIn} place="own" need={t('n.agentSignedOut')} /> : null}
      {orphans.map(([k, op]) => (
        <Band key={k} tone="warn" size="table">
          <OpNote op={op} onCheck={() => void onCheck(op.row as SchedRow)} onDismiss={() => void onDismiss(op.row as SchedRow)} />
        </Band>
      ))}
      {notes.length > 0 ? <SourceSummary lines={notes} onAgain={() => data.refetch()} /> : null}
      {silent.length > 0 ? <RowNote>{t('ah.unread', { count: silent.length, names: names(silent) })}</RowNote> : null}
      {lacking.length > 0 ? <RowNote>{[names(lacking), t('st.incomplete')].join(' · ')}</RowNote> : null}
      {halted.length > 0 ? <RowNote>{[names(halted), t('line.curl_stopped')].join(' · ')}</RowNote> : null}
    </>
  );
  const table = (
          <DataTable
            label={t('title')}
            columns={columns}
            presentation="auto"
            view={view}
            search={t('search')}
            onRetry={() => void data.refetch()}
            onRefresh={refresh}
            onRowAction={openListed}
            {...(calm ? { fill: false } : {})}
            empty={empty}
            // While a source is unread the list may be missing schedules: the count says "At least", as the summary does.
            // Filtered, it says of how many: the filter hides the rest.
            countLabel={(n) => (rows && view.isFiltered && n < rows.length ? t('count.of', { shown: n, count: rows.length }) : (calm ? short : m?.atLeast) && n > 0 ? t('sum.atLeast', { count: n }) : t('count', { count: n }))}
            actions={entriesOf}
          />
  );
  const agentHint = <AgentHint page="schedules" facts={agentFacts} {...(agentOpen ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />;
  const moreMenu = headerMenu.length > 0 ? <ActionMenu label={t('action.more')} items={headerMenu} /> : null;
  // How many there are, at the head of the list. While a source or a computer is unread the number is only what was found.
  const counted = rows?.length ? (
    <span className={a.line}>
      {places > 1 ? t(short ? 'bf.leadOnAtLeast' : 'bf.leadOn', { count: rows.length, places }) : t(short ? 'bf.leadAtLeast' : 'bf.lead', { count: rows.length })}
      {/* Beside "What went wrong" its own number says it. */}
      {showAll && wentWrong > 0 && <> <button type="button" className={a.failed} onClick={() => chooseView('all', { status: 'attention' })}>{t('bf.wentWrong', { count: wentWrong })}</button></>}
    </span>
  ) : null;
  const lead = (
    <PageLead
      scene="schedules"
      {...(beside ? { low: true } : {})}
      title={t('title')}
      why={beside ? undefined : t('subtitle')}
      more={phone || beside ? moreMenu : <>{moreMenu}{agentHint}{viewSwitch}</>}
      // No schedule can be made on a computer that keeps the Hub out: the notice stands in the place of it.
      action={locked ? undefined : <Button variant="primary" icon="plus" aria-label={t('action.new')} onPress={openNew}>{t(phone ? 'ah.new' : 'action.new')}</Button>}
    >
      {beside || showAll || locked ? null : (
        <form className={a.say} onSubmit={(e) => { e.preventDefault(); openNew(); }}>
          <PixelSign name="ai" size={18} />
          <input aria-label={t('ah.say')} placeholder={t(phone ? 'ah.say' : 'ah.sayPh')} value={say} onChange={(e) => setSay(e.target.value)} />
          <IconButton type="submit" icon="send" size="sm" label={t('bf.sayGo')} />
        </form>
      )}
    </PageLead>
  );

  const page = (
      <ListDetailPage
        mode="side"
        emptyAsFrame
        inspectorWidth={520}
        storageKey="schedules"
        {...(calm ? {} : { header: header(summary) })}
        {...(!calm && (notes.length > 0 || orphans.length > 0 || signInShows || lockedBand)
          ? { toolbar: notices }
          : {})}
        list={calm ? (
          <div className={a.page}>
            {lead}
            {hasNotices && <div className={a.notices}>{notices}</div>}
            {nothing && shutState ? <Area sign="clock" title={t('ah.next')}>{shutState}</Area> : nothing ? (
              <Area sign="clock" title={t('ah.next')} {...(guideLink ? { foot: <TextButton onPress={() => followPageLink(guideLink, go)}>{t('empty.guide')}</TextButton> } : {})}>
                {m?.atLeast && !onlySaved ? <RowNote>{t('st.incomplete')}</RowNote> : null}
                <EmptyScene scene="schedules" title={t(short ? 'sum.lineNoneSoFar' : 'empty.title2', { name })} why={t('ah.emptyWhy')} />
                <div className={a.examples}><ThingTiles label={t('nw.ex')} items={EXAMPLES.map((e) => ({ id: e.id, sign: 'ai' as const, name: t(`nw.ex.${e.id}`), words: whenWords(t, e.when, mine), onPress: () => { sayExample.current = e.id; setEdit('new'); } }))} /></div>
              </Area>
            ) : !rows && data.isPending && !showAll ? (
              // In the shape of what comes: the two areas side by side.
              <Areas split="1-1">
                <Area sign="clock" title={t('ah.next')}><div className={a.wait}><Skeleton rows={6} /></div></Area>
                <Area sign="pulse" title={t('bf.wrong')}>{wrongWaits}</Area>
              </Areas>
            ) : showAll || !rows ? (
              <Area sign="list" title={t('ah.allView')} {...(counted ? { note: counted } : {})} {...(phone || beside ? { tools: viewSwitch } : {})}><div className={a.table}>{table}</div></Area>
            ) : (
              <Brief
                rows={rows}
                counted={counted}
                heard={heard}
                waits={wrongWaits}
                now={now}
                mine={mine}
                many={manyPlaces}
                narrow={!roomy}
                beside={beside}
                onReload={refresh}
                reports={reports}
                off={shell.computers.filter((c) => c.running === false && !c.making).map((c) => ({ id: c.id, name: c.name }))}
                opOf={(r) => (r.place.here ? ops.get(ok(r.key)) : undefined)}
                entries={entriesOf}
                onOpen={openListed}
                onRun={onRun}
                onCheck={(r) => void onCheck(r)}
                onDismiss={(r) => void onDismiss(r)}
                onAgain={onAgain}
                onAll={(filter) => chooseView('all', filter)}
                {...(botsLink?.kind === 'hub' ? { onReport: (key: string) => go(botsLinks.item(key)) } : {})}
                hrefsOf={hrefsOf}
                placeHref={placeHref}
                historyTick={historyTick}
              />
            )}
            {phone && <div className={a.agent}>{!showAll && viewSwitch}{agentHint}</div>}
          </div>
        ) : table}
        faq={calm ? { items: pageFaq(t).items } : undefined}
        detail={
          view.activeId === undefined ? null : current ? (
            <Detail
              key={computerKey}
              row={current}
              now={now}
              zone={zone}
              op={ops.get(ok(current.key))}
              askStop={question === 'stop-schedule' && !edit && !confirm}
              onRun={onRun}
              onPause={onPause}
              onEdit={onEdit}
              onDelete={onDelete}
              onCheck={(r) => void onCheck(r)}
              onDismiss={(r) => void onDismiss(r)}
              onAgain={onAgain}
              historyTick={historyTick + (runTicks[ok(current.key)] ?? 0)}
              {...(currentToScript ? { onScripts: currentToScript } : {})}
              {...agentOf(current)}
              logs={logsOf(current)}
              {...(computersLink && handle && !termNameCell ? { onZone: () => (computersLink.kind === 'hub' ? go(computerLinks.timezone(handle)) : followPageLink(computersLink, go)) } : {})}
            />
 ) : foreign ? (
            <EmptyState icon="schedules" title={labelText(t, foreign.label)} size="sm" action={<Button onPress={() => openListed(foreign)}>{t('ah.goTo', { name: foreign.place.name })}</Button>} />
          ) : m ? (
            <EmptyState icon="not-found" title={t('detail.notFound')} size="sm" />
          ) : null
        }
        // The open schedule's Edit and Run now: the inspector's sticky footer (none when it offers neither).
        detailFooter={view.activeId !== undefined && current && hasFooter(current) ? (
          <ScheduleFooter
            key={current.key}
            t={t}
            row={current}
            held={isHeld(currentOp)}
            {...(currentOp?.status === 'working' ? { workingAct: currentOp.act } : {})}
            onRun={() => onRun(current)}
            onEdit={() => onEdit(current)}
          />
        ) : undefined}
      />
  );

  return (
    <>
      {calm ? <div className={a.frame}>{page}</div> : page}
      {editing && editing !== 'new' && (
        <Editor
          key={editKey}
          target={editing}
          {...windowProps}
          onSave={(d, expr, row) => void onSave({ row, name: d.name, command: d.command, schedule: expr, runAs: d.runAs })}
        />
      )}
      {editing === 'new' && (
        <New
          key={editKey}
          name={name}
          {...(sayStart.current ? { start: sayStart.current } : {})}
          {...(sayExample.current ?{ example: sayExample.current } : {})}
          {...windowProps}
          {...(sentNew ? { sent: sentNew } : {})}
          {...(savedNew ? { saved: { ...(savedRow ? { row: savedRow } : {}), ...(savedNew.words ? { words: savedNew.words } : {}) } } : {})}
          onSave={(a, words) => void onSave({ row: null, ...a }, words)}
          onShow={(row) => {
            windowProps.onClose();
            view.open(row.key);
          }}
          {...(scriptsLink ? { onScripts: () => followPageLink(scriptsLink, go) } : {})}
          {...(aiLink?.kind === 'hub' ? { onOpenChat: () => go(NEW_LOOP) } : {})}
          {...(onAskSend && onAskPanel ? { onAskSend, onAskPanel } : {})}
          {...(botsLink ? { onBots } : {})}
        />
      )}
      <ConfirmDialog sign="schedule" overlayId="schedules-confirm" confirmIcon={confirm?.kind === 'loop' ? 'play' : 'trash'}
        isOpen={!!confirmRow}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === 'loop' ? t('c.loopTitle', { name: confirmName }) : t('c.delTitle', { name: confirmName })}
        body={confirm?.kind === 'loop' ? t(confirmRow?.confirm === 'resume' ? 'c.loop.resume' : 'c.loop.once') : t('c.delBody')}
        confirmLabel={confirm?.kind === 'loop' ? t('action.runNow') : t('action.delete')}
        tone={confirm?.kind === 'loop' ? 'default' : 'danger'}
        onConfirm={onConfirm}
      />
    </>
  );
}

