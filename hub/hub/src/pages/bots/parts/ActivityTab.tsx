// Messages and task events share the thread. Web Details has its own scroll and never changes the log's contents.
import { taskTitle } from './Team';
import { BotMark } from './BotMark';
import { hostEnv } from '@core';
import { Band, CardScope, CHAT_SLOTS, ChatNames, Drawer, IconButton, Row, SrOnly, Checkbox, Disclosure, EmptyState, ErrorState, Facts, Icon, ItemList, JumpToNewest, Link, NeedsBar, PanelFrame, Prose, Skeleton, Spinner, StatusPill, SubSection, TextButton, Tooltip, When, useSearchParam, useSteadyPhase, useStrings, StatusSlot, useNow, type GateEntry } from '@kit';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useBotModelLabel, type BotRow, type BotView, type BotLink, type Delegate, type LogPage, type LogRow } from '../data';
import { activityBotName, agyFailKeys, claudeFailOf, claudeSessionOf, isTaskUpdate, leadAgentOf, leadAgentWaiting, leadModelNow, leadModelWaiting, leadNow, leadWaiting, messageText, plainLine, scrubSecrets, senderLine, voiceMarkParts, type RowPlace, type SettingsSection } from '../logic';
import strings from '../strings.en.json';
import { ownChoice, stripChannelTag } from '../channelLog';
import { atEnd, bringTopIntoView, fitThread, isScrollOf, keepRowInPlace, noteSeen, observeLogResize, onAnyScroll, rowTopIn, scrollerOf, SHOW_GAP, toEnd, visibleOf } from './activityScroll';
import { ChatBoxProvider, type ChatBoxHandle } from './chatBox';
import type { PeerMark } from '../peers.logic';
import { PeerLine, usePeerLabel } from './PeerRow';
import { notesInDock } from './paneLayout';
import { FileCards } from './FileCards';
import s from './pane.module.css';

const RUNTIME_TONE: Record<LogRow['kind'], '' | 'warn' | 'bad'> = {
  user: '',
  bot: '',
  note: '',
  report: '',
  gone: '',
  stop: 'warn',
  provider: 'warn',
  error: 'bad',
  // A compaction is a quiet note.
  compaction: '',
  // A chat app's update or reply that was not sent (channelLog: only its failure rows have this kind; an update the owner
  // stopped by a setting is calm, ownChoice).
  channel: 'warn',
  // A file the Bot shared whose delivery could not be confirmed: the person looks before asking again.
  fileUnknown: 'warn',
};

type T = ReturnType<typeof useStrings<typeof strings>>;

/** Who sent a message and the door; a chat app's logo sits right before the app's name. A row of an exchange with
 *  another Bot says which Bot asked instead (PeerLine). */
function SenderLine({ line, peer }: { line?: ReturnType<typeof senderLine>; peer?: LogRow & { peer: PeerMark } }) {
  return (
    <span className={s.sender} data-peer-line={peer ? '' : undefined}>
      {peer ? (
        <PeerLine row={peer} />
      ) : (
        line && (
          <>
            {line.before}
            {line.mark && (
              <>
                <Icon name={line.mark} size="sm" className={s.senderMark} />
                {line.door}
              </>
            )}
            {line.after}
          </>
        )
      )}
    </span>
  );
}

/** A runtime row's task place, with its chat's Hub path: null when this load cannot open the chat. */
export type RowPlaceView = RowPlace & { href: string | null };

/** "on atlas" when the task's session and its work share the Bot's computer, else both computers. */
function placeText(t: T, p: RowPlace): string {
  // Computer names come from the API: outside text, scrubbed like the rest of the row.
  const session = plainLine(scrubSecrets(p.session), 60);
  if (p.runs === null) return t('log.place.here', { computer: session });
  return p.runs ? t('log.place.split', { session, runs: plainLine(scrubSecrets(p.runs), 60) }) : t('log.place.elsewhere', { session });
}

/** `claudeSession`: the Bot's current conversation when it runs on Claude Code (claudeSessionOf), else null: a row of it whose
 *  error_code a native turn shares (auth, context_overflow, rate_limit) is Claude Code's. */
