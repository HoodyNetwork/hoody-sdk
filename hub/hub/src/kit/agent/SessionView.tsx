// SessionView: one conversation, read through a ConversationSource. The transcript is a list of turns (the person's message, the
// agent's activity ledger, its reply and the turn's foot) and the open gates, in a column that follows new output while the reader is
// at the end; under it, pinned, the working bar (what the newest turn is doing, with the host's Stop). It draws what the source's
// snapshot says and nothing else: a gate card decides only when the source is active and `can('decide' | 'answer')` says so.
// The same view serves the AI tab, the dock and tiles; the size class sets the column width.
import { Fragment, createContext, memo, useCallback, useContext, useDeferredValue, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, LinkButton, cx } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { Disclosure } from '../controls/Disclosure';
import { formatDateTime } from '../format';
import { Icon } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { HeldBand } from '../states/HeldBand';
import { Band } from '../states/Band';
import { Skeleton } from '../states/States';
import { useStrings } from '../strings';
import { useNow } from '../useNow';
import { AttachChip, AttachList } from './AttachChips';
import { StoredPicture } from './StepPictures';
import { hostEnv } from '@core';
import { dayLineOf, newRun } from '../chat/dayLine';
import { useFootPress } from '../chat/footPress';
import { Lamp } from '../chat/Lamp';
import { Outline, type OutlineItem } from '../chat/Outline';
import { answerTo, groupsOf, stateOf } from '../chat/outline.pure';
import { answersSeen, bringCard, cardPlaceIn, cardSettles, keepCardControl, watchCardInput, writingInCard } from './cardPlace';
import { keepsChatPlace, noteChatPlace, toChatPlace } from './chatPlace';
import { chatRows, letWordsGo } from './chatRows';
import { focusCard } from './focusCard';
import { DecidedLine } from './GateCard';
import { FIRST_TURN, gateBeside, gateTurn } from './gateTurn.pure';
import { JumpToNewest } from './JumpToNewest';
import { GateDock } from './GateDock';
import { NeedsBar } from './NeedsBar';
import { MessageCopy, Prose, ReplyBox, ReplyFooter, siteMark } from './Reply';
import { useLinkHost } from './linkHost';
import { WayButton } from './WayButton';
import { Things } from './things/Things';
import { Author, SentText, useAgentName } from './SentMessage';
import { incoming, sentCopy, sentLine } from './SentMessage.pure';
import { ResultRow } from './ResultRow';
import { StepPictures } from './StepPictures';
import { RetryDialog } from './RetryDialog';
import { StepTrail, stepText, type WorkPart } from './StepTrail';
import { SummaryNote } from './SummaryNote';
import { convKey, gateIdOf, isActive, limitKeyOf, signInFailureOf, signInKeyOf, type ConversationSource, type ConvBlock, type ConvSnapshot, type CreditLinks, type SignInTurn, type SendOutcome, type GateEntry, type RowAction, type StepView } from './source';
import { useKeepChatDrafts } from './gateDraft';
import { useNotUsed } from './notUsed';
import { NotUsedCard } from './NotUsedCard';
import { SourceGate } from './SourceGate';
import { TalkPartsContext } from './talkParts';
import { useGateArm } from './useGateArm';
import { turnPhase, type TurnPhase } from './turnPhase';
import { useWhy } from './why';
import { useElapsedWords } from './elapsed';
import { LiveMark } from './LiveMark';
import { usePageSeen } from './pageSeen';
import { useSteadyPhase, type BarPhase } from './steadyPhase';
import { steadyTurns, type Drawn } from './steadyKeys';
import { sameBlocks, sameDrawn, type Kept } from './sameBlocks';
import { glideOf, handUp, keepReading, readAt, type ReadAt } from './glide';
import { usePaced } from './pace';
import { Late } from './Late';
import { StatusSlot } from './StatusSlot';
import { ReviewStrip } from './ReviewStrip';
import type { SizeClass } from './useSizeClass';
import { chatEnd, holdsTurn, isCovered, useEndHeld } from '../endShown';
import approvalStrings from './ApprovalMode.strings.en.json';
import strings from './SessionView.strings.en.json';
import s from './SessionView.module.css';

/** What a user row needs to offer its actions: the source (they are checked against it where pressed), and the host's draft. */
interface RowCtx {
  source: ConversationSource;
  /** Puts a message taken back into the host's composer. Without it no row offers Edit (nowhere to put the text). */
  onTakeBack?: (text: string) => void;
  /** The host keeps the files of a message taken back (its draft holds attachments). Without it Edit is offered only on rows that
   *  carry none, so no file is dropped. */
  takeBackFiles?: boolean;
}

const LABEL: Record<RowAction, 'sv.resend' | 'sv.retry' | 'sv.edit' | 'sv.remove' | 'sv.checkAgain'> = { resend: 'sv.resend', retry: 'sv.retry', takeBack: 'sv.edit', editQueued: 'sv.edit', withdraw: 'sv.remove', check: 'sv.checkAgain' };
/** The source method and capability each row action goes through: Edit on a queued message asks the agent to take it back, as Remove does;
 *  Check again (a take-back of unknown outcome) only reads the row back. */
const METHOD: Record<RowAction, 'resend' | 'retry' | 'takeBack' | 'withdraw' | 'check'> = { resend: 'resend', retry: 'retry', takeBack: 'takeBack', editQueued: 'withdraw', withdraw: 'withdraw', check: 'check' };

/** The actions of a user row that can be drawn now: the host's block names them, the source must have the method, and Edit needs
 *  somewhere to put the text (and, on a row with files, a host draft that keeps them). */
function rowActionsOn(b: Extract<ConvBlock, { k: 'user' }>, row: RowCtx): RowAction[] {
  const src = row.source;
  if (incoming(b.sender) || !isActive(src) || !b.req || !b.actions) return [];
  return b.actions.filter((a) => typeof src[METHOD[a]] === 'function'
    && (a !== 'takeBack' || (!!row.onTakeBack && (!!row.takeBackFiles || !b.files?.length)))
    && (a !== 'editQueued' || !!row.onTakeBack));
}

/** Send again, Retry, Edit and Remove under a user message (`on` = rowActionsOn, not empty). The source's capability table is the truth at the
 *  press, and says why a button cannot act. `lead`: a note stands before them, so the first one is separated from it by a dot. */
function RowActions({ b, row, on, sendAgain = false }: { b: Extract<ConvBlock, { k: 'user' }>; row: RowCtx; on: readonly RowAction[]; /** Retry is called Send again: what stopped the turn is put right. */ sendAgain?: boolean }) {
  const t = useStrings(strings);
  const why = useWhy();
  useContext(SourceNow);
  const [full, setFull] = useState(false);
  const [retry, setRetry] = useState<{ source: ConversationSource; key: string; confirm: () => Promise<SendOutcome> } | null>(null);
  const src = row.source;
  if (incoming(b.sender) || !isActive(src) || !b.req) return null;
  const req = b.req;
  const press = (a: RowAction) => {
    // Checked again where the action is taken: the facts may have changed since the button was drawn.
    if (!src.can(METHOD[a]).ok) return;
    if (a === 'resend') void src.resend?.(req);
    else if (a === 'retry') void src.retry?.(req, confirm => setRetry({ source: src, key: req.key, confirm }));
    else if (a === 'withdraw') void src.withdraw?.(req, 'remove');
    else if (a === 'check') void src.check(req);
    else if (a === 'editQueued') {
      // The text comes back only when the agent answered withdrawn; `onTakeBack` is the draft of the chat this row was pressed in. What
      // any other answer means the host's row says (its note), never this button.
      const put = row.onTakeBack;
      void src.withdraw?.(req, 'edit').then((r) => { if (r.k === 'withdrawn' && r.text) put?.(r.text); });
    } else {
      const r = src.takeBack?.(req);
      setFull(!!r && r.k === 'refused' && r.code === 'draft_full');
      if (r && r.k === 'text') row.onTakeBack?.(r.text);
    }
  };
  const confirm = retry?.source === src && retry.key === req.key && on.includes('retry') && src.can('retry').ok
    ? retry.confirm : null;
  const blocked = on.map((a) => src.can(METHOD[a])).find((c) => !c.ok);
  return (
    <>
      {/* The actions wrap as one group, with a dot only between two of them: a narrow row never starts a line with a dot. */}
      <span className={s.rowActs}>
        {on.map((a, i) => (
          <span key={a} className={s.rowAction}>
            {i > 0 && <span aria-hidden="true">·</span>}
            <TextButton isDisabled={!src.can(METHOD[a]).ok || a === 'retry' && b.retryChecking} onPress={() => press(a)}>{t(a === 'retry' && b.retryChecking ? 'sv.retryChecking' : a === 'retry' && sendAgain ? 'sv.resend' : LABEL[a])}</TextButton>
          </span>
        ))}
      </span>
      {blocked && !blocked.ok && <span>{why(blocked)}</span>}
      {full && <span role="status">{t('sv.editFull')}</span>}
      {confirm && <RetryDialog computer={src.snapshot().meta?.computer} confirm={confirm} close={() => setRetry(null)} />}
    </>
  );
}

/** A reply at the pace it is read (pace.ts). What closes it (its result, its foot) comes once its last word stands. */
function Written({ text, live, fresh, children }: { text: string; live: boolean; fresh: boolean; children: (words: string, whole: boolean) => ReactNode }) {
  const p = usePaced(text, live, fresh);
  return children(p.text, p.whole);
}

