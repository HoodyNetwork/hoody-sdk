// The schedules page: everything that runs by time on the selected computer, in one list with its next
// run and last result. The selection, the filter and the search live in the URL, so Back and deep
// links work. Commands and web requests can be created or edited here; scripts, agent timers and loops
// are changed where they were made.
import {
  ActionMenu, AgentHint, Band, Button, CellLines, Disclosure, Row, RowNote, Stack, ConfirmDialog, DataTable, Drawing, EmptyState, FirstUseState, Icon, ListDetailPage, RestartLine, Switch, Tag, ComputerRequired, LinkedComputerPage, useLinkedComputer, TextButton, When, artSchedule, askOn, createColumnHelper, followPageLink, showToast, startAgentConversation, useAskDock, useDataView, useGo, useMedia, usePageLink, useSearchParam, type MenuEntry, type Presentation, useStrings, type AskStartOutcome,
} from '@kit';
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { capture, chooseComputer, computerDisplayState, computerSel, useAgentScopeFacts } from '@core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { type ActArgs, type ActResult, type SaveArgs, dismissAct, dismissSave, holdAct, holdSave, realmNow, settleAct, settleSave, useAct, useComputer, useComputerKey, useSave, useSchedules, useStartWebRequests } from './data';
import { useScheduleFailAlert } from './failAlert';
import { KIND_FILTERS, type SchedRow, type SourceKey, SHOW_FILTERS, SOURCE_KEYS, actFor, attentionRank, chatIn, commandOf, confirmStands, countCreated, createBaseline, createProven, editProven, model, nextAt, proofOf, searchWords, statusOf } from './logic';
import { links as botsLinks } from '../bots/links';
import { links as scriptsLinks } from '../scripts/links';
import { Detail } from './parts/Detail';
import { Editor } from './parts/Editor';
import { LastPill } from './parts/LastPill';
import { NameCell, NextCell, NextLine, ScheduleCell, termNameCell } from './parts/NameCell';
import { New } from './parts/New';
import type { AiChoice, Made } from './parts/NewParts';
import { SummaryLine } from './parts/SummaryLine';
import { OpNote } from './parts/OpNote';
import { useListRetry } from './parts/listRetry';
import { isHeld, onOffUnknown, opsStore, savedArgs, useOps } from './parts/ops';
import { ScheduleFooter, hasFooter, rowEntries } from './parts/RowActions';
import { EMPTY_ACTION_FOCUSED } from './parts/stateFocus';
import { type Zone, agoText, labelText, lastShort, lastTone, nextShort, ruleZone, scheduleText, sourceNote, whenText, zoneOf } from './parts/words';
import s from './parts/SummaryLine.module.css';
import strings from './strings.en.json';