function RuntimeRow({ row, place, claudeSession, agyLead = false, grouped = false }: { row: LogRow; place?: RowPlaceView | null; claudeSession?: string | null; agyLead?: boolean; grouped?: boolean }) {
  const t = useStrings(strings);
  const peerLabel = usePeerLabel();
  const fail = row.kind === 'error' ? claudeFailOf(row.errorCode, Boolean(claudeSession) && row.sessionId === claudeSession) : null;
  // A row of the Bot's current conversation while it runs on Antigravity: Antigravity's words, never Claude Code's.
  const agy = agyLead && Boolean(claudeSession) && row.sessionId === claudeSession;
  const tone = row.kind === 'channel' && ownChoice(row.say) ? '' : RUNTIME_TONE[row.kind];
  const named = row.delegateTitle || place?.title;
  const title = named ? plainLine(scrubSecrets(named), 80) : null;
  const href = place?.href;
  const own = fail
    ? // A lost process or connection: its next step already says to check what the prompt did (log.claude.next.checkFirst).
      agy
      ? [t(agyFailKeys(fail).cause), t(agyFailKeys(fail).next), ...(fail.next === 'checkFirst' ? [] : [t('log.claude.done')])].join(' ')
      : [t(`log.claude.cause.${fail.code}`), t(`log.claude.next.${fail.next}`), ...(fail.next === 'checkFirst' ? [] : [t('log.claude.done')])].join(' ')
    : row.kind === 'compaction'
      ? t('log.compaction')
      : row.kind === 'fileUnknown'
        ? t('log.fileUnknown')
        : null;
  const raw = own !== null ? row.text : row.raw;
  const channelInfo = row.kind === 'channel' || row.text.startsWith('[channel] ') ? stripChannelTag(row.text) : null;
  const displayKind = channelInfo?.app ?? t(`log.kind.${row.kind}`);
  // A chat app's failure row the page knows is said in its words (channelLog); strip raw "[channel] " tags everywhere.
  const said = row.say
    ? t(row.say.key, 'setting' in row.say ? { setting: t(`set.n.${row.say.setting}`) } : undefined)
    : plainLine(scrubSecrets(channelInfo ? channelInfo.body : row.text), 300);
  return (
    <li className={`${s.runtime} ${tone === 'warn' ? s.runtimeWarn : ''} ${tone === 'bad' ? s.runtimeBad : ''} ${grouped ? s.runtimeGrouped : ''}`} data-seq={row.seq} data-kind={row.kind} data-tone={tone || undefined}>
      {/* The tone on the Icon itself: a colour inherited from the row (the web's CSS) does not reach a terminal glyph. */}
      <Icon name={tone === 'bad' ? 'error' : tone === 'warn' ? 'warn' : 'info'} size="sm" className={s.runtimeIcon} {...(tone === 'bad' ? { tone: 'danger' as const } : tone === 'warn' ? { tone: 'warn' as const } : {})} />
      <span className={s.runtimeKind}>
        {displayKind}
        {row.peer && ` · ${peerLabel('runtime', row.peer)}`}
        {title && ' · '}
        {/* The task's title is the link to its chat (a row title, not an action). */}
        {title && href ? (
          <Link href={href} variant="plain" aria-label={t('log.openChatOne', { title })}>
            {title}
          </Link>
        ) : (
          title
        )}
        {place ? ` · ${placeText(t, place)}` : ''}
      </span>
      <span className={s.time}><When at={row.at} /></span>
      <span className={s.runtimeText}>{own ?? said}</span>
      {raw && (
        <div className={s.runtimeRaw}>
          <Disclosure heading={false} title={t('ui.advanced')}>
            <code className={s.mono}>{plainLine(scrubSecrets(raw), 300)}</code>
          </Disclosure>
        </div>
      )}
    </li>
  );
}

// One model fact. While a change waits for restart, keep the actual conversation and the saved choice distinct.
function modelFact(t: T, bot: BotView, label: string): string {
  const direct = bot.provider.ready === 'needs_key' ? t('about.model.needsKey', { model: label, provider: bot.provider.label }) : label;
  const lead = bot.lead;
  if (!lead) return direct;
  const account = (google: boolean, model: string | null) => t('details.modelName', {
    account: t(google ? 'model.member.antigravity' : 'model.member.claude'),
    model: model === null ? t('details.modelMissing') : model || t('runs.tag.default'),
  });
  const saved = lead.backend === 'llm' ? direct : account(leadAgentOf(lead) === 'antigravity', lead.delegatedModel);
  const now = leadNow(bot);
  if (now === null) return saved;
  const current = now === 'llm' ? direct : account(lead.sessionAgent === 'antigravity', leadModelNow(bot));
  return leadWaiting(bot) || leadAgentWaiting(bot) || leadModelWaiting(bot) !== null
    ? t('details.after', { current, next: saved })
    : current;
}

const SECTION_ROWS = ['model', 'behaviour', 'workers', 'guardrails', 'voice', 'advanced'] as const;

function summaryLine(t: T, section: typeof SECTION_ROWS[number], bot: BotView, modelLabel: string): string {
  switch (section) {
    case 'model':
      return modelFact(t, bot, modelLabel);
    case 'behaviour':
      return bot.yolo ? t('about.behaviour.auto') : t('about.behaviour.ask');
    case 'workers':
      if (!bot.workers.known) return t('about.workers.unknown');
      if (bot.workers.backend === 'llm') return bot.workers.options?.model || t('details.helperDefault');
      return t(bot.workers.agent === 'antigravity' ? 'model.member.antigravity' : 'model.member.claude');
    case 'guardrails':
      return t('about.guardrails', { count: bot.guardrails.length, mode: t(`guard.mode.${bot.guardrailCheck}`) });
    case 'voice':
      return bot.speech.config ? t('voice.rail.custom') : t('voice.rail.default');
    case 'advanced':
      return t(`advanced.routing.${bot.routing}`);
  }
}

interface RailProps {
  bot: BotView;
  row: BotRow;
  link: BotLink | null;
  onOpenSettings: (section: SettingsSection) => void;
  /** Opens Give it a link; the status with no link becomes this button. */
  onGiveLink?: () => void;
  /** Opens the Link and keys tab; the link's status becomes this button. */
  onOpenLink?: () => void;
  onOpenApps?: () => void;
  appsPaused?: boolean;
  /** The Bot's tasks as listed; undefined while they are not known (nothing is claimed then). */
  tasks?: readonly Delegate[];
  /** Opens the message form for a task; without it the tasks are only listed. */
  onMessageTask?: (task: Delegate) => void;
}

/** The Details rail: four groups under the kit's quiet group heading (SubSection `eyebrow`), one rule and one gap between
 *  each: Bot information (last active, the masked id with its Copy), Open tasks, Access (the link, the chat apps) and
 *  Settings, one openable row per section (its name, its current value under it, a chevron) that opens that section. */