function BlockBody({ b, botName, turnMenu, row, onReview, moveRetry, onSwitchModel, upgradeHref, parts, ran, said, edits, made, fresh }: { /** The note drawn beside its line of steps (spokenNote). */ said?: string; /** The chat was on screen before this block came: its words are written out before the person's eyes. */ fresh?: boolean; /** The steps of the whole turn, for its result. */ made?: readonly StepView[]; /** The whole stretch of work this block begins (joinWork). */ parts?: readonly WorkPart[]; ran?: string; edits?: ConvSnapshot['edits']; b: ConvBlock; botName?: string; turnMenu?: TurnMenu; row?: RowCtx; onReview?: () => void; moveRetry?: boolean; onSwitchModel?: () => void; upgradeHref?: string }): ReactNode {
  const t = useStrings(strings);
  const talk = useContext(TalkPartsContext);
  const node = talk.node?.(b.key);
  if (node !== undefined) return node;
  switch (b.k) {
    case 'user': {
      const actions = row ? rowActionsOn(b, row) : [];
      const on = moveRetry ? actions.filter(a => a !== 'retry') : actions;
      const by = talk.by?.(b.key);
      return (
        <div className={s.userWrap} data-incoming={incoming(b.sender) || by?.side === 'other' || undefined} data-copy-host="">
          <Author who={b.sender ?? "you"} name={botName} at={b.at} by={by} fallbackTime={b.area === 'recent' ? t('sv.earlier') : undefined} />
          {/* (a message whose text a reload lost has only its line below: no empty bubble) */}
          {(b.text || !!b.files?.length) && <div className={s.userRow}>
            <div className={s.user}>
              <SentText text={b.text} sender={b.sender} />
              {b.files && b.files.length > 0 && (
                <AttachList label={t('sv.attSent')} big>
                  {b.files.map((f) => (f.stored
                    ? <StoredPicture key={f.id} id={f.stored} name={f.name} />
                    : <AttachChip key={f.id} kind={f.kind} url={f.url} name={f.name} meta={f.gone ? t('sv.pic.none') : f.meta} />))}
                </AttachList>
              )}
            </div>
          </div>}
          {/* The message's meta row: its state and actions (a failed turn's prompt was taken by the agent, so it has no note of its
              own: its actions still draw). When it was sent is in the foot under it. */}
          {b.sending && b.note ? <Late><p className={s.userState}><Icon name="clock" size="sm" className={s.userStateMark} /><span>{b.note.text}</span></p></Late>
            : (b.note || (row && on.length > 0)) && <p className={cx(s.userState, b.note?.bad && s.bad)}>{b.note && !b.note.bad && <Icon name="clock" size="sm" className={s.userStateMark} />}{b.note && <span>{b.note.text}</span>}{row && on.length > 0 && <RowActions b={b} row={row} on={on} />}</p>}
          <MessageCopy text={sentCopy(b.text, b.files?.map((f) => f.name), b.sender)} at="under" end={!incoming(b.sender) && by?.side !== 'other'} time={by || (b.sender && b.sender !== 'you') ? undefined : b.at} />
        </div>
      );
    }
    case 'steps': return <StepTrail b={b} parts={parts} ran={ran} said={said} />;
    case 'summary': return <SummaryNote text={b.text} />;
    case 'reply':
      if (!b.text) return null;
      return (
        <Written text={b.text} live={b.streaming || !!b.unfinished} fresh={!!fresh}>{(words, whole) => <ReplyBox>
          {b.explanation && !b.streaming ? (
            <>
              <p className={s.line}>
                {b.explanation.text}
                {b.explanation.link && <> <Link href={b.explanation.link.href} variant="inline">{b.explanation.link.label}</Link></>}
              </p>
              <Disclosure heading={false} title={t('sv.original')}>
                <Prose text={b.text} marks />
              </Disclosure>
            </>
          ) : <Prose text={words} caret={b.streaming || !whole} unfinished={b.unfinished || !whole} marks />}
          {b.cut && <p className={s.muted}>{b.cut}</p>}
          {whole && b.final && !b.streaming && !b.unfinished && <ResultRow text={b.text} files={b.files} edits={edits} steps={made} onReview={onReview} />}
          {/* The newest turn's pictures stand under its answer; an older one's in its opened step, read only then. */}
          {whole && edits && b.final && !b.streaming && made?.some((r) => r.pictures?.length) && <StepPictures items={made.flatMap((r) => r.pictures ?? []).slice(-4)} />}
          {/* The foot: Copy, the turn's menu, the cost and when this answer was finished. Who wrote it is seen by its place, so the
              header row over the turn is there for a screen reader alone (quietAuthor), with the full time in it. */}
          {whole && b.final && !b.streaming && !b.unfinished && <ReplyFooter text={b.text} cost={b.cost} at={b.at} took={ran ? t('sv.trail.worked', { time: ran }) : undefined} menu={turnMenu && <MenuOf b={b} turnMenu={turnMenu} />} />}
        </ReplyBox>}</Written>
      );
    case 'decided': return <div className={s.ledger}><DecidedLine d={b.d} /></div>;
    // The automatic review of the turn's work (or of the last work, asked for): its strip, with its own Stop when asked for.
    case 'review': return <ReviewStrip b={b} source={row?.source} />;
    // An outcome of the turn (stopped, failed, may have gone through): its mark, then the host's words, unchanged.
    case 'line': {
      if (b.credit) return <CreditCard text={b.text} links={b.credit} onSwitchModel={onSwitchModel} upgradeHref={upgradeHref} />;
      if (b.retryRefused) return <p className={cx(s.line, s.failureFrame)} role="note">{b.text}</p>;
      // Which part was saved and which came in since is said to a screen reader; to the eye it is one conversation.
      if (b.heading) return <div className={s.quietAuthor}><Heading>{b.text}</Heading></div>;
      if (b.key.startsWith('ask.visit')) return <p className={s.quietAuthor}>{b.text}</p>;
      // A turn whose outcome is not known: Check again reads the chat again (never sends), on an active source that can.
      const src = row?.source;
      const held = b.trimHold;
      if (held && src?.stopTrackingTrim && src.refreshHistory) return <HeldBand
        text={b.text} readOnly={false} attempt={held} overlayId="chat-trim-stop"
        onCheck={src.refreshHistory} onDismiss={() => src.stopTrackingTrim?.(held)}
      />;
      const recheck = b.recheck && src && isActive(src) ? src.recheckOutcome : undefined;
      const go = b.link;
      const action = recheck ? <RecheckButton onPress={recheck} /> : go ? <LinkButton href={go.href} variant="secondary" size="sm" literal>{go.label}</LinkButton>
        : b.ways?.length ? <>{b.ways.map((w) => <WayButton key={w.label} way={w} onSwitchModel={onSwitchModel} />)}</> : null;
      if (b.tone === 'bad') {
        return (
          <div role="note">
            <Band tone="danger" size="table" live="off" actions={action} /* noDetails: the transcript carries a recorded outcome, without a request error */>
              {b.text}
            </Band>
          </div>
        );
      }
      const line = <p className={cx(s.line, s.outcome)} role={b.tone === 'info' ? undefined : 'note'}><Icon name="info" size="sm" className={s.outcomeMark} />{b.text}</p>;
      return action ? <div className={recheck ? s.recheck : s.lineLink}>{line}{action}</div> : line;
    }
  }
}

/** What the source allows now and which saved history it is at. A block that did not change is not drawn again, so the parts of it that
 *  ask the source as they are drawn listen here. */
interface SourceSays { says: string; version: object | undefined; /** Each reply's turn (sameBlocks.ts). */ numbers: Record<string, number> }
const SourceNow = createContext<SourceSays>({ says: '', version: undefined, numbers: {} });

/** The same function for as long as the host gives one: what is drawn with it is not drawn again because the host was. */
function useSteady<A extends unknown[]>(fn: ((...a: A) => void) | undefined): ((...a: A) => void) | undefined {
  const now = useRef(fn);
  useLayoutEffect(() => { now.current = fn; });
  const given = fn !== undefined;
  return useMemo(() => (given ? (...a: A) => { now.current?.(...a); } : undefined), [given]);
}

/** A reply's menu. The source takes them all away as a turn starts and gives them back after it: a hundred buttons at once would stop the
 *  page at the very moment a message is sent, so they follow when the page has the time. */
function MenuOf({ b, turnMenu }: { b: { key: string; turn?: number; text: string }; turnMenu: TurnMenu }) {
  const { says, version, numbers } = useContext(SourceNow);
  const turn = numbers[b.key] ?? b.turn;
  const now = useMemo(() => ({ turn, version, says }), [turn, version, says]);
  return <MenuNow now={useDeferredValue(now)} id={b.key} text={b.text} turnMenu={turnMenu} />;
}
const MenuNow = memo(function MenuNow({ now, id, text, turnMenu }: { now: { turn: number | undefined; version: object | undefined; says: string }; id: string; text: string; turnMenu: TurnMenu }) {
  return now.turn === undefined ? null : turnMenu({ key: id, turn: now.turn, version: now.version, reply: text });
});

const Block = memo(BlockOf, sameDrawn);
function BlockOf(p: Parameters<typeof BlockBody>[0]) {
  const { b, turnMenu } = p;
  if (b.k !== 'line' || b.turn === undefined || !turnMenu) return <BlockBody {...p} />;
  // A failed answer keeps its turn's menu. It has no words of its own to copy; the menu's dialog names it by the failure's sentence.
  const foot = <ReplyFooter text={null} cost={null} at={null} menu={<MenuOf b={b} turnMenu={turnMenu} />} />;
  return <div data-copy-host=""><BlockBody {...p} />{foot}</div>;
}

// noDetails: the payment result has recovery actions and the source exposes no provider response body.
function CreditCard({ text, links, onSwitchModel, upgradeHref }: {
  text: string; links: CreditLinks; onSwitchModel?: () => void; upgradeHref?: string;
}) {
  const t = useStrings(strings);
  return (
    <Band tone="neutral" className={s.creditCard}>
      <div className={s.failureFrame}>
        <div>{text}</div>
        <div className={s.failureActions}>
          {onSwitchModel
            ? <Button variant="secondary" size="sm" onPress={onSwitchModel}>{t('sv.switchModel')}</Button>
            : <LinkButton variant="secondary" size="sm" href={links.switchHref}>{t('sv.switchModel')}</LinkButton>}
          {'upgradeHref' in links
            ? <LinkButton variant="secondary" size="sm" href={upgradeHref ?? links.upgradeHref}>{t('sv.upgrade')}</LinkButton>
            : <LinkButton variant="secondary" size="sm" href={links.modelsHref}>{t('sv.modelsAndKeys')}</LinkButton>}
        </div>
      </div>
    </Band>
  );
}

