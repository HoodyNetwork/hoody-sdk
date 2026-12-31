// The open task (`?tab=work&wsel=<session id>`, or `?wsel=` over the Messages tab from the background line's panel): its live
// conversation in a large end drawer, opened from its row on the Tasks tab (title, row, Enter), from the panel and from a saved
// address. It never sends anything on open: reading it holds the task's own conversation, nothing else.
//
// Contract, in plain words:
//   - A task's conversation is an ordinary session of the BOT's computer's agent, in the Bot's realm, wherever the task runs
//     (data.ts taskHome). The drawer holds that one conversation (the kit's active source, as the Board's conversation tile does)
//     only while it is shown: closed, or replaced for a while by the Message form, it holds nothing.
//   - Approvals and questions are decided in the conversation's own cards, each on its own request; nothing here decides from a
//     row's summary. When the conversation cannot be opened here, what it waits on shows as text only, with Open in AI. While
//     the Bot's Allow everything is off, each approval card also offers it ("Allow everything for this Bot's tasks…", the kit
//     GateAllowAll offer): that only opens the setting itself (Settings > Behaviour, BotPane openAllowSetting), where it is
//     changed and confirmed; the card's request is not decided by it.
//   - The facts (kit Facts, one line): where it runs, where its chat lives when that is another computer, when it started; and,
//     until the conversation says the state with authority (task.logic conversationSaysState: read from its computer, not a
//     saved copy, not catching up, its turn facts confirmed by the agent; then its own cards and working row say it, newer
//     than the list), the task's state as the list last read it, what it does now and its last report; its last report also
//     once it is idle or finished. A task that left the open list while shown says so above its facts while it is looked for
//     among the finished ones (WorkTab).
//   - Open in AI goes to the same conversation on the AI page (chatLink on the Bot's computer and realm), in this tab; it never
//     switches the top bar's computer. Without the AI page, or without the Bot's computer, there is no link.
//   - Message and Stop are the Tasks tab's own (the Bot passes a message on; Stop asks first). A finished task has neither.
//   - A task the last read did not prove open (kept while it is looked for, or shown from a list whose refresh failed) is shown
//     read only: no Message, Stop or Allow everything, and its conversation decides and answers nothing new (readOnlySource.ts);
//     a decision already sent can still be checked.
//   - The read's states are the kit's (SubSection state): opening, failed (with the read's error and Try again), not among the
//     finished tasks read so far (with Search older tasks), and a task this Bot does not list (open or finished, all read).
import {
  Button, ChatExport, ChatLinkHost, Drawer, Facts, GateAllowAll, GateAsker, Link, LinkButton, Notice, SessionView, Spinner, StatusPill, SubSection, formatDateTime, useActiveConversationHold,
  useEditing, useGo, useSizeClass, useStrings, type ActiveSource, type BotHome, type ConvRef, type Fact, type Translate,
} from '@kit';
import { runLine, runsElsewhere, type RunView } from '@ask/io';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useBoardAdd } from '../../board/useBoardAdd';
import { computerTarget, useTaskComputer, type Delegate } from '../data';
import { conversationSaysState, stateWordOf, taskLineOf } from '../task.logic';
import strings from '../strings.en.json';
import fileStrings from './Files.strings.en.json';
import { MadeNames, useMadeOf } from './MadeOf';
import { useReadOnlySource } from './readOnlySource';
import { TaskReport } from './TaskReport';
import { reportOf } from './taskReport.pure';
import { runWords, STATE_KEY, taskLineWords, taskTitle } from './taskWords';
import s from './tasks.module.css';

type T = Translate<typeof strings>;

/** Where the open task's read stands: found, still being looked for, the read failed, not among the finished tasks read so far
 *  (older ones are left: the person may search them), or this Bot has no such task (every finished task was read). */
export type TaskLookup = 'found' | 'opening' | 'failed' | 'older' | 'missing';