function Rail({ bot, row, link, onOpenSettings, onGiveLink, onOpenLink, onOpenApps, appsPaused, tasks, onMessageTask }: RailProps) {
  // A working link with its visitors off answers only the owner's other Bots: said instead of "Active".
  const linkPrivate = link?.status === 'active' && link.visitors === false;
  const t = useStrings(strings);
  const running = tasks?.filter((d) => d.state !== 'closed');
  const modelLabel = useBotModelLabel(bot.key, bot);
  const apps = row.chatApps?.map((k) => CHAT_SLOTS[k]).join(' ');
  const access = linkPrivate ? t('link.private') : link ? t(`link.status.${link.status}`) : t('link.status.none');
  return (
    <div className={s.rail}>
      <SubSection title={t('rail.status')} headingStyle="eyebrow">
        {/* The state and the computer are the header's; the panel adds what the header lacks. */}
        <Facts
          label={t('rail.status')}
          columns={1}
          layout="spec"
          items={[
            { label: t('rail.lastActive'), value: row.lastActivityAt ? <When at={row.lastActivityAt} /> : t('col.never') },
            { label: t('rail.id'), id: bot.uid },
          ]}
        />
      </SubSection>
      {running && (
        <SubSection title={t('rail.tasks')} headingStyle="eyebrow" state={{ kind: 'ready' }}>
          {running.length === 0 ? (
            <p className={s.help}>{t('rail.tasksNone')}</p>
          ) : (
            <ItemList
              label={t('rail.tasks')}
              items={running.map((d) => {
                // The title comes from the agent: outside text, scrubbed and cut like every other row.
                const title = plainLine(scrubSecrets(d.title), 80);
                return {
                  id: d.sessionId,
                  title,
                  ...(onMessageTask ? { actions: { inline: [{ id: `message-${d.sessionId}`, label: t('task.message'), name: t('task.messageOne', { title }), opens: 'dialog' as const, onPress: () => onMessageTask(d) }] as const } } : {}),
                };
              })}
            />
          )}
        </SubSection>
      )}
      <SubSection title={t('details.reach')} headingStyle="eyebrow">
        <div className={s.railRows}>
          <div role="group" aria-label={t('rail.link')}>
            <Row justify="between" wrap>
              <span className={s.help}>{t('rail.link')}</span>
              {link && onOpenLink ? (
                <Tooltip content={t('rail.linkOpenTip')}>
                  <TextButton literal onPress={onOpenLink} aria-label={t('rail.linkOpen', { status: access })}>{access}</TextButton>
                </Tooltip>
              ) : !link && onGiveLink ? (
                <TextButton onPress={onGiveLink}>{t('rail.linkGive')}</TextButton>
              ) : access}
            </Row>
          </div>
          {onOpenApps && (
            <Row justify="between" wrap>
              <span className={s.help}>{t('tab.apps')}</span>
              <TextButton literal onPress={onOpenApps} aria-label={t('details.appsOpen')}>
                {appsPaused ? t('details.appsPaused') : apps ? <span><ChatNames text={apps} /></span> : t('details.appsNone')}
              </TextButton>
            </Row>
          )}
        </div>
      </SubSection>
      <SubSection title={t('rail.settings')} headingStyle="eyebrow" state={{ kind: 'ready' }}>
        {/* One openable row per settings section: the row itself opens that section of the Settings drawer. */}
        <ItemList
          label={t('rail.settings')}
          items={SECTION_ROWS.map((r) => {
            const section = t(`about.${r}`);
            const value = summaryLine(t, r, bot, modelLabel);
            return { id: r, title: section, meta: [value] as const, name: t('rail.openSection', { section, value }), onOpen: () => onOpenSettings(r) };
          })}
        />
      </SubSection>
    </div>
  );
}

/** A spoken message's mark: only a row whose agent recorded `voice` has one; `via: voice` alone is not evidence. */
function voiceMarkText(t: T, voice: NonNullable<LogRow['voice']>): string {
  const m = voiceMarkParts(voice);
  const origin = t(m.originKey);
  return m.lang ? t('voice.markLang', { origin, duration: m.duration, lang: m.lang }) : t('voice.mark', { origin, duration: m.duration });
}

/** One row of a log: a message bubble, or a runtime line (the Activity log and the archive draw rows the same way). */
type FileBot = { key: string; uid: string; editable: boolean };

/** `clock`: the render time in WHEN_STEP_MS steps (ActivityLog). A row's "5 seconds ago" is worked out as it draws, so a row
 *  is drawn again when the step moves on, never frozen at the time it was first drawn. */
type LogItemProps = { botName?: string; fileBot?: FileBot; row: LogRow; place?: RowPlaceView | null; claudeSession?: string | null; agyLead?: boolean; grouped?: boolean; clock?: number };
const WHEN_STEP_MS = 5000;

/** Flat objects (a row's place, the file Bot) made anew on each render of the log: equal when every field is. */
const sameFlat = <O extends object>(a: O | null | undefined, b: O | null | undefined): boolean =>
  a === b || (!!a && !!b && Object.keys(a).length === Object.keys(b).length && (Object.keys(a) as (keyof O)[]).every((k) => a[k] === b[k]));

const sameItem = (a: LogItemProps, b: LogItemProps): boolean =>
  a.row === b.row && a.clock === b.clock && a.botName === b.botName && a.claudeSession === b.claudeSession && a.agyLead === b.agyLead && a.grouped === b.grouped
  && sameFlat(a.place, b.place) && sameFlat(a.fileBot, b.fileBot);