function RecheckButton({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  return <Button variant="secondary" size="sm" onPress={onPress}>{t('sv.checkAgain')}</Button>;
}

/** The host's menu for one finished turn: called only for a final reply that has its turn index; what it returns draws last in that reply's footer. */
export type TurnMenu = (t: { key: string; turn: number; version?: object; reply?: string }) => ReactNode;

export interface SessionViewProps {
  botName?: string;
  /** Request another model for this chat. */
  onSwitchModel?: () => void;
  /** Destination for changing the current plan. */
  upgradeHref?: string;
  /** The host's way on when the newest turn met its model's limit (ContinueOnHoody), drawn under the line that says so. */
  limitOffer?: ReactNode;
  /** The host's way on when the newest turn stopped on the sign-in of the plan it runs on, drawn under that line in place of its Retry. */
  signIn?: (turn: SignInTurn) => ReactNode;
  /** Conversation state and the operations available on it. */
  source: ConversationSource;
  /** Choose the component size for the available space. */
  size: SizeClass;
  /** The person is typing in a composer: a gate card does not take focus. */
  typing?: boolean;
  /** Shown when there is nothing yet. */
  empty?: ReactNode;
  /** A band above the transcript (cannot reach, paused). */
  top?: ReactNode;
  /** A menu on each finished reply (Fork from here): the host owns the items, the kit owns the place. */
  turnMenu?: TurnMenu;
  /** Edit under a message the agent did not take: puts its text in the host's composer. Without it Edit is not offered. */
  onTakeBack?: (text: string) => void;
  /** The host's draft keeps a taken-back message's files; without it Edit is offered only on a message with none. */
  takeBackFiles?: boolean;
  /** Opens Details on Edits (a result row's Review). Without it a row shows its count only. */
  onReview?: () => void;
  /** The host's Stop of the running turn (its own attempt: one press at a time), drawn in the working bar; given only while a turn
   *  can be stopped. `busy`: a press is unresolved, so Stop is held. `unknown`: that press has no answer (the host says so in its
   *  own words), so the bar does not claim the turn is stopping. Without `stop` the bar says what the turn is doing and offers nothing. */
  stop?: ConvStop | null;
  /** The host's message box stands right under this view: a request and the working line then stand on its upper edge.
   *  Absent: a request stands in the transcript. */
  atBox?: boolean;
  /** The outline of the person's own requests, from three on (a chat with the whole page; a tile or the dock has none). */
  outline?: boolean;
  /** The key of a failed turn's line that the host says at its message box (kit/chat StateNote): it is left out here with its menu (a typed /fork or /trim does the same). */
  saidBelow?: string | null;
  /** Several requests as one card with "1 of 3" and the ways to the others, as a Bot's page has it. Absent: one under the other. */
  oneCard?: boolean;
  /** With `oneCard`: the host wants this request in view (Show in Details); a new object for each wish. */
  askGate?: { readonly id: string } | null;
}

export interface ConvStop { busy: boolean; unknown?: boolean; onPress: () => void }

const PHASE_WORD = {
  sending: 'sv.work.sending', working: 'sv.work.working', waiting: 'sv.work.waiting', stopping: 'sv.work.stopping', reconnecting: 'sv.work.reconnecting', catching_up: 'sv.work.catchingUp', lost: 'sv.work.lost',
} as const satisfies Record<Exclude<TurnPhase['k'], 'idle'>, keyof typeof strings>;
/** The working bar's word keys (the strings file also holds plural families, which `t` takes by their base). */
export type WorkWordKey = Extract<keyof typeof strings, `sv.work.${string}`>;

/** The working bar's words: what the turn waits on when that is known (compacting, a step, the reply being written, the model
 *  thinking), else the phase's own line ("Working…" for a turn that says nothing more). */
export function workWord(phase: Exclude<TurnPhase, { k: 'idle' }>): WorkWordKey {
  if (phase.k !== 'working') return PHASE_WORD[phase.k];
  if (phase.doing === 'compacting') return 'sv.work.compacting';
  // The host's own words are drawn in place of this one: one word for all of them, so the steady bar never holds an older line over them.
  if (phase.on) return 'sv.work.thinking';
  if (phase.step) return 'sv.work.step';
  if (phase.writing) return 'sv.work.writing';
  if (phase.doing === 'thinking') return 'sv.work.thinking';
  return PHASE_WORD.working;
}

/** The host's Stop as the working bar and the Needs-you bar draw it, a small button at the bar's end: the pressed Stop keeps focus and
 *  refuses a second press, and the loader takes its icon's box. */
function StopButton({ stop }: { stop: ConvStop }) {
  const t = useStrings(strings);
  return <Button variant="secondary" size="sm" chip={false} icon="stop" busy={stop.busy} onPress={stop.onPress} aria-label={t('sv.work.stopName')}>{t('sv.work.stop')}</Button>;
}

/** How long a running turn may plausibly be: a longer time, or one from a clock ahead of this one, is not the turn's and is not drawn. */
const TURN_MAX_MS = 24 * 3_600_000;
/** Without a change on this page for this long, the bar says so: the turn is not proven stuck, the person just sees how long. */
const QUIET_AFTER_MS = 30_000;
/** The phases in which the agent (not the person, not a lost computer) is expected to send something. */
const EXPECTS_UPDATES: ReadonlySet<TurnPhase['k']> = new Set(['sending', 'working', 'stopping', 'reconnecting']);

/** The newest turn's own facts for the working bar: when its message was sent (the turn's start, also after a reload) and how many
 *  steps it has taken so far (the agent's own words between steps are not steps). A message sent into the running turn, or
 *  queued for it, is not the turn's start: typing a follow-up never resets the clock or the step count. */
function turnClock(blocks: readonly ConvBlock[]): { since: number | undefined; steps: number; crew: number } {
  let steps = 0, crew = 0;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const b = blocks[i] as ConvBlock;
    if (b.k === 'steps') {
      steps += b.rows.filter((r) => r.kind !== 'note').length;
      crew += b.rows.filter((r) => r.state === 'running' && /^spawn[ _]agent$/i.test(r.verb)).length;
    }
    if (b.k === 'user' && !b.queued && !b.followUp) return { since: b.at > 0 ? b.at : undefined, steps, crew };
  }
  return { since: undefined, steps, crew };
}


/** The pinned phase status and Stop. Timing and step counts stay outside the live region. A new snapshot
 *  resets the time since the last update. One element for the whole run (useSteadyPhase): its words change in place, and it
 *  opens and closes in a slot that grows and shrinks (`leaving`), so the log above it moves smoothly, never by a jump. */
function WorkBar({ phase, stop, since, steps, crew, mark, leaving, over = false }: { /** How many helpers of this turn are at work now. */ crew: number; /** It lies over the log's lower edge and takes no room. */ over?: boolean; phase: BarPhase; stop?: ConvStop | null; since?: number; steps: number; mark: ConvSnapshot; leaving: boolean }) {
  const ta = useStrings(approvalStrings);
  const t = useStrings(strings);
  const time = useElapsedWords();
  // Out of sight the clock stands still, as the mark's pixels do.
  const now = useNow(usePageSeen());
  // When this page last saw the conversation change.
  const [seen, setSeen] = useState(() => ({ mark, at: Date.now() }));
  if (seen.mark !== mark) setSeen({ mark, at: Date.now() });
  // The host's own words stand for the whole run, and with them no count of the agent's own steps (two step numbers side by side).
  const on = phase.k === 'working' ? phase.on : undefined;
  // Several helpers side by side are one line, not the last one's; the card at the right names each.
  const many = phase.k === 'working' && !on && crew > 1;
  const step = !many && phase.k === 'working' && phase.step && workWord(phase) === 'sv.work.step' ? phase.step : null;
  const words = on ?? (many ? t('sv.work.crew', { n: crew }) : step ? step.purpose ?? step.verb : t(workWord(phase), { computer: mark.meta?.computer.trim() || ta('computer.this') }));
  const ran = since === undefined ? -1 : now - since;
  const elapsed = phase.k !== 'lost' && phase.k !== 'catching_up' && ran >= 0 && ran < TURN_MAX_MS ? time(ran) : null;
  const still = seen.mark === mark ? now - seen.at : 0;
  const quiet = EXPECTS_UPDATES.has(phase.k) && still >= QUIET_AFTER_MS ? t('sv.work.quiet', { time: time(still) }) : null;
  // To the eye the work line above counts the steps; here the number is for a screen reader.
  const count = phase.k === 'working' && !on && steps > 0 ? t('sv.work.stepN', { n: steps }) : null;
  return (
    <StatusSlot leaving={leaving} over={over} data-work-slot="">
    <div className={s.work} data-work-bar data-phase={phase.k} data-over={over ? '' : undefined}>
      {/* In a browser the state's own sign, as in the head and the menu. The terminal keeps its icons. */}
      {hostEnv().browserPage && (phase.k === 'waiting' || phase.k === 'working' || phase.k === 'sending' || phase.k === 'stopping') ? <span className={s.workLamp}><Lamp state={phase.k === 'waiting' ? 'needs' : 'working'} size={12} /></span> : phase.k !== 'catching_up' && <LiveMark on={phase.k !== 'lost' && phase.k !== 'waiting' && !leaving} size="sm">
        <span className={s.workMark}>{phase.k === 'lost' ? <Icon name="info" size="sm" className={s.infoMark} /> : phase.k === 'waiting' ? <Icon name="clock" size="sm" className={s.infoMark} /> : <Icon name="logo" size="sm" />}</span>
      </LiveMark>}
      <div className={s.workBody}>
        <span className={cx(s.workWords, on && s.workOn)} role="status" title={on}>{words}</span>
        {step?.summary && !step.purpose && <span className={s.workWhat} translate="no" dir="ltr">{stepText(step.summary).text}</span>}
        {phase.k === 'catching_up' && <span className={s.quietAuthor}>{t('sv.work.catchingUpWhy')}</span>}
        {phase.k === 'working' && phase.doing === 'compacting' && <span className={s.workStep}>{t('sv.work.compactingWhy')}</span>}
        {(elapsed || count || quiet) && (
          <span className={s.workMeta} data-work-meta="">
            {count && <span className={s.quietAuthor} data-work-steps="">{count}</span>}
            {elapsed && <span className={s.workTime} data-work-elapsed="" title={t('sv.work.elapsed', { time: elapsed })}>{elapsed}</span>}
            {quiet && <span className={s.workQuiet} data-work-quiet="">{quiet}</span>}
          </span>
        )}
      </div>
      {stop && !leaving && <span className={s.workEnd}><StopButton stop={stop} /></span>}
    </div>
    </StatusSlot>
  );
}

/** The transcript as turns: a message opens one, and everything up to the next message belongs to it. Blocks before any message (a
 *  chat read from its middle) make a turn of their own. */
/** While a card waits, the messages queued at the end of the column (not read by the agent yet) are drawn after the cards, so the
 *  card stays with the turn that asked it and the message reads as the next one. */
function queuedAfterCards(blocks: readonly ConvBlock[], cardWaits: boolean): { before: readonly ConvBlock[]; after: readonly ConvBlock[] } {
  let cut = blocks.length;
  while (cardWaits && cut > 0) {
    const b = blocks[cut - 1] as ConvBlock;
    if (b.k !== 'user' || !b.queued) break;
    cut -= 1;
  }
  return { before: cut === blocks.length ? blocks : blocks.slice(0, cut), after: blocks.slice(cut) };
}

/** A turn that runs over a reopening is held twice: as saved so far, and as it comes in now. What the part after the visit's line says
 *  again word for word is drawn once, there. Only this turn's saved words and steps, never one with pictures, a finished reply only for
 *  a finished one. */