export interface TaskViewProps {
  /** The task asked for (`wsel`); undefined: no task is open. */
  sessionId: string | undefined;
  /** False while another drawer replaces it (the task's Message form, Settings): it stays asked for, holds nothing, draws nothing. */
  shown: boolean;
  task: Delegate | undefined;
  lookup: TaskLookup;
  /** The failed read's error (lookup 'failed'), for the kit's details; absent when the read that failed carried none. */
  error?: unknown;
  botName: string;
  /** Where the task runs, in words (a computer's name, "Another computer"). */
  runsOn: string;
  /** Where the task's chat lives, when that is not where it runs (the Bot's computer); null when it is the same. */
  chatOn: string | null;
  /** The task's conversation's place (the Bot's computer and realm); null until known. */
  home: BotHome | null;
  /** The same conversation on the AI page; '' for none. */
  aiHref: string;
  onClose: () => void;
  onRetry: () => void;
  /** Reads older finished tasks for this one (lookup 'older'). */
  onSearchOlder?: (() => void) | undefined;
  /** The task left the open list while shown and is being looked for among the finished ones: its facts are the last ones
   *  read, said so above them. */
  leaving?: boolean;
  /** The task is shown from a list whose last refresh failed: its facts are the last ones read, said so above them (and the Tasks
   *  tab offers nothing that acts on it). */
  stale?: boolean;
  /** Opens the task's Message form; absent for a finished task. */
  onMessage?: (() => void) | undefined;
  /** Opens the task's Stop confirm; absent for a finished task. */
  stop?: { onPress: () => void; isDisabled: boolean; disabledReason?: string | undefined } | undefined;
  /** What the last Stop left to settle (its answer lost, with Check again; or refused), said first whatever the task's state. */
  stopNote?: ReactNode;
  /** The time now, for how long a step has run. */
  now: number;
  /** When the list the task is shown from was last read (epoch ms): said with its facts while its conversation can't be shown. */
  readAt?: number | undefined;
  /** Opens the Bot's Allow everything setting (offered on the conversation's approval cards); undefined: not on offer. */
  allowAll?: (() => void) | undefined;
}

/** The kit's wider-choice offer under a plain name the page-anatomy walk reads as a provider (as the AI page's). */
const AllowAllProvider = GateAllowAll.Provider;
const AskerProvider = GateAsker.Provider;


const TONE = { working: 'ok', waiting: 'accent', question: 'accent', needsYou: 'accent', idle: 'neutral', stopping: 'info', closed: 'neutral' } as const;

export function TaskView(p: TaskViewProps) {
  const t = useStrings(strings);
  // Try again on a conversation that could not be opened: a new hold asks for it again.
  const [tries, setTries] = useState(0);
  const task = p.lookup === 'found' ? p.task : undefined;
  const finished = task?.state === 'closed';
  const actions = task && !finished && (p.onMessage || p.stop) ? (
    <>
      {p.onMessage && <Button variant="secondary" onPress={p.onMessage}>{t('task.message')}</Button>}
      {p.stop && <Button variant="secondary" isDisabled={p.stop.isDisabled} disabledReason={p.stop.disabledReason} onPress={p.stop.onPress}>{t('work.stopMenu')}</Button>}
    </>
  ) : undefined;
  return (
    <Drawer
      overlayId="bots-task-view"
      resizeKey="bots-task"
      size="lg"
      isOpen={p.sessionId !== undefined && p.shown}
      onOpenChange={(o) => !o && p.onClose()}
      title={task ? taskTitle(task, t) : t('task.view.title')}
      subtitle={task ? t('task.view.subtitle', { bot: p.botName }) : undefined}
      actions={task ? <>
        {p.home?.at ? <ChatExport size="sm" chats={[{ target: computerTarget(p.home.at.id), realm: p.home.realm, id: task.sessionId,
          kind: 'task', title: taskTitle(task, t), bot: p.botName }]} /> : null}
        {p.aiHref ? <LinkButton size="sm" href={p.aiHref} iconEnd="arrow-right">{t('task.view.openAI')}</LinkButton> : null}
      </> : undefined}
      cancel={false}
      {...(actions ? { secondary: actions } : {})}
    >
      {/* Over an open task's view it stands in the view itself (Body), which takes the drawer's whole height. */}
      {task ? null : p.stopNote}
      {p.lookup === 'opening' ? (
        <SubSection title={t('task.view.conversation')} state={{ kind: 'loading', rows: 4 }} />
      ) : p.lookup === 'failed' ? (
        <SubSection title={t('task.view.conversation')} state={{ kind: 'failed', error: p.error, onRetry: p.onRetry }} />
      ) : p.lookup === 'older' ? (
        <SubSection title={t('task.view.conversation')} state={{
          kind: 'notHere', icon: 'programs', title: t('task.view.older'), body: t('task.view.olderBody'),
          action: { id: 'search-older', label: t('task.view.searchOlder'), onPress: () => p.onSearchOlder?.() },
        }} />
      ) : !task ? (
        <SubSection title={t('task.view.conversation')} state={{ kind: 'notHere', icon: 'programs', title: t('task.view.missing'), body: t('task.view.missingBody') }} />
      ) : (
        <Body key={tries} {...p} task={task} t={t} onReopen={() => setTries((n) => n + 1)} />
      )}
    </Drawer>
  );
}

