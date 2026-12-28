// SessionView: one conversation, read through a ConversationSource. The transcript is a list of turns (the person's message, the
// agent's activity ledger, its reply and the turn's foot) and the open gates, in a column that follows new output while the reader is
// at the end; under it, pinned, the working bar (what the newest turn is doing, with the host's Stop). It draws what the source's
// snapshot says and nothing else: a gate card decides only when the source is active and `can('decide' | 'answer')` says so.
// The same view serves the AI tab, the dock and tiles; the size class sets the column width.
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import { bringCard, cardPlaceIn } from './cardPlace';
import { focusCard } from './focusCard';
import { DecidedLine } from './GateCard';
import { JumpToNewest } from './JumpToNewest';
import { NeedsBar } from './NeedsBar';
import { MessageCopy, Prose, ReplyBox, ReplyFooter } from './Reply';
import { Author, SentText, useAgentName } from './SentMessage';
import { sentCopy } from './SentMessage.pure';
import { ResultRow } from './ResultRow';
import { RetryDialog } from './RetryDialog';
import { StepTrail } from './StepTrail';
import { SummaryNote } from './SummaryNote';
import { gateIdOf, isActive, limitKeyOf, signInFailureOf, signInKeyOf, type ConversationSource, type ConvBlock, type CreditLinks, type SignInTurn, type SendOutcome, type GateEntry, type RowAction } from './source';
import { useKeepChatDrafts } from './gateDraft';
import { useNotUsed } from './notUsed';
import { NotUsedCard } from './NotUsedCard';
import { SourceGate } from './SourceGate';
import { useGateArm } from './useGateArm';
import { turnPhase, type TurnPhase } from './turnPhase';
import { useWhy } from './why';
import { useElapsedWords } from './elapsed';
import { LiveMark } from './LiveMark';
import { usePageSeen } from './pageSeen';
import { useSteadyPhase, type BarPhase } from './steadyPhase';
import { StatusSlot } from './StatusSlot';
import { ReviewStrip } from './ReviewStrip';
import type { SizeClass } from './useSizeClass';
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
  if (!isActive(src) || !b.req || !b.actions) return [];
  return b.actions.filter((a) => typeof src[METHOD[a]] === 'function'
    && (a !== 'takeBack' || (!!row.onTakeBack && (!!row.takeBackFiles || !b.files?.length)))
    && (a !== 'editQueued' || !!row.onTakeBack));
}

/** Send again, Retry, Edit and Remove under a user message (`on` = rowActionsOn, not empty). The source's capability table is the truth at the
 *  press, and says why a button cannot act. `lead`: a note stands before them, so the first one is separated from it by a dot. */
function RowActions({ b, row, on, sendAgain = false }: { b: Extract<ConvBlock, { k: 'user' }>; row: RowCtx; on: readonly RowAction[]; /** Retry is called Send again: what stopped the turn is put right. */ sendAgain?: boolean }) {
  const t = useStrings(strings);
  const why = useWhy();
  const [full, setFull] = useState(false);
  const [retry, setRetry] = useState<{ source: ConversationSource; key: string; confirm: () => Promise<SendOutcome> } | null>(null);
  const src = row.source;
  if (!isActive(src) || !b.req) return null;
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
      {confirm && <RetryDialog confirm={confirm} close={() => setRetry(null)} />}
    </>
  );
}