/** Memoized (sameItem): the log draws again on every token of a live reply (`tail`), and a row whose props did not change is
 *  not drawn again. */
export const LogItem = memo(function LogItem({ row: r, place, claudeSession, agyLead, botName, fileBot, grouped = false }: LogItemProps) {
  const t = useStrings(strings);
  return r.kind === 'user' || r.kind === 'bot' ? (
    <li className={`${s.bubble} ${r.kind === 'user' && !r.peer ? s.bubbleUser : s.bubbleBot}`} dir="auto" data-seq={r.seq} data-peer={r.peer ? (r.peer.dir ?? 'unknown') : undefined}>
      {/* A row of an exchange with another Bot is drawn on the Bot side whatever its role, and says so in place of the sender line. */}
      <div className={s.byline}>
        {r.peer ? <SenderLine peer={{ ...r, peer: r.peer }} /> : r.kind === 'user'
          ? <SenderLine line={senderLine((k, p) => t(k as never, p), r.sender)} />
          : <bdi className={s.author}>{botName ? <BotMark name={botName} size="reply" /> : <Icon name="bot" size="sm" />}{botName || t('activity.bot')}</bdi>}
        <span className={s.time}>{r.kind === 'user' && r.voice && !r.peer ? `${voiceMarkText(t, r.voice)} · ` : ''}<When at={r.at} /></span>
      </div>
      {/* A message of files only has no text line. */}
      {r.text && <div className={s.message} dir="auto"><Prose text={messageText(r.text)} /></div>}
      {(r.files === null || !!r.files?.length) && <FileCards files={r.files} bot={fileBot} />}
    </li>
  ) : (
    <RuntimeRow row={r} place={place} claudeSession={claudeSession} agyLead={agyLead === true} grouped={grouped} />
  );
}, sameItem);

/** How long after a reply part ends the working row waits for the Bot's read to say the turn still runs (see ActivityLog). */
const REPLY_SETTLE_MS = 1200;
const WORKING = { k: 'working' } as const;
const workingLine = (): string => 'working';

/** The Bot's reply as its session writes it: read-only, from the Bot's current session only; the log row replaces it. */
function LiveReply({ text, botName }: { text: string; botName?: string }) {
  const t = useStrings(strings);
  return (
    <div className={`${s.bubble} ${s.bubbleBot}`} dir="auto" role="group" aria-label={t('activity.liveReply')}>
      <bdi className={s.author}>{botName ? <BotMark name={botName} size="reply" /> : <Icon name="bot" size="sm" />}{botName ? t('activity.replying', { name: botName }) : t('activity.bot')}</bdi>
      <div dir="auto"><Prose text={messageText(text)} caret /></div>
    </div>
  );
}

/** Live updates unavailable, or a read that failed under a log already shown: a warn band with Try again; nothing else. */
function LagBand({ page, error, onRetry }: { page: LogPage | undefined; error: boolean; onRetry: () => void }) {
  const t = useStrings(strings);
  const live = page?.live;
  if (!(live === 'no_stream' || (error && page !== undefined))) return null;
  return (
    <Band tone="warn" size="table" actions={<TextButton onPress={onRetry}>{t('action.tryAgain')}</TextButton>}>
      {t(live === 'no_stream' ? 'activity.live.no_stream' : 'activity.error')}
    </Band>
  );
}

interface LogProps {
  botName?: string;
  /** Opens the archive (the Activity tab only; a Board tile has none). */
  onOpenArchive?: () => void;
  page: LogPage | undefined;
  loading: boolean;
  error: boolean;
  /** The failed read behind `error`, for the error state's Details ("Copy details for support"). */
  errorDetail?: unknown;
  onRetry: () => void;
  onLoadOlder: () => void;
  loadingOlder: boolean;
  olderFailed: boolean;
}

interface Props extends RailProps, LogProps {
  /** The Details panel is open (the header's Details button; `?details=1`). */
  details?: boolean;
  detailsSheet?: boolean;
  /** Closes the Details panel (its Close button; the keyboard goes back to the header's Details button). */
  onDetails?: (open: boolean) => void;
  /** Filled with the log's reveal (FollowProps.revealRef): the host brings the panel it opened on screen. */
  revealRef?: MutableRefObject<((el: HTMLElement | null) => void) | null>;
  /** The composer (Say): the Bot's own conversation, docked at the bottom of the tab under the log and the rail, held at the
   *  bottom of the page's one scroll. */
  composer?: ReactNode;
  /** The Bot's waiting card (GateCard), drawn at the end of the thread, directly above the dock. */
  card?: ReactNode;
  /** The pane's notices when they are drawn in the dock (paneLayout notesInDock), above the chat box. */
  notes?: ReactNode;
  /** What the card waits on, for the Waiting-for-you bar in the dock while the card is not wholly on screen. */
  waiting?: GateEntry | null;
  /** A turn runs (the view's turnRunning): with no reply text yet the thread shows a working row. */
  working?: boolean;
  /** The reply the Bot's current session is writing now (BotSource.tail), drawn below the log until its row arrives. */
  tail?: string | null;
  /** Where a runtime row's task lives and runs, and its chat's opener; rows without it show neither. */
  placeOf?: (row: LogRow) => RowPlaceView | null;
}