function Body({ task, t, stopNote, botName, runsOn, chatOn, home, aiHref, now, shown, allowAll, leaving = false, stale = false, readAt, onReopen }: TaskViewProps & { task: Delegate; t: T; onReopen: () => void }) {
  const go = useGo();
  const runs = useTaskComputer(task.computerId, home?.at);
  const boardAdd = useBoardAdd(runs);
  const tf = useStrings(fileStrings);
  const madeCount = useMadeOf(task.sessionId);
  const word = stateWordOf(task);
  const finished = task.state === 'closed';
  const line = taskLineWords(taskLineOf(task), t, now);
  const ref = useMemo<ConvRef | null>(() => (home && home.at && task.sessionId ? { computer: home.computer, realm: home.realm, sid: task.sessionId } : null), [home, task.sessionId]);
  // Held only while the drawer is shown: replaced by the Message form, nothing is read.
  const { source, opening } = useActiveConversationHold(shown ? ref : null, home?.at ?? null);
  // A kept, out-of-date or finished task's conversation is read only (Live, useReadOnlySource); the same conversation, held as before.
  const readOnly = leaving || stale || finished;
  const report = useMemo(() => (task.lastReport ? reportOf(task.lastReport, { title: task.title, short: true }) : null), [task.lastReport, task.title]);
  const warn = TONE[word] === 'accent';
  const live = Boolean(source && home?.at);
  // The conversation's word on the state, once it has authority (conversationSaysState): then it is newer than the list.
  const said = useSyncExternalStore(
    useCallback((fn: () => void) => (source ? source.subscribe(fn) : () => undefined), [source]),
    () => (source ? conversationSaysState(source.snapshot()) : false),
  );
  const authoritative = live && said;
  const facts: Fact[] = [
    // The state as the list read it, until the conversation is read: then its own cards and working row say it, newer.
    ...(!authoritative || finished ? [{ label: t('task.view.factState'), value: <StatusPill tone={TONE[word]} {...(warn ? { icon: 'warn' as const } : { dot: true })}>{t(STATE_KEY[word])}</StatusPill> }] : []),
    { label: t('task.view.factRunsOn'), value: runsOn },
    ...(chatOn ? [{ label: t('task.view.factChatOn'), value: chatOn }] : []),
    ...(task.startedAt ? [{ label: t('task.view.factStarted'), value: formatDateTime(task.startedAt) }] : []),
    // What it is doing as the list read it, until the conversation is read (then its own working row says it).
    ...(!authoritative && line && (task.state === 'working' || task.state === 'waiting') ? [{ label: t('task.view.factNow'), value: line, wide: true }] : []),
    // Its last report: always once it is idle or finished, and while the conversation does not say more. No way to the task: this is it.
    ...((finished || task.state === 'idle' || !authoritative) && report ? [{ label: t('task.view.lastReport'), value: <TaskReport report={report} id={`task:${task.sessionId}`} title={taskTitle(task, t)} href={null} ending />, wide: true }] : []),
    ...(madeCount > 0 ? [{ label: tf('facts'), value: <MadeNames taskId={task.sessionId} />, wide: true }] : []),
    // The last workflow it ran, with the way to that run's page (which shows the top bar's computer only).
    ...(task.lastRun ? [{ label: t('task.view.lastRun'), value: <LastRun run={task.lastRun} home={home} />, wide: true }] : []),
    // With no conversation to show, the facts are all there is: when they were read.
    ...(!live && !opening && readAt ? [{ label: t('task.view.factReadAt'), value: formatDateTime(new Date(readAt).toISOString()) }] : []),
  ];
  return (
    <div className={s.view}>
      {stopNote}
      {leaving ? <Notice level="calm" inline>{t('task.view.leaving')}</Notice> : stale ? <Notice level="warn" inline>{t('bg.stale')}</Notice> : null}
      <Facts layout="line" label={t('task.view.title')} items={facts} />
      {source && live && home?.at ? (
        <ChatLinkHost value={{ chat: home.at, runs, realm: home.realm, openHub: go, boardAdd }}>
          <AllowAllProvider value={allowAll && !finished && !readOnly ? { label: t('allow.cardAll'), onPress: allowAll } : null}>
            {/* Its cards name the Bot that asks, as the same card among the Bot's messages does (TaskAskCard). */}
            <AskerProvider value={{ name: botName, why: t('allow.taskWhy') }}>
              <Live botName={botName} source={source} readOnly={readOnly} />
            </AskerProvider>
          </AllowAllProvider>
        </ChatLinkHost>
      ) : opening ? (
        <div className={s.opening}><Spinner size="lg" label={t('task.view.openingChat')} /></div>
      ) : ref ? (
        // Its place is known, so it can be asked for again (Open in AI stays in the header).
        <SubSection
          title={t('task.view.conversation')}
          state={{ kind: 'notHere', icon: 'info', title: t('task.view.noLive'), body: t('task.view.noLiveBody'), action: { id: 'task-reopen', label: t('action.tryAgain'), onPress: onReopen } }}
        />
      ) : aiHref ? (
        <SubSection
          title={t('task.view.conversation')}
          state={{ kind: 'notHere', icon: 'info', title: t('task.view.noLive'), body: t('task.view.noLiveBody'), action: { id: 'task-open-ai', label: t('task.view.openAI'), href: aiHref, icon: 'arrow-right' } }}
        />
      ) : (
        <SubSection title={t('task.view.conversation')} state={{ kind: 'notHere', icon: 'info', title: t('task.view.noLive'), body: t('task.view.noLiveBody') }} />
      )}
    </div>
  );
}

