// Messages and task events share the thread. Web Details has its own scroll and never changes the log's contents.
import { BackgroundWork, type BackgroundWorkProps } from './BackgroundWork';
import { BotMark } from './BotMark';
import { BotNameCard, MessageTimeCard } from './MessageCards';
import { hostEnv, plan } from '@core';
import {
  ActivityLine, answersSeen, Band, Button, CardScope, CHAT_SLOTS, ChatNames, chatRows, ComputerLink, Row, StatusLine, SrOnly, Disclosure, EmptyState, ErrorState, Facts, focusCard, Icon,
  GateDock, grokRefusal, ItemList, JumpToNewest, Link, MessageCopy, NeedsBar, NotifyHint, Prose, SignText, Skeleton, Spinner, StatusPill, SubSection, TextButton, Tooltip, When, hideSecrets,
  useElementWidth, useIsPhone, useKeptPlace, useRouteRendered, useSearchParam, useSteadyPhase, useStrings, StatusSlot, useNow, usePageShortcuts, watchCardInput, keepCardControl, cardSettles, type GateEntry, type NeedsBarProps,
  useLevelName, MentionChips, mentionsUnpacked, useShellData, useStringParts, botEnd, isCovered, useEndHeld,
} from '@kit';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type MutableRefObject, type ReactNode } from 'react';
import { ordinaryNow, specLabel } from '../models.logic';
import { useBotModelLabel, useBotModelSpec, type BotRow, type BotView, type BotLink, type Delegate, type LogPage, type LogRow } from '../data';
import { activityBotName, agyFailKeys, claudeFailOf, claudeNeverRan, claudeSessionOf, isCombined, isTaskUpdate, knownCauseOf, leadAgentOf, leadAgentWaiting, leadModelNow, leadModelWaiting, leadNow, leadWaiting, messageText, plainLine, scrubSecrets, senderWho, updatedSince, voiceMarkParts, withoutWentAgain, type RowPlace, type SettingsSection } from '../logic';
import { answersOf, cameFrom, type Answers, type CameFrom } from '../cameFrom';
import { MessageFrom } from './MessageFrom';
import { botLinks } from '../links';
import strings from '../strings.en.json';
import { ownChoice, stripChannelTag } from '../channelLog';
import { FOLLOW_LINE, atEnd, barRoomOf, bringTopIntoView, cardSeen, cardStartIn, fitThread, headOver, hearReaderInput, isScrollOf, keepRowInPlace, lowPaneOf, moveHead, noteHeard, noteSeen, observeLogResize, onAnyScroll, onEnd, onScreenOf, ownFocus, readerMovedRecently, readingAt, rowTopIn, scrollerOf, SHOW_GAP, toEnd, visibleOf, waitingIn } from './activityScroll';
import { followsAfter, readerMovedUp } from './readerScroll';
import type { LineTarget } from '../activityState';
import type { TaskFacts } from '../taskAbout.logic';
import { TaskAbout } from './TaskAbout';
import { ChatBoxProvider, type ChatBoxHandle } from './chatBox';
import { BotEmpty, useFailedNote } from './BotStop';
import { usePlanCard, type UseFree } from './PlanCard';
import { useLiveLine } from './liveLine';
import type { PeerMark } from '../peers.logic';
import { LinkCheck } from './LinkCheck';
import { PeerLine, usePeerLabel } from './PeerRow';
import { notesInDock } from './paneLayout';
import { FileCards, HeldFiles } from './FileCards';
import { FeedSide, InFeedLine, InFeedRow } from './InFeed';
import { UpdateRow, UpdateSide, type Update } from './place/UpdateSide';
import { botTalk } from '@kit/chat/bot';
import { dayLineOf, newRun } from '@kit/chat/dayLine';
import { useFootPress } from '@kit/chat/footPress';
import { Outline } from '@kit/chat/Outline';
import { MAY } from '@kit/chat/shape';
import type { SideChat } from '@kit/chat/side/read.pure';
import { SideEdge, SidePanel, type SideHost } from '@kit/chat/side/SidePanel';
import { useSidePanel, type Side } from '@kit/chat/side/useSidePanel';
import { ChatEdges } from '@kit/chat/width/ChatWidth';
import { ChatLinkHost, useLinkHost, type ChatHost } from '@kit/agent/linkHost';
import { outlineOf, resultsOf, stoppedOf } from './outline.pure';
import { PanelOpener, usePanelWidth } from './PanelEdge';
import { authorOf, lastAuthor, spaceOf, type RowSpace } from './activityRhythm';
import { backgroundWordsOf, panelOrderOf } from '../task.logic';
import { backgroundWords, taskTitle } from './taskWords';
import type { Leaving, SentNow } from './Say';
import { rowOfSent, usePassing } from './passingRows';
import { keepsChatPlace, noteChatPlace, toChatPlace } from '@kit/agent/chatPlace';
import { chatRowsAtEnd, letWordsGo, selectsIn } from '@kit/agent/chatRows';
import { glideOf, handUp } from '@kit/agent/glide';
import { Late } from '@kit/agent/Late';
import { usePaced } from '@kit/agent/pace';
import { followKeys } from '@kit/keyWithin';
import { ReportEnding, TaskReport } from './TaskReport';
import { toldLater, withoutCard } from './gateRow.pure';
import gateStrings from './GateRow.strings.en.json';
import { ReportPlace, type KeepPlace } from './taskReport.open';
import { MadeLine } from './MadeOf';
import { rawOf, reportOf, rowWords } from './taskReport.pure';
import { holdPlace } from './reportPlace';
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

/** Who sent a message; where it came from stands beside it (MessageFrom). A row of an exchange with another Bot says which Bot
 *  asked instead (PeerLine). */
function SenderLine({ name, unsaid = false, peer }: { name?: string; /** The reader's own words, written here: on the web their side and their plate say it, and the name is for a screen reader. */ unsaid?: boolean; peer?: LogRow & { peer: PeerMark } }) {
  if (unsaid && hostEnv().browserPage === true) return <SrOnly>{name}</SrOnly>;
  return<span className={s.sender} data-peer-line={peer ? '' : undefined}>{peer ? <PeerLine row={peer} /> : <bdi>{name}</bdi>}</span>;
}