export function ActivityTab({ page, loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, onOpenArchive, composer, tail, placeOf, card, notes, waiting, working, details = false, detailsSheet = false, onDetails, revealRef, bot, ...rail }: Props) {
  const t = useStrings(strings);
  const [tasks, setTasks] = useSearchParam('tasks');
  const log = { page, loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, onOpenArchive };
  // The log follows the newest row only while the reader is at the end (ActivityLog); scrolled up, the dock offers the way
  // back, and while the card is not wholly on screen it names what waits (kit NeedsBar: Show brings the card, it decides nothing).
  const [behind, setBehind] = useState(false);
  const [cardSeen, setCardSeen] = useState(true);
  const jump = useRef<(() => void) | null>(null);
  const showCard = useRef<(() => void) | null>(null);
  // The chat box's input (Say fills it): Jump to newest puts the keyboard there.
  const chatBox = useRef<ChatBoxHandle | null>(null);
  // Live updates unavailable, or a read that failed under a log already shown: with the pane's notices in the dock, this
  // one goes there too (it was under the log's head, off the first screen of a thread that opens at its end).
  // Also keep reconnection in sight on web when the thread opens at its latest message.
  const lagDocked = composer != null && (notesInDock(true) || page?.live === 'reconnecting');
  const task = working && hostEnv().browserPage ? rail.tasks?.find((d) => d.state === 'working') : undefined;
  const web = hostEnv().browserPage === true;
  const inspector = details && web && !detailsSheet;
  const facts = details && <Rail bot={bot} {...rail} />;
  // On a phone the thread scrolls in its own box: the tab takes the height left on screen (activityScroll.ts fitThread).
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => fitThread(root.current), []);
  return (
    <div ref={root} className={s.activity} data-activity="" data-inspecting={inspector || undefined}>
      <div className={s.thread}>
        {details && !web && (
          <aside className={s.details} data-details-panel="" aria-label={t('rail.details')} tabIndex={-1}>
            <SubSection title={t('rail.details')} actions={{ secondary: [{ id: 'details-close', label: t('details.closeShort'), name: t('details.close'), icon: 'x', dismiss: true, onPress: () => onDetails?.(false) }] }}>
              {facts}
            </SubSection>
          </aside>
        )}
        <ActivityLog
          {...log}
          botName={activityBotName(bot)}
          fileBot={{ key: bot.key, uid: bot.uid, editable: bot.caps.botExpect }}
          claudeSession={claudeSessionOf(bot)}
          agyLead={bot.lead?.sessionAgent === 'antigravity'}
          hideTasks={tasks === 'hide'}
          onHideTasks={(v) => setTasks(v ? 'hide' : undefined, { replace: true })}
          tail={tail}
          placeOf={placeOf}
          working={working}
          taskName={task?.title ? t('activity.currentTask', { task: taskTitle(task) }) : undefined}
          card={card}
          lagBand={!lagDocked}
          onBehind={setBehind}
          onCardSeen={setCardSeen}
          jumpRef={jump}
          chatBox={chatBox}
          showCardRef={showCard}
          revealRef={revealRef}
        />
      </div>
      {inspector && (
        <aside className={s.inspector} data-details-panel="" aria-label={t('rail.details')} tabIndex={-1}>
          <PanelFrame
            title={t('rail.details')}
            actions={<IconButton icon="x" label={t('details.close')} onPress={() => onDetails?.(false)} />}
          >
            {facts}
          </PanelFrame>
        </aside>
      )}
      {details && web && detailsSheet && (
        <Drawer overlayId="bots-details-drawer" resizeKey="bots-details" size="sm" title={t('rail.details')} subtitle={bot.name}
          isOpen onOpenChange={(open) => onDetails?.(open)}>
          <div data-details-panel="">{facts}</div>
        </Drawer>
      )}
      {/* Keep the composer last in the tab order, aligned with the thread beside the inspector. */}
      {composer && (
        <div className={s.sayDock} data-say-dock="">
          {notes}
          {lagDocked && <LagBand page={page} error={error} onRetry={onRetry} />}
          {card && waiting && !cardSeen && <NeedsBar gates={[waiting]} onShow={() => showCard.current?.()} />}
          {behind && <JumpToNewest onPress={() => jump.current?.()} />}
          <ChatBoxProvider value={chatBox}>{composer}</ChatBoxProvider>
          {lagDocked && page?.live === 'reconnecting' && (
            <StatusPill tone="warn" dot>{t('activity.live.reconnecting')}</StatusPill>
          )}
        </div>
      )}
    </div>
  );
}

export { bringTopIntoView } from './activityScroll';

/**
 * The log column alone: the Activity tab's (task updates hidden through the page URL) and a Board tile's (tile.tsx,
 * hidden in the tile's own state, never the host page's URL).
 */
interface FollowProps {
  /** Draw the live-updates band under the log's head (default); false when the host draws it elsewhere (its dock). */
  lagBand?: boolean;
  /** A turn runs: with no reply text yet, a working row ends the thread. */
  working?: boolean;
  /** A running task from the same Bot's open tasks, when known. */
  taskName?: string;
  /** The waiting card, drawn at the end of the thread (the Activity tab; a Board tile draws its own above the log). */
  card?: ReactNode;
  /** Whether the reader is behind: scrolled up when something new arrived at the end (the host shows Jump to newest). */
  onBehind?: (behind: boolean) => void;
  /** Whether the card is wholly on screen (above the dock) (the host shows the Waiting-for-you bar when it is not). */
  onCardSeen?: (seen: boolean) => void;
  /** Filled with the host's Jump to newest: to the end of the scroll, the keyboard on the chat box. */
  jumpRef?: MutableRefObject<(() => void) | null>;
  /** The chat box's input, where Jump to newest puts the keyboard (the Activity tab's; a Board tile has none). */
  chatBox?: MutableRefObject<ChatBoxHandle | null>;
  /** Filled with the host's Show (NeedsBar): the card into view and the keyboard on it. */
  showCardRef?: MutableRefObject<(() => void) | null>;
  /** Filled with a way to bring an element above the log on screen (the Details panel the person opened): when that
   *  scroll takes the reader off the end, the log stops following it, so its next resize does not take them back down; a
   *  reader left at the end (the panel already on screen) keeps following. */
  revealRef?: MutableRefObject<((el: HTMLElement | null) => void) | null>;
}