function withoutCopies(blocks: readonly ConvBlock[]): readonly ConvBlock[] {
  const cut = blocks.findLastIndex((b) => b.k === 'line' && !!b.heading && b.key.startsWith('ask.visit'));
  if (cut < 1) return blocks;
  const from = blocks.findLastIndex((b, i) => i < cut && b.k === 'user');
  const later = blocks.slice(cut + 1);
  const rows = (b: Extract<ConvBlock, { k: 'steps' }>) => b.rows.map((r) => `${r.state} ${r.verb} ${r.summary ?? ''}`).join('\n');
  const kept = blocks.filter((b, i) => {
    if (i <= from || i >= cut) return true;
    if (b.k === 'reply') return b.streaming || !b.text.trim() || !later.some((x) => x.k === 'reply' && x.text.trim() === b.text.trim() && (x.final || !b.final));
    if (b.k === 'steps') return b.rows.length === 0 || b.rows.some((r) => r.pictures?.length) || !later.some((x) => x.k === 'steps' && rows(x) === rows(b));
    return true;
  });
  // All that was saved of it is said again below: then its question, in the same words, stands there too. (The saved one
  // has its text files written out after the words.)
  const ask = blocks[from];
  const gone = blocks.length - kept.length;
  return ask?.k === 'user' && gone > 0 && gone === cut - from - 1 && later.some((x) => x.k === 'user' && (x.text === ask.text || (!!x.files?.length && ask.text.startsWith(`${x.text}\n\n\`\`\``)))) ? kept.filter((b) => b !== ask) : kept;
}

function turnsOf(blocks: readonly ConvBlock[]): ConvBlock[][] {
  const out: ConvBlock[][] = [];
  for (const b of blocks) {
    const prev = out.at(-1)?.at(-1);
    if (b.k === 'user' || b.k === 'summary' || b.k === 'line' && b.heading ||
        // (a question read from the record belongs with the reply that this visit sees running right under it)
        b.operation && b.operation !== prev?.operation && !(prev?.k === 'user' && !prev.operation) || prev?.k === 'line' && prev.heading && b.k !== 'line' || out.length === 0 || (out[out.length - 1] as ConvBlock[])[0]?.k === 'summary') out.push([]);
    (out[out.length - 1] as ConvBlock[]).push(b);
  }
  return out;
}

/** The work of a turn as single lines: step lists and decided approvals that follow each other are one stretch. By the key of each
 *  stretch's first step list: all of it; `rest`: the blocks that are then drawn there and nowhere else. */
function joinWork(turn: readonly ConvBlock[]): { parts: ReadonlyMap<string, readonly WorkPart[]>; rest: ReadonlySet<string> } {
  const parts = new Map<string, WorkPart[]>(), rest = new Set<string>();
  let run: WorkPart[] = [];
  const close = () => {
    const first = run.find((b) => b.k === 'steps');
    if (first) { parts.set(first.key, run); for (const b of run) if (b !== first) rest.add(b.key); }
    run = [];
  };
  for (const b of turn) { if (b.k === 'steps' || b.k === 'decided') run.push(b); else close(); }
  close();
  return { parts, rest };
}

/** What the agent said last before the steps that run now: its words stay in sight while it works, and leave when it says more. `of`: the
 *  stretch of work they stand beside; `first`: nothing of that work came before them, so they stand over it. */
function spokenNote(turn: readonly ConvBlock[], parts: ReadonlyMap<string, readonly WorkPart[]>): { id: string; text: string; of: string; first: boolean } | null {
  if (turn.at(-1)?.k !== 'steps' && turn.at(-1)?.k !== 'decided') return null;
  const [of, all] = [...parts].at(-1) ?? [];
  const rows = (all ?? []).flatMap((x) => (x.k === 'steps' ? x.rows : []));
  const at = rows.findLastIndex((r) => r.kind === 'note' && !!r.summary);
  const r = rows[at];
  return of !== undefined && r ? { id: r.id, text: r.text ?? r.summary ?? '', of, first: at === 0 } : null;
}

/** When the Agent finished its answer in this turn: the time of its last finished reply. A turn still running has none. */
function answeredAt(turn: readonly ConvBlock[]): number | undefined {
  for (let i = turn.length - 1; i >= 0; i -= 1) {
    const b = turn[i] as ConvBlock;
    if (b.k === 'reply' && b.final && !b.streaming && !b.unfinished && b.at !== null) return b.at;
  }
  return undefined;
}

/** When a turn began: the person's message, or the first answer of one that has none. */
function startedAt(turn: readonly ConvBlock[]): number | undefined {
  const first = turn[0];
  return first?.k === 'user' && first.at > 0 ? first.at : answeredAt(turn);
}

/** Place Retry with its outcome only when this turn supplies one matching message and one failure. */
function retryPlacement(turn: readonly ConvBlock[], row: RowCtx) {
  const messages = turn.filter(b => b.k === 'user' && b.operation && rowActionsOn(b, row).includes('retry'));
  const [message] = messages;
  if (messages.length !== 1 || message?.k !== 'user') return undefined;
  const failures = turn.filter(b => b.k === 'line' && !b.heading && !b.run && b.tone === 'bad' && b.operation === message.operation);
  const [failure] = failures;
  return failures.length === 1 && failure ? { message, failure } : undefined;
}

/** How near the end counts as the end: about one line of text. */
const FOLLOW_LINE = 24;
/** How long after a chat opens the row it was left at may still come (the turn that runs is there before the chat's record). */
const PLACE_MS = 8000;
/** How long after a turn was seen at work a change of the saved history waits to be judged (see workedAt in SessionView). */
const FILED_MS = 15_000;
/** Whether a saved block says what a block this visit draws live says (the same kind, the same text): the saved copy of a turn the
 *  person watched, not news. */
function shownLive(log: HTMLElement, saved: HTMLElement): boolean {
  const k = saved.getAttribute('data-k'), text = (saved.textContent ?? '').trim();
  if (!text) return false;
  return Array.from(log.querySelectorAll<HTMLElement>('[data-k]:not([data-saved-message])'))
    .some((b) => b.getAttribute('data-k') === k && (b.textContent ?? '').trim() === text);
}

// The follow rule's whole memory: the content height, viewport height and scrollTop at the view's last move (a follow, Jump
// to newest) or at the last scroll event that moved the position. No scroll event, key, wheel or pointer is read for intent.
// `tall`: the greatest viewport height so far, the log without a line or a card over the message box.
interface Seen { sh: number; ch: number; top: number; tall: number; w: number }
/** How long after its first rows a chat is still opening: it stands at its end, and nothing is seen to move there. */
const OPENING_MS = 700;
const note = (seen: { current: Seen }, el: HTMLElement) => { seen.current = { sh: el.scrollHeight, ch: el.clientHeight, top: el.scrollTop, tall: Math.max(seen.current.tall, el.clientHeight), w: el.clientWidth }; };
// The log stood at a request's start, and the browser has cut that place to a nearer end (a new width, a taller log). Some browsers
// tell it by a scroll event before the resize, others after it.
const cutFrom = (start: number, seen: { current: Seen }, el: HTMLElement) =>
  Math.abs(seen.current.top - start) < 1 && el.scrollTop < start && el.scrollHeight - el.clientHeight - el.scrollTop <= 1;
const scrollToEnd = (seen: { current: Seen }, el: HTMLElement) => {
  el.scrollTop = el.scrollHeight;
  note(seen, el);
};
// A move consistent with the browser's clamp: the log was at the end, and the position went up by no more than the layout
// took from below it (the content shrank, the view grew taller), +1 px of rounding. The layout may change again before
// anything here runs (a wider column reflows shorter, a band draws above, text arrives), leaving the clamped position
// short of the new end; it is still the end. A reader who went up further than that, or down, is not a clamp. Accepted
// edge: a reader at the end who scrolls up by no more than that, in the same frame, cannot be told from a clamp and is
// taken back to the end. The working line over the message box can also go and come back within one layout (a sent message
// becomes a running turn): then the log was for that moment as tall as it ever is, and the position is cut to the end it had there.
const clamped = (seen: { current: Seen }, el: HTMLElement) => {
  const s = seen.current;
  if (s.sh - s.ch - s.top > FOLLOW_LINE || el.scrollTop >= s.top) return false;
  const room = Math.max(0, s.sh - el.scrollHeight) + Math.max(0, el.clientHeight - s.ch);
  return s.top - el.scrollTop <= room + 1 || Math.abs(el.scrollHeight - s.tall - el.scrollTop) <= 1;
};
// Whether the log sat at the end (within one line) when the change now being handled arrived. The position now decides.
// The earlier layout counts only when the position has not moved since it was noted: then the content grew under a reader
// who did nothing (it arrived before this check) and "the end" is the end of the layout they last saw. A scroll that moved
// the position is noted with the layout it found (onScroll; a clamp is followed instead), so a reader who reached the end
// of that layout and then saw it grow is at the end; one who has moved since, or whose move is not noted yet, is judged by
// the layout as it is now only, or as a clamp. A stale position never wins over a scroll of their own, except a scroll
// that the clamp rule cannot tell from a clamp (see clamped).
const wasAtEnd = (seen: { current: Seen }, el: HTMLElement) => {
  const s = seen.current;
  if (el.scrollHeight - el.clientHeight - el.scrollTop <= FOLLOW_LINE) return true;
  return (Math.abs(el.scrollTop - s.top) < 1 && s.sh - s.ch - el.scrollTop <= FOLLOW_LINE) || clamped(seen, el);
};

/** The first waiting card, when the log's end would cut it: its key and the place that shows its question (cardPlace.ts). */
const tallCard = (el: HTMLElement): { key: string; at: number } | null => {
  const card = el.querySelector<HTMLElement>('[data-gate-wrap]');
  const at = card ? cardPlaceIn(el, card) : null;
  return card && at !== null ? { key: card.getAttribute('data-gate-key') ?? '', at } : null;
};

// A message below the request has taken the reader past its start, unless it was in view from there already.
const pastCard = (el: HTMLElement) => {
  const card = tallCard(el);
  return card && { key: card.key, top: card.at, left: Math.abs(el.scrollTop - card.at) >= 1 };
};