function LastRun({ run, home }: { run: RunView; home: BotHome | null }) {
  const { link } = runLine(run, home?.realm);
  return <>{runWords(run)}{link && home?.at && !runsElsewhere(home.at.id) ? <> <Link variant="nav" href={link.href}>{link.label}</Link></> : null}</>;
}

/** The live conversation: the kit's own view of it, watched at focused priority while shown; an arriving approval never takes
 *  focus from a field the person is typing in (a gate card's reason, a field elsewhere in the drawer). `readOnly`: the same
 *  conversation (never dropped and redrawn), its actions refused (useReadOnlySource). */
function Live({ botName, source, readOnly }: { botName: string; source: ActiveSource; readOnly: boolean }) {
  const [sizeRef, size] = useSizeClass<HTMLDivElement>('m');
  useEffect(() => { source.watch('stream', 'focused'); }, [source]);
  const { source: shownSource } = useReadOnlySource(source, readOnly);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { editing, onFocus, onBlur } = useEditing(wrapRef);
  return (
    <div ref={wrapRef} className={s.live} onFocus={onFocus} onBlur={onBlur}>
      <div ref={sizeRef} className={s.conversation}>
        <SessionView botName={botName} source={shownSource} size={size} typing={editing} />
      </div>
    </div>
  );
}