export function ActivityLog({ botName, fileBot, page, loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, hideTasks, onHideTasks, onOpenArchive, composer, tail, placeOf, working, taskName, card, lagBand = true, onBehind, onCardSeen, jumpRef, chatBox, showCardRef, revealRef, claudeSession = null, agyLead = false }: LogProps & FollowProps & { agyLead?: boolean; fileBot?: FileBot; hideTasks: boolean; onHideTasks: (hide: boolean) => void; composer?: ReactNode; tail?: string | null; placeOf?: (row: LogRow) => RowPlaceView | null; /** The Bot's current Claude Code conversation (logic.ts claudeSessionOf), for the words of its rows. */ claudeSession?: string | null }) {
  const t = useStrings(strings);
  // No timer of its own: the time at this render, in steps (a row's relative time moves on with the log's renders, as before).
  const clock = Math.floor(useNow(false) / WHEN_STEP_MS);
  const colRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const shown = hideTasks && page ? page.rows.filter((r) => !isTaskUpdate(r.kind)) : page?.rows;
  const hidden = (page?.rows.length ?? 0) - (shown?.length ?? 0);
  const firstSeq = shown?.[0]?.seq ?? null;
  const lastSeq = shown?.[shown.length - 1]?.seq ?? null;
  const tailLen = tail?.length ?? 0;
  const hasCard = card != null;
  // A Bot that waits on the person is not said to be working on it: the card is what is happening.
  const workingRow = !!working && !tail && !hasCard;
  // The working row, steady (the kit's useSteadyPhase, as the AI chat's working bar): one row per run that stands a moment and
  // leaves with a collapse, never a flash. Reply text and the card replace it at once. After a reply part ends (its row lands),
  // the Bot's read may still say the turn runs for a moment: the row comes back only when that lasts REPLY_SETTLE_MS, so it does
  // not flash under every reply (and between two parts of one, it comes back once the Bot is at work again).
  const [replyAtWas, setReplyAt] = useState(0);
  // -1 while reply text shows; then when it went (0: none seen). Read in this render, so the row never shows for a pass.
  const replyAt = tail ? -1 : replyAtWas === -1 ? Date.now() : replyAtWas;
  if (replyAt !== replyAtWas) setReplyAt(replyAt);
  const settling = replyAt > 0 && Date.now() - replyAt < REPLY_SETTLE_MS;
  const [, settled] = useState(0);
  useEffect(() => {
    if (!settling) return undefined;
    const id = setTimeout(() => settled((n) => n + 1), Math.max(0, replyAt + REPLY_SETTLE_MS - Date.now()));
    return () => clearTimeout(id);
  }, [settling, replyAt]);
  const workingShown = useSteadyPhase(workingRow && !settling ? WORKING : null, workingLine, !!tail || hasCard);
  // The follow rule (the kit's, SessionView): the log lives in the page's one scroll. It opens at the end; while the reader
  // is at the end (within a line) it follows anything new at the end (a row, the live reply growing, the working row, the
  // card); once they have scrolled up it never moves by itself and says it is behind. `wasEnd` is where the reader was
  // before the change, noted on every scroll and after every move of our own.
  const wasEnd = useRef(true);
  // The scroll position and content height last seen: only a move up leaves the end, unless the content shrank. Content that
  // grows under a reader at the end (the dock's bars, a late font) lowers the end before the scroll event is read, and content
  // that shrinks for a moment clamps or anchors the position up; neither is the reader leaving it.
  const last = useRef({ top: 0, height: 0 });
  const behindRef = useRef(false);
  const setBehind = useCallback((b: boolean) => {
    if (behindRef.current === b) return;
    behindRef.current = b;
    onBehind?.(b);
  }, [onBehind]);
  const measureCard = useCallback(() => {
    const el = cardRef.current;
    // No card, or no one to tell: nothing is measured (visibleOf reads layout up the whole ancestor chain).
    if (!el || !onCardSeen) return;
    const v = visibleOf(colRef.current);
    if (!v) return;
    const b = el.getBoundingClientRect();
    // A card with no height is not laid out yet (the terminal lays out at its next frame, after this is first asked):
    // its place says nothing, so what was known stands until a measure that sees it. Reading it as off screen drew the
    // "Waiting for you" strip for some frames on every open, under a card in full view.
    if (b.height === 0) return;
    // A card taller than the space counts as seen while it fills that space from its start (where Show puts it).
    const fits = b.height <= v.bottom - v.top;
    onCardSeen(fits ? b.top >= v.top - 1 && b.bottom <= v.bottom + 1 : b.top >= v.top - 1 && b.top <= v.top + SHOW_GAP + 1 && b.bottom >= v.bottom - 1);
  }, [onCardSeen]);
  // Load older: the first row's place on screen before the older rows arrive, restored once they are drawn above it. The
  // place follows the reader's own scrolls while the rows are on their way (onScroll), so a restore only ever undoes the
  // rows drawn above, never a move of the reader's. A failed load drops it, and so does a change of the task filter (rows it
  // brings back above that row are not older rows, and the place was read before them); one that brought
  // nothing keeps it, following the reader's scrolls, and the row's leaving the log drops it.
  // The terminal lays out after these effects, so there the row is held by its scroll box instead (keepRowInPlace), from
  // the press until the older rows are drawn, under the same rules; `held` is its release.
  const anchor = useRef<{ seq: number; top: number } | null>(null);
  const held = useRef<(() => void) | null>(null);
  const letGo = () => {
    held.current?.();
    held.current = null;
  };
  useEffect(() => letGo, []);
  const firstSeqRef = useRef(firstSeq);
  useLayoutEffect(() => {
    firstSeqRef.current = firstSeq;
  }, [firstSeq]);
  useLayoutEffect(() => {
    if (!olderFailed) return;
    anchor.current = null;
    letGo();
  }, [olderFailed]);
  useLayoutEffect(() => {
    anchor.current = null;
    letGo();
  }, [hideTasks]);
  const rowTop = (seq: number) => rowTopIn(colRef.current, seq);
  const loadOlder = () => {
    if (firstSeq !== null) {
      const top = rowTop(firstSeq);
      if (top !== undefined) anchor.current = { seq: firstSeq, top };
      letGo();
      held.current = keepRowInPlace(colRef.current, firstSeq);
    }
    onLoadOlder();
  };
  useLayoutEffect(() => {
    // The log's first row changed (the older rows are in): the held row lets go once they are laid out.
    letGo();
    const a = anchor.current;
    const sc = scrollerOf(colRef.current);
    if (!a || !sc || firstSeq === a.seq) return;
    const top = rowTop(a.seq);
    anchor.current = null;
    if (top !== undefined) sc.scrollTop += top - a.top;
    noteSeen(last, sc);
    wasEnd.current = atEnd(sc);
  }, [firstSeq]);
  useLayoutEffect(() => {
    const sc = scrollerOf(colRef.current);
    if (!sc) return;
    if (wasEnd.current) {
      toEnd(sc, colRef.current);
      noteSeen(last, sc);
      setBehind(false);
    } else setBehind(true);
    wasEnd.current = atEnd(sc) || wasEnd.current;
    measureCard();
  }, [lastSeq, tailLen, workingShown.phase, hasCard, setBehind, measureCard]);
  // Which element scrolls the log can change while it is drawn: below the layout's phone breakpoint the detail area stops
  // scrolling and an ancestor takes over (ListDetailPage.module.css). So the scroll is heard at the document (scroll events
  // do not bubble; the capture phase sees every one) and the scroller is asked again at each event. A new scroller starts
  // from where it stands (`last` is its own).
  const scRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    scRef.current = scrollerOf(colRef.current);
    const onScroll = (e: Event) => {
      const sc = scrollerOf(colRef.current);
      if (!sc || !isScrollOf(e, sc)) return;
      if (scRef.current !== sc) {
        scRef.current = sc;
        noteSeen(last, sc);
      }
      // Growth by itself cannot move the position up, so a move up is the reader leaving even when it is heard in the frame of the
      // growth (the Details panel opening above the log). Content that shrank can move it without the reader (a clamp, or the
      // browser's scroll anchoring when content above its anchor goes): that is not leaving. Accepted: anchoring that moves up
      // while more is added below reads as leaving; Jump to newest brings the reader back.
      const shrank = sc.scrollHeight < last.current.height;
      wasEnd.current = atEnd(sc) || (wasEnd.current && (shrank || sc.scrollTop >= last.current.top - 1));
      noteSeen(last, sc);
      if (atEnd(sc)) setBehind(false);
      const a = anchor.current;
      const top = a ? rowTopIn(colRef.current, a.seq) : undefined;
      if (a && top !== undefined && a.seq === firstSeqRef.current) a.top = top;
      measureCard();
    };
    return onAnyScroll(onScroll);
  }, [setBehind, measureCard]);
  // Content that changes size after it is drawn (fonts, wrapping, the dock's own bars) moves the end and the card: at the end
  // the log stays there, and whether the card is wholly on screen is asked again.
  useEffect(() => {
    const col = colRef.current;
    if (!col) return undefined;
    return observeLogResize(col, () => {
      const sc = scrollerOf(colRef.current);
      if (sc && scRef.current !== sc) {
        // Another element scrolls the log now (a resize across the breakpoint): its own place is the one to follow from.
        scRef.current = sc;
        noteSeen(last, sc);
      }
      if (sc && wasEnd.current) {
        toEnd(sc, colRef.current);
        noteSeen(last, sc);
      }
      measureCard();
    });
  }, [measureCard]);
  if (jumpRef) {
    jumpRef.current = () => {
      const sc = scrollerOf(colRef.current);
      if (!sc) return;
      toEnd(sc, colRef.current);
      noteSeen(last, sc);
      wasEnd.current = true;
      setBehind(false);
      // The button goes with this press: the keyboard moves to the chat box, under the newest content.
      chatBox?.current?.focus();
    };
  }
  if (revealRef) {
    revealRef.current = (el) => {
      // No scroll (the panel already on screen, a wide pane's sticky one): the follow state is the reader's own, and a
      // reader at the end is followed through the layout change (the log's resize). Never judged here by the end's place:
      // the layout has already moved it, before the log answers.
      if (!bringTopIntoView(el)) return;
      const sc = scrollerOf(colRef.current);
      if (!sc) return;
      // Scrolled to the panel: decided now, not by the scroll event (it comes after the log's next resize, which would
      // follow the end).
      wasEnd.current = atEnd(sc);
      noteSeen(last, sc);
    };
  }
  if (showCardRef) {
    showCardRef.current = () => {
      const el = cardRef.current;
      const sc = scrollerOf(colRef.current);
      const v = visibleOf(colRef.current);
      if (!el || !sc || !v) return;
      // Into the space the dock leaves (a sticky dock is not something scrollIntoView avoids): the card's end just above the
      // dock, or, for a card taller than that space, its start at the top.
      const b = el.getBoundingClientRect();
      const gap = SHOW_GAP;
      let d = Math.max(0, b.bottom - (v.bottom - gap));
      if (b.top - d < v.top + gap) d = b.top - (v.top + gap);
      if (d !== 0) {
        sc.scrollTop += d;
        noteSeen(last, sc);
        wasEnd.current = atEnd(sc);
        if (wasEnd.current) setBehind(false);
      }
      const target = el.querySelector<HTMLElement>('button:not([disabled]), textarea:not([disabled]), input:not([disabled])');
      target?.focus({ preventScroll: true });
      measureCard();
    };
  }
  // Native focus scrolling knows the scrollport, but the sticky tabs and composer can cover a task or disclosure.
  // Wait for that scroll to finish, then move only a focused control outside the visible part of the thread.
  function revealControl(target: HTMLElement) {
    if (hostEnv().browserPage !== true || !target.matches(':focus-visible')) return;
    requestAnimationFrame(() => {
      const col = colRef.current;
      if (!col?.contains(target) || target.ownerDocument.activeElement !== target) return;
      const view = visibleOf(col);
      const sc = scrollerOf(col);
      if (!view || !sc) return;
      const r = target.getBoundingClientRect();
      if (r.top < view.top + SHOW_GAP || r.bottom > view.bottom - SHOW_GAP) {
        sc.scrollTop += (r.top + r.bottom - view.top - view.bottom) / 2;
      }
    });
  }

  const live = page?.live;

  return (
      <div ref={colRef} className={s.logCol}>
        <div className={s.logHead}>
          <SrOnly><h3>{t('activity.title')}</h3></SrOnly>
          {live && live !== 'no_stream' && (lagBand || live !== 'reconnecting') && (
            <StatusPill tone={live === 'up_to_date' ? 'ok' : 'warn'} dot>
              {t(`activity.live.${live}`)}
            </StatusPill>
          )}
          {page && page.rows.length > 0 && (
            <Checkbox label={t('activity.hideTasks')} isSelected={hideTasks} onChange={onHideTasks} />
          )}
          {hidden > 0 && <span className={s.help}>{t('activity.tasksHidden', { count: hidden })}</span>}
          {page && page.archiveRows > 0 && <span className={s.logArchive}>{t('activity.archive', { count: page.archiveRows })}</span>}
          {onOpenArchive && (
            <TextButton icon="file-archive" onPress={onOpenArchive}>
              {t('archive.open')}
            </TextButton>
          )}
        </div>
        {lagBand && <LagBand page={page} error={error} onRetry={onRetry} />}
        {loading && <Skeleton rows={6} />}
        {error && !page && (
          <div className={s.centeredState}>
            <CardScope>
              <ErrorState size="sm" title={t('activity.error')} error={errorDetail} onRetry={onRetry} />
            </CardScope>
          </div>
        )}
        {page && page.rows.length === 0 && !tail && !workingRow && !workingShown.phase && !hasCard && (
          <div className={s.centeredState}>
            <CardScope>
              <EmptyState size="sm" icon="logs" title={t('activity.empty')} body={t('activity.emptyBody')} />
            </CardScope>
          </div>
        )}
        {page && page.rows.length > 0 && (
          <>
            {page.hasOlder && (
              <div className={s.older}>
                <TextButton icon="arrow-up" isDisabled={loadingOlder} onPress={loadOlder}>
                  {t('activity.older')}
                </TextButton>
                {olderFailed && <span className={s.help}>{t('activity.olderFailed')}</span>}
              </div>
            )}
            <ol className={s.log} aria-label={t('activity.title')} onFocus={(e) => revealControl(e.target)}>
              {(shown ?? []).map((r, i) => (
                <LogItem
                  key={r.seq}
                  clock={clock}
                  botName={botName}
                  fileBot={fileBot}
                  row={r}
                  place={placeOf?.(r)}
                  claudeSession={claudeSession}
                  agyLead={agyLead}
                  grouped={i > 0 && r.kind === 'channel' && shown?.[i - 1]?.kind === 'channel'}
                />
              ))}
            </ol>
          </>
        )}
        {tail ? <LiveReply botName={botName} text={tail} /> : workingShown.phase ? (
          <StatusSlot leaving={workingShown.leaving} data-working-slot="">
            <div className={s.working}>
              <Spinner label={t('activity.working')} />
              <bdi aria-hidden="true">{botName ? t('activity.progress', { name: botName }) : t('activity.working')}</bdi>
              {taskName && <bdi>{taskName}</bdi>}
            </div>
          </StatusSlot>
        ) : null}
        {card != null && (
          <div ref={cardRef} className={s.cardEnd} data-card-end="">
            {card}
          </div>
        )}
        {composer}
      </div>
  );
}