function Block({ b, turnMenu, row, onReview, ownTime, moveRetry, onSwitchModel, upgradeHref }: { b: ConvBlock; turnMenu?: TurnMenu; row?: RowCtx; onReview?: () => void; ownTime?: boolean; moveRetry?: boolean; onSwitchModel?: () => void; upgradeHref?: string }): ReactNode {
  const t = useStrings(strings);
  switch (b.k) {
    case 'user': {
      const actions = row ? rowActionsOn(b, row) : [];
      const on = moveRetry ? actions.filter(a => a !== 'retry') : actions;
      return (
        <div className={s.userWrap} data-copy-host="">
          <Author who="you" at={b.at} fallbackTime={b.area === 'recent' ? t('sv.earlier') : undefined} />
          {/* (a message whose text a reload lost has only its line below: no empty bubble) */}
          {(b.text || !!b.files?.length) && <div className={s.userRow}>
            <div className={s.user}>
              <SentText text={b.text} />
              {b.files && b.files.length > 0 && (
                <AttachList label={t('sv.attSent')} big>
                  {b.files.map((f) => (f.stored
                    ? <StoredPicture key={f.id} id={f.stored} name={f.name} />
                    : <AttachChip key={f.id} kind={f.kind} url={f.url} name={f.name} meta={f.gone ? t('sv.pic.none') : f.meta} />))}
                </AttachList>
              )}
            </div>
            <MessageCopy text={sentCopy(b.text, b.files?.map((f) => f.name))} at="beside" />
          </div>}
          {/* The message's meta row: its state and actions (a failed turn's prompt was taken by the agent, so it has no note of its
              own: its actions still draw). When it was sent is in the author row above. */}
          {(b.note || (row && on.length > 0)) && <p className={cx(s.userState, b.note?.bad && s.bad)}>{b.note && !b.note.bad && <Icon name="clock" size="sm" className={s.userStateMark} />}{b.note && <span>{b.note.text}</span>}{row && on.length > 0 && <RowActions b={b} row={row} on={on} />}</p>}
        </div>
      );
    }
    case 'steps': return <StepTrail b={b} />;
    case 'summary': return <SummaryNote text={b.text} />;
    case 'reply':
      if (!b.text) return null;
      return (
        <ReplyBox>
          {/* The turn's own review runs: this answer may still be replaced (one answer at a time, never two side by side). */}
          {b.underReview && <p className={cx(s.line, s.outcome)} data-under-review=""><Icon name="info" size="sm" className={s.outcomeMark} />{t('sv.underReview')}</p>}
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
          ) : <Prose text={b.text} caret={b.streaming} unfinished={b.unfinished} marks />}
          {b.cut && <p className={s.muted}>{b.cut}</p>}
          {b.final && !b.streaming && !b.unfinished && <ResultRow text={b.text} files={b.files} onReview={onReview} />}
          {/* When the answer was finished is in the Agent's header row over the turn (answeredAt), as "You" and its time are over a
              sent message: the foot keeps the actions and the cost. An earlier finished reply of the same turn keeps its own
              time in its foot (ownTime), so no time the data carries is lost. */}
          {b.final && !b.streaming && !b.unfinished && <ReplyFooter text={b.text} cost={b.cost} at={ownTime ? b.at : null} menu={turnMenu && b.turn !== undefined ? turnMenu({ key: b.key, turn: b.turn, version: row?.source.snapshot().historyVersion, reply: b.text }) : undefined} />}
        </ReplyBox>
      );
    case 'decided': return <div className={s.ledger}><DecidedLine d={b.d} /></div>;
    // The automatic review of the turn's work (or of the last work, asked for): its strip, with its own Stop when asked for.
    case 'review': return <ReviewStrip b={b} source={row?.source} />;
    // An outcome of the turn (stopped, failed, may have gone through): its mark, then the host's words, unchanged.
    case 'line': {
      if (b.credit) return <CreditCard text={b.text} links={b.credit} onSwitchModel={onSwitchModel} upgradeHref={upgradeHref} />;
      if (b.retryRefused) return <p className={cx(s.line, s.failureFrame)} role="note">{b.text}</p>;
      if (b.heading) return <div className={s.section}><Heading>{b.text}</Heading></div>;
      if (b.key.startsWith('ask.visit')) return <p className={s.line}>{b.text}</p>;
      // A turn whose outcome is not known: Check again reads the chat again (never sends), on an active source that can.
      const src = row?.source;
      const held = b.trimHold;
      if (held && src?.stopTrackingTrim && src.refreshHistory) return <HeldBand
        text={b.text} readOnly={false} attempt={held} overlayId="chat-trim-stop"
        onCheck={src.refreshHistory} onDismiss={() => src.stopTrackingTrim?.(held)}
      />;
      const recheck = b.recheck && src && isActive(src) ? src.recheckOutcome : undefined;
      const go = b.link;
      const action = recheck ? <RecheckButton onPress={recheck} /> : go ? <LinkButton href={go.href} variant="secondary" size="sm" literal>{go.label}</LinkButton> : null;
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

/** The host's Stop as the working bar and the Needs-you bar draw it, a bare word at the bar's end (the bar is its frame), as on a
 *  Bot's activity line: the pressed Stop keeps focus and refuses a second press. The icon is given only while it is busy, and the
 *  loader takes its box: the dots then stand after the word, where a button without an icon draws them over it. */
function StopButton({ stop }: { stop: ConvStop }) {
  const t = useStrings(strings);
  return <Button variant="ghost" size="sm" icon={stop.busy ? 'stop' : undefined} busy={stop.busy} onPress={stop.onPress} aria-label={t('sv.work.stopName')} data-bare-words="">{t('sv.work.stop')}</Button>;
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
function turnClock(blocks: readonly ConvBlock[]): { since: number | undefined; steps: number } {
  let steps = 0;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const b = blocks[i] as ConvBlock;
    if (b.k === 'steps') steps += b.rows.filter((r) => r.kind !== 'note').length;
    if (b.k === 'user' && !b.queued && !b.followUp) return { since: b.at > 0 ? b.at : undefined, steps };
  }
  return { since: undefined, steps };
}


/** The pinned phase status and Stop. Timing and step counts stay outside the live region. A new snapshot
 *  resets the time since the last update. One element for the whole run (useSteadyPhase): its words change in place, and it
 *  opens and closes in a slot that grows and shrinks (`leaving`), so the log above it moves smoothly, never by a jump. */
function WorkBar({ phase, stop, since, steps, mark, leaving }: { phase: BarPhase; stop?: ConvStop | null; since?: number; steps: number; mark: unknown; leaving: boolean }) {
  const t = useStrings(strings);
  const time = useElapsedWords();
  // Out of sight the clock stands still, as the mark's pixels do.
  const now = useNow(usePageSeen());
  // When this page last saw the conversation change.
  const [seen, setSeen] = useState(() => ({ mark, at: Date.now() }));
  if (seen.mark !== mark) setSeen({ mark, at: Date.now() });
  // The host's own words stand for the whole run, and with them no count of the agent's own steps (two step numbers side by side).
  const on = phase.k === 'working' ? phase.on : undefined;
  const words = on ?? t(workWord(phase));
  const ran = since === undefined ? -1 : now - since;
  const elapsed = phase.k !== 'lost' && phase.k !== 'catching_up' && ran >= 0 && ran < TURN_MAX_MS ? time(ran) : null;
  const still = seen.mark === mark ? now - seen.at : 0;
  const quiet = EXPECTS_UPDATES.has(phase.k) && still >= QUIET_AFTER_MS ? t('sv.work.quiet', { time: time(still) }) : null;
  const count = phase.k === 'working' && !on && steps > 0 ? t('sv.work.stepN', { n: steps }) : null;
  return (
    <StatusSlot leaving={leaving} data-work-slot="">
    <div className={s.work} data-work-bar data-phase={phase.k}>
      <LiveMark on={phase.k !== 'lost' && phase.k !== 'waiting' && !leaving} size="lg">
        <span className={s.workMark}>{phase.k === 'lost' ? <Icon name="info" size="sm" className={s.infoMark} /> : phase.k === 'waiting' ? <Icon name="clock" size="sm" className={s.infoMark} /> : <Icon name="logo" />}</span>
      </LiveMark>
      <div className={s.workBody}>
        <span className={cx(s.workWords, on && s.workOn)} role="status" title={on}>{words}</span>
        {phase.k === 'catching_up' && <span className={s.workStep}>{t('sv.work.catchingUpWhy')}</span>}
        {phase.k === 'working' && phase.doing === 'compacting' && <span className={s.workStep}>{t('sv.work.compactingWhy')}</span>}
        {(elapsed || count || quiet) && (
          <span className={s.workMeta} data-work-meta="">
            {count && <span data-work-steps="">{count}</span>}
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

function turnsOf(blocks: readonly ConvBlock[]): ConvBlock[][] {
  const out: ConvBlock[][] = [];
  for (const b of blocks) {
    const prev = out.at(-1)?.at(-1);
    if (b.k === 'user' || b.k === 'summary' || b.k === 'line' && b.heading ||
        b.operation && b.operation !== prev?.operation || prev?.k === 'line' && prev.heading && b.k !== 'line' || out.length === 0 || (out[out.length - 1] as ConvBlock[])[0]?.k === 'summary') out.push([]);
    (out[out.length - 1] as ConvBlock[]).push(b);
  }
  return out;
}

/** When the Agent finished its answer in this turn: the time of its last finished reply. A turn still running has none. */
function answeredAt(turn: readonly ConvBlock[]): number | undefined {
  for (let i = turn.length - 1; i >= 0; i -= 1) {
    const b = turn[i] as ConvBlock;
    if (b.k === 'reply' && b.final && !b.streaming && !b.unfinished && b.at !== null) return b.at;
  }
  return undefined;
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
interface Seen { sh: number; ch: number; top: number }
const note = (seen: { current: Seen }, el: HTMLElement) => { seen.current = { sh: el.scrollHeight, ch: el.clientHeight, top: el.scrollTop }; };
const scrollToEnd = (seen: { current: Seen }, el: HTMLElement) => {
  el.scrollTop = el.scrollHeight;
  note(seen, el);
};
// A move consistent with the browser's clamp: the log was at the end, and the position went up by no more than the layout
// took from below it (the content shrank, the view grew taller), +1 px of rounding. The layout may change again before
// anything here runs (a wider column reflows shorter, a band draws above, text arrives), leaving the clamped position
// short of the new end; it is still the end. A reader who went up further than that, or down, is not a clamp. Accepted
// edge: a reader at the end who scrolls up by no more than that, in the same frame, cannot be told from a clamp and is
// taken back to the end.
const clamped = (seen: { current: Seen }, el: HTMLElement) => {
  const s = seen.current;
  const room = Math.max(0, s.sh - el.scrollHeight) + Math.max(0, el.clientHeight - s.ch);
  return s.sh - s.ch - s.top <= FOLLOW_LINE && el.scrollTop < s.top && s.top - el.scrollTop <= room + 1;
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

/** The first waiting card, when the log's end would cut it: its key and the place that shows it from its start (cardPlace.ts). */
const tallCard = (el: HTMLElement): { key: string; at: number } | null => {
  const card = el.querySelector<HTMLElement>('[data-gate-wrap]');
  const at = card ? cardPlaceIn(el, card) : null;
  return card && at !== null ? { key: card.getAttribute('data-gate-key') ?? '', at } : null;
};

/** Render saved history, current work and outstanding decisions. */
export function SessionView({ source, size, typing = false, empty, top, turnMenu, onTakeBack, takeBackFiles, onReview, stop, onSwitchModel, upgradeHref, limitOffer, signIn }: SessionViewProps) {
  const t = useStrings(strings);
  const agentName = useAgentName();
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  // The gates that wait for the person: a decision on its way or of unknown outcome is not waiting (its card says so).
  const waiting = snap.gates.filter((g) => g.decision === null);
  // What the person typed for a question that was already answered: its card stays, with the words, until they close it.
  const unused = useNotUsed(source, snap.blocks);
  useKeepChatDrafts(source, snap);
  // One card gone and another in its place: a press meant for the first answers nothing, and closes nothing.
  const armed = useGateArm([...unused.cards.map((k) => `unused:${k.key}`), ...snap.gates.map(gateIdOf)].join(' '));
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<Seen>({ sh: 0, ch: 0, top: 0 });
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
  const measureGate = useCallback(() => {
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>('[data-gate-wrap]');
    if (!el || !card) { setFirstSeen(true); setCardFits(true); return; }
    const a = el.getBoundingClientRect(), b = card.getBoundingClientRect();
    // Any part of it that can be made out, a line high: over a card half in view the bar covers more of what it points to.
    setFirstSeen(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= Math.min(FOLLOW_LINE, b.height));
    setCardFits(b.height <= a.height + 1);
  }, []);
  // The place of a waiting card the log's end would cut (cardPlace.ts): what it asks is read before its buttons. The log puts a card
  // there once, and again while it still stands there (the layout above it changed); a reader who scrolls on, down to its buttons
  // or up the transcript, is left there. `top` is where it was put.
  const placed = useRef<{ key: string; top: number } | null>(null);
  /** To the newest content: a waiting card's start where the end would cut it, else the end. */
  const toLatest = useCallback((el: HTMLElement) => {
    const card = tallCard(el);
    if (card) {
      el.scrollTop = card.at;
      note(seen, el);
      placed.current = { key: card.key, top: el.scrollTop };
    } else {
      placed.current = null;
      scrollToEnd(seen, el);
    }
    setBehind(false);
  }, []);
  const follow = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const was = placed.current;
    const card = tallCard(el);
    // At the card, or below its start: the reader has not gone up the transcript.
    const on = was !== null && el.scrollTop >= was.top - 1;
    const stay = was !== null && card?.key === was.key && Math.abs(el.scrollTop - was.top) >= 1;
    if (!stay && (on || wasAtEnd(seen, el))) toLatest(el); // a position that cannot move (all content fits) sends no scroll event
    else {
      if (!stay) placed.current = null; // that card has gone while the reader was up the transcript
      setBehind(!card || el.scrollTop < card.at - FOLLOW_LINE);
      note(seen, el);
    }
    measureGate();
  }, [measureGate, toLatest]);
  useLayoutEffect(follow, [snap, follow]);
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
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(follow);
    const sync = () => {
      if (!ro) return;
      ro.disconnect();
      ro.observe(el);
      // The thread (the log's one child) and every block in it.
      for (const c of Array.from(el.children)) { ro.observe(c); for (const b of Array.from(c.children)) ro.observe(b); }
    };
    sync();
    return () => { mo?.disconnect(); ro?.disconnect(); };
  }, [follow]);
  // A scroll event takes the button away once the log is at the end and notes a move; the one move it follows itself is one
  // consistent with a clamp (see clamped), which it takes to the end.
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const card = tallCard(el);
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_LINE || (card && el.scrollTop >= card.at - FOLLOW_LINE)) setBehind(false);
    if (above && (latestSaved()?.getBoundingClientRect().bottom ?? Infinity) > el.getBoundingClientRect().top) setAbove(false);
    // A move of the position is noted with the layout it found; the late event of our own move (position unchanged) is not,
    // and a clamp is followed to the end, not noted as a move away from it.
    if (Math.abs(el.scrollTop - seen.current.top) >= 1) {
      if (clamped(seen, el)) toLatest(el); else note(seen, el);
    }
    // Back at the card's start (the reader's own move, or the frame's Show): it is held there again.
    if (card && Math.abs(el.scrollTop - card.at) < 1) placed.current = { key: card.key, top: el.scrollTop };
    measureGate();
  };
  // Show: the first waiting card comes into view, a tall one from its start, and takes focus, as on arrival. The bar itself decides
  // nothing.
  const showGate = () => {
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>('[data-gate-wrap]');
    if (!el || !card) return;
    bringCard(el, card);
    focusCard(card);
    measureGate();
  };
  const toNewest = () => {
    const el = scroller.current;
    setBehind(false);
    if (el) {
      toLatest(el);
      // The button goes away with this press: keyboard focus moves to the log, at the newest content, not to the page.
      el.focus({ preventScroll: true });
    }
  };
  const needsBar = waiting.length > 0 && (waiting.length > 1 || !firstSeen);
  // Show's card is the newest thing in the log (the one waiting card, drawn last) and Show brings all of it into view.
  const showIsNewest = waiting.length === 1 && snap.gates[snap.gates.length - 1] === waiting[0] && cardFits;
  // The host hands a Stop only while a turn can be stopped: with it the bar is never away, whatever else the snapshot says.
  // The source's own word counts beside the host's press: a Stop pressed in another view of this chat, or one whose answer is late.
  const stopping = (!!stop?.busy && !stop.unknown) || snap.activity?.phase === 'stopping';
  const read = turnPhase(snap, { stopping });
  const phase: TurnPhase = read.k === 'idle' && stop ? { k: 'working' } : read;
  // The working bar, steady: one element per run whose words change in place (steadyPhase.ts). The Needs-you bar takes its place
  // at once: one pinned row speaks at a time.
  const bar = useSteadyPhase<BarPhase>(!needsBar && phase.k !== 'idle' && (phase.k !== 'waiting' || !!stop) ? phase : null, workWord, needsBar);
  const row: RowCtx = { source, onTakeBack, takeBackFiles };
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
  const lastAfter = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = lastAfter.current;
    lastAfter.current = afterKey;
    const el = scroller.current;
    if (!afterKey || afterKey === prev || !el) return;
    const rows = el.querySelectorAll<HTMLElement>('[data-queued]');
    rows[rows.length - 1]?.scrollIntoView?.({ block: 'nearest' });
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_LINE) setBehind(false);
    note(seen, el);
    measureGate();
  }, [afterKey, measureGate]);
  // Nothing shown yet while the source still reads the chat: say so, never the empty (first use) state of a chat with no messages.
  const reading = nothing && snap.facts.state === 'loading';
  const turns = reading || nothing ? [] : turnsOf(drawn.before);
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
  const gateCard = (g: GateEntry) => (
    <SourceGate source={source} g={g} snap={snap} stopping={stopping} canStop={!!stop} typing={typing} armed={armed} onAnswer={unused.answer} />
  );
  return (
    <div className={s.root} data-size={size}>
      {top}
      {above && <TextButton onPress={() => { latestSaved()?.scrollIntoView({ block: 'center' }); setAbove(false); }}>{t('sv.above')}</TextButton>}
      {snap.saved && <Band size="table" tone="neutral" className={s.savedPreview}>{t('sv.saved', { when: formatDateTime(snap.saved.at) })}</Band>}
      {/* The log scrolls at the pane's edge; the thread inside it is the column (capped and centred, as the rows pinned under it). */}
      <div ref={scroller} className={s.column} role="log" tabIndex={-1} aria-label={t('sv.log')} onScroll={onScroll}
        onFocus={e => {
          // Keep the whole keyboard outline inside the log's scroll padding.
          if (e.target !== e.currentTarget && e.target.matches(':focus-visible'))
            e.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }}>
        <div className={s.thread} data-thread="">
        {snap.older?.length ? <details className={s.saved}>
          <summary>{t('sv.older')}</summary>
          {snap.older.map(b => <div className={s.blk} key={b.key}><Block b={b} row={{ source }} ownTime={false} /></div>)}
        </details> : null}
        {snap.gapTop && <p className={s.line}>{t('sv.gap')}</p>}
        {reading ? <div className={s.reading}><p className={s.line}>{t('sv.reading')}</p><Skeleton variant="text" rows={4} /></div> : nothing ? empty : turns.map((turn, n, all) => {
          const first = turn[0] as ConvBlock;
          const recovery = retryPlacement(turn, row);
          const latest = n === all.length - 1 && !drawn.after.length;
          return <section key={first.key} className={s.turn} data-turn data-latest={latest ? '' : undefined} data-arrive={latest ? arriving(first.key) : undefined} data-section={first.k === 'line' && first.heading ? '' : undefined}>
            {/* One flat list of keyed rows, so the row of who answers has a key of its own (below). */}
            {turn.flatMap((b, i) => [
              // Who answers: once per turn, above the Agent's first block (its steps, its reply, an outcome line). Keyed by the
              // message it answers, not by that first block: when the Agent's first block changes (a note, then a step list drawn
              // first), the row stays, and its entrance does not play again.
              b.k !== 'user' && b.k !== 'summary' && b.k !== 'review' && !(b.k === 'line' && (b.heading || b.key.startsWith('ask.visit'))) && (i === 0 || (turn[i - 1] as ConvBlock).k === 'user')
                ? <div key={`author:${i === 0 ? '' : (turn[i - 1] as ConvBlock).key}`} className={s.blk} data-k="author"><Author who="agent" name={agentName(snap.meta)} at={answeredAt(turn)} fallbackTime={b.area === 'recent' && !i ? t('sv.earlier') : undefined} /></div>
                : null,
              overFailure !== null && overFailure === failure && b.key === signInKey ? null : <div key={b.key} className={s.blk} data-k={b.k} data-saved-message={b.key.startsWith('saved-') || undefined} aria-busy={b.k === 'reply' && b.streaming ? true : undefined}><Block b={b} turnMenu={turnMenu} row={row} onReview={onReview} onSwitchModel={onSwitchModel} upgradeHref={upgradeHref} ownTime={b.k === 'reply' && b.at !== answeredAt(turn)} moveRetry={b === recovery?.message} /></div>,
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
          </section>;
        })}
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
        {snap.gates.map((g) => <div key={gateIdOf(g)} className={s.gate} data-gate-key={gateIdOf(g)} {...(g === waiting[0] ? { 'data-gate-wrap': '' } : {})}>{gateCard(g)}</div>)}
        {/* Messages queued while a card waits come after it: the agent reads them once the card is answered. */}
        {!reading && drawn.after.map((b, n) => (
          <section key={b.key} className={s.turn} data-turn data-queued="" {...(n === drawn.after.length - 1 ? { 'data-latest': '', 'data-arrive': arriving(b.key) } : {})}>
            <div className={s.blk} data-k={b.k}><Block b={b} turnMenu={turnMenu} row={{ source, onTakeBack, takeBackFiles }} onReview={onReview} /></div>
          </section>
        ))}
        </div>
      </div>
      {/* One pinned row speaks at a time: the Needs-you bar while it is up (it then carries Stop), else the working bar. Jump to
          newest stands aside for the Needs-you bar only when both lead to the same place: one card waits, it is the last
          one drawn (gates are drawn after every turn) and it fits in the log, so Show brings the newest content into view. */}
      {behind && !(needsBar && showIsNewest) && <JumpToNewest onPress={toNewest} />}
      {needsBar
        ? <NeedsBar gates={waiting} onShow={showGate} end={stop ? <StopButton stop={stop} /> : undefined} />
        : bar.phase && <WorkBar phase={bar.phase} leaving={bar.leaving} stop={stop} {...turnClock(snap.blocks)} mark={snap} />}
    </div>
  );
}