/** The writer's name: the reader's own messages say "You", also from the terminal and by voice; a program its key's name. */
function writerName(t: T, row: LogRow, from: CameFrom | null): string {
  const who = senderWho(row.sender?.who ?? '');
  if (who.name) return who.key ? t('sender.key', { name: who.name }) : who.name;
  return !from || from.own ? t('log.kind.user') : t('from.someone');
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
/** The most characters of its own words an event's row shows. */
const ROW_MAX = 300;

/** The first line names what the row is (`runtimeKind`), the task's title and where it runs (`runtimePlace`), in one head.
 *  `reading` (the web Activity tab, ActivityLog `reading`): its CSS sets the three in three weights (strong, the body's face,
 *  small and muted) and the title's link is underlined. Elsewhere (the Board tile, the archive, the terminal) the head is one
 *  strong line, as before. A task's report stands under its head as readable text (TaskReport); `botId` keeps an opened one
 *  apart from another Bot's. */
function RuntimeRow({ row, place, facts, claudeSession, agyLead = false, grouped = false, space, reading = false, botId = '', told = false }: { /** A later row says how this row's request ended, or that Claude Code was updated since this one asked for it (updatedSince). */ told?: boolean; row: LogRow; place?: RowPlaceView | null; facts?: TaskFacts; claudeSession?: string | null; agyLead?: boolean; grouped?: boolean; space?: RowSpace; reading?: boolean; botId?: string }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  // The log knows its computer by name only: the sign and the link stand where the person has exactly one of that name.
  const same = useShellData().computers.filter((c) => c.name === place?.session);
  const on = same.length === 1 ? same[0] : undefined;
  const g = useStrings(gateStrings);
  const peerLabel = usePeerLabel();
  const delegated = Boolean(claudeSession) && row.sessionId === claudeSession;
  const fail = row.kind === 'error' ? claudeFailOf(row.errorCode, delegated) : null;
  // A row of the Bot's current conversation while it runs on Antigravity: Antigravity's words, never Claude Code's.
  const agy = agyLead && delegated;
  // The plan it runs on was not ready (signed out, missing, not on here, or too old and updated since): one calm line. The way on is
  // the thread's card (PlanCard), and a failed turn is said in the page's words: what the agent wrote stands whole under Advanced,
  // never cut here.
  const missed = fail?.next === 'login' || (told && fail !== null);
  const tone = missed || (row.kind === 'channel' && ownChoice(row.say)) ? '' : RUNTIME_TONE[row.kind];
  const named = row.delegateTitle || place?.title;
  const report = useMemo(() => (row.kind === 'report' ? reportOf(row.text, { title: named }) : null), [row, named]);
  const title = plainLine(scrubSecrets(named || report?.title || ''), 80) || null;
  const href = place?.href;
  const known = knownCauseOf(row.errorCode, delegated);
  const own = missed
    ? t('log.plan.missed', { name: t(agy ? 'plan.google' : 'plan.claude') })
    : row.kind === 'error' && !fail && !row.say
    ? grokRefusal(row.errorCode)?.text ?? t(known ? `log.cause.${known}` : 'log.stopped')
    : fail
    ? // A lost process or connection: its next step already says to check what the prompt did (log.claude.next.checkFirst).
      agy
      // A turn that was refused before it began did nothing: there is nothing to check.
      ? [t(agyFailKeys(fail).cause), t(agyFailKeys(fail).next), ...(fail.next === 'checkFirst' || claudeNeverRan(fail.code) ? [] : [t('log.claude.done')])].join(' ')
      : [t(`log.claude.cause.${fail.code}`), t(`log.claude.next.${fail.next}`), ...(fail.next === 'checkFirst' || claudeNeverRan(fail.code) ? [] : [t('log.claude.done')])].join(' ')
    : row.kind === 'compaction'
      ? t('log.compaction')
      : row.kind === 'fileUnknown'
        ? t('log.fileUnknown')
        : null;
  const channelInfo = row.kind === 'channel' || row.text.startsWith('[channel] ') ? stripChannelTag(row.text) : null;
  // The row's own words stay short. Cut there, they stand whole under Advanced, as what the agent wrote does (an error's help
  // is often its last words), and so do they when a long number in them is shown short.
  // A request is said by its fields: no id, no tag; the agent's own line stays under Advanced where it says more.
  const gate = row.gate;
  const { words, short } = gate ? { words: plainLine(scrubSecrets(gate.text), Infinity), short: gate.more } : rowWords(channelInfo ? channelInfo.body : row.text);
  const raw = own !== null ? (row.raw ?? row.text) : report ? rawOf(report, row.text, row.raw) : (row.raw ?? (!row.say && (short || words.length > ROW_MAX) ? (channelInfo ? channelInfo.body : row.text) : null));
  const displayKind = gate ? g(`gateRow.${gate.ask}`) : channelInfo?.app ?? t(missed ? 'log.plan.kind' : `log.kind.${row.kind}`);
  // A chat app's failure row the page knows is said in its words (channelLog); strip raw "[channel] " tags everywhere.
  const said = row.say
    ? t(row.say.key, 'setting' in row.say ? { setting: t(`set.n.${row.say.setting}`) } : undefined)
    : plainLine(words, ROW_MAX);
  return (
    <li data-chat-row={reading ? '' : undefined} data-foot-host={reading ? '' : undefined} data-waiting={gate?.end === 'open' ? '' : undefined} className={`${s.runtime} ${tone === 'warn' ? s.runtimeWarn : ''} ${tone === 'bad' ? s.runtimeBad : ''} ${grouped ? s.runtimeGrouped : ''}`} data-seq={row.seq} data-kind={row.kind} data-tone={tone || undefined} data-space={space}>
      {/* The tone on the Icon itself: a colour inherited from the row (the web's CSS) does not reach a terminal glyph. */}
      <Icon name={tone === 'bad' ? 'error' : tone === 'warn' ? 'warn' : 'info'} size="sm" className={s.runtimeIcon} {...(tone === 'bad' ? { tone: 'danger' as const } : tone === 'warn' ? { tone: 'warn' as const } : {})} />
      <span className={s.runtimeHead}>
        <span className={s.runtimeKind}>{displayKind}</span>
        {row.peer && ` · ${peerLabel('runtime', row.peer)}`}
        {title && ' · '}
        {/* The task's title is the link to its chat (a row title, not an action). */}
        {title && href ? (
          <Link href={href} variant="plain" underlined={reading} aria-label={t('log.openChatOne', { title })}>
            {title}
          </Link>
        ) : (
          title
        )}
        {place && ' · '}
        {place && <span className={s.runtimePlace}>{on && place.runs === null ? tp('log.place.here', { computer: <ComputerLink name={on.name} id={on.id} variant="quiet" dots={false} /> }) : placeText(t, place)}</span>}
        {/* The helper's card: its model, since when it works, its steps, its computer (read on the web only). */}
        {reading && place && facts && <>{' '}<TaskAbout facts={facts} /></>}
        {report?.state && <>{' · '}<ReportEnding state={report.state} /></>}
        {gate && !told && <>{' · '}<StatusPill {...(gate.end === 'open' ? { plain: true, tone: 'warn' as const } : { quiet: true })}>{g(`gateRow.end.${gate.end}`)}</StatusPill></>}
      </span>
      <span className={s.time}><When at={row.at} /></span>
      {/* The log's own text finds its direction (bdi) and stays at the row's start edge; the Hub's words keep the interface's
          direction (an Arabic line may start with "Bot"). */}
      {report ? (
        <div className={s.runtimeReport}>
          <TaskReport report={report} id={`${botId}:${row.seq}:${row.at}`} at={row.seq} title={title} href={href ?? null} reading={reading} />
          <MadeLine taskId={row.sessionId} seq={row.seq} title={title} />
        </div>
      ) : (
        <span className={s.runtimeText}>{own ?? (row.say ? said : <bdi>{said}</bdi>)}</span>
      )}
      {raw && (
        <div className={s.runtimeRaw}>
          <Disclosure heading={false} centred={reading} title={t('ui.advanced')}>
            <code className={s.mono}><bdi>{plainLine(scrubSecrets(raw), Infinity)}</bdi></code>
          </Disclosure>
        </div>
      )}
    </li>
  );
}

// One model fact. While a change waits for restart, keep the actual conversation and the saved choice distinct.
function modelFact(t: T, bot: BotView, label: string, spec: string, computer: string): string {
  const direct = bot.provider.ready === 'needs_key' ? t('about.model.needsKey', { model: label, provider: bot.provider.label, computer }) : label;
  const lead = bot.lead;
  if (!lead) return direct;
  // A plan's model by its one name, as every list and card says it.
  const account = (google: boolean, model: string | null) => plan.planModelName(plan.planSpec(google ? 'antigravity' : 'claude', model ?? ''));
  const saved = lead.backend === 'llm' ? direct : account(leadAgentOf(lead) === 'antigravity', lead.delegatedModel);
  const now = leadNow(bot);
  if (now === null) return saved;
  const other = ordinaryNow(bot, spec);
  const current = now === 'llm' ? (other !== null ? specLabel(other) : direct) : account(lead.sessionAgent === 'antigravity', leadModelNow(bot));
  return other !== null || leadWaiting(bot) || leadAgentWaiting(bot) || leadModelWaiting(bot) !== null
    ? t('details.after', { current, next: saved })
    : current;
}

const SECTION_ROWS = ['model', 'behaviour', 'workers', 'guardrails', 'voice'] as const;

function summaryLine(t: T, section: typeof SECTION_ROWS[number], bot: BotView, modelLabel: string, modelSpec: string, computer: string): string {
  switch (section) {
    case 'model':
      return modelFact(t, bot, modelLabel, modelSpec, computer);
    case 'behaviour':
      return bot.yoloUnknown ? t('allow.chipUnknown') : bot.yolo ? t('about.behaviour.auto') : t('about.behaviour.ask');
    case 'workers':
      if (!bot.workers.known) return t('about.workers.unknown');
      if (bot.workers.follows === true && (bot.lead?.backend === 'acp' || !isCombined(bot.model))) return t('helpers.same');
      if (bot.workers.backend === 'llm' && bot.routing === 'auto') return t('helpers.nowRouting');
      if (bot.workers.backend === 'llm') return bot.workers.options?.model || t('details.helperDefault');
      return t(bot.workers.agent === 'antigravity' ? 'model.member.antigravity' : 'model.member.claude');
    case 'guardrails':
      return t('about.guardrails', { count: bot.guardrails.length, mode: t(`guard.mode.${bot.guardrailCheck}`) });
    case 'voice':
      return bot.speech.config ? t('voice.rail.custom') : t('voice.rail.default');
  }
}

/** So many open tasks stand in Details, those that wait first; the tab Tasks has all of them. */
const RAIL_TASKS = 5;

interface RailProps {
  bot: BotView;
  /** `chatApps` absent: not known yet, so nothing is said of them. */
  row: Partial<Pick<BotRow, 'chatApps' | 'lastActivityAt'>>;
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
  /** Opens the Feed that was pressed, beside the conversation or in its tab; without it there is no such row. */
  onFeed?: ((feed: string) => void) | undefined;
}

/** The Details rail: four groups under the kit's quiet group heading (SubSection `eyebrow`), one rule and one gap between
 *  each: Bot information (last active, the masked id with its Copy), Open tasks, Access (the link, the chat apps) and
 *  Settings, one openable row per section (its name, its current value under it, a chevron) that opens that section. */
function Rail({ computer, bot, row, link, onOpenSettings, onGiveLink, onOpenLink, onOpenApps, appsPaused, tasks, onMessageTask, onFeed }: RailProps & { computer: string }) {
  // A working link with its visitors off answers only the owner's other Bots: said instead of "Active".
  const linkPrivate = link?.status === 'active' && link.visitors === false;
  const t = useStrings(strings);
  const running = tasks && panelOrderOf(tasks.filter((d) => d.state !== 'closed'));
  const modelLabel = useBotModelLabel(bot.key, bot);
  const modelSpec = useBotModelSpec(bot.key, bot);
  const levelName = useLevelName();
  const apps =row.chatApps?.map((k) => CHAT_SLOTS[k]).join(' ');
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
            // Left out while the agent does not say (undefined): "Never" is only a Bot nobody wrote to yet.
            ...(row.lastActivityAt === undefined ? [] : [{ label: t('rail.lastActive'), value: row.lastActivityAt ? <When at={row.lastActivityAt} /> : t('col.never') }]),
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
              items={running.slice(0, RAIL_TASKS).map((d) => {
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
          {running.length > RAIL_TASKS && <Link variant="nav" href={botLinks.tab(bot.key, 'work')} iconEnd="chevron-right">{t('place.allTasks')}</Link>}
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
          {onOpenApps && row.chatApps && (
            <Row justify="between" wrap>
              <span className={s.help}>{t('tab.apps')}</span>
              <TextButton literal onPress={onOpenApps} aria-label={t('details.appsOpen')}>
                {appsPaused ? t('details.appsPaused') : apps ? <span className={s.railNames}><ChatNames text={apps} /></span> : t('details.appsNone')}
              </TextButton>
            </Row>
          )}
          {onFeed && <InFeedRow botKey={bot.key} visitors={link?.visitors === true} onOpen={onFeed} />}
        </div>
      </SubSection>
      <SubSection title={t('rail.settings')} headingStyle="eyebrow" state={{ kind: 'ready' }}>
        {/* One openable row per settings section: the row itself opens that section of the Settings drawer. */}
        <ItemList
          label={t('rail.settings')}
          items={SECTION_ROWS.map((r) => {
            const section = t(`about.${r}`);
            const fact = summaryLine(t, r, bot, modelLabel, modelSpec, computer);
            // How hard it thinks stands beside its model, where one is set (the agent keeps none a model does not take).
            const value = r === 'model' && bot.effort ? `${fact} · ${levelName(bot.effort)}` : fact;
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
type FileBot = { key: string; uid: string; editable: boolean; /** The folder it works in; '' while not known. */ folder?: string };

/** `clock`: the step the row's relative time stands in (whenStep). A row's "5 seconds ago" is worked out as it draws, so a row
 *  is drawn again when the step moves on, never frozen at the time it was first drawn. */
/** `reading`: the web Activity tab's reading presentation (ActivityLog `reading`): the message's prose in the kit's reading
 *  presentation, the person's on its quiet plate; `space`: the row's relation to the row shown before it (activityRhythm.ts),
 *  which sets the space above it. The Board tile and the archive draw neither.
 *  `waits`: the person's message the Bot has not taken up yet, said under its words. `facts`: the row's helper, for its card; one
 *  object while nothing in it changed. */
type LogItemProps = { waits?: boolean; botName?: string; fileBot?: FileBot; row: LogRow; place?: RowPlaceView | null; facts?: TaskFacts; claudeSession?: string | null; agyLead?: boolean; grouped?: boolean; clock?: number; reading?: boolean; space?: RowSpace; /** A later row says how this row's request ended (gateRow.pure.ts toldLater). */ told?: boolean;
  /** Where the messages came from that this answer answers (cameFrom.ts). */ answers?: Answers;
  /** passingRows: the element's key, the reply being written, the message on its way, and a row that came while the thread was on screen. */
  rowKey?: string; live?: 'on' | 'done'; leaving?: Leaving; fresh?: boolean;
  /** The files it was sent with, while its row names none yet. */
  sentFiles?: Leaving['files'];
  /** Read on the web: an answer that came soon after the Bot's one over it goes on under the same name. */
  goesOn?: boolean;
  /** Read on the web: the quiet line over this row, where another day begins (kit dayLine.ts). */
  day?: string | null };
const WHEN_STEP_MS = 5000;
/** The step a row's relative time stands in at `now` (kit formatRelative: seconds, here in fives, then minutes, hours, days). It
 *  moves on only when the words do, so the old rows of a long thread are not drawn again every few seconds. */
const whenStep = (at: string, now: number): number => {
  const diff = Date.parse(at) - now;
  const age = Math.abs(diff);
  const step = age < 60_000 ? WHEN_STEP_MS : age < 3_600_000 ? 60_000 : age < 86_400_000 ? 3_600_000 : 86_400_000;
  // (The words round down, as here.)
  return Number.isFinite(diff) ? step + Math.floor(age / step) : 0;
};

/** Flat objects (a row's place, the file Bot) made anew on each render of the log: equal when every field is. */
const sameFlat = <O extends object>(a: O | null | undefined, b: O | null | undefined): boolean =>
  a === b || (!!a && !!b && Object.keys(a).length === Object.keys(b).length && (Object.keys(a) as (keyof O)[]).every((k) => a[k] === b[k]));

const sameItem = (a: LogItemProps, b: LogItemProps): boolean =>
  a.row === b.row && a.clock === b.clock && a.botName === b.botName && a.claudeSession === b.claudeSession && a.agyLead === b.agyLead && a.grouped === b.grouped
  && a.told === b.told && a.answers?.id === b.answers?.id && a.reading === b.reading && a.space === b.space && a.waits === b.waits && a.facts === b.facts && a.rowKey === b.rowKey && a.live === b.live && a.leaving === b.leaving && a.sentFiles === b.sentFiles && a.fresh === b.fresh && a.goesOn === b.goesOn && a.day === b.day && sameFlat(a.place, b.place) && sameFlat(a.fileBot, b.fileBot);

/** Memoized (sameItem): the log draws again on every token of a live reply (`tail`), and a row whose props did not change is
 *  not drawn again. */
export const LogItem = memo(function LogItem({ row: r, place, facts, claudeSession, agyLead, botName, fileBot, grouped = false, reading = false, space, waits = false, told = false, answers, live, leaving, sentFiles, fresh = false, goesOn = false }: LogItemProps) {
  const t = useStrings(strings);
  const own = r.kind === 'user' && !r.peer;
  const from = useMemo(() => (own ? cameFrom(r) : null), [own, r]);
  // The reader's own words, written here: their side says whose they are, and the foot says when. A message from elsewhere (a chat
  // app, a voice, another person) keeps its line. The first of the Bot's answers that came together says who speaks, and when; the
  // next ones say it to a screen reader, and by their foot when.
  const plain = reading && own && !from && !r.voice && !r.sender?.who;
  const quiet = plain || (reading && !r.peer && goesOn);
  const time = reading && (!own || plain) ? Date.parse(r.at) : undefined;
  const linked = useLinkHost() !== null;
  const files = r.files === null || !!r.files?.length || !!sentFiles;
  // Copy writes what the row shows: its words as written (a key the prose hides stays hidden), then its files' names. Read on
  // the web it sits in the space under the message (pane.module.css says where that is too little); else in its sender line.
  // Kept while the words are the same: every row draws again when `clock` moves, and the scan for keys reads the whole text.
  // The list of what a message mentions goes with it for the Bot; here its mentions stand under the words.
  const sent = useMemo(() => (own ? mentionsUnpacked(r.text) : null), [own, r.text]);
  // An answer that was stopped ends with a line of the agent's own about it: said in the page's words below. Not looked for while it
  // is written: the Bot can quote such a line and go on.
  const { words: said, stopped } = useMemo(() => (r.kind === 'bot' && live !== 'on' ? stoppedOf(r.text) : { words: r.text, stopped: false }), [r.kind, r.text, live]);
  // A reply that is written while the person looks on comes at an even pace (kit pace.ts), and its row takes it over as it stands. Only
  // what is shown is cleaned and scanned, not the whole text with every piece.
  const written = usePaced(sent ? sent.words + sent.rest : said, live === 'on', live !== undefined);
  const words = useMemo(() => (r.kind === 'user' || r.kind === 'bot' ? messageText(written.text) : ''), [r.kind, written.text]);
  // (A reply still being written has no Copy yet: its words are not scanned with every piece.)
  const growing = live !== undefined || !written.whole;
  const copied = useMemo(() => (growing ? '' : [hideSecrets(words), ...(r.files ?? sentFiles ?? []).map((f) => f.name)].filter(Boolean).join('\n')), [r, sentFiles, words, growing]);
  const sending = leaving?.state === 'out' && <StatusLine>{t('say.sending')}</StatusLine>;
  return r.kind === 'user' || r.kind === 'bot' ? (
    // Read on the web the row keeps the interface's direction (its sender line and its plate at the column's start edge)
    // and the kit sets the words' own (Prose presentation); elsewhere the row takes its text's direction, as before.
    <li data-chat-row={reading ? '' : undefined} data-ask-key={reading && own ? r.seq : undefined} data-mine={own ? '' : undefined} data-chat={own ? undefined : 'reply'} data-waiting={waits ? '' : undefined} className={`${s.bubble} ${own ? s.bubbleUser : s.bubbleBot}`} dir={reading ? undefined : 'auto'} data-seq={r.seq} data-peer={r.peer ? (r.peer.dir ?? 'unknown') : undefined} data-space={space} data-goes-on={goesOn ? '' : undefined} data-only-files={reading && files && !r.text ? '' : undefined} data-copy-host="" data-fresh={fresh ? '' : undefined} data-leaving={leaving?.state} data-live-reply={live === undefined ? undefined : live === 'done' ? 'done' : ''} aria-busy={live === 'on' ? true : undefined}>
      {/* A row of an exchange with another Bot is drawn on the Bot side whatever its role, and says so in place of the sender line. */}
      <div className={`${s.byline} ${quiet ? s.quietByline : ''}`}>
        {r.peer ? <SenderLine peer={{ ...r, peer: r.peer }} /> : r.kind === 'user'
          ? <SenderLine name={writerName(t, r, from)} unsaid={!r.sender?.who && (!from || (from.own && !!r.voice))} />
          : <bdi className={s.author}><BotNameCard name={botName || t('activity.bot')}><SignText sign={botName ? { bot: botName } : { icon: 'hoody-bots' }}>{botName || t('activity.bot')}</SignText></BotNameCard></bdi>}
        {/* A recording says it in words, with its length ("Phone call · 0:12"). */}
        {from && !r.voice && <MessageFrom from={[from]} />}
        {answers && <MessageFrom from={answers.from} answer />}
        <span className={s.time}>{r.kind === 'user' && r.voice && !r.peer ? `${voiceMarkText(t, r.voice)} · ` : ''}{live === undefined && !quiet && <MessageTimeCard at={r.at} />}</span>
        {!reading && <MessageCopy text={copied} at="line" />}
      </div>
      {/* A message of files only has no text line. */}
      {/* Read on the web: the kit draws the prose (the person's on its own plate), the row only bounds it. */}
      {r.text && (
        <div className={reading ? s.reading : s.message} data-over-files={reading && files && copied ? '' : undefined} dir={reading ? undefined : 'auto'}>
          {(words || !stopped) && <Prose text={words} caret={live === 'on' || !written.whole} marks={linked && r.kind === 'bot' && live === undefined} presentation={reading ? (own ? 'sent' : 'reply') : undefined} />}
          {stopped && written.whole && <p className={s.help}>{t('log.kind.provider')}</p>}
          {r.check && live === undefined && written.whole && <LinkCheck answers={r.check} words={r.text} />}
          {/* In the words' box, right under them, also where files follow (data-over-files keeps its room). */}
          {reading && live === undefined && <MessageCopy text={copied} at="under" end={own} time={time} />}
        </div>
      )}
      {sent && <MentionChips list={sent.list} />}
      {sentFiles ? <HeldFiles files={sentFiles} /> : files && <FileCards files={r.files ?? null} bot={fileBot} />}
      {waits && <WaitsNote />}
      {/* Words are there at once, so for them only when it lasts; files take their time, so from the press on. */}
      {sending && (sentFiles ? sending : <Late>{sending}</Late>)}
      {leaving?.state === 'failed' && (
        <div className={s.notGone} role="alert">
          <span>{t('say.notSent')}</span>
          {leaving.again && <TextButton isDisabled={leaving.why !== undefined} disabledReason={leaving.why} onPress={() => leaving.again?.()}>{t('action.tryAgain')}</TextButton>}
          <TextButton onPress={() => leaving.edit?.()}>{t('ui.edit')}</TextButton>
        </div>
      )}
      {reading && files && !r.text && <MessageCopy text={copied} at="under" end={own} time={time} />}
    </li>
  ) : (
    <RuntimeRow row={r} place={place} facts={facts} claudeSession={claudeSession} agyLead={agyLead === true} grouped={grouped} space={space} reading={reading} botId={fileBot?.uid} told={told} />
  );
}, sameItem);

/** Said at the message itself: the Bot has it and is still busy with something else. Heard once, as it comes. */
function WaitsNote() {
  const t = useStrings(strings);
  return <div data-waits=""><StatusLine>{t('say.queued')}</StatusLine></div>;
}

/** The person's message that waits, before the thread has its row: its words where that row will be, and that it waits. Kept
 *  while they are the same, as a row is (LogItem): the thread draws again with the clock and with every piece of a reply. */
const WaitingMessage = memo(function WaitingMessage({ sent: { text: words }, reading }: { sent: SentNow; reading: boolean }) {
  return (
    <div className={`${s.bubble} ${s.bubbleUser}`} data-waiting-message="">
      {words && <div className={reading ? s.reading : s.message}><Prose text={words} presentation={reading ? 'sent' : undefined} /></div>}
      <WaitsNote />
    </div>
  );
});

/** How long after a reply part ends the working row waits for the Bot's read to say the turn still runs (see ActivityLog). */
const REPLY_SETTLE_MS = 1200;
const WORKING = { k: 'working' } as const;
const workingLine = (): string => 'working';

/** A reply longer than this is drawn again at most every LONG_REPLY_STEP_MS while it is written: each drawing cleans and scans
 *  the whole text, so doing it with every piece would cost more the longer the reply is. */
const LONG_REPLY = 4000;
const LONG_REPLY_STEP_MS = 500;
/** The text to draw now: a short reply as it comes, a long one in steps, a finished one whole at once. */
function useSteppedReply(text: string, done: boolean): string {
  const long = !done && text.length > LONG_REPLY;
  const [step, setStep] = useState(text);
  // The steps start at the text of now when a reply turns long, and when one that looked ended goes on (the connection was
  // lost and is back): an earlier step would take words off the screen again.
  const [stepped, setStepped] = useState(long);
  if (stepped !== long) {
    setStepped(long);
    setStep(text);
  }
  const latest = useRef(text);
  useEffect(() => { latest.current = text; });
  // One timer from the first piece that is not drawn yet; none while nothing new comes.
  const behind = long && text !== step;
  useEffect(() => {
    if (!behind) return undefined;
    const next = setTimeout(() => setStep(latest.current), LONG_REPLY_STEP_MS);
    return () => clearTimeout(next);
  }, [behind, step]);
  // Only a step of this same reply (the text goes on from it), never an earlier reply's.
  return long && stepped && text.startsWith(step) ? step : text;
}

/** A stretch of the log's rows, handed to React as one: a render of a long log compares the rows' props here, without an element for
 *  each row. Only a part with something new in it goes on to its rows, and of those only the new ones are drawn (LogItem). */
const LogPart = memo(function LogPart({ rows, decided }: { rows: readonly LogItemProps[]; decided?: ReactNode }) {
  // The decision stands right above the reply being written, else after the rows: the same element before that reply comes and with it.
  const at = decided ? rows.findIndex((r) => r.live) : -1;
  const items = rows.flatMap((props, i) => {
    const key = props.rowKey ?? props.row.seq;
    return [
      ...(i === at ? [<li key="decided">{decided}</li>] : []),
      ...(props.day ? [<li key={`day:${key}`} className={s.dayLine} data-day="">{props.day}</li>] : []),
      <LogItem key={key} {...props} />,
    ];
  });
  if (decided && at < 0) items.push(<li key="decided">{decided}</li>);
  return <>{items}</>;
}, (a, b) => a.decided === b.decided && a.rows.length === b.rows.length && a.rows.every((x, i) => sameItem(x, b.rows[i]!)));
/** The part a row stands in comes from its own number, so it never changes: a row that moved to another part would be another
 *  element, with its opened report and the keyboard gone. */
const PART_ROWS = 25;
const partOf = (seq: number): number => Math.floor(seq / PART_ROWS);

/** The Bot's reply as its session writes it: read-only, from the Bot's current session only; the log row replaces it. A
 *  reply that ended (`done`, its row on its way) says no more that it is being written: the Bot's plain name, no caret. Nor
 *  does it say so where the conversation's line does (`lined`): there its head is the saved message's from the start. */
function LiveReply({ text, botName, reading = false, done = false, lined = false }: { text: string; botName?: string; reading?: boolean; done?: boolean; lined?: boolean }) {
  const t = useStrings(strings);
  // As in its row (LogItem).
  const { words, stopped } = useMemo(() => (done ? stoppedOf(text) : { words: text, stopped: false }), [text, done]);
  const shown = useSteppedReply(words, done);
  const prose = useMemo(() => <Prose text={messageText(shown)} caret={!done} presentation={reading ? 'reply' : undefined} />, [shown, done, reading]);
  return (
    <div className={`${s.bubble} ${s.bubbleBot}`} dir={reading ? undefined : 'auto'} role="group" aria-label={t('activity.liveReply')} data-live-reply={done ? 'done' : ''}>
      <bdi className={s.author}><SignText sign={botName ? { bot: botName } : { icon: 'hoody-bots' }}>{botName ? (done || lined ? botName : t('activity.replying', { name: botName })) : t('activity.bot')}</SignText></bdi>
      <div className={reading ? s.reading : undefined} dir={reading ? undefined : 'auto'}>
        {(words || !stopped) && prose}
        {stopped && <p className={s.help}>{t('log.kind.provider')}</p>}
      </div>
    </div>
  );
}

/** What the line's words are made of besides its kind: the Bot's tasks as last read (else its own count of them), and when the
 *  running turn began. */
export interface LineWork {
  tasks?: readonly Delegate[] | undefined;
  busyCount?: number | undefined;
  turnAt?: number | null;
  /** The Bot's name, for the line that says it reads the message. */
  bot?: string;
}
/** What the line says: the words with the name in them, the muted facts after them, what they leave out of the tasks (the
 *  opener's label), since when it goes on (null: no time, as nothing works), and the one task they name. */
export interface LineSaid {
  words: string;
  name: string | null;
  meta: readonly string[] | null;
  more: string;
  since: number | null;
  task?: Delegate;
  /** The tasks that wait on the person, alone ("1 task needs approval"): what a line too narrow for the words says, whole. */
  asks?: string;
}

/** The line's words, from what activityState says. One task at work is named, and the time is its own; more are counted beside
 *  the words. While the reply is written, or a Stop is on its way, no task is named (a Stop leaves the tasks running). */
export function lineWords(t: T, l: LineTarget, work: LineWork = {}, computer?: string): LineSaid {
  const bg = backgroundWordsOf(work.tasks, work.busyCount);
  const all = bg ? backgroundWords(bg, t) : '';
  const say = (words: string, more = ''): LineSaid => ({ words, name: null, meta: null, more, since: null });
  const waiting = bg?.kind === 'tasks' ? bg.bg.waiting : 0;
  // Beside words that say the Bot works only what waits is said of the tasks, not a second "working".
  const waits = waiting > 0 && bg?.kind === 'tasks' ? backgroundWords({ kind: 'tasks', bg: { ...bg.bg, working: 0 } }, t) : '';
  const asks = waits ? { asks: waits } : {};
  switch (l.k) {
    case 'offline':
      return say(t(l.work ? 'line.offlineWork' : 'line.offline'));
    case 'unreachable':
      if (l.why) return say(t(l.why === 'stopped' ? 'line.stopped' : 'line.paused'));
      return say(t(l.work ? 'line.unreachableWork' : 'line.unreachable'));
    case 'reconnecting':
      return say(t('line.reconnecting', { computer: computer || t('plan.computer') }));
    case 'queued':
      return say(t('line.queued', { count: l.count ?? 1 }));
    case 'waiting':
      return { ...say(t('status.waiting'), all), ...asks };
    default:
      break;
  }
  const meta = l.queued ? [t('line.metaQueued', { count: l.queued })] : null;
  if (l.k === 'stopping') return { ...say(t('line.stopping'), all), meta };
  // The Bot is idle itself: a task that waits on the person comes first, and with it nothing is timed; so does a count alone.
  if (l.k === 'tasks' && bg && (waiting > 0 || bg.kind === 'active')) return { ...say(all), meta };
  const atWork = work.tasks?.filter((d) => d.state === 'working') ?? [];
  // The person's message has just arrived: that comes before the task that was at work already.
  if (l.reading) return { ...say(t('line.reading', { name: work.bot || t('activity.bot') }), waits || (atWork.length > 0 ? t('line.tasks', { count: atWork.length }) : '')), ...asks, meta, since: work.turnAt ?? null };
  const begun = atWork.map((d) => Date.parse(d.startedAt)).filter(Number.isFinite);
  const first = begun.length > 0 ? Math.min(...begun) : null;
  const one = l.k !== 'writing' && atWork.length === 1 ? atWork[0] : undefined;
  if (one) {
    const name = taskTitle(one, t);
    return { words: t('line.workingOn', { task: name }), name, meta, since: first, task: one, more: waits, ...asks };
  }
  return {
    ...asks,
    words: t(l.k === 'writing' ? 'line.writing' : 'line.working'),
    name: null,
    meta,
    since: l.k === 'tasks' ? first : work.turnAt ?? null,
    more: waits || bg?.kind === 'active' ? waits || all : atWork.length > 0 ? t('line.tasks', { count: atWork.length }) : '',
  };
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
  /** Export, beside Archive (the Activity tab only). */
  exporter?: ReactNode;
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
  /** The Bot's computer by name, for the words of a plan's sign-in (PlanCard). */
  computerName?: string;
  /** The plan is at its limit: saves Hoody Free and asks for the new conversation (PlanCard). */
  onUseFree?: UseFree;
  /** The Details panel is open (the header's Details button; `?details=1`). */
  details?: boolean;
  /** What stands in the panel beside the talk besides Details: the programs and files of the Bot's computer (null while it does not
   *  answer), the folder it works in, and a tab the address asks for. */
  panel?: { host: SideHost | null; folder: string; computers: readonly { readonly id: string; readonly name: string }[]; asked?: string | undefined;
    /** What the links in its answers are read against: its computer and realm, and the way to a page of the Hub. */
    links?: TalkHost | undefined };
  /** Closes the Details panel (its Close button; the keyboard goes back to the header's Details button). */
  onDetails?: (open: boolean) => void;
  /** Opens the Feed that was pressed, beside the conversation or in its tab; without it nothing is said of Feeds here. */
  onFeed?: (feed: string) => void;
  /** The restart its computer waits for, where nothing beside this tab says it: on top of the open panel, else over the message box. */
  update?: Update | null;
  /** The Feed stands beside the conversation, in the place of Details: the one it shows ('': none was named), the word that another
   *  one was chosen in it, the way to the tab "Feed", and its Close. */
  side?: { feed: string; onFeed: (feed: string) => void; onTab: (feed: string) => void; onClose: () => void } | undefined;
  /** Filled with the log's reveal (FollowProps.revealRef): the host brings the panel it opened on screen. */
  revealRef?: MutableRefObject<((el: HTMLElement | null) => void) | null>;
  /** The composer (Say): the Bot's own conversation, docked at the bottom of the tab under the log and the rail, held at the
   *  bottom of the page's one scroll. */
  composer?: ReactNode;
  /** The Bot's waiting card (GateCard), drawn at the end of the thread, directly above the dock. */
  card?: ReactNode;
  /** The person asked to go to that card (the bar's Show, the key `w`): the host counts it for a terminal's card. */
  onAskCard?: () => void;
  /** The person's last decision on such a card, under the newest row until the thread goes on (BotPane: Decision). */
  decided?: ReactNode;
  /** The pane's notices when they are drawn in the dock (paneLayout notesInDock), above the chat box. */
  notes?: ReactNode;
  /** Why the Bot stands still, right over its chat box (BotStop, StateNote): its computer is off or not reachable, or it is paused. */
  stopped?: ReactNode;
  /** What the card waits on, for the Waiting-for-you bar in the dock. */
  waiting?: GateEntry | null;
  /** The same in the bar's words: who waits, for what, and how many wait in all. */
  waitingFor?: Pick<NeedsBarProps, 'who' | 'count'>;
  /** A turn runs (the view's turnRunning): with no reply text yet the thread shows a working row. */
  working?: boolean;
  /** The reply the Bot's current session is writing now (BotSource.tail), drawn below the log until its row arrives. */
  tail?: string | null;
  /** That reply ended (its row on its way): drawn without the caret and the "is replying" words. */
  tailDone?: boolean;
  /** Where a runtime row's task lives and runs, and its chat's opener; rows without it show neither. */
  placeOf?: (row: LogRow) => RowPlaceView | null;
  /** The open tasks' cards by session (taskAbout.logic): on the line for the running task, and on each row about one of them. */
  taskFacts?: ReadonlyMap<string, TaskFacts>;
  /** The line at the end of the conversation (BotPane: activityState, held steady by activityTiming): null says nothing is in
   *  flight (the line keeps its place). Given, the thread draws no working row, its reply no "is replying" and its head no live
   *  pill: the line says it, once. */
  line?: LineTarget | null;
  /** When the running turn began (useRunStart), for the line's time. */
  turnAt?: number | null;
  /** The Bot's tasks for the line's opener (BackgroundWork): their panel, links and states. The page gives the label. */
  work?: Omit<BackgroundWorkProps, 'label' | 'lineSays'>;
  /** The line's Stop (the Bot's reply): opens the Stop confirm. Given only while the line is where Stop is (activityState
   *  stopPlace), whatever its words. */
  onStop?: () => void;
  /** Stops a task (asks first). Given while it can be: the line offers it where the one task it names is all that works. */
  onStopTask?: (sessionId: string) => void;
  /** The message the Bot has taken and not begun (Say onSent, `queued`): it says so itself, in the thread. */
  waits?: SentNow | null;
  /** The person's messages on their way (Say onLeaving): in the thread from the press on. */
  leaving?: readonly Leaving[];
  /** When the Bot took the person's last message (epoch ms); null for none now. Their own message brings the thread to its newest. */
  saidAt?: number | null;
  /** The tip about browser alerts may come `now` (the Bot works), or `never` again in this visit: a request needs its room. */
  alertTip?: 'now' | 'never';
}

/** Counts the thread boxes drawn: each mount of the tab gets its own restoration id (below). The id also carries this
 *  document's own mark: the router keeps its places in sessionStorage across a reload, and a count that starts again at 1
 *  would match a place the last document kept for another Bot. */
let threadMounts = 0;
const threadDoc = Math.random().toString(36).slice(2, 10);

type TalkHost = Pick<ChatHost, 'chat' | 'realm' | 'openHub' | 'boardAdd'>;
/** The links and paths in the Bot's answers, as in every chat: an address of a computer by its name, opened beside the talk. */
function TalkLinks({ links, beside, ask, children }: { links: TalkHost | undefined; beside: Side['show']; ask: ((text: string) => void) | undefined; children: ReactNode }) {
  return links ? <ChatLinkHost value={{ ...links, beside, ...(ask ? { ask } : {}) }}>{children}</ChatLinkHost> : children;
}

export function ActivityTab({ page,loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, onOpenArchive, exporter, composer, tail, tailDone, placeOf, taskFacts, card, onAskCard, decided, notes, stopped, waiting, waitingFor, working, line, turnAt = null, work, onStop, onStopTask, waits = null, leaving, saidAt = null, details = false, panel: sidePanel, onDetails, onFeed, update = null, side, revealRef, computerName, onUseFree, alertTip, bot, ...rail }: Props) {
  const t = useStrings(strings);
  const [tasks, setTasks] = useSearchParam('tasks');
  const log = { page, loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, onOpenArchive, exporter };
  // The log follows the newest row only while the reader is at the end (ActivityLog); scrolled up, the dock offers the way
  // back, and when the card or its answers are out of sight it names what waits (kit NeedsBar: Show brings the card, it decides nothing).
  const [behind, setBehind] = useState(false);
  const [cardSeen, setCardSeen] = useState(true);
  // Whether the line at the thread's end is in sight: out of it, the dock's way back says what it says (never both).
  const [lineSeen, setLineSeen] = useState(true);
  // The tip takes a row above the page. It comes once, while the reader is at the newest message, and stays until they answer it:
  // coming and going with the Bot's work, it moved the page twice with every message.
  const [tip, setTip] = useState<'here' | 'never'>();
  if (alertTip === 'never' && tip !== 'never') setTip('never');
  // Not with the message that was just sent: a short answer needs no alert, and a row over the page would move it all at that moment.
  const tipDue = alertTip === 'now' && !tip && lineSeen;
  // A Bot that is at work as it is opened: at once, with the rest of the page.
  const [openedAtWork] = useState(alertTip === 'now');
  if (tipDue && openedAtWork) setTip('here');
  useEffect(() => {
    if (!tipDue) return undefined;
    const id = setTimeout(() => setTip((x) => x ?? 'here'), TIP_AFTER_MS);
    return () => clearTimeout(id);
  }, [tipDue]);
  const jump = useRef<(() => void) | null>(null);
  const showCard = useRef<(() => void) | null>(null);
  // The chat box's input (Say fills it): Jump to newest puts the keyboard there.
  const chatBox = useRef<ChatBoxHandle | null>(null);
  // The Bot's plan cannot answer: its sign-in ends the thread, in place of the failed row. A request that waits on the person
  // comes first.
  const toModel = () => rail.onOpenSettings('model');
  const planCard = usePlanCard(bot, page?.rows, computerName ?? t('plan.computer'), chatBox, onUseFree, toModel);
  // Any other failed run: what happened and Try again at the chat box, in place of its row, unless the computer itself is why nothing can go.
  const failed = useFailedNote(bot, page?.rows, chatBox, card != null || planCard.card !== null || planCard.note != null || stopped != null, toModel);
  const atBox = stopped ?? (card ? undefined : planCard.note ?? failed.note);
  // Live updates unavailable, or a read that failed under a log already shown: with the pane's notices in the dock, this
  // one goes there too (it was under the log's head, off the first screen of a thread that opens at its end).
  // Also keep reconnection in sight on web when the thread opens at its latest message.
  const lagDocked = composer != null && (notesInDock(true) || page?.live === 'reconnecting');
  const lined = line !== undefined;
  // The one message that waits says so itself: the line does not count it too.
  const drawn = line && waits && line.queued === 1 ? { ...line, queued: 0 } : line;
  const plain = drawn && !(waits && drawn.k === 'queued' && drawn.count === 1) ? lineWords(t, drawn, { tasks: work?.tasks, busyCount: work?.busyCount, turnAt, bot: activityBotName(bot) }, computerName) : null;
  const { said, left } = useLiveLine(plain, { bot: bot.uid, tasks: work?.tasks, log: page?.rows, seen: lineSeen });
  // The named task's card stands on the line for as long as the line names that task.
  const lineFacts = said?.task ? taskFacts?.get(said.task.sessionId) : undefined;
  const web = hostEnv().browserPage === true;
  const phone = useIsPhone() && web;
  const name = activityBotName(bot);
  // The Bot's own picture, as beside its messages, alive while it works; a lost connection is not the Bot's doing (the loader),
  // and a queue is the messages' (the clock).
  const picture = web && bot.name && line?.k !== 'reconnecting' && line?.k !== 'queued' ? <BotMark name={bot.name} size="reply" live={line?.tone === 'busy'} /> : undefined;
  // One Stop, at the line's end: the running reply's; with the Bot idle, the one task's the line names. A bare word: the line is
  // its frame. Named after what it stops.
  const stopTask = !onStop && onStopTask && line?.k === 'tasks' ? said?.task : undefined;
  const stop = onStop ?? (stopTask && onStopTask ? () => onStopTask(stopTask.sessionId) : undefined);
  const inspector = details === true && web;
  const facts = details && <Rail computer={computerName || t('plan.computer')} bot={bot} {...rail} onFeed={onFeed} />;
  // The question in sight says itself that the Bot waits, and which of how many: the line keeps to what still works, and Stop.
  const atCard = web && !!card && cardSeen && line?.k === 'waiting';
  const tasksOn = atCard ? backgroundWordsOf(work?.tasks, work?.busyCount) : null;
  const stillWorks = !tasksOn || (tasksOn.kind === 'tasks' && tasksOn.bg.working === 0) ? '' : backgroundWords(tasksOn.kind === 'tasks' ? { kind: 'tasks', bg: { ...tasksOn.bg, waiting: 0 } } : tasksOn, t);
  const needsShown = !!card && !!waiting && !cardSeen;
  const awayWords = said ? [said.words, said.more].filter((w) => w !== '').join(' · ') : '';
  const away = said && !lineSeen && line?.k !== 'waiting' ? { mark: picture, words: awayWords, name: t('line.jump', { line: awayWords }) } : null;
  // The bar's Show, and its key: the card into view and the keyboard on it, not on an answer.
  const showWaiting = () => {
    const onBox = root.current?.querySelector<HTMLElement>(':scope > [data-say-dock] > [data-gate-dock]');
    if (onBox) focusCard(onBox); else showCard.current?.();
    cardMoved.current?.(); onAskCard?.();
  };
  usePageShortcuts([{ key: 'w', label: t('shortcut.waiting'), run: showWaiting, enabled: !!card && !!waiting }]);
  // On a phone the thread scrolls in its own box: the tab takes the height left on screen (activityScroll.ts fitThread).
  const root = useRef<HTMLDivElement>(null);
  const afterRoute = useRouteRendered();
  // A card that came or went, or whose whole call came, is told to that fit at once: a tall one takes the room of the chat box.
  const cardMoved = useRef<(() => void) | null>(null);
  const follow = useRef<(() => void) | null>(null);
  useLayoutEffect(() => fitThread(root.current, afterRoute, cardMoved, () => follow.current?.()), [afterRoute]);
  const cardId = card ? `${waiting?.key ?? 'card'}${waiting?.gate.params || waiting?.gate.text ? ' whole' : ''}` : '';
  useLayoutEffect(() => cardMoved.current?.(), [cardId]);
  // The router's scroll restoration (app/pageRouter.tsx) keeps each scrolled element's place by its position in the page
  // and, on a new address, carries the last address's places over: switched to another Bot and back, it put the other
  // Bot's place on this thread's box once the tab had opened it at its end (a long thread opened thousands of pixels
  // above its end, "Jump to newest" showing). An id of this mount's own names the box instead, so no place kept before
  // the tab mounted ever matches it; the thread opens at its end (ActivityLog's follow rule).
  const [restoreId] = useState(() => `bot-thread-${threadDoc}-${++threadMounts}`);
  // The line's Stop, when the keyboard is on it and it goes with its fact (the reply ended), would leave the
  // keyboard on the page's start: it goes to the chat box instead (Say's slot, without scrolling). Only for a
  // keyboard focus (a tap that focused the button never opens a phone's keyboard), only in a browser.
  const keyedAction = useRef<HTMLElement | null>(null);
  const onLineFocus = (e: FocusEvent<HTMLDivElement>) => {
    const el = e.target;
    let keyed = false;
    try {
      keyed = el.matches(':focus-visible');
    } catch {
      keyed = false;
    }
    keyedAction.current = keyed && el.closest('[data-line-end]') ? el : null;
  };
  // The keyboard moved on (to another control, or to the page with a click: the button is still there): forgotten. A
  // button that went keeps its mark for the effect below.
  const onLineBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget || e.target.isConnected) keyedAction.current = null;
  };
  const stopHere = stop !== undefined;
  useLayoutEffect(() => {
    const el = keyedAction.current;
    if (!web || !el || el.isConnected) return;
    keyedAction.current = null;
    const now = document.activeElement;
    if (now && now !== document.body) return;
    chatBox.current?.focus();
  }, [web, stopHere]);
  // What stands beside the conversation, its width, and the line one reads kept in its place as it comes and goes.
  const beside = inspector ? 'details' : side && web ? 'feed' : null;
  const panel = usePanelWidth(root, beside);
  const rows = page?.rows;
  const chat = useMemo<SideChat>(() => ({
    kind: 'bot', key: bot.key, place: { computer: computerName ?? '', folder: sidePanel?.folder ?? '' }, edits: [], can: { files: MAY }, working: bot.turnRunning,
    // Only its answers are read here: an address of a computer that it names can be looked at.
    talk: botTalk((rows ?? []).filter((r) => r.kind === 'bot'), { text: (r) => r.text, from: () => null, line: () => null }),
  }), [bot.key, bot.turnRunning, computerName, sidePanel?.folder, rows]);
  const room = useElementWidth(root, web);
  const openSide = useCallback((open: boolean) => onDetails?.(open), [onDetails]);
  const sideState = useSidePanel({ chat, room, open: inspector, onOpen: openSide, asked: sidePanel?.asked });
  const fills = inspector && sideState.fills;
  // What waits for the person stands on the message box, whole from its first drawing (kit GateDock), as in an agent's chat. Without a
  // box here, and in a terminal, it ends the conversation.
  const docked = web && !!composer && !fills && card != null && card !== false;
  const endCard = docked ? undefined : card ?? planCard.card ?? undefined;
  // One function for as long as the tab stands: the rows of the log are not drawn again for it.
  const showBeside = useRef(sideState.show);
  showBeside.current = sideState.show;
  const openBeside = useCallback<Side['show']>((what) => showBeside.current(what), []);
  const addWords = useCallback((text: string) => { chatBox.current?.fill?.(text); }, []);
  useKeptPlace(root, beside ?? 'alone');
  // The person's own messages, each with where it stands, to jump to (the outline of every chat), and the talk cut down to its results.
  const threadRef = useRef<HTMLDivElement>(null);
  const open = card ? 'needs' as const : working || (tail != null && !tailDone) ? 'running' as const : null;
  const waitsRow = web && rows && waits ? rowOfSent(rows, waits)?.seq ?? null : null;
  const asked = useMemo(() => {
    if (!web || !rows) return [];
    return outlineOf(rows, { open, queued: waitsRow }, (x) => hideSecrets(messageText(x)));
  }, [web, rows, open, waitsRow]);
  const outlined = asked.length > 2 && !fills;
  const [brief, setBrief] = useState<Brief>({ on: false });
  const isBrief = brief.on && outlined;
  const showBrief = useCallback((on: boolean) => setBrief((was) => {
    if (was.on === on) return was;
    const el = threadRef.current, edge = (el?.getBoundingClientRect().top ?? 0) + 80;
    const at = Array.from(el?.querySelectorAll('[data-ask-key]') ?? []).findLast((x) => x.getBoundingClientRect().top <= edge)?.getAttribute('data-ask-key') ?? '';
    return { on, at: on ? '' : at };
  }), []);
  return (
    <div ref={root} className={s.activity} data-activity="" data-file-zone="" data-end-card={endCard != null ? '' : undefined} data-inspecting={(beside !== null && !fills) || undefined} data-side-fills={fills || undefined} data-feeding={beside === 'feed' || undefined} style={beside === 'details' ? { '--panel-w': `${sideState.width}px` } as CSSProperties : beside ? panel.style : undefined}>
      {tip === 'here' && <NotifyHint kind="bot" />}
      {outlined && <div className={s.outline} data-outline-lane=""><Outline log={threadRef} items={asked} short={isBrief} onShort={showBrief} /></div>}
      <div ref={threadRef} className={s.thread} data-thread="" data-scroll-restoration-id={restoreId} inert={fills}>
        {details && !web && (
          <aside className={s.details} data-details-panel="" aria-label={t('rail.details')} tabIndex={-1}>
            <SubSection title={t('rail.details')} actions={{ secondary: [{ id: 'details-close', label: t('details.closeShort'), name: t('details.close'), icon: 'x', dismiss: true, onPress: () => onDetails?.(false) }] }}>
              {facts}
            </SubSection>
          </aside>
        )}
        <TalkLinks links={web ? sidePanel?.links : undefined} beside={openBeside} ask={composer ? addWords : undefined}>
        <ActivityLog
          {...log}
          botName={activityBotName(bot)}
          fileBot={{ key: bot.key, uid: bot.uid, editable: bot.caps.botExpect, folder: sidePanel?.folder ?? '' }}
          claudeSession={claudeSessionOf(bot)}
          agyLead={bot.lead?.sessionAgent === 'antigravity'}
          hideTasks={tasks === 'hide'}
          onHideTasks={(v) => setTasks(v ? 'hide' : undefined, { replace: true, keepScroll: true })}
          tail={tail}
          tailDone={tailDone}
          placeOf={placeOf}
          taskFacts={taskFacts}
          working={lined ? false : working}
          lined={lined}
          // The conversation's end, where the answer will stand: one line of fixed height, whatever it says, so neither the
          // thread nor the chat box moves with it.
          line={lined ? (
            <div {...(web ? { onFocus: onLineFocus, onBlur: onLineBlur } : {})}>
              <ActivityLine
                words={atCard ? null : said?.words ?? null}
                name={said?.name}
                tone={line?.tone}
                mark={picture}
                since={said?.since}
                left={left}
                meta={said?.meta}
                moreFirst={!!said?.asks}
                // Always there on the web (its status region says the end of the work); a terminal draws its label or nothing.
                more={work && (web || !!said?.more) && !(atCard && !stillWorks) ? <BackgroundWork {...work} onStopTask={onStopTask} calm={atCard} label={atCard ? stillWorks : (phone && said?.asks) || (said?.more ?? '')} lineSays={said !== null} /> : null}
                // The named task's card (web), then Stop.
                about={web && lineFacts ? <TaskAbout facts={lineFacts} /> : null}
                end={stop ? <Button size="sm" variant="secondary" chip={false} icon="stop" onPress={stop} aria-label={t('line.stopName', { name: stopTask ? taskTitle(stopTask, t) : name })} data-line-end="" data-bare-words="">{t('bot.stop')}</Button> : undefined}
              />
            </div>
          ) : undefined}
          lineSays={said !== null}
          onLineSeen={setLineSeen}
          waits={waits}
          leaving={leaving}
          waitingRow={waits && <WaitingMessage sent={waits} reading={web} />}
          card={endCard}
          standsFor={card || (stopped && planCard.note) ? null : planCard.standsFor ?? failed.standsFor}
          cardFor={card && waiting ? waiting.ref.id : null}
          decided={decided}
          lagBand={!lagDocked}
          onBehind={setBehind}
          onCardSeen={setCardSeen}
          jumpRef={jump}
          placeId={web && !isBrief ? bot.key : undefined}
          chatBox={chatBox}
          showCardRef={showCard}
          revealRef={revealRef}
          followRef={follow}
          saidAt={saidAt}
          reading={web}
          brief={brief}
          isBrief={isBrief}
        />
        </TalkLinks>
      </div>
      {inspector && (
        <aside className={s.inspector} data-details-panel="" aria-label={t('rail.details')} tabIndex={-1}>
          <SideEdge side={sideState} />
          {update && !fills && <UpdateSide inPanel update={update} />}
          <SidePanel chat={chat} side={sideState} host={sidePanel?.host ?? null} computers={sidePanel?.computers} about={<div className={s.sideFacts}>{facts}</div>}
            onRemark={composer ? (words) => chatBox.current?.fill?.(words) : undefined} />
        </aside>
      )}
      {side && beside === 'feed' && <FeedSide key={bot.key} botKey={bot.key} feed={side.feed} width={panel} onFeed={side.onFeed} onTab={() => side.onTab(side.feed)} onClose={side.onClose} />}
      {web && !details && beside === null && onDetails && <PanelOpener onOpen={() => onDetails(true)} />}
      {/* Keep the composer last in the tab order, aligned with the thread beside the inspector. */}
      {composer && (
        <div className={s.sayDock} data-say-dock="" inert={fills}>
          {/* What waits for an answer comes first, then the restart, then the Feed. */}
          {needsShown && waiting && <NeedsBar gates={[waiting]} {...waitingFor} onShow={showWaiting} flush={web} />}
          {update && !inspector && <UpdateRow update={update} />}
          {/* Beside the conversation the Feed says all of this itself. */}
          {onFeed && beside !== 'feed' && <InFeedLine botKey={bot.key} onOpen={onFeed} />}
          {notes}
          {lagDocked && <LagBand page={page} error={error} onRetry={onRetry} />}
          {/* On the web the dock sets the gaps between its rows: its bars sit flush in the column, and Jump to newest draws
              the hairline that ends the transcript unless the Waiting-for-you bar above it already does. */}
          {/* While the line at the thread's end is out of sight, the same button says what it says and leads there: the Bot's
              work is always said in one place, never in two. (A waiting card has its own bar, above.) */}
          {(behind || away) && <JumpToNewest onPress={() => jump.current?.()} flush={web} rule={!needsShown} {...(away ? { line: away } : {})} />}
          {atBox}
          {docked && <GateDock narrow={phone}>{card}</GateDock>}
          <ChatBoxProvider value={chatBox}>{composer}</ChatBoxProvider>
          {!lined && lagDocked && page?.live === 'reconnecting' && (
            <StatusPill tone="warn" dot>{t('activity.live.reconnecting')}</StatusPill>
          )}
        </div>
      )}
      {web && !fills && <ChatEdges className={s.edges} />}
    </div>
  );
}

export { bringTopIntoView } from './activityScroll';

/**
 * The log column alone: the Activity tab's (task updates hidden through the page URL) and a Board tile's (tile.tsx,
 * hidden in the tile's own state, never the host page's URL).
 */
/** Whether only the results are read, and where the log then stands: at a message, or ('') at its start. */
interface Brief { on: boolean; at?: string }

const NONE_LEAVING: readonly Leaving[] = [];
/** How long the Bot works before the tip about browser alerts comes. */
const TIP_AFTER_MS = 10_000;
/** How long after its rows are there a thread is still opening: it stands at its end, and nothing is seen to move there. */
const OPENING_MS = 700;
interface FollowProps {
  /** The person's messages on their way (Say): drawn in the log from the press on. */
  leaving?: readonly Leaving[];
  brief?: Brief;
  /** Only the results are drawn: each message of the person's with its last answer. */
  isBrief?: boolean;
  /** Draw the live-updates band under the log's head (default); false when the host draws it elsewhere (its dock). */
  lagBand?: boolean;
  /** A turn runs: with no reply text yet, a working row ends the thread. */
  working?: boolean;
  /** The host's line at the thread's end (the Activity tab): its last row, after whatever ends the thread. */
  line?: ReactNode;
  /** That line says something: a thread with no message is then not said to be empty. */
  lineSays?: boolean;
  /** Whether that line is in sight above the dock (the host says it there when it is not). */
  onLineSeen?: (seen: boolean) => void;
  /** The person's message the Bot has not taken up yet: said at its row, or by `waitingRow` until the thread has it. */
  waits?: SentNow | null;
  /** That message, drawn in its row's place (the Activity tab; a Board tile sends none). */
  waitingRow?: ReactNode;
  /** The waiting card, drawn at the end of the thread (the Activity tab; a Board tile draws its own above the log). */
  card?: ReactNode;
  /** The person's last decision, under the newest row until the thread goes on: before the reply that follows from it. */
  decided?: ReactNode;
  /** Whether the reader is behind: scrolled up when something new arrived at the end (the host shows Jump to newest). */
  onBehind?: (behind: boolean) => void;
  /** Whether enough of the card is in sight above the dock to do without Show. */
  onCardSeen?: (seen: boolean) => void;
  /** Filled with the host's Jump to newest: to the end of the scroll, the keyboard on the chat box. */
  jumpRef?: MutableRefObject<(() => void) | null>;
  /** The chat whose reading place is kept while the person is elsewhere (the web's Messages page). */
  placeId?: string | undefined;
  /** The chat box's input, where Jump to newest puts the keyboard (the Activity tab's; a Board tile has none). */
  chatBox?: MutableRefObject<ChatBoxHandle | null>;
  /** Filled with the host's Show (NeedsBar): the card into view and the keyboard on it. */
  showCardRef?: MutableRefObject<(() => void) | null>;
  /** Filled with a way to bring an element above the log on screen (the Details panel the person opened): when that
   *  scroll takes the reader off the end, the log stops following it, so its next resize does not take them back down; a
   *  reader left at the end (the panel already on screen) keeps following. */
  revealRef?: MutableRefObject<((el: HTMLElement | null) => void) | null>;
  /** Filled with the log's own step to its newest content, for a host that has just given the thread a new height (fitThread):
   *  nothing happens to a reader who has moved up. */
  followRef?: MutableRefObject<(() => void) | null>;
  /** When the person's own last message was taken: a new one brings the log to its newest, wherever they were reading. */
  saidAt?: number | null;
  /** The reading presentation (the Activity tab in a browser; never the Board tile or the terminal): one start edge, the
   *  space above each row from its relation to the row before (activityRhythm.ts), the kit's reading prose. */
  reading?: boolean;
  /** The host draws that line (the Activity tab): the head shows no live pill (the line says the connection), and the reply
   *  being written does not say so itself. */
  lined?: boolean;
}

export function ActivityLog({ botName, fileBot, page, loading, error, errorDetail, onRetry, onLoadOlder, loadingOlder, olderFailed, hideTasks, onHideTasks, onOpenArchive, exporter, composer, tail, tailDone = false, placeOf, taskFacts, working, line, lineSays = false, onLineSeen, waits = null, waitingRow, card, decided, lagBand = true, lined = false, onBehind, onCardSeen, jumpRef, placeId, chatBox, showCardRef, revealRef, followRef, saidAt = null, claudeSession = null, agyLead = false, reading = false, brief, isBrief = false, standsFor = null, cardFor = null, leaving = NONE_LEAVING }: LogProps & FollowProps & { /** The id of the request whose card is `card`: its open row is not said twice. */ cardFor?: string | null; /** The row the card stands in place of (PlanCard): not said twice. */ standsFor?: number | null; agyLead?: boolean; fileBot?: FileBot; hideTasks: boolean; onHideTasks: (hide: boolean) => void; composer?: ReactNode; tail?: string | null; tailDone?: boolean; placeOf?: (row: LogRow) => RowPlaceView | null; taskFacts?: ReadonlyMap<string, TaskFacts>; /** The Bot's current Claude Code conversation (logic.ts claudeSessionOf), for the words of its rows. */ claudeSession?: string | null }) {
  const t = useStrings(strings);
  // No timer of its own: the time at this render (a row's relative time moves on with the log's renders, whenStep).
  const now = useNow(false);
  const colRef = useRef<HTMLDivElement>(null);
  useFootPress(colRef, reading);
  const cardRef = useRef<HTMLDivElement>(null);
  const pageRows = page?.rows;
  const rows = useMemo(() => pageRows && withoutWentAgain(pageRows), [pageRows]);
  const answered = useMemo(() => answersOf(pageRows), [pageRows]);
  const kept = hideTasks && rows ? rows.filter((r) => !isTaskUpdate(r.kind)) : rows;
  // The failed row the card at the end stands in place of (PlanCard) is not said twice.
  const unsaid = standsFor !== null ? kept?.filter((r) => r.seq !== standsFor) : kept;
  const logged = useMemo(() => unsaid && withoutCard(isBrief ? resultsOf(unsaid) : unsaid, cardFor), [unsaid, cardFor, isBrief]);
  // Read on the web the reply being written stands in the log itself, and a decision just made right above it.
  const inLog = reading && !isBrief;
  const pass = usePassing(reading && !isBrief && page !== undefined, logged, leaving, inLog && tail ? tail : null, tailDone);
  const shown = pass.rows;
  const told = useMemo(() => new Set([...toldLater(logged ?? []), ...updatedSince(logged ?? [])]), [logged]);
  const hidden = (rows?.length ?? 0) - (kept?.length ?? 0);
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
  // A timer that fires before this clock is there (`n` changed, still settling) waits again: else the row stays away.
  const [n, settled] = useState(0);
  useEffect(() => {
    if (!settling) return undefined;
    const id = setTimeout(() => settled((x) => x + 1), Math.max(0, replyAt + REPLY_SETTLE_MS - Date.now()) + 1);
    return () => clearTimeout(id);
  }, [settling, replyAt, n]);
  const workingShown = useSteadyPhase(workingRow && !settling ? WORKING : null, workingLine, !!tail || hasCard);
  // The follow rule (the kit's, SessionView): the log lives in the page's one scroll. It opens at the end; while the reader
  // is at the end (within a line) it follows anything new at the end (a row, the live reply growing, the working row, the
  // card); once they have scrolled up it never moves by itself and says it is behind. `wasEnd` is where the reader was
  // before the change, noted on every scroll and after every move of our own.
  const wasEnd = useRef(true);
  // The scroll position and content height last seen: only a move up leaves the end, unless the content shrank. Content that
  // grows under a reader at the end (the dock's bars, a late font) lowers the end before the scroll event is read, and content
  // that shrinks for a moment clamps or anchors the position up; neither is the reader leaving it.
  const last = useRef({ top: 0, height: 0, client: 0 });
  const placing = useRef(false);
  const behindRef = useRef(false);
  const setBehind = useCallback((b: boolean) => {
    if (behindRef.current === b) return;
    behindRef.current = b;
    onBehind?.(b);
  }, [onBehind]);
  const lineRef = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const measureCard = useCallback(() => {
    const el = waitingIn(cardRef.current);
    const row = lineRef.current;
    // No card and no line, or no one to tell: nothing is measured (onScreenOf reads layout up the whole ancestor chain).
    if (!(el && onCardSeen) && !(row && onLineSeen)) return;
    const v = onScreenOf(colRef.current);
    if (!v) return;
    // The line counts as in sight while its middle is: the dock's button that stands in for it takes room of its own, which
    // only moves the line further out, so the two never take turns. No height: not laid out yet, as the card below.
    const at = row?.getBoundingClientRect();
    // (A log that follows its end has the line in sight: what is drawn on the way there, or not placed yet, is not out of it.)
    if (at && at.height > 0) onLineSeen?.((wasEnd.current && !el && !placed.current && !lowPaneOf(colRef.current)) ||(at.top + at.bottom) / 2 > v.top && (at.top + at.bottom) / 2 < v.bottom);
    if (!el || !onCardSeen || pressed.current) return;
    const b = el.getBoundingClientRect();
    // A card with no height is not laid out yet (the terminal lays out at its next frame, after this is first asked):
    // its place says nothing, so what was known stands until a measure that sees it. Reading it as off screen drew the
    // "Waiting for you" strip for some frames on every open, under a card in full view.
    if (b.height === 0) return;
    const sc = scrollerOf(colRef.current);
    const below = sc ? sc.scrollHeight - sc.clientHeight - sc.scrollTop : 0;
    const room = barRoomOf(colRef.current);
    if (!reading) { onCardSeen(cardSeen(b, v, room, below)); return; }
    const tab = colRef.current?.closest('[data-activity]');
    const writing = tab?.querySelector(':scope > [data-say-dock] textarea:focus') != null;
    const head = headOver(colRef.current);
    const covered = head && sc ? Math.max(0, sc.getBoundingClientRect().top + head - v.top) : 0;
    onCardSeen(cardSeen(b, v, room, below, (space) => answersSeen(el, { top: space.top + covered, bottom: space.bottom }, writing, hostEnv().browserPage === true ? window.innerHeight : 0)));
  }, [onCardSeen, onLineSeen, reading]);
  useEffect(() => {
    if (hasCard && onCardSeen && reading) return watchCardInput(measureCard, pressed);
    return undefined;
  }, [hasCard, onCardSeen, measureCard, reading]);
  // To the newest content: the thread's end, or the start of a waiting card that the end would cut (cardStartIn), so that what
  // it asks is read before its buttons. The log puts each card there once, and again while it still stands there (its box or the
  // rows above changed size); a reader who scrolls on, down to its buttons, is left there.
  const placed = useRef<{ card: Element | null; top: number; left?: boolean } | null>(null);
  const control = useRef<ReturnType<typeof keepCardControl>>(null);
  const keepControl = useCallback((sc: HTMLElement, remember = false) => {
    const end = cardRef.current;
    const active = end?.ownerDocument?.activeElement;
    if (!end || !active || (!remember && !control.current && !end.contains(active))) { control.current = null; return false; }
    const card = waitingIn(end);
    const col = colRef.current;
    const start = cardStartIn(col, sc, card);
    const asking = card?.querySelector('[data-ask-gate]') ?? null;
    const answers = start !== null && (remember ? sc.scrollTop > start + 1
      : !!control.current && placed.current?.card === asking && !!placed.current.left);
    const view = visibleOf(col);
    control.current = card && view ? keepCardControl(sc, card, remember || start === null ? null : control.current, end, answers,
      { top: view.top + headOver(col), bottom: view.bottom }) : null;
    if (control.current && !control.current.keep && placed.current) placed.current.left = false;
    if (!control.current?.keep || !card || start === null) return false;
    placed.current = { card: asking, top: start, left: true };
    if (sc.scrollTop >= start - 1) wasEnd.current = true;
    noteSeen(last, sc);
    setBehind(control.current.behind);
    return true;
  }, [setBehind]);
  const stoodHere = useCallback(() => {
    const was = placed.current;
    return wasEnd.current && (!was || (!was.left && Math.abs(last.current.top - was.top) <= 1));
  }, []);
  const [glide] = useState(glideOf);
  /** The card the log was last brought to its end with. */
  const askedLast = useRef<Element | null>(null);
  const cardWentAt = useRef(0);
  /** The log's width at its last move: at a new one its rows are laid out anew, which is no move to show. */
  const wide = useRef(0);
  const openedAt = useRef(0);
  const [turned] = useState(cardSettles);
  const settles = useCallback((sc: HTMLElement) => turned(sc, stoodHere() || !!control.current?.keep) &&!readerMovedRecently(), [turned, stoodHere]);
  const toLatest = useCallback((sc: HTMLElement, restore = settles(sc)) => {
    const card = waitingIn(cardRef.current);
    const start = cardStartIn(colRef.current, sc, card);
    const before = last.current, col = colRef.current;
    const asking = card?.querySelector('[data-ask-gate]') ?? null;
    // A card that just came: the talk glides up for it, as for a new row, and the card comes along. It glides back when the card goes,
    // also while the dock's own line about it goes a moment later.
    const came = asking !== null && asking !== askedLast.current;
    if (asking === null && askedLast.current !== null) cardWentAt.current = Date.now();
    const went = asking === null && Date.now() - cardWentAt.current < OPENING_MS;
    askedLast.current = asking;
    // The eye sees the way (kit glide.ts), never in the thread's first moments, at a new size, or under a card that stands.
    const showWay = () => {
      if (!reading || !col) return;
      if (before.height <= 0 || !openedAt.current || Date.now() - openedAt.current <= OPENING_MS) { wide.current = sc.clientWidth; glide.note(sc, col, col.querySelector('ol')); return; }
      // A short talk stands on the message box, and moves with it as the box grows or shrinks.
      const stands = before.top === 0 && sc.scrollTop === 0 && wide.current === sc.clientWidth;
      wide.current = sc.clientWidth;
      if (!(came || went || (!card && (stands || before.client === sc.clientHeight)))) glide.note(sc, col, col.querySelector('ol'));
      else glide.from(sc, col, sc.scrollTop - before.top, sc.clientHeight, col.querySelector('ol'));
    };
    if (start === null) {
      placed.current = null;
      toEnd(sc, col);
      showWay();
      if (control.current) keepControl(sc, true);
      return;
    }
    const was = placed.current;
    // No move of the reader's: a log that got taller ends earlier, and the browser cuts its place to that end; at a new width the
    // rows above are drawn anew, and the place moves along with the card.
    if (was && was.card === asking && (was.left || (!restore && Math.abs(sc.scrollTop - start) > 1
      && Math.abs(sc.scrollTop - Math.min(was.top, sc.scrollHeight - sc.clientHeight)) > 1))) return;
    sc.scrollTop = start;
    placed.current = { card: asking, top: sc.scrollTop };
    showWay();
    if (control.current) keepControl(sc, true);
  }, [glide, keepControl, reading, settles]);
  // A hand that moves the log up ends a glide that still runs, where it stands.
  const read = page !== undefined;
  useLayoutEffect(() => { if (read && !openedAt.current) openedAt.current = Date.now(); }, [read]);
  useEffect(() => {
    const sc = scrollerOf(colRef.current);
    if (!sc || !reading) return undefined;
    const off = handUp(sc, () => {
      const by = glide.stop();
      if (by < 1) return;
      sc.scrollTop -= by;
      noteSeen(last, sc);
      wasEnd.current = false;
    });
    return () => { off(); glide.stop(); };
  }, [glide, read, reading]);
  /** The reader is at that card's start or below it, which counts as the end. */
  const atCard = (sc: HTMLElement, remember = false) => {
    const card = waitingIn(cardRef.current);
    const start = cardStartIn(colRef.current, sc, card);
    if (start === null) {
      if (remember) placed.current = null;
      return false;
    }
    if (sc.scrollTop < start - 1) return false;
    // A reader up the thread when the request arrived may have gone straight to its buttons.
    if (remember) {
      const asking = card?.querySelector('[data-ask-gate]') ?? null;
      if (placed.current?.card !== asking) placed.current = { card: asking, top: start, left: Math.abs(sc.scrollTop - start) > 1 };
    }
    return true;
  };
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
  const rowTop = (seq: number) => rowTopIn(colRef.current, seq);
  // The task filter pressed further down the thread (the head shows there while the reader moves back up): the row they read
  // stays where it is on screen as task updates go or come above it.
  const readAt = useRef<{ seq: number; top: number } | null>(null);
  const pressHideTasks = (hide: boolean) => {
    readAt.current = wasEnd.current ? null : readingAt(colRef.current, (page?.rows ?? []).filter((r) => !isTaskUpdate(r.kind)).map((r) => r.seq));
    onHideTasks(hide);
  };
  useLayoutEffect(() => {
    anchor.current = null;
    letGo();
    const at = readAt.current;
    readAt.current = null;
    const sc = scrollerOf(colRef.current);
    const top = at ? rowTop(at.seq) : undefined;
    if (!at || !sc || top === undefined) return;
    sc.scrollTop += top - at.top;
    noteSeen(last, sc);
  }, [hideTasks]);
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
    const stood = placed.current !== null && Math.abs(sc.scrollTop - placed.current.top) <= 1;
    if (top !== undefined) sc.scrollTop += top - a.top;
    if (placed.current && stood) placed.current = { ...placed.current, top: sc.scrollTop };
    noteSeen(last, sc);
    // The reader's place is kept, and so is whether they were followed.
    wasEnd.current = onEnd(sc) || (wasEnd.current && (atEnd(sc) || atCard(sc)));
  }, [firstSeq]);
  // The box that scrolls the log, as its last scroll or resize found it (below): looking for it reads the style of every element
  // above the log, which a new row or a token of a reply need not wait for.
  const scRef = useRef<HTMLElement | null>(null);
  // Asked once, as the tab mounts: only a whole talk that was not left further up opens at its end.
  const [rowsAtEnd] = useState(() => (placeId === undefined || keepsChatPlace(placeId) ? null : chatRowsAtEnd((by, sc) => {
    // Rows out of sight got their real heights: the log stands where it stood, a move of the reader's not heard yet stays theirs, and
    // the eye has no way to see (glide).
    const col = colRef.current;
    if (!col) return;
    const at = placed.current;
    if (at && Math.abs(last.current.top - at.top) <= 1) placed.current = { ...at, top: at.top + by };
    last.current = { ...last.current, top: last.current.top + by, height: sc.scrollHeight };
    glide.note(sc, col, col.querySelector('ol'));
  })));
  const scroller = useCallback(() => (scRef.current?.isConnected ? scRef.current : scrollerOf(colRef.current)), []);
  // Its newest words count as seen only when they stand here (data.ts useReportSeen): read, and the reader down at them.
  useEndHeld(!fileBot || isBrief || lastSeq === null || loading || error ? null : botEnd(fileBot.key), () => {
    const sc = scroller(), col = colRef.current;
    return !(reading && col && isCovered(col)) && (!sc || atEnd(sc));
  });
  // Back in a chat that was left further up (kit chatPlace.ts). While its rows are still being sized it is put there again.
  const cameBack = useRef(false);
  const goBack = useCallback((sc: HTMLElement): boolean => {
    const at = placeId ? toChatPlace(placeId, sc) : null;
    if (!at) return false;
    wasEnd.current = false;
    placed.current = null;
    noteSeen(last, sc);
    setBehind(at.news);
    moveHead(colRef.current, sc, null);
    return true;
  }, [placeId, setBehind]);
  // Words of the log are being selected: it stands still, and what comes meanwhile waits behind the button, as after a scroll up.
  const keepWords = useCallback((sc: HTMLElement): boolean => {
    // (Exactly the end, not a line's leeway: a reply grows by one line at a time.)
    if (!wasEnd.current || onEnd(sc) || !selectsIn(colRef.current)) return false;
    wasEnd.current = false;
    placed.current = null;
    noteSeen(last, sc);
    setBehind(true);
    return true;
  }, [setBehind]);
  useLayoutEffect(() => {
    const sc = scroller();
    if (!sc) return;
    if (keepControl(sc) || keepWords(sc)) { measureCard(); return; }
    // The first rows of a chat that was left further up: it opens there again, else at its end.
    if (!cameBack.current && lastSeq !== null) {
      cameBack.current = true;
      if (goBack(sc)) { measureCard(); return; }
    }
    // Followed while the reader is at the end, and again once the log ends where they stand (its content got shorter).
    if (wasEnd.current || onEnd(sc)) {
      toLatest(sc);
      noteSeen(last, sc);
      wasEnd.current = true;
      setBehind(false);
      moveHead(colRef.current, sc, 'own');
    } else {
      setBehind(true);
      moveHead(colRef.current, sc, null);
    }
    measureCard();
  }, [lastSeq, tailLen, workingShown.phase, hasCard, waits?.at, setBehind, measureCard, toLatest, scroller, keepControl, keepWords, goBack]);
  useLayoutEffect(() => {
    if (!placeId) return undefined;
    const sc = scroller();
    // Not before the log has been put at its place: rows just read stand at the top for a moment, which is nobody's place.
    return () => { if (cameBack.current) noteChatPlace(placeId, sc?.isConnected ? sc : null); };
  }, [placeId, read, scroller]);
  // Results open at their start; back in the whole talk it stands at the message that was read.
  useLayoutEffect(() => {
    const sc = scroller();
    if (!sc || brief?.at === undefined) return;
    const to = brief.at === '' ? null : colRef.current?.querySelector(`[data-ask-key="${CSS.escape(brief.at)}"]`);
    placed.current = null;
    sc.scrollTop = to ? sc.scrollTop + to.getBoundingClientRect().top - sc.getBoundingClientRect().top - 60 : 0;
    noteSeen(last, sc);
    wasEnd.current = atEnd(sc);
    setBehind(!wasEnd.current);
  }, [brief, scroller, setBehind]);
  useEffect(() => hearReaderInput(), []);
  const restorePlace = useCallback((sc: HTMLElement) => {
    if (!keepControl(sc)) {
      toLatest(sc, true);
      noteSeen(last, sc);
      setBehind(false);
    }
    measureCard();
  }, [keepControl, toLatest, setBehind, measureCard]);
  // Swapping the request's details can cut the place to a shorter end and grow past it again. Before the scroll event,
  // go by where the log stood last time, while we can still tell that the reader hadn't left.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || hostEnv().browserPage !== true || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      if (placing.current || !wasEnd.current || readerMovedRecently()) return;
      // A new request can take the old one's place without changing the size of the box.
      if (!stoodHere() && (!placed.current?.card || card.contains(placed.current.card))) return;
      const sc = scroller();
      if (sc) restorePlace(sc);
    });
    observer.observe(card, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [hasCard, stoodHere, scroller, restorePlace]);
  // How far the reader has moved down since they last moved up: the head goes after a few px, not on a finger's tremble.
  const downBy = useRef(0);
  // Which element scrolls the log can change while it is drawn: below the layout's phone breakpoint the detail area stops
  // scrolling and an ancestor takes over (ListDetailPage.module.css). So the scroll is heard at the document (scroll events
  // do not bubble; the capture phase sees every one) and the scroller is asked again at each event. A new scroller starts
  // from where it stands (`last` is its own).
  useEffect(() => {
    scRef.current = scrollerOf(colRef.current);
    const onScroll = (e: Event) => {
      const sc = scrollerOf(colRef.current);
      if (!sc) return;
      if (!isScrollOf(e, sc)) {
        // A low pane scrolls around the thread: the card comes and goes with it, the reader's place in the thread stays.
        const pane = cardRef.current && lowPaneOf(colRef.current);
        if (pane && isScrollOf(e, pane)) measureCard();
        return;
      }
      if (scRef.current !== sc) {
        scRef.current = sc;
        if (!control.current?.keep) placed.current = null;
        noteSeen(last, sc);
      }
      // At a new width the buttons can move even if the scroll event reports the same place.
      const cut = control.current?.keep && sc.scrollTop < last.current.top && onEnd(sc) && !readerMovedRecently();
      if ((settles(sc) || cut) && wasEnd.current && !placing.current && (control.current?.keep || sc.scrollTop !== last.current.top)) {
        restorePlace(sc);
        return;
      }
      // The reader moving up leaves the end; a move the browser made because a size changed does not (followsAfter), and the
      // next change (the box's resize, a new row) takes the log back to the end.
      const inCard = atCard(sc, true);
      wasEnd.current = inCard || followsAfter(wasEnd.current, last.current, sc, readerMovedRecently);
      // The log's own moves are noted already (noteSeen), so what is left here is the reader's.
      const up = readerMovedUp(last.current, sc, { input: readerMovedRecently });
      // The log got shorter under a reader at its end (a decided card folds): the browser put it at its new end, and the eye sees the way.
      const was = last.current, list = colRef.current;
      if (reading && list && wasEnd.current && sc.scrollTop < was.top && was.client === sc.clientHeight && sc.scrollHeight < was.height - FOLLOW_LINE
        && Math.abs(was.height - sc.scrollHeight - (was.top - sc.scrollTop)) <= 2 && openedAt.current > 0 && Date.now() - openedAt.current > OPENING_MS) {
        glide.from(sc, list, sc.scrollTop - was.top, sc.clientHeight, list.querySelector('ol'));
      }
      downBy.current = up ? 0 : downBy.current + Math.max(0, sc.scrollTop - last.current.top);
      moveHead(colRef.current, sc, up ? 'up' : downBy.current > SHOW_GAP ? 'down' : null);
      noteHeard(last, sc);
      if (!keepControl(sc, true) && (inCard || (wasEnd.current && atEnd(sc)))) setBehind(false);
      const a = anchor.current;
      const top = a ? rowTopIn(colRef.current, a.seq) : undefined;
      if (a && top !== undefined && a.seq === firstSeqRef.current) a.top = top;
      measureCard();
    };
    return onAnyScroll(onScroll);
  }, [setBehind, measureCard, keepControl, settles, restorePlace, glide, reading]);
  // Content that changes size after it is drawn (fonts, wrapping, the dock's own bars) moves the end and the card: at the end
  // the log stays there, and whether the card is in sight is asked again. (`hasRows`: the list of rows itself is watched too.)
  const hasRows = page !== undefined && (page.rows.length > 0 || (shown?.length ?? 0) > 0);
  // The message box drawn anew in one step leaves the thread taller for a moment. Safari cuts the place then, and the sizes are
  // the same again when the scroll is told, so it would read as the reader's own move up.
  useEffect(() => {
    const dock = colRef.current?.closest('[data-activity]')?.querySelector<HTMLElement>(':scope > [data-say-dock]');
    if (!dock || hostEnv().browserPage !== true || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      const sc = scroller();
      if (!sc || placing.current || !wasEnd.current || readerMovedRecently()) return;
      const up = last.current.top - sc.scrollTop;
      // By no more than all of the box is high, as it was or as it is (a request in it can be higher than what is left of the thread).
      const high = dock.offsetHeight + Math.max(0, sc.clientHeight - last.current.client);
      if (up > 1 && up <= Math.max(sc.clientHeight / 2, high)) restorePlace(sc);
    });
    observer.observe(dock, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [hasRows, scroller, restorePlace]);
  useEffect(() => {
    const col = colRef.current;
    if (!col) return undefined;
    return observeLogResize(col, () => {
      // A report opens or folds: its place is being kept (keepPlace), which then says where the reader stands.
      if (placing.current) return;
      const sc = scrollerOf(colRef.current);
      if (sc && scRef.current !== sc) {
        // Another element scrolls the log now (a resize across the breakpoint): its own place is the one to follow from.
        scRef.current = sc;
        if (!control.current?.keep) placed.current = null;
        noteSeen(last, sc);
      }
      if (sc && (keepControl(sc) || keepWords(sc))) { measureCard(); return; }
      if (sc && cameBack.current && !wasEnd.current && Date.now() - openedAt.current < OPENING_MS && !readerMovedRecently() && goBack(sc)) { measureCard(); return; }
      // Also when the end has come to where the reader stands (the chat box got shorter).
      if (sc && (wasEnd.current || onEnd(sc))) {
        toLatest(sc);
        noteSeen(last, sc);
        wasEnd.current = true;
        setBehind(false);
        moveHead(colRef.current, sc, 'own');
      } else moveHead(colRef.current, sc, null);
      measureCard();
    });
  }, [hasRows, setBehind, measureCard, toLatest, keepControl, keepWords, goBack]);
  // A task's report opened or folded by the reader (TaskReport): what they read stays where it is, so a log at its end is not
  // followed to its new end. Folded back to the end, it is followed again. `placing`: the new sizes are not laid out yet.
  const keepPlace = useCallback<KeepPlace>((change, foot = null) => {
    const col = colRef.current;
    const sc = scrollerOf(col);
    if (!col || !sc) return change();
    placing.current = true;
    holdPlace(col, sc, change, foot, () => {
      placing.current = false;
      noteSeen(last, sc);
      wasEnd.current = onEnd(sc);
      if (wasEnd.current) setBehind(false);
      measureCard();
    });
  }, [setBehind, measureCard]);
  const toNewest = useCallback((): boolean => {
    const sc = scroller();
    if (!sc) return false;
    letWordsGo(colRef.current);
    if (placed.current?.left && cardRef.current?.nextElementSibling?.matches('[data-waiting-message]')) {
      control.current = null;
      toEnd(sc, colRef.current);
    } else {
      placed.current = null;
      toLatest(sc);
    }
    noteSeen(last, sc);
    wasEnd.current = true;
    setBehind(false);
    measureCard();
    moveHead(colRef.current, sc, 'down');
    return true;
  }, [setBehind, measureCard, toLatest, scroller]);
  // Somebody who sends a message wants to see it and its answer, also from the middle of an old one. The keyboard stays put.
  const saidSeen = useRef(saidAt);
  useLayoutEffect(() => {
    if (saidAt === null || saidAt === saidSeen.current) return;
    saidSeen.current = saidAt;
    if (!control.current?.keep || control.current.field !== document.activeElement) toNewest();
  }, [saidAt, toNewest]);
  // At the press already, where the thread draws it from then on.
  const lastLeft = leaving.at(-1)?.id ?? 0;
  const leftSeen = useRef(lastLeft);
  useLayoutEffect(() => {
    if (lastLeft <= leftSeen.current) return;
    leftSeen.current = lastLeft;
    if (!control.current?.keep || control.current.field !== document.activeElement) toNewest();
  }, [lastLeft, toNewest]);
  if (jumpRef) {
    jumpRef.current = () => {
      if (!toNewest()) return;
      // The button goes with this press: the keyboard moves to the chat box, under the newest content.
      chatBox?.current?.focus();
    };
  }
  if (followRef) {
    followRef.current = () => {
      const sc = scrollerOf(colRef.current);
      if (sc && !keepControl(sc) && !keepWords(sc) && wasEnd.current &&!readerMovedUp(last.current, sc, { input: readerMovedRecently })) {
        toLatest(sc);
        noteSeen(last, sc);
      }
      if (hasCard) measureCard();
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
      const el = waitingIn(cardRef.current);
      const sc = scrollerOf(colRef.current);
      // A low pane at its end shows the chat box alone: the thread itself comes on screen first.
      if (lowPaneOf(colRef.current)) bringTopIntoView(sc);
      const v = visibleOf(colRef.current);
      if (!el || !sc || !v) return;
      // Into the space the dock leaves (a sticky dock is not something scrollIntoView avoids): the card's end just above the
      // dock, or, for a card taller than that space, its start at the top, where the log holds it (toLatest).
      const b = el.getBoundingClientRect();
      const gap = SHOW_GAP;
      let d = Math.max(0, b.bottom - (v.bottom - gap));
      if (b.top - d < v.top + gap) d = b.top - (v.top + gap);
      if (cardStartIn(colRef.current, sc, el) !== null) {
        placed.current = null;
        toLatest(sc);
        noteSeen(last, sc);
        wasEnd.current = true;
        setBehind(false);
      } else if (d !== 0) {
        sc.scrollTop += d;
        noteSeen(last, sc);
        wasEnd.current = atEnd(sc);
        if (wasEnd.current) setBehind(false);
      }
      // A tall card starts at the thread's top: the head does not stand over it.
      moveHead(colRef.current, sc, 'down');
      // Never onto Allow once: letters typed after Show allow nothing.
      ownFocus(() => focusCard(el));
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
      // The waiting card itself, which the page gives the keyboard as the Bot opens: a followed log has put it in its place (toLatest).
      if (wasEnd.current && target.matches('[data-ask-gate]') && cardRef.current?.contains(target)) return;
      const r = target.getBoundingClientRect();
      // Reached by moving up, the control may lie under the log's head, which that move has brought back.
      const top = view.top + headOver(col);
      // Taller than the thread (a waiting card, which the page focuses as it opens): from its start, never by its middle, which put
      // Allow once in view and the command it allows above the edge. One that shows its start stays where it is.
      if (r.height > view.bottom - top) {
        if (r.top < top - 1 || r.top > view.bottom - SHOW_GAP * 6) sc.scrollTop += r.top - top - SHOW_GAP;
        return;
      }
      if (r.top < top + SHOW_GAP || r.bottom > view.bottom - SHOW_GAP) {
        sc.scrollTop += (r.top + r.bottom - top - view.bottom) / 2;
        if (cardRef.current?.contains(target)) keepControl(sc, true);
      }
    });
  }

  // The log's head stands at the thread's top at any scroll, so a control of it that takes the focus needs none: the scroll
  // the browser makes for it is taken back before it is drawn.
  const headFocused = () => {
    const sc = scrollerOf(colRef.current);
    if (sc && hostEnv().browserPage === true) sc.scrollTop = last.current.top;
  };

  const live = page?.live;
  // What ends the rows shown: the reply being written, the working row and the waiting card start a turn after the person's
  // message and belong to anything else (activityRhythm.ts).
  const lastRow = shown?.at(-1);
  const endsInMessage = lastRow && authorOf(lastRow) !== 'task';
  const after = reading ? lastAuthor(shown) : null;
  // The waiting message's own row, never that of another one sent before it; null until the thread has it.
  const waitsAt = waits && shown ? rowOfSent(shown, waits)?.seq ?? null : null;

  const parts: { id: number; rows: LogItemProps[] }[] = [];
  /** The message over this row; the task rows between two messages belong to the first. */
  let said: LogRow | undefined;
  shown?.forEach((r, i) => {
    const before = shown[i - 1];
    const goesOn = reading && r.kind === 'bot' && !r.peer && said?.kind === 'bot' && !said.peer && !newRun(Date.parse(r.at), Date.parse(said.at));
    if (r.kind === 'bot' || r.kind === 'user') said = r;
    let part = parts.at(-1);
    const mark = pass.markOf?.(r);
    // A row that began as a passing one stays in the stretch it was first drawn in: in another it would be another element.
    const id = mark?.part ?? (mark?.leaving || mark?.live ? part?.id : undefined) ?? partOf(r.seq);
    if (!part || id > part.id) parts.push(part = { id, rows: [] });
    if (mark && mark.part === null && (mark.leaving || mark.live)) pass.drawn(mark.key, part.id);
    part.rows.push({
      ...(mark ? { rowKey: mark.key, live: mark.live, leaving: mark.leaving, sentFiles: mark.files, fresh: mark.fresh } : {}),
      row: r, clock: whenStep(r.at, now), botName, fileBot, place: placeOf?.(r), facts: r.sessionId ? taskFacts?.get(r.sessionId) : undefined, claudeSession, agyLead,
      told: told.has(r.seq), answers: answered.get(r.seq), grouped: r.kind === 'channel' && before?.kind === 'channel', waits: r.seq === waitsAt, ...(reading ? { reading, space: spaceOf(before, r), goesOn, day: dayLineOf(Date.parse(r.at), before ? Date.parse(before.at) : undefined, now) } : {}),
    });
  });
  // Where the log itself holds the reply being written, it holds the decision above it too, from its first moment on.
  const decidedIn = inLog ? (parts.find((p) => p.rows.some((r) => r.live)) ?? parts.at(-1))?.id : undefined;

  return (
    <ReportPlace.Provider value={keepPlace}>
      <div ref={colRef} className={s.logCol} data-reading={reading ? '' : undefined} data-last={after ?? undefined}>
        <div className={s.logHead} data-log-head="" onFocus={reading ? (e) => { followKeys(e); headFocused(); } : undefined}>
          <SrOnly><h3>{t('activity.title')}</h3></SrOnly>
          {!lined && live && live !== 'no_stream' && (lagBand || live !== 'reconnecting') && (
            <StatusPill tone={live === 'up_to_date' ? 'ok' : 'warn'} dot>
              {t(`activity.live.${live}`)}
            </StatusPill>
          )}
          {/* One hand: every act of this line is a quiet word with its sign; the one that stays on keeps its plate. */}
          <div className={s.logActs}>
            {page && page.rows.length > 0 && (
              <Button variant="ghost" size="sm" icon={hideTasks ? 'eye-off' : 'eye'} pressed={hideTasks} onPress={() => pressHideTasks(!hideTasks)}>{t('activity.hideTasks')}</Button>
            )}
            {onOpenArchive && <Button variant="ghost" size="sm" icon="file-archive" onPress={onOpenArchive}>{t('archive.open')}</Button>}
            {exporter}
          </div>
          {hidden > 0 && <span className={s.help}>{t('activity.tasksHidden', { count: hidden })}</span>}
          {page && page.archiveRows > 0 && <span className={s.logArchive}>{t('activity.archive', { count: page.archiveRows })}</span>}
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
        {page && page.rows.length === 0 && !tail && !workingRow && !workingShown.phase && !hasCard && (!lineSays || (reading && !!chatBox)) && !waits && leaving.length === 0 && (
          <div className={s.centeredState}>
            <CardScope>
              {/* "Write it below" only where there is a chat box below (a Board tile has none). */}
              {reading && chatBox
                ? <BotEmpty name={botName ?? ''} chatBox={chatBox} />
                : <EmptyState size="sm" icon="logs" title={t(chatBox ? 'activity.start' : 'activity.empty')} body={t(chatBox ? 'activity.startBody' : 'activity.emptyBody')} />}
            </CardScope>
          </div>
        )}
        {page && (page.rows.length > 0 || (shown?.length ?? 0) > 0) && (
          <>
            {page.hasOlder && (
              <div className={s.older}>
                <TextButton icon="arrow-up" isDisabled={loadingOlder} onPress={loadOlder}>
                  {t('activity.older')}
                </TextButton>
                {olderFailed && <span className={s.help}>{t('activity.olderFailed')}</span>}
              </div>
            )}
            <ol ref={!reading ? undefined : rowsAtEnd ?? chatRows} className={s.log} data-ends-message={endsInMessage ? '' : undefined} aria-label={t('activity.title')} onFocus={(e) => revealControl(e.target)} data-reading={reading ? '' : undefined}>
              {parts.map(({ id, rows }) => <LogPart key={id} rows={rows} decided={id === decidedIn ? decided : undefined} />)}
            </ol>
          </>
        )}
        {!(page && decidedIn !== undefined) && decided}
        {tail && !(inLog && page) ? <LiveReply botName={botName} text={tail} reading={reading} done={tailDone} lined={lined} /> : workingShown.phase ? (
          <StatusSlot leaving={workingShown.leaving} data-working-slot="">
            <div className={s.working}>
              <Spinner label={t('activity.working')} />
              <bdi aria-hidden="true">{botName ? t('activity.progress', { name: botName }) : t('activity.working')}</bdi>
            </div>
          </StatusSlot>
        ) : null}
        {card != null && (
          <div ref={cardRef} className={s.cardEnd} data-card-end=""
            onFocus={e => {
              if (hostEnv().browserPage === true && e.target.matches('button, [role="button"]') && e.target.matches(':focus-visible')) {
                e.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
                revealControl(e.target);
              }
              const sc = scroller();
              if (sc) keepControl(sc, true);
            }}
            onBlur={() => {
              const sc = scroller();
              if (sc) keepControl(sc, true);
            }}>
            {card}
          </div>
        )}
        {waits && waitsAt === null && waitingRow}
        {line && <div ref={lineRef} className={s.lineSlot} data-line-slot="">{line}</div>}
        {composer}
      </div>
    </ReportPlace.Provider>
  );
}