const col = createColumnHelper<SchedRow>();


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
      else if (res.outcome === 'not_sent') opsStore.patch(ok(row.key), { status: 'refused', ...(res.code === 'HELD_BY_OTHER' ? { code: res.code } : {}) });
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
        const was = capture().target;
        const name = computer.data?.name ?? '';
        void startAgentConversation({
          text,
          source: t('title'),
          model: ai.model,
          level: ai.level,
          onStart: (o) => {
            if (onStart(o) || o !== 'notSent') return;
            showToast({
              // noDetails: a start that did not leave carries no rejection (kit startAgentConversation tells only notSent).
              title: t('new.agentLate', { computer: name }),
              body: t('new.agentLateBody'),
              tone: 'error',
              action: {
                label: t('new.agentLateGo'),
                onAction: () => {
                  if (was && capture().target?.container.id !== was.container.id) {
                    chooseComputer({ id: was.container.id, project_id: was.project.id, ...(was.container.server_name !== undefined ? { server_name: was.container.server_name } : {}) });
                  }
                  dock.open({ text, source: t('title'), ...(was ? { computer: was.container.id } : {}) });
                },
              },
            });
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

  const saveKey = (target: 'new' | SchedRow | undefined): string => ok(`save:${target === 'new' || !target ? 'new' : target.key}`);
  const onSave = useCallback(
    async (d: Omit<SaveArgs, 'computer'>, words?: Made) => {
      const row = d.row;
      const expr = d.schedule;
      const key = ok(`save:${row ? row.key : 'new'}`);
      if (isHeld(opsStore.get(key))) return;
      const args: SaveArgs = { ...d, computer: computerKey };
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
      if (!row) {
        const base = await data.refetch();
        before = createBaseline(base.data, { user: d.runAs, schedule: expr, command: d.command, name: d.name, ...(d.web ? { web: d.web } : {}) });
      }
      if (computerNow.current !== computerKey) {
        // The context changed during the read: nothing was sent, and the held key is for the old computer.
        opsStore.clear(key);
        end({ busy: false, outcome: 'not_sent' });
        return;
      }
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
    [save, data, closeEdit, computerKey, ok],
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

  // A held change's note (words and Check again) needs the room: only a listed row of this computer that holds one (ops
  // are kept across computers, a held save shows in its editor, and a kept failed/not-sent note fits the narrow width).
  const noteShown = !!m?.rows.some((r) => isHeld(ops.get(ok(r.key))));
  // In the full-width list, time leads. The same data view keeps sorting, selection and paging
  // when switching to columns. A narrow rail keeps the next run underneath the name.
  const [layout, setLayout] = useState<Presentation>('cards');
  const [selected] = useSearchParam('sel');
  const wide = useMedia('(min-width: 960px)');
  const chooseLayout = !termNameCell && wide && !selected;
  const timeline = chooseLayout && layout === 'cards';
  const columns = useMemo(
    () => [
      col.accessor((r) => nextAt(r), {
        id: 'next',
        header: t('col.next'),
        meta: { width: '202px', priority: 1, list: timeline ? 'lead' : false, listWraps: timeline, wraps: true },
        cell: (c) => {
          return <NextCell row={c.row.original} now={now} zone={zone} />;
        },
      }),
      col.accessor((r) => labelText(t, r.label), {
        id: 'name',
        header: t('col.name'),
        meta: { pinned: true, list: 'primary', wraps: true, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          if (termNameCell) return termNameCell({ attention: !!r.attention, attentionLabel: t('f.attention'), name: labelText(t, r.label), after: <Tag>{t(`kind.${r.src}` as 'kind.cron')}</Tag> });
          return <NameCell row={r} showKind={!timeline}>{labelText(t, r.label)}</NameCell>;
        },
      }),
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
          return op ? <OpNote op={op} compact narrow={!timeline} onCheck={() => void onCheck(r)} onDismiss={() => void onDismiss(r)} /> : null;
        },
      }),
      col.accessor((r) => scheduleText(t, r, ruleZone(zone, r, now)), {
        id: 'schedule',
        header: t('col.schedule'),
        meta: { width: '190px', priority: 3, list: 'meta', wraps: true },
        cell: (c) => {
          return <ScheduleCell row={c.row.original} inset={timeline} withKind={timeline}>{c.getValue()}</ScheduleCell>;
        },
      }),
      col.display({
        id: 'nextList',
        header: t('col.next'),
        enableHiding: false,
        meta: { list: timeline ? false : 'meta', table: false, listWraps: true },
        cell: (c) => {
          return <NextLine row={c.row.original} now={now} zone={zone} />;
        },
      }),
      col.accessor((r) => attentionRank(r), {
        id: 'last',
        header: t('col.last'),
        meta: { width: noteShown ? '346px' : '182px', priority: 1, list: false, wraps: true }, // 346: Check again as a chip button
        cell: (c) => {
          const r = c.row.original;
          const op = ops.get(ok(r.key));
          if (op) return <OpNote op={op} compact onCheck={() => void onCheck(r)} onDismiss={() => void onDismiss(r)} />;
          const stamp = r.last.at != null && r.last.k !== 'started' && r.last.k !== 'ended_at'
            ? whenText(t, r.last.at, now, zone, r.sched.zone) : null;
          const badge = <LastPill fullWidth tone={lastTone(r.last)}>{lastShort(t, r.last, (at) => whenText(t, at, now, zone, r.sched.zone))}</LastPill>;
          return stamp && !termNameCell ? <CellLines>{badge}<RowNote><When at={r.last.at!} text={stamp} /></RowNote></CellLines> : badge;
        },
      }),
      col.display({
        id: 'lastList',
        header: t('col.last'),
        enableHiding: false,
        meta: { list: 'status', table: false },
        cell: (c) => {
          const r = c.row.original;
          const rel = timeline && r.last.at != null && r.last.k !== 'started' && r.last.k !== 'ended_at'
            ? agoText(r.last.at, now, zoneOf(zone, r.sched.zone))
            : null;
          const badge = <LastPill tone={lastTone(r.last)}>{lastShort(t, r.last, (at) => whenText(t, at, now, zone, r.sched.zone))}</LastPill>;
          return timeline && !termNameCell ? (
            <span className={s.lastInline}>
              {badge}
              {rel && <RowNote><When at={r.last.at!} text={rel} /></RowNote>}
            </span>
          ) : badge;
        },
      }),
      col.display({
        id: 'on',
        header: t('col.on'),
        meta: { width: '64px', align: 'end', priority: 1, list: timeline ? 'tail' : false },
        cell: (c) => {
          const r = c.row.original;
          const canToggle = r.can.pause;
          if (timeline) {
            if (!canToggle) {
              const why = r.src === 'exec' ? t('on.inScripts') : r.src === 'raw' ? t('detail.readOnly') : undefined;
              return why ? <span className={s.tailSlot} role="img" aria-label={why} /> : <span className={s.tailSlot} aria-hidden="true" />;
            }
            if (onOffUnknown(ops.get(ok(r.key)))) return <span className={s.tailSlot}><Icon name="hourglass" size="sm" label={t('on.unknown')} /></span>;
            const name = labelText(t, r.label);
            return (
              <span className={s.tailSlot}>
                <Switch aria-label={r.paused ? t('action.resumeName', { name }) : t('action.pauseName', { name })} label="" isSelected={!r.paused} isDisabled={isHeld(ops.get(ok(r.key)))} onChange={(on) => onPause(r, on)} />
              </span>
            );
          }
          // Table mode: a script or hand-written line carries a mark with its reason, never an empty cell.
          if (!canToggle) return r.src === 'exec' ? <Icon name="minus" size="sm" label={t('on.inScripts')} /> : r.src === 'raw' ? <Icon name="minus" size="sm" label={t('detail.readOnly')} /> : null;
          if (onOffUnknown(ops.get(ok(r.key)))) return <Icon name="hourglass" size="sm" label={t('on.unknown')} />;
          const name = labelText(t, r.label);
          return <Switch aria-label={r.paused ? t('action.resumeName', { name }) : t('action.pauseName', { name })} label="" isSelected={!r.paused} isDisabled={isHeld(ops.get(ok(r.key)))} onChange={(on) => onPause(r, on)} />;
        },
      }),
    ],
    [t, now, zone, ops, ok, onCheck, onDismiss, onPause, noteShown, timeline],
  );

  const view = useDataView<SchedRow>({
    rows: m?.rows,
    columns,
    getRowId: (r) => r.key,
    pageSize: 50,
    search: (r) => searchWords(r, `${labelText(t, r.label)} ${scheduleText(t, r)}`),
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
    ],
    sort: 'next',
    isLoading: data.isPending,
    error: data.error,
  });
  const current = m?.rows.find((r) => r.key === view.activeId);
  const currentToScript = current ? onScriptsFor(current) : undefined;
  // A held action whose schedule left the list (deleted, or gone from a later read) keeps its note, with Check and Dismiss.
  const orphans = [...ops.entries()].filter(
    ([k, op]) => !!m && op.row && k.startsWith(`${computerKey}\u0001`) && isHeld(op) && op.status === 'unknown' && !m?.rows.some((r) => ok(r.key) === k),
  );

  // ── Page ────────────────────────────────────────────────────────────────────────────

  const name = computer.data?.name ?? '';
  const headerMenu: MenuEntry[] = [
    ...(computersLink ? [{ id: 'computers', label: t('menu.computers'), icon: 'computer' as const, onAction: () => followPageLink(computersLink, go) }] : []),
    ...(programsLink && m && m.programsRunning > 0
      ? [{ id: 'programs', label: t('menu.programs', { count: m.programsRunning }), icon: 'apps' as const, onAction: () => followPageLink(programsLink, go) }]
      : []),
  ];
  const header = (summary?: React.ReactNode) => ({
    title: t('title'),
    subtitle: t('subtitle'),
    ...(summary ? { context: summary } : {}),
    actions: <AgentHint page="schedules" facts={agentFacts} />,
    ...(headerMenu.length > 0 ? { menu: <ActionMenu label={t('action.more')} items={headerMenu} /> } : {}),
    // The empty state owns New schedule. A filter with no matches keeps the header action.
    ...(!m || m.rows.length || view.isFiltered || data.error ? { primary: { label: t('action.new'), icon: 'plus' as const, onPress: () => setEdit('new') } } : {}),
  });

  // A page without a running computer draws the shared state as Programs, Tunnels and Logs do: the centred card under the header.
  const stateHeader = { title: t('title'), subtitle: t('subtitle') };

  // No computer chosen: "none" only on a known list. A list still loading reads as loading; one not loaded says
  // so, with Try again, never "No computer selected".
  const chosen = !!computer.data;
  const listRetry = computer.retry;
  if (!chosen && (computer.read === 'unknown' || (computer.read === 'loading' && askedAgain))) {
    return (
      <ComputerRequired
        state="failed"
        header={stateHeader}
        title={t('st.title.computersUnknown')}
        body={t('st.computersUnknown')}
        {...(listRetry ? { onRetry: () => retryList(listRetry) } : {})}
        retrying={computer.read === 'loading'}
      />
    );
  }
  if (!chosen && computer.read === 'loading') {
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
    return <ComputerRequired state="none" header={stateHeader} title={t('st.title.noComputer')} body={t('st.pick')} />;
  }
  // An editor opened while it ran stays open over the list as last read, also before the first read has answered: what was typed is
  // not lost with the computer.
  const stopped = !!computer.data && computer.data.status.toLowerCase() !== 'running';
  if (computer.data && stopped && !(editing && (m || editorUp.current === shownKey))) {
    return <ComputerRequired state="stopped" lifecycle={computer.data.lifecycle ?? computerDisplayState(computer.data.status)} header={stateHeader} name={name} title={t('st.title.stopped')} body={t('st.stopped', { name })} />;
  }

  const errCode = (data.error as { kind?: string } | null | undefined)?.kind;
  if (data.error && !m) {
    // A refusal keeps the page's own words ("doesn't let the Hub in"), whoever refused: never "sign in again".
    // The list pane's read-failure state, in the same full-width card frame as the other whole-page states.
    const refused = t('st.private', { name });
    return (
      <ListDetailPage
        emptyAsFrame
        header={stateHeader}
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
  }

  editorUp.current = shownKey;

  // A signed-out agent gets the shared sign-in box below in place of its line, when this session may sign it in (else the line
  // stays, and the box's shared-access note says who can). A stopped Curl's line says that its schedules can't be listed (sourceNote), and offers Start only when saved web requests wait for it.
  const signInOwnsLoop = loopOut && signIn.offered;
  // The box while the agent is signed out, and its result (signed in, may have been) after the loops answer again.
  const signInShows = loopOut || signIn.shown !== null;
  const notes: SourceLine[] = m ? SOURCE_KEYS.flatMap((k) => {
    if (k === 'loop' && signInOwnsLoop) return [];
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
  const summary = m && (m.total > 0 || m.atLeast) ? (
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
  const empty = m && m.atLeast ? (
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
  );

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
    ? <ComputerRequired inline line state="stopped" lifecycle={computer.data.lifecycle ?? computerDisplayState(computer.data.status)} name={name} title={t('st.title.stopped')} />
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
    onClose: () => {
      setSaving({ key: '', busy: false });
      closeEdit();
    },
  };
  const sentNew = editOp?.status === 'unknown' ? (savedArgs.get(editKey)?.words as Made | undefined) : undefined;
  const savedNew = editing === 'new' && editSaving.saved?.opening === editShown.current ? editSaving.saved : undefined;
  const savedRow = savedNew?.made ? m?.rows.find((r) => r.key === savedNew.made) : undefined;

  return (
    <>
      <ListDetailPage
        mode="side"
        emptyAsFrame
        inspectorWidth={520}
        storageKey="schedules"
        header={header(summary)}
        {...(notes.length > 0 || orphans.length > 0 || signInShows
          ? {
              toolbar: (
                <>
                  {signInShows ? <AgentSignIn comp={signInComp} state={signIn} place="own" need={t('n.agentSignedOut')} /> : null}
                  {orphans.map(([k, op]) => (
                    <Band key={k} tone="warn" size="table">
                      <OpNote op={op} onCheck={() => void onCheck(op.row as SchedRow)} onDismiss={() => void onDismiss(op.row as SchedRow)} />
                    </Band>
                  ))}
                  {notes.length > 0 ? <SourceSummary lines={notes} onAgain={() => data.refetch()} /> : null}
                </>
              ),
            }
          : {})}
        list={
          <DataTable
            label={t('title')}
            columns={columns}
            presentation={timeline ? 'list' : 'auto'}
            {...(chooseLayout ? {
              presentChoice: {
                value: layout,
                onChange: setLayout,
                items: [{ id: 'cards' as const, icon: 'clock' as const, label: t('mode.timeline') }, { id: 'list' as const, icon: 'menu' as const, label: t('mode.table') }],
              },
            } : {})}
            view={view}
            search={t('search')}
            onRetry={() => void data.refetch()}
            onRefresh={() => {
              setHistoryTick((n) => n + 1);
              void data.refetch();
            }}
            onRowAction={(r) => view.open(r.key)}
            empty={empty}
            // While a source is unread the list may be missing schedules: the count says "At least", as the summary does.
            countLabel={(n) => (m?.atLeast && n > 0 ? t('sum.atLeast', { count: n }) : t('count', { count: n }))}
            actions={(r) => {
              const toScript = onScriptsFor(r);
              return rowEntries(t, r, isHeld(ops.get(ok(r.key))), { onRun: () => onRun(r), onPause: () => onPause(r, r.paused), onEdit: () => onEdit(r), onDelete: () => onDelete(r), ...(toScript ? { onScripts: toScript } : {}), ...agentOf(r) });
            }}
          />
        }
        detail={
          view.activeId === undefined ? null : current ? (
            <Detail
              key={computerKey}
              row={current}
              now={now}
              zone={zone}
              op={ops.get(ok(current.key))}
              onRun={onRun}
              onPause={onPause}
              onEdit={onEdit}
              onDelete={onDelete}
              onCheck={(r) => void onCheck(r)}
              onDismiss={(r) => void onDismiss(r)}
              historyTick={historyTick + (runTicks[ok(current.key)] ?? 0)}
              {...(currentToScript ? { onScripts: currentToScript } : {})}
              {...agentOf(current)}
            />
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
          {...windowProps}
          {...(sentNew ? { sent: sentNew } : {})}
          {...(savedNew ? { saved: { ...(savedRow ? { row: savedRow } : {}), ...(savedNew.words ? { words: savedNew.words } : {}) } } : {})}
          onSave={(a, words) => void onSave({ row: null, ...a }, words)}
          onShow={(row) => {
            windowProps.onClose();
            view.open(row.key);
          }}
          {...(scriptsLink ? { onScripts: () => followPageLink(scriptsLink, go) } : {})}
          {...(onAskSend && onAskPanel ? { onAskSend, onAskPanel } : {})}
          {...(botsLink ? { onBots } : {})}
        />
      )}
      <ConfirmDialog overlayId="schedules-confirm" confirmIcon={confirm?.kind === 'loop' ? 'play' : 'trash'}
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