/** Render saved history, current work and outstanding decisions. */
export function SessionView({ source, botName, size, typing = false, empty, top, turnMenu, onTakeBack, takeBackFiles, onReview, stop, onSwitchModel, upgradeHref, limitOffer, signIn, atBox = false, outline = false, saidBelow = null, oneCard = false, askGate = null }: SessionViewProps) {
  const t = useStrings(strings);
  const agentName = useAgentName();
  const talk = useContext(TalkPartsContext);
  const elapsedWords = useElapsedWords();
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  // The gates that wait for the person: a decision on its way or of unknown outcome is not waiting (its card says so).
  const waiting = snap.gates.filter((g) => g.decision === null);
  // What the person typed for a question that was already answered: its card stays, with the words, until they close it.
  const unused = useNotUsed(source, snap.blocks);
  useKeepChatDrafts(source, snap);
  // One card at a time (`oneCard`): which one is drawn, and nothing else. Every request keeps its own answer.
  const single = oneCard && !talk.gate;
  const gates = snap.gates.map((g) => ({ id: gateIdOf(g), waits: g.decision === null }));
  const [kept, setTurn] = useState(FIRST_TURN);
  const turn = single ? gateTurn(gates, kept, askGate) : kept;
  if (turn !== kept) setTurn(turn);
  const inView = single ? snap.gates[turn.n] : undefined;
  // One card gone and another in its place: a press meant for the first answers nothing, and closes nothing. The same when the
  // person or an answer brings another of several into view.
  const armed = useGateArm([...unused.cards.map((k) => `unused:${k.key}`), ...gates.map((g) => g.id), ...(inView && gates.length > 1 ? [`shown:${turn.id}`] : [])].join(' '));
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<Seen>({ sh: 0, ch: 0, top: 0, tall: 0, w: 0 });
  // One rule: while the reader is at the end, the view follows ANY change at the end of the transcript (a new block, a
  // step row or its note, reply text growing or finishing, a note, a gate, a reflow from a width change, an image or a
  // resized field); once they have scrolled up, never, and "Jump to newest" brings them back. Changes come from a new
  // snapshot, from DOM changes below it, and from size changes of the column and of every block in it.
  const [behind, setBehind] = useState(false);
  const previousHistory = useRef(snap.historyVersion);
  const [above, setAbove] = useState(false);
  // When this view last showed a turn at work (sending, working, waiting on a card, stopping). The saved history that changes
  // during a turn or soon after it ends mostly files what the person watched here, which is not "updated above" (the line came
  // and went after every reply, moving the log by its height). So such a change is judged once that time is over (owedAbove),
  // and then only news counts: a newest saved block that this visit does not show live (another device's turn).
  const workedAt = useRef(0);
  const owedAbove = useRef(false);
  const [aboveTick, recheckAbove] = useReducer((n: number) => n + 1, 0);
  const live = turnPhase(snap, {});
  useLayoutEffect(() => {
    if (live.k === 'sending' || live.k === 'working' || live.k === 'waiting' || live.k === 'stopping') workedAt.current = Date.now();
  });
  const latestSaved = useCallback(() => {
    const saved = scroller.current?.querySelectorAll<HTMLElement>('[data-saved-message]');
    return saved?.[saved.length - 1];
  }, []);
  // Whether the first waiting gate's card is in sight (the Needs-you bar shows when it is not), and whether all of it can be:
  // a card taller than the log never is, so Show cannot bring the log to its end.
  const [firstSeen, setFirstSeen] = useState(true);
  const [cardFits, setCardFits] = useState(true);
  const pressed = useRef(false);
  const measureGate = useCallback(() => {
    if (pressed.current) return;
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>('[data-gate-wrap]');
    if (!el || !card) { setFirstSeen(true); setCardFits(true); return; }
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
    // Any part of it that can be made out, a line high: over a card half in view the bar covers more of what it points to.
    const some = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= Math.min(FOLLOW_LINE, b.height);
    // Show replaces the waiting row and takes at least as much room, so appearing cannot uncover the answers that brought it.
    const writing = !!document.activeElement?.matches('[data-composer-lane] textarea, [data-composer-lane] [role="textbox"]');
    setFirstSeen(some && answersSeen(card, a, writing, window.innerHeight));
    setCardFits(b.height <= a.height + 1);
  }, []);
  const hasWaiting = waiting.length > 0;
  useEffect(() => hasWaiting ? watchCardInput(measureGate, pressed) : undefined, [hasWaiting, measureGate]);
  // The place of a waiting card the log's end would cut (cardPlace.ts): what it asks is read before its buttons. The log puts a card
  // there once, and again while it still stands there (the layout above it changed); a reader who scrolls on, down to its buttons
  // or up the transcript, is left there. `top` is where it was put.
  const placed = useRef<{ key: string; top: number; left?: boolean } | null>(null);
  const [turned] = useState(cardSettles);
  const control = useRef<ReturnType<typeof keepCardControl>>(null);
  const settles = useCallback((el: HTMLElement) => {
    const was = placed.current;
    return turned(el, !!control.current?.keep || (was !== null && !was.left && Math.abs(seen.current.top - was.top) < 1));
  }, [turned]);
  const thread = useRef<HTMLDivElement>(null);
  useFootPress(thread);
  const lastWaiting = useRef<HTMLDivElement>(null);
  const keepControl = useCallback((el: HTMLElement, card: ReturnType<typeof tallCard>, remember = false) => {
    const focused = el.ownerDocument.activeElement?.closest<HTMLElement>('[data-gate-waits]');
    // Only the reader can leave the start. A reflow alone can bring both buttons into view.
    const answers = card !== null && (remember ? el.scrollTop > card.at + 1
      : !!control.current && placed.current?.key === card.key && !!placed.current.left);
    const wrap = focused && el.contains(focused) ? focused : answers && el.querySelector<HTMLElement>('[data-gate-wrap]');
    const last = lastWaiting.current;
    control.current = wrap && last
      ? keepCardControl(el, wrap, remember || !card ? null : control.current, last, answers) : null;
    if (control.current && !control.current.keep && placed.current) placed.current.left = false;
    if (!card || !control.current?.keep) return false;
    // Even at the exact start, this is now the reader's place.
    placed.current = { key: card.key, top: card.at, left: true };
    note(seen, el);
    setBehind(control.current.behind);
    return true;
  }, []);
  /** To the newest content: a waiting card's question where the end would cut it, else the end. A person who is at a later card
   *  (Show in Details brought it, or they pressed in it) stays at that one: the first card doesn't take them back. */
  // The reader's own move up the transcript, however small, holds the log where it is until they are back at its end (or send).
  const held = useRef(false);
  // What they read, and the place the log had then: rows that change above it leave it where it stands.
  const reads = useRef<{ top: number; at: ReadAt }>({ top: 0, at: [] });
  const look = useCallback((el: HTMLElement) => { reads.current = { top: el.scrollTop, at: readAt(el) }; }, []);
  const [glide] = useState(glideOf);
  // The chat's first moments (its rows are read, sized and filled) are never shown as a move.
  const openedAt = useRef(0);
  const toLatest = useCallback((el: HTMLElement) => {
    held.current = false;
    reads.current = { top: -1, at: [] };
    const old = seen.current;
    const focused = el.ownerDocument.activeElement?.closest<HTMLElement>('[data-gate-key]');
    const later = focused && el.contains(focused) && focused.matches('[data-gate-wrap] ~ [data-gate-key]') ? focused : null;
    const card = tallCard(el);
    // The eye sees the way, for a card that just came too.
    const showWay = () => {
      if (!thread.current) return;
      if (openedAt.current && Date.now() - openedAt.current > OPENING_MS && old.w === el.clientWidth) glide.from(el, thread.current, el.scrollTop - old.top, el.clientHeight);
      else glide.note(el, thread.current);
    };
    if (later && card) {
      placed.current = null;
      bringCard(el, later);
      note(seen, el);
    } else if (card) {
      const came = placed.current?.key !== card.key;
      el.scrollTop = card.at;
      note(seen, el);
      placed.current = { key: card.key, top: el.scrollTop };
      if (came) showWay();
    } else {
      placed.current = null;
      scrollToEnd(seen, el);
      showWay();
    }
    if (control.current) keepControl(el, null, true);
    setBehind(false);
  }, [glide, keepControl]);
  const cameBack = useRef(false), hand = useRef(false), mountedAt = useRef(0);
  // The message box (`boxDrawn`: how high all beside the log is), or blocks while the chat opens, drawn anew in one step: Safari cuts
  // the place while they are gone, and they are back before the scroll is told. Nobody has touched the log, and it stood at its end.
  const follow = useCallback((boxDrawn?: number) => {
    const el = scroller.current;
    if (!el) return;
    const card = tallCard(el);
    const settling = settles(el);
    const last = seen.current, up = last.top - el.scrollTop;
    // (Content that only grew takes no place from it: a move up is the reader's then.)
    const cut = (boxDrawn !== undefined || (el.scrollHeight <= last.sh && Date.now() - mountedAt.current < PLACE_MS)) && hostEnv().browserPage === true
      && !hand.current && last.sh - last.ch - last.top <= FOLLOW_LINE && up > 0.5 && up <= Math.max(el.clientHeight / 2, boxDrawn ?? 0);
    if (keepControl(el, card)) { measureGate(); return; }
    const was = placed.current;
    // A new width moves the log without the reader: along with the card while the rows above are drawn anew, or up to a nearer end.
    const moved = was !== null && (settling || (card !== null && Math.abs(el.scrollTop - card.at) < 1) || cutFrom(was.top, seen, el));
    // At the card, or below its start: the reader has not gone up the transcript.
    const on = was !== null && (moved || el.scrollTop >= was.top - 1);
    const stay = was !== null && card?.key === was.key && (was.left || (!moved && Math.abs(el.scrollTop - was.top) >= 1));
    const holds = (held.current || !!thread.current?.hasAttribute('data-selecting')) && el.scrollHeight > el.clientHeight + 1;
    if (!stay && !holds && (on || cut || wasAtEnd(seen, el))) toLatest(el); // a position that cannot move (all content fits) sends no scroll event
    else {
      if (!stay) placed.current = null; // that card has gone while the reader was up the transcript
      // (Moved since what they read was noted: their own scroll, whose event is still to come.)
      if (!settling && Math.abs(el.scrollTop - reads.current.top) < 1) keepReading(el, reads.current.at);
      setBehind(!card || el.scrollTop < card.at - FOLLOW_LINE);
      note(seen, el);
      look(el);
    }
    measureGate();
  }, [keepControl, look, measureGate, settles, toLatest]);
  // A chat left further up opens there again (chatPlace.ts), held as after a scroll up; else at its end.
  const chat = 'bot' in source.ref ? source.ref.bot : convKey(source.ref);
  useLayoutEffect(() => {
    // Another chat in the same view starts anew.
    cameBack.current = hand.current = held.current = false;
    mountedAt.current = Date.now();
    const el = scroller.current;
    if (!el) return undefined;
    // (A press while nothing of the chat is drawn yet chooses no place.)
    const on = () => { if (el.querySelector('[data-chat-row]')) hand.current = true; };
    const by = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
    for (const n of by) el.addEventListener(n, on, { passive: true });
    return () => { for (const n of by) el.removeEventListener(n, on); };
  }, [chat]);
  useLayoutEffect(() => {
    const el = scroller.current;
    // (Once the reader has their hand on it, it stays where they are.)
    if (cameBack.current || hand.current || !el?.querySelector('[data-chat-row]')) return;
    // The rows drawn first can be an older copy, or the turn that runs alone: the place is looked for again with the chat's record.
    const whole = !(snap.saved || snap.facts.state === 'loading');
    const kept = keepsChatPlace(chat), there = kept ? toChatPlace(chat, el) : null;
    if (whole && (!kept || there || Date.now() - mountedAt.current > PLACE_MS)) cameBack.current = true;
    if (!there) return;
    held.current = true;
    note(seen, el);
    look(el);
  }, [snap, chat, look]);
  // Left before that: the place kept stays as it was.
  useLayoutEffect(() => { const el = scroller.current; return () => { if (cameBack.current || hand.current) noteChatPlace(chat, el); }; }, [chat]);
  useLayoutEffect(() => follow(), [snap, follow]);
  useLayoutEffect(() => {
    const version = previousHistory.current;
    previousHistory.current = snap.historyVersion;
    if (!version || version === snap.historyVersion) return;
    if (Date.now() - workedAt.current < FILED_MS) { owedAbove.current = true; return; }
    const el = scroller.current, last = latestSaved();
    setAbove(!!last && !!el && last.getBoundingClientRect().bottom <= el.getBoundingClientRect().top);
  }, [snap.historyVersion, latestSaved]);
  // A change held while the turn was at work: judged when that time is over (a later turn moves it on).
  useEffect(() => {
    if (!owedAbove.current) return undefined;
    // (Each new version and each wake asks again; a turn started meanwhile moves the time on.)
    const left = workedAt.current + FILED_MS - Date.now();
    if (left > 0) {
      const id = setTimeout(recheckAbove, left + 1);
      return () => clearTimeout(id);
    }
    owedAbove.current = false;
    const el = scroller.current, last = latestSaved();
    if (!el || !last || last.getBoundingClientRect().bottom > el.getBoundingClientRect().top) return undefined;
    if (!shownLive(el, last)) setAbove(true);
    return undefined;
  }, [aboveTick, snap.historyVersion, latestSaved]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    // Observed again only when a block comes or goes (a child list of the log or of its thread): words written into a block
    // resize it, which the resize observer already follows, so a streaming reply does not re-observe every block per commit.
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
      if (records.some((r) => r.type === 'childList' && (r.target === el || r.target.parentNode === el))) sync();
      follow();
    });
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => follow());
    const sync = () => {
      if (!ro) return;
      ro.disconnect();
      ro.observe(el);
      // The thread (the log's one child) and every block in it.
      for (const c of Array.from(el.children)) { ro.observe(c); for (const b of Array.from(c.children)) ro.observe(b); }
    };
    sync();
    // After `ro`: at a new width the browser tells the observer made first first, so a log at its end is at its new end before
    // chatRows reads the place it keeps while the rows far away are drawn anew.
    const stopRows = chatRows(thread.current);
    window.addEventListener('resize', measureGate);
    return () => { stopRows?.(); mo?.disconnect(); ro?.disconnect(); window.removeEventListener('resize', measureGate); };
  }, [follow, measureGate]);
  // The message box stands beside this view: drawn anew, it cuts the log's place too (see follow), whenever that is.
  useEffect(() => {
    const el = scroller.current, around = el?.parentElement?.parentElement?.parentElement;
    if (!el || !around || hostEnv().browserPage !== true || typeof MutationObserver === 'undefined') return undefined;
    const mo = new MutationObserver((records) => { if (records.some((r) => !el.contains(r.target))) follow(around.offsetHeight - Math.min(el.clientHeight, seen.current.ch)); });
    mo.observe(around, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [follow]);
  // A scroll event takes the button away once the log is at the end and notes a move.
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const card = tallCard(el);
    const settling = settles(el);
    if (above && (latestSaved()?.getBoundingClientRect().bottom ?? Infinity) > el.getBoundingClientRect().top) setAbove(false);
    // Back at the very end: it follows again.
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= 1.5;
    if (atEnd) held.current = false;
    // A cut can be reported before the resize. Restore the reader's place instead of learning the cut.
    const cut = settling || cutFrom(seen.current.top, seen, el);
    if (keepControl(el, card, !cut)) { measureGate(); return; }
    const was = seen.current.top;
    // Any move up that the layout did not make: the reader's own.
    if (!atEnd && el.scrollTop < was - 0.5 && !settling && !clamped(seen, el)) held.current = hand.current = true;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_LINE || (card && el.scrollTop >= card.at - FOLLOW_LINE)) setBehind(false);
    // Ignore late events from our own moves. A clamp follows the end unless the reader left the card's start.
    if (Math.abs(el.scrollTop - seen.current.top) >= 1) {
      const was = placed.current;
      if (!was?.left && (clamped(seen, el) || (was && (settling || cutFrom(was.top, seen, el))))) toLatest(el); else note(seen, el);
    }
    // Back at the card's place (the reader's own move, or the frame's Show): it is held there again.
    // A reader up the transcript when it arrived may have gone straight to its buttons.
    if (card && el.scrollTop >= card.at - 1 && (placed.current?.key !== card.key || Math.abs(el.scrollTop - card.at) < 1)) {
      placed.current = { key: card.key, top: card.at, left: Math.abs(el.scrollTop - card.at) > 1 };
    }
    if (held.current || el.scrollHeight - el.scrollTop - el.clientHeight > FOLLOW_LINE) look(el);
    measureGate();
  };
  // A hand that moves the log up ends a glide that still runs, where it stands, and holds the log before it has moved.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    let still: ReturnType<typeof setTimeout> | undefined;
    const off = handUp(el, () => {
      const by = glide.stop();
      if (by >= 1) el.scrollTop -= by;
      else if (held.current) return;
      held.current = true;
      note(seen, el);
      look(el);
      // A tap that trembles moves nothing, and no scroll event follows: it stood at its end and has not moved, so it follows again,
      // with what came meanwhile.
      const top = el.scrollTop;
      clearTimeout(still);
      // (A glide that still ran was on its way to the end, however far it had to go.)
      if (by < 1 && el.scrollHeight - top - el.clientHeight > FOLLOW_LINE) return;
      still =setTimeout(() => {
        if (Math.abs(el.scrollTop - top) >= 0.5) return;
        held.current = false;
        // (Past the start of a waiting card, at its buttons: toLatest would go back up to that start.)
        const card = tallCard(el);
        if (card && top > card.at + 1) follow();
        else if (!thread.current?.hasAttribute('data-selecting')) toLatest(el);
      }, 120);
    });
    return () => { off(); glide.stop(); clearTimeout(still); };
  }, [follow, glide, look, toLatest]);
  // Show: the first waiting card comes into view, a tall one with its question first, and takes focus, as on arrival. The bar itself decides
  // nothing.
  const showGate = () => {
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>('[data-gate-wrap]');
    if (!el || !card) return;
    hand.current = true;
    bringCard(el, card);
    focusCard(card);
    measureGate();
  };
  const toNewest = () => {
    const el = scroller.current;
    setBehind(false);
    if (el) {
      letWordsGo(thread.current);
      hand.current = true;
      held.current = false;
      if (lastWaiting.current?.nextElementSibling) {
        control.current = null;
        scrollToEnd(seen, el);
        placed.current = pastCard(el);
      } else toLatest(el);
      // The button goes away with this press: keyboard focus moves to the log, at the newest content, not to the page.
      el.focus({ preventScroll: true });
    }
  };
  // The last request is decided and its buttons are gone: the keyboard goes on to the message box, not to the page. After a tap the log
  // takes it: a phone's keyboard never opens by itself.
  const atGate = useRef(false);
  const noGates = snap.gates.length === 0;
  useEffect(() => {
    if (!noGates || !atGate.current) return undefined;
    const id = setTimeout(() => {
      atGate.current = false;
      const el = scroller.current, on = document.activeElement;
      if (!el || (on && on !== document.body)) return;
      let box: HTMLElement | null = null;
      for (let up: HTMLElement | null = el; up && !box && up.tagName !== 'MAIN' && matchMedia('(pointer: fine)').matches; up = up.parentElement) box = up.querySelector<HTMLElement>('[data-composer-lane] textarea');
      (box ?? el).focus({ preventScroll: true });
    }, 80);
    return () => clearTimeout(id);
  }, [noGates]);
  // Cards at the box are always in sight: no bar has to point at them.
  const docked = atBox && snap.gates.length > 0;
  // One card at a time says itself how many there are: the bar only points at it when it is out of sight.
  const needsBar = !atBox && waiting.length > 0 && ((waiting.length > 1 && !inView) || !firstSeen);
  // Show's card is the newest thing in the log (the one waiting card, drawn last) and Show brings all of it into view.
  const showIsNewest = (inView ? hasWaiting : waiting.length === 1 && snap.gates[snap.gates.length - 1] === waiting[0]) && cardFits;
  // The host hands a Stop only while a turn can be stopped: with it the bar is never away, whatever else the snapshot says.
  // The source's own word counts beside the host's press: a Stop pressed in another view of this chat, or one whose answer is late.
  const stopping = (!!stop?.busy && !stop.unknown) || snap.activity?.phase === 'stopping';
  const read = turnPhase(snap, { stopping });
  const phase: TurnPhase = read.k === 'idle' && stop ? { k: 'working' } : read;
  // The working bar, steady: one element per run whose words change in place (steadyPhase.ts). The Needs-you bar takes its place
  // at once: one pinned row speaks at a time.
  const bar = useSteadyPhase<BarPhase>(!needsBar && !docked && phase.k !== 'idle' && (phase.k !== 'waiting' || !!stop) ? phase : null, workWord, needsBar || docked,
    // While "Catching up" is not said yet, a turn that can be stopped has its bar all the same.
    stop ? { k: 'working' } : null);
  // "Catching up" with no bar before it lies over the log's lower edge: it comes and goes, and no message moves for it. Where a bar has
  // its room already, its words change in place.
  const inRow = bar.phase !== null && (bar.phase.k !== 'catching_up' || !!stop);
  const [room, setRoom] = useState(false);
  if (inRow ? !room : room && bar.phase === null) setRoom(inRow);
  const over = bar.phase !== null && !inRow && !room;
  const workBar = bar.phase && <WorkBar phase={bar.phase} leaving={bar.leaving} over={over} stop={stop} {...turnClock(withoutCopies(snap.blocks))} mark={snap} />;
  const takeBack = useSteady(onTakeBack), review = useSteady(onReview), switchModel = useSteady(onSwitchModel);
  const row = useMemo<RowCtx>(() => ({ source, onTakeBack: takeBack, takeBackFiles }), [source, takeBack, takeBackFiles]);
  const nothing = snap.blocks.length === 0 && snap.gates.length === 0;
  const limitKey = limitKeyOf(snap.blocks);
  const signInKey = signIn ? signInKeyOf(snap.blocks) : null;
  const failure = signIn ? signInFailureOf(source.ref, snap.blocks) : null;
  // The failure whose cause the host says is put right (SignInTurn onOver): the host's part stands in its line's place. Never the next
  // failure's line, though it may stand in the same row.
  const [overFailure, setOverFailure] = useState<string | null>(null);
  const onOver = useCallback((over: boolean) => setOverFailure(over ? failure : null), [failure]);
  const drawn = queuedAfterCards(unused.blocks, snap.gates.length > 0);
  // A message queued while a card waits is drawn after the card, which on a small screen can be below the visible log (the card
  // came into view on arrival, so the reader is not at the end and the follow rule moves nothing). The newest one comes into view
  // once, when it first appears: the person just sent it and must see where it went.
  const afterKey = drawn.after.length ? (drawn.after[drawn.after.length - 1] as ConvBlock).key : null;
  const newestAfter = drawn.after.at(-1), afterSent = newestAfter?.k === 'user' && newestAfter.sending === true;
  const lastAfter = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = lastAfter.current;
    lastAfter.current = afterKey;
    const el = scroller.current;
    // (Sent just now, not one that waited when the chat opened.)
    if (afterKey && afterKey !== prev && afterSent) hand.current = true;
    if (!afterKey || afterKey === prev || !el || (control.current?.keep && control.current.field === el.ownerDocument.activeElement)) return;
    control.current = null;
    const rows = el.querySelectorAll<HTMLElement>('[data-queued]');
    rows[rows.length - 1]?.scrollIntoView?.({ block: 'nearest' });
    placed.current = pastCard(el);
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_LINE) setBehind(false);
    note(seen, el);
    measureGate();
  }, [afterKey, afterSent, measureGate]);
  // The person's own message leaves: the log goes to its end with it, wherever they had scrolled.
  const leavingKey = afterKey ? null : drawn.before.findLast((b) => b.k === 'user' && b.sending)?.key ?? null;
  const lastLeaving = useRef<string | null>(leavingKey);
  useLayoutEffect(() => {
    const prev = lastLeaving.current;
    lastLeaving.current = leavingKey;
    if (leavingKey && leavingKey !== prev && scroller.current) { hand.current = true; letWordsGo(thread.current); toLatest(scroller.current); }
  }, [leavingKey, toLatest]);
  // Nothing shown yet while the source still reads the chat: say so, never the empty (first use) state of a chat with no messages.
  const reading = nothing && snap.facts.state === 'loading';
  // What is new in this chat counts as seen only when its end stands here: read (a line that says why it could not be is no answer), no
  // turn at work, whole (not its short view), and the reader down there.
  useEndHeld('bot' in source.ref ? null : chatEnd(source.ref), (turnId) => {
    const el = scroller.current;
    return !!el && !nothing && !snap.saved && !isShort && snap.facts.reach === 'ok' && snap.facts.state !== 'loading' && !snap.blocks.some((b) => b.key === 'reach') && !isCovered(el) && live.k !== 'sending' && live.k !== 'working' && live.k !== 'waiting' && live.k !== 'stopping'
      && holdsTurn(snap, turnId) && el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_LINE;
  });
  // One element for one thing said, also when the saved copy of a finished turn takes the place of the live one (steadyKeys.ts).
  const drew = useRef<Drawn>([]);
  const steady = steadyTurns(drew.current, reading || nothing ? [] : turnsOf(withoutCopies(drawn.before)));
  // What says the same as before stays the same object, so it is not drawn again (sameBlocks.ts).
  const keptBlocks = useRef<Kept>(new Map());
  const same = sameBlocks(keptBlocks.current, steady.turns.map((x) => x.blocks));
  useLayoutEffect(() => { keptBlocks.current = same.kept; });
  const turns = same.turns;
  const says = JSON.stringify(snap.facts), version = snap.historyVersion, numbers = JSON.stringify(same.numbers);
  const sourceNow = useMemo<SourceSays>(() => ({ says, version, numbers: JSON.parse(numbers) as Record<string, number> }), [says, version, numbers]);
  const elementOf = new Map(steady.turns.flatMap((x) => x.blocks.map((b, i) => [b.key, x.keys[i] as string] as const)));
  const keyed = (key: string): string => elementOf.get(key) ?? key;
  useLayoutEffect(() => {
    drew.current = steady.drawn;
    if (!openedAt.current && steady.drawn.length > 0) openedAt.current = Date.now();
  });
  // Words the agent wrote before a step were drawn as its reply: as a note they stay in that element (spokenNote).
  const notes = useRef<ReadonlyMap<string, string>>(new Map());
  const noteNow = new Map(notes.current);
  const noteKey = (id: string, text: string, turnKey: string): string => {
    const was = noteNow.get(id);
    if (was) return was;
    const now = new Set(steady.turns.flatMap((x) => x.keys));
    const from = drew.current.find((x) => x.draw === turnKey)?.blocks.find((b) => b.k === 'reply' && !now.has(b.draw) && b.text === text.trim())?.draw ?? `note:${id}`;
    noteNow.set(id, from);
    return from;
  };
  useLayoutEffect(() => { notes.current = noteNow; });
  // The files a turn changed stand by name under its answer while it is the newest; they stay when the next message is sent.
  const [named, setNamed] = useState<ReadonlyMap<string, ConvSnapshot['edits']>>(() => new Map());
  const newest = drawn.after.length ? undefined : steady.turns.at(-1)?.draw;
  if (newest !== undefined && snap.edits && named.get(newest) !== snap.edits) setNamed(new Map([...named, [newest, snap.edits]].slice(-20) as [string, ConvSnapshot['edits']][]));
  // The newest message's entrance plays once, when a message new to this view opens a turn: never when the chat first shows, and
  // never again when a message already shown is drawn anew under another key (the saved copy of a finished turn is drawn in place
  // of, or beside, the live one, which remounts it, and may put an older message last). New: a key and words this view has not shown.
  const heads = [...turns.map((x) => x[0] as ConvBlock), ...(reading ? [] : drawn.after)].filter((b): b is Extract<ConvBlock, { k: 'user' }> => b.k === 'user');
  const [arrive, setArrive] = useState<{ keys: ReadonlySet<string>; texts: ReadonlySet<string>; key: string | null } | null>(null);
  if (arrive === null) setArrive({ keys: new Set(heads.map((b) => b.key)), texts: new Set(heads.map((b) => b.text)), key: null });
  else if (heads.some((b) => !arrive.keys.has(b.key))) {
    const newest = heads.at(-1);
    // The first content after an empty or still-reading view is the chat showing, not a message arriving.
    const fresh = arrive.keys.size > 0 && newest && !arrive.keys.has(newest.key) && !arrive.texts.has(newest.text) ? newest.key : arrive.key;
    setArrive({ keys: new Set([...arrive.keys, ...heads.map((b) => b.key)]), texts: new Set([...arrive.texts, ...heads.map((b) => b.text)]), key: fresh });
  }
  const arriving = (key: string) => arrive?.key === key ? '' : undefined;
  // The outline: each request with what it led to (its own turn and what a reload set apart after it).
  const works = live.k === 'sending' || live.k === 'working' || live.k === 'stopping';
  const asked: OutlineItem[] = !outline ? [] : [
    ...groupsOf(turns).flatMap((turn, n, all): OutlineItem[] => {
      const b = turn[0];
      const open = n !== all.length - 1 ? null : hasWaiting ? 'needs' as const : works ? 'running' as const : null;
      return b?.k === 'user' ? [{ key: b.key, text: sentLine(b.text, b.text ? [] : b.files?.map((f) => f.name), b.sender) || t('sv.earlier'), answer: answerTo(b.text, turn), state: stateOf(turn, open), at: b.at }] : [];
    }),
    ...(reading ? [] : drawn.after).flatMap((b): OutlineItem[] => (b.k === 'user' ? [{ key: b.key, text: sentLine(b.text, [], b.sender), state: 'queued', at: b.at }] : [])),
  ];
  const outlined = asked.length > 2;
  // Only the results: each request, the first lines of its answer and what came out. It opens at its top, with what the whole chat came
  // to; back in the whole chat the log stands at the request that was read.
  const [short, setShort] = useState<{ on: boolean; at?: string }>({ on: false });
  const isShort = short.on && outlined;
  const showShort = useCallback((on: boolean) => setShort((was) => {
    if (was.on === on) return was;
    const el = scroller.current, edge = (el?.getBoundingClientRect().top ?? 0) + 40;
    const at = Array.from(el?.querySelectorAll<HTMLElement>('[data-ask-key]') ?? []).findLast((x) => x.getBoundingClientRect().top <= edge)?.getAttribute('data-ask-key') ?? '';
    return { on, at: on ? '' : at };
  }), []);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || short.at === undefined) return;
    hand.current = true;
    const to = short.at === '' ? undefined : Array.from(el.querySelectorAll<HTMLElement>('[data-ask-key]')).find((x) => x.getAttribute('data-ask-key') === short.at);
    placed.current = null;
    el.scrollTop = to ? el.scrollTop + to.getBoundingClientRect().top - el.getBoundingClientRect().top - 20 : 0;
    setBehind(el.scrollHeight - el.scrollTop - el.clientHeight > FOLLOW_LINE);
    note(seen, el);
  }, [short]);
  const linkHost = useLinkHost();
  // The newest answer that points at a running site speaks for the whole chat.
  const wholeText = useMemo(() => {
    if (!isShort) return '';
    const b = snap.blocks.findLast((x) => x.k === 'reply' && x.final && x.text.includes('://') && siteMark(x.text, linkHost) !== null);
    return b?.k === 'reply' ? b.text : '';
  }, [isShort, snap.blocks, linkHost]);
  const wholeFiles = isShort ? new Set((snap.edits ?? []).map((e) => e.path)).size : 0;
  const gateCard = (g: GateEntry) => talk.gate ? talk.gate(g) : (
    <SourceGate source={source} g={g} snap={snap} stopping={stopping} canStop={!!stop} typing={typing} armed={armed} onAnswer={unused.answer}
      {...(single && gates.length > 1 ? { place: { n: turn.n + 1, of: gates.length, onPrevious: () => setTurn(gateBeside(gates, turn, -1)), onNext: () => setTurn(gateBeside(gates, turn, 1)) } } : {})} />
  );
  // One card at a time: the one in view stands for all that wait, for Show and for the place the log keeps.
  const cards = (inView ? [inView] : snap.gates).map((g) => <div key={gateIdOf(g)} className={s.gate} data-gate-key={gateIdOf(g)}
    ref={g === (inView ? hasWaiting && inView : waiting.at(-1)) ? lastWaiting : null} data-gate-waits={g.decision === null ? '' : undefined}
    data-gate-wrap={g === (inView ? hasWaiting && inView : waiting[0]) ? '' : undefined}>{gateCard(g)}</div>);
  return (
    <SourceNow.Provider value={sourceNow}>
    <div className={s.root} onFocusCapture={(e) => { atGate.current = !!e.target.closest('[data-gate-key]'); }}
      // Left by a click on plain text (no other focus follows): forgotten. A button that went with its card is no longer connected.
      onBlurCapture={(e) => { const was = e.target; if (!e.relatedTarget) queueMicrotask(() => { if (was.isConnected && document.activeElement === document.body) atGate.current = false; }); }} data-size={size} data-at-box={atBox ? '' : undefined} data-short={isShort ? '' : undefined}>
      {top}
      {above && <TextButton onPress={() => { hand.current = true; latestSaved()?.scrollIntoView({ block: 'center' }); setAbove(false); }}>{t('sv.above')}</TextButton>}
      {snap.saved && <Band size="table" tone="neutral" className={s.savedPreview}>{t('sv.saved', { when: formatDateTime(snap.saved.at) })}</Band>}
      {/* The log scrolls at the pane's edge; the thread inside it is the column (capped and centred, as the rows pinned under it). */}
      <div className={s.stage}>
      {outlined && <Outline log={scroller} items={asked} short={isShort} onShort={showShort} onJump={() => { hand.current = true; }} />}
      <div ref={scroller} className={s.column} role="log" tabIndex={-1} aria-label={t('sv.log')} onScroll={onScroll}
        onBlur={e => { keepControl(e.currentTarget, tallCard(e.currentTarget), true); }}
        onFocus={e => {
          // Respect focusCard's preventScroll when the answer is below the question.
          const card = e.target.closest<HTMLElement>('[data-gate-waits]');
          if (e.target !== e.currentTarget && e.target.matches(':focus-visible') && !(card && writingInCard(card))) {
            const from = e.currentTarget.scrollTop;
            e.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            if (e.currentTarget.scrollTop < from) hand.current = true; // the message box may be drawn anew as the focus leaves it
          }
          keepControl(e.currentTarget, tallCard(e.currentTarget), true);
        }}>
        <div ref={thread} className={cx(s.thread, !reading && !nothing && s.atEnd)} data-thread="">
        {(wholeText || wholeFiles > 0) && <div className={s.whole}><Heading>{t('sv.whole')}</Heading><ResultRow text={wholeText} files={wholeFiles} edits={snap.edits} onReview={onReview} /></div>}
        {snap.older?.length ? <details className={s.saved}>
          <summary>{t('sv.older')}</summary>
          {snap.older.map(b => <div className={s.blk} key={b.key}><Block b={b} botName={botName || snap.meta?.botName} row={{ source }} /></div>)}
        </details> : null}
        {snap.gapTop && <p className={s.dayLine}>{t('sv.gap')}</p>}
        {reading ? <div className={s.reading}><p className={s.line}>{t('sv.reading')}</p><Skeleton variant="text" rows={4} /></div> : nothing ? empty : <Things turns={turns}>{turns.map((turn, n, all) => {
          const first = turn[0] as ConvBlock;
          const recovery = retryPlacement(turn, row);
          const work = joinWork(turn);
          const done = answeredAt(turn), took = first.k === 'user' && first.at > 0 && done !== undefined ? done - first.at : -1;
          const ran = took >= 1000 && took < TURN_MAX_MS ? elapsedWords(took) : undefined;
          const latest = n === all.length - 1 && !drawn.after.length;
          const writing = turn.some((b) => b.k === 'reply' ? b.streaming || b.unfinished || b.underReview : b.k === 'steps' && b.state === 'running');
          const element = steady.turns[n]?.draw ?? first.key;
          const note = latest && (works || live.k === 'waiting') ? spokenNote(turn, work.parts) : null;
          const noteBlock = note ? <div key={noteKey(note.id, note.text, element)} className={s.blk} data-k="reply" data-note=""><Block b={{ k: 'reply', key: `note:${note.id}`, text: note.text, streaming: false, unfinished: true, final: false, cost: null, at: null }} row={row} fresh={openedAt.current > 0} /></div> : null;
          const prev = all[n - 1];
          const over = prev && (answeredAt(prev) ?? startedAt(prev));
          const day = dayLineOf(startedAt(turn), over);
          // An answer without a message of its own, soon after the one over it, goes on under the same name.
          const goesOn = first.k !== 'user' && !!over && !newRun(startedAt(turn) ?? (writing ? Date.now() : undefined), over);
          return <Fragment key={element}>{day && <p className={s.dayLine} data-day="">{day}</p>}<section className={s.turn} data-turn data-turn-key={first.key} data-ask-key={first.k === 'user' ? first.key : undefined} data-chat-row="" data-writing={writing ? '' : undefined} data-latest={latest ? '' : undefined} data-arrive={latest ? arriving(first.key) : undefined} data-section={first.k === 'line' && first.heading ? '' : undefined} data-unseen={turn.every((b) => b.k === 'line' && (b.heading || b.key.startsWith('ask.visit'))) ? '' : undefined}>
            {/* One flat list of keyed rows, so the row of who answers has a key of its own (below). */}
            {turn.flatMap((b, i) => work.rest.has(b.key) ? [] : [
              // Who answers: once per turn, above the Agent's first block (its steps, its reply, an outcome line). Keyed by the
              // message it answers, not by that first block: when the Agent's first block changes (a note, then a step list drawn
              // first), the row stays, and its entrance does not play again.
              b.k !== 'user' && b.k !== 'summary' && b.k !== 'review' && !(saidBelow && b.key === saidBelow) && !(b.k === 'line' && (b.heading || b.key.startsWith('ask.visit'))) && (i === 0 || (turn[i - 1] as ConvBlock).k === 'user')
                ? <div key={`author:${i === 0 ? '' : keyed((turn[i - 1] as ConvBlock).key)}`} className={goesOn ? s.quietAuthor : s.blk} data-k="author"><Author who={talk.answerer?.bot ? 'bot' : 'agent'} answered face={talk.answerer?.face} name={talk.answerer?.name ?? agentName(snap.meta)} at={answeredAt(turn)} fallbackTime={b.area === 'recent' && !i ? t('sv.earlier') : undefined} /></div>
                : null,
              note?.of === b.key && note.first ? noteBlock : null,
              (saidBelow && b.key === saidBelow) || (overFailure !== null && overFailure === failure && b.key === signInKey) ? null : <div key={keyed(b.key)} className={s.blk} data-k={b.k} data-saved-message={b.key.startsWith('saved-') || undefined} aria-busy={b.k === 'reply' && b.streaming ? true : undefined}><Block b={b} botName={botName || snap.meta?.botName} turnMenu={turnMenu} row={row} onReview={review} onSwitchModel={switchModel} upgradeHref={upgradeHref} moveRetry={b === recovery?.message} parts={work.parts.get(b.key)} ran={ran} said={note?.of === b.key ? note.id : undefined}fresh={latest && openedAt.current > 0} edits={latest ? snap.edits : named.get(element)} made={b.k === 'reply' && b.final ? turn.flatMap((x) => (x.k === 'steps' ? x.rows : [])) : undefined} /></div>,
              note?.of === b.key && !note.first ? noteBlock : null,
              // The plan's sign-in first: a Retry before it would fail the same way, so it comes with the card, as Send again.
              signIn && b.k === 'line' && b.key === signInKey ? (
                <div key={`signIn:${b.key}`} className={s.turnRecovery}>
                  {signIn({
                    code: b.end?.code ?? '',
                    text: turn.reduce((x, y) => (y.k === 'user' ? y.text : x), ''),
                    failure: failure ?? '',
                    failedAt: b.failedAt,
                    again: recovery && b === recovery.failure ? <RowActions b={recovery.message} row={row} on={['retry']} sendAgain /> : null,
                    onOver,
                  })}
                </div>
              ) : recovery && b === recovery.failure ? <div key={`recovery:${b.key}`} className={s.turnRecovery}><RowActions b={recovery.message} row={row} on={['retry']} /></div> : null,
              limitOffer && b.key === limitKey ? <div key={`limit:${b.key}`} className={s.turnRecovery}>{limitOffer}</div> : null,
            ])}
          </section></Fragment>;
        })}</Things>}
        {unused.cards.map((k) => (
          <div key={`unused:${k.key}`} className={s.gate}>
            <NotUsedCard typed={k.typed} typing={typing} onClose={() => {
              if (!armed()) return;
              unused.close(k.key);
              // The button goes away with this press: the keyboard goes to the log, not to the page.
              scroller.current?.focus({ preventScroll: true });
            }} />
          </div>
        ))}
        {!atBox && cards}
        {/* Messages queued while a card waits come after it: the agent reads them once the card is answered. */}
        {!reading && drawn.after.map((b, n) => (
          <section key={b.key} className={s.turn} data-turn data-queued="" data-ask-key={b.key} {...(n === drawn.after.length - 1 ? { 'data-latest': '', 'data-arrive': arriving(b.key) } : {})}>
            <div className={s.blk} data-k={b.k}><Block b={b} botName={botName || snap.meta?.botName} turnMenu={turnMenu} row={{ source, onTakeBack, takeBackFiles }} onReview={onReview} /></div>
          </section>
        ))}
        </div>
      </div>
      </div>
      {/* One pinned row speaks at a time: the Needs-you bar while it is up (it then carries Stop), else the working bar. Jump to
          newest stands aside for the Needs-you bar only when both lead to the same place: one card waits, it is the last
          one drawn (gates are drawn after every turn) and it fits in the log, so Show brings the newest content into view. */}
      {/* (Over the log only: under it the way back to the newest message stays in sight.) */}
      {over && workBar}
      {behind && !(needsBar && showIsNewest && !afterKey) && <JumpToNewest onPress={toNewest} />}
      {needsBar
        ? <NeedsBar gates={inView?.decision === null ? [inView, ...waiting.filter((g) => g !== inView)] : waiting} onShow={showGate} end={stop ? <StopButton stop={stop} /> : undefined} />
        : docked
          ? (
            // More than one: the others follow below it, the dock scrolls.
            <GateDock narrow={size === 'xs'} more={cards.length > 1 ? t('sv.dock.count', { n: cards.length }) : undefined} end={stop ? <StopButton stop={stop} /> : undefined}>{cards}</GateDock>
          )
          : !over && workBar}
    </div>
    </SourceNow.Provider>
  );
}
