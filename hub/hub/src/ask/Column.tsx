// Column.tsx: the conversation column: user blocks, step trails, replies, decided lines and
// outcomes, top to bottom. role="log"; only finished replies are announced (a hidden live region), never each
// streamed token. Auto-follow while the person is at the bottom; once they scroll up the view stays put and "New
// activity" offers the way back. It draws no gate card: a decision goes only through the active
// source, whose prerequisites (attachment hold, approver lease) the column does not have; dock sessions are drawn by
// DockSession.
import { RetryDialog } from '@kit/agent/RetryDialog';
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AttachChip, AttachList, Band, Button, CardBody, CardFrame, CardHead, DecidedLine, LinkButton, MessageCopy, Prose, ReasonButton, ReplyBox, ReplyFooter, TextButton, chatRows, cx, formatNumber, levelRefused, useNow, useShellData, useStrings } from '@kit';
import { letWordsGo, selectsIn } from '@kit/agent/chatRows';
import { useFootPress } from '@kit/chat/footPress';
import { StoredPicture } from '@kit/agent/StepPictures';
import { Author, SentText } from '@kit/agent/SentMessage';
import { incoming, sentCopy } from '@kit/agent/SentMessage.pure';
import { StepTrail } from '@kit/agent/StepTrail';
import { SummaryNote } from '@kit/agent/SummaryNote';
import { links as aiLinks } from '../pages/ai/links';
import { ToPageButton } from './links';
import { clean } from './code';
import * as C from './conv';
import { displayBlocks, type DisplayBlock } from './display';
import type { AskEngine, Snapshot } from './engine';
import { failureKey } from './logic';
import { hideSecrets } from './md';
import { PlanRow, waitsForPlan } from './ModelChoice';
import { canCheckRow, canEdit, canResend, canStopTracking, queuedWords, retryFor, retryOutcome, unknownWords } from './rowActions';
import { refusalWays, refusalWords } from './refusal';
import { flowLine, runLine, runsElsewhere } from './runLine';
import strings from './strings.en.json';
import s from './Ask.module.css';
import { hostEnv } from '@core';
import { clock, duration, shownReply, trailSteps } from './columnText';

type T = ReturnType<typeof useStrings<typeof strings>>;

// The column's words without its UI (the read source, ask/source.ts, builds the same blocks in the boot chunk): columnText.ts.
export { agentCutCommand, clock, duration, shownReply, toolVerb, trailSteps } from './columnText';

// ---- user message ----
// The same parts as the kit's transcript (kit/agent SentMessage), so the first frame of a conversation reads like the rest:
// who wrote it and when, then the words. A typed message folds when long. A message an Ask the Agent action sent shows its
// one-line request; its instructions and the page's context are one press away under "Context sent", whole and as sent.
// 8000 UTF-16 units hold the agent's 4000 characters.
/** `onEdit`: a Not sent message with files goes back to the composer to be fixed (its text through this). */
export function UserBlock({ msg, sender, eng, t, onEdit }: { sender?: DisplayBlock['sender']; msg: C.UserMsg; eng: AskEngine; t: T; onEdit?: (uid: string) => void }) {
  const [all, setAll] = useState(false);
  const sent = clean(msg.text, 8000).text;
  const words = sentCopy(sent, [], sender);
  const long = words.split('\n').length > 8 || words.length > 900;
  const names = [
    ...(msg.pics ?? []).map((p, i) => p.name || t('ask.attPicture', { n: i + 1 })),
    ...(msg.imgs ?? []).map((a) => a.name),
    ...(msg.files ?? []).map((f) => f.name),
  ];
  return (
    <div className={s.userWrap} data-incoming={incoming(sender) || undefined} data-copy-host="">
      <Author who={sender ?? "you"} />
      {(sent || names.length > 0) && <div className={s.userRow}>
        <div className={s.user}>
          <SentText text={sent} fold={long && !all} sender={sender} />
          {msg.pics?.length || msg.imgs?.length || msg.files?.length ? (
            <AttachList label={t('ask.attSent')} big>
              {msg.pics?.map((p, i) => {
                const name = p.name || t('ask.attPicture', { n: i + 1 });
                return p.id
                  ? <StoredPicture key={`pic${i}`} id={p.id} name={name} />
                  : <AttachChip key={`pic${i}`} kind="image" url={null} name={name} meta={t('ask.attPictureNone')} />;
              })}
              {msg.imgs?.map((a) => (
                <AttachChip key={a.id} kind="image" url={a.url} name={a.name} meta={a.resized ? t('ask.attResizedShort') : undefined} />
              ))}
              {msg.files?.map((f) => (
                <AttachChip key={f.id} kind="text" name={f.name} meta={t('ask.attLines', { count: f.lines, n: formatNumber(f.lines) })} />
              ))}
            </AttachList>
          ) : null}
        </div>
      </div>}
      {long && <TextButton onPress={() => setAll((v) => !v)}>{all ? t('ask.showLess') : t('ask.showAll')}</TextButton>}
      <UserState msg={msg} eng={eng} t={t} onEdit={onEdit} />
      <MessageCopy text={sentCopy(sent, names, sender)} at="under" end={!incoming(sender)} time={msg.at} />
    </div>
  );
}
/** The state line under a message (also the dock's SessionView tail, which draws it for the rows the kit's note cannot act on). */
export function UserState({ msg, eng, t, onEdit }: { msg: C.UserMsg; eng: AskEngine; t: T; onEdit?: (uid: string) => void }) {
  switch (msg.state) {
    case 'sending': return <p className={s.userState}>{t('ask.sending')}</p>;
    case 'queued':
      // Waiting for the agent's next step: read back by its command id, or dismissed (never sent again). Edit and Remove are the kit
      // transcript's (rowActions.ts actionsOf); this line says what taking it back came to.
      // The sentence on its own line, then the actions (a dot only between two), then the note on Stop tracking: run together,
      // a narrow dock wrapped a dot to the start of a line.
      {
        const check = canCheckRow(msg, eng.journaled), stop = canStopTracking(msg, eng.journaled);
        return (
          <p className={s.userState}>
            <span className={s.userLine}>{t(queuedWords(msg, !!eng.getSnapshot().gate))}{msg.reason && msg.reason !== 'ask.withdrawFailed' && <> {t(msg.reason as 'ask.checkFailed')}</>}</span>
            {check && <TextButton onPress={() => eng.check(msg.id)}>{t('ask.checkStatus')}</TextButton>}
            {check && stop && <span aria-hidden="true">·</span>}
            {stop && <><TextButton onPress={() => eng.dismiss(msg.id)}>{t('ask.stopTracking')}</TextButton><span className={s.userLine}>{t('ask.dismissNote')}</span></>}
          </p>
        );
      }
    case 'sent': {
      const away = msg.over === 'away';
      return !away && (msg.text || msg.pics?.length) ? null : <p className={cx(s.userState, away && s.bad)}>{t(away ? 'ask.refused' : msg.over ? 'ask.textNotKept' : 'ask.reachedAgent')}</p>;
    }
    case 'unknown':
      // A reload lost the text. A first message or turn takes the retyped text under its key; a follow-up never
      // does: it is read back by its command id, or, with none, the person dismisses it.
      return (
        <p className={s.userState}>
          <span>{t('ask.mayHave')}</span>
          {msg.reason && <><span aria-hidden="true">·</span><span>{t(msg.reason as 'ask.checkFailed')}</span></>}
          {unknownWords(msg, eng.journaled) && <><span aria-hidden="true">·</span><span>{t(unknownWords(msg, eng.journaled)!)}</span></>}
          {canCheckRow(msg, eng.journaled) && <><span aria-hidden="true">·</span><TextButton onPress={() => eng.check(msg.id)}>{t('ask.checkStatus')}</TextButton></>}
          {canStopTracking(msg, eng.journaled) && <><span aria-hidden="true">·</span><TextButton onPress={() => eng.dismiss(msg.id)}>{t('ask.stopTracking')}</TextButton><span aria-hidden="true">·</span><span>{t('ask.dismissNote')}</span></>}
        </p>
      );
    case 'notSent':
      // The person must sign in first: the sentence, and the sign-in right under it; Send again comes once that is done.
      if (waitsForPlan(msg)) return <PlanRow msg={msg} eng={eng} member={waitsForPlan(msg)!} onEdit={onEdit} />;
      return (
        <p className={cx(s.userState, s.bad)}>
          <span>{t('ask.notSent')}</span>
          {/* A thinking level the model does not have is the whole reason, with the levels it takes. */}
          {(msg.level || (msg.reason && msg.reason !== 'ask.failed')) && <><span aria-hidden="true">·</span><span>{msg.level ? levelRefused(msg.level) : t(msg.reason as 'ask.failed')}</span></>}
          {canResend(msg) && <><span aria-hidden="true">·</span><TextButton onPress={() => eng.resend(msg.id)}>{t('ask.sendAgain')}</TextButton></>}
          {(msg.text ? canEdit(msg) && onEdit : eng.journaled) && <><span aria-hidden="true">·</span><TextButton onPress={() => (msg.text ? onEdit?.(msg.id) : eng.dismiss(msg.id))}>{t(msg.text ? 'ask.attEdit' : 'ask.stopTracking')}</TextButton></>}
        </p>
      );
    case 'refused': return <p className={cx(s.userState, s.bad)}>{t((msg.reason || 'ask.refused') as 'ask.refused')}</p>;
    case 'superseded': return <p className={s.userState}>{t('ask.superseded')}</p>;
    default: return null;
  }
}

// ---- outcomes ----
function RetryAt({ at, onRetry, t }: { at: string; onRetry: (() => void) | null; t: T }) {
  const due = Date.parse(at);
  const now = useNow(Number.isFinite(due) && due > Date.now());
  const left = Number.isFinite(due) ? due - now : 0;
  if (!onRetry) return null;
  return left > 0
    ? <Button variant="secondary" size="sm" isDisabled>{t('ask.retryIn', { time: duration(left) })}</Button>
    : <Button variant="secondary" size="sm" onPress={onRetry}>{t('ask.tryAgain')}</Button>;
}
/** A New conversation button outside the header: like the header's, it waits for a first message still on its way (newWaits)
 *  and says why (the kit's ReasonButton: focusable, never acts, the reason is its description). The two states are different
 *  elements with one action key (data-action-id, as the kit's focus-follow rule): when the one that had the focus is replaced
 *  (focus fell to the page), the new one takes it; a person who had moved on keeps their place. */
export function NewConversation({ eng, size, t }: { eng: AskEngine; size?: 'sm'; t: T }) {
  const waits = eng.newWaits();
  const id = useId();
  const sel = `[data-action-id="${id}"]`;
  // Read while rendering, before a commit that may replace the element: whether this New has the focus now.
  const had = useRef(false);
  had.current = hostEnv().browserPage === true && !!document.activeElement?.matches(sel);
  useLayoutEffect(() => {
    if (!had.current) return;
    const on = document.activeElement;
    if (had.current && (on === null || on === document.body)) document.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  }, [waits, sel]);
  return waits
    ? <ReasonButton reason={t('ask.newWait')} size={size} actionId={id} chipIcon="plus">{t('ask.new')}</ReasonButton>
    : <Button variant="secondary" icon="plus" size={size} data-action-id={id} onPress={() => eng.newConversation()}>{t('ask.new')}</Button>;
}
/** The ways on after a failure no Retry helps: a new conversation when this one ran out of room, the models page when there is no model. */
export function FailureExtras({ kind, ended, eng, t }: { kind: string; ended: boolean; eng: AskEngine; t: T }) {
  return (
    <>
      {kind === 'ask.tooLong' && ended ? <NewConversation eng={eng} size="sm" t={t} /> : null}
      {/* An actions slot takes a Button or LinkButton, never a Link. */}
      {kind === 'ask.noModel' || kind === 'ask.tooLong' ? <ToPageButton page="ai" path={aiLinks.list} label={t('ask.openModels')} /> : null}
    </>
  );
}
/** The ways on after xAI refused the Grok sign-in. */
function RefusalWays({ code }: { code: string }) {
  // Two at most (kit/pickers/grok.ts).
  const [first, second] = refusalWays(code);
  return (
    <>
      {first ? <LinkButton href={first.href} variant="secondary" size="sm" literal>{first.label}</LinkButton> : null}
      {second ? <LinkButton href={second.href} variant="secondary" size="sm" literal>{second.label}</LinkButton> : null}
    </>
  );
}
/** The question before a Retry. The engine keeps the name its computer had when it was made (none, while the list was still
 *  loading), so the name is the list's own, as in the head of the dock. */
export function DockRetry({ eng, confirm, close }: { eng: AskEngine; confirm: () => Promise<boolean>; close: () => void }) {
  const listed = useShellData().computers.find((c) => c.id === eng.slot?.computer);
  return <RetryDialog computer={listed?.name || eng.slot?.name} confirm={confirm} close={close} />;
}
function Failure({ code, retryAt, retry, ended, eng, t, checking }: { code: string; retryAt: string | null; retry: string | null; ended: boolean; eng: AskEngine; t: T; checking?: boolean }) {
  const key = failureKey(code);
  const refused = refusalWords(code);
  const words = refused ? refused : key === 'ask.rateLimited' && retryAt && clock(retryAt) ? t('ask.rateLimitedAt', { time: clock(retryAt) }) : t(key === 'ask.failed' ? 'ask.o.failed' : (key as 'ask.noModel'));
  // `retry` names the failed message (rowActions.retryFor: the newest failed turn, never one Retry cannot help): Retry sends its own text and files, never the composer's.
  const [confirm, setConfirm] = useState<{ uid: string; engine: AskEngine; run: () => Promise<boolean> } | null>(null);
  const onRetry = retry ? () => { void eng.retryMsg(retry, run => setConfirm({ uid: retry, engine: eng, run })); } : null;
  return (
    <Band
      tone="danger"
      size="table"
      actions={<>
        <FailureExtras kind={key} ended={ended} eng={eng} t={t} />
        <RefusalWays code={code} />
        {/* No plain Retry after a conversation got too long: the same prompt on the same model runs out of room again. */}
        {checking && retry ? <Button variant="secondary" size="sm" isDisabled>{t('ask.retryChecking')}</Button>
          : key === 'ask.rateLimited' && retryAt ? <RetryAt at={retryAt} onRetry={onRetry} t={t} /> : onRetry ? <Button variant="secondary" size="sm" onPress={onRetry}>{t('ask.retry')}</Button> : null}
      </>}
    >
      {words}
      {confirm && confirm.engine === eng && confirm.uid === retry && <DockRetry eng={eng} confirm={confirm.run} close={() => setConfirm(null)} />}
    </Band>
  );
}

/** Check again, after a turn whose end could not be read. */
export function CheckAgain({ eng, t }: { eng: AskEngine; t: T }) {
  return <Button variant="secondary" size="sm" onPress={() => eng.checkOutcome()}>{t('ask.checkAgain')}</Button>;
}

/** The reply block with the completed-turn index the conversation's producer will stamp on it (see kit/agent source.ts ConvBlock.turn). */
type TurnReply = Extract<C.Block, { k: 'reply' }> & { turn?: number };
/** The host's menu for one finished reply (the kit's TurnMenu shape). */
type TurnMenu = (t: { key: string; turn: number }) => ReactNode;

/** The turn's menu under a failure line that stands for the whole answer: no Copy, the answer has no words of its own. */
function FailedMenu({ b, turnMenu, children }: { b: DisplayBlock; turnMenu?: TurnMenu; children: ReactNode }): ReactNode {
  return <>{children}{turnMenu && b.turn !== undefined && <ReplyFooter text={null} cost={null} at={null} menu={turnMenu({ key: b.key, turn: b.turn })} />}</>;
}

/** When the Agent finished its answer in the turn that block `i` belongs to: the time of that turn's last finished reply. */
function answeredAt(bs: readonly C.Block[], i: number): number | undefined {
  let at: number | undefined;
  for (let j = i; j < bs.length && (bs[j] as C.Block).k !== 'user'; j += 1) {
    const b = bs[j] as C.Block;
    if (b.k === 'reply' && b.final && !b.streaming && b.at !== null) at = b.at;
  }
  return at;
}

function BlockView({ b, eng, t, last, live, onEdit, turnMenu, checking }: { b: DisplayBlock; eng: AskEngine; t: T; last: boolean; live: boolean; onEdit?: (uid: string) => void; turnMenu?: TurnMenu; checking?: string }): ReactNode {
  switch (b.k) {
    case 'user': return <UserBlock sender={b.sender} msg={b.msg} eng={eng} t={t} onEdit={onEdit} />;
    case 'trail': return <StepTrail b={trailSteps(b, t)} ran={b.total > 0 && b.done && b.ms !== null && Number.isFinite(b.ms) && b.ms >= 1000 ? duration(b.ms) : undefined} />;
    case 'reply': {
      const text = shownReply(b.text);
      if (!text) return null;
      return (
        <ReplyBox>
          <Prose text={text} caret={b.streaming && live} unfinished={b.streaming || b.unfinished} marks={!b.streaming} />
          {b.cut && <p className={s.muted}>{t('ask.replyCut')}</p>}
          {b.final && !b.streaming && <ReplyFooter text={text} cost={b.cost} at={b.at} menu={turnMenu && (b as TurnReply).turn !== undefined ? turnMenu({ key: b.key, turn: (b as TurnReply).turn as number }) : undefined} />}
        </ReplyBox>
      );
    }
    case 'notice': return <Band size="table" tone="neutral">{t(b.label)}</Band>;
    case 'decided': return <DecidedLine d={b.d} />;
    case 'outcome':
      if (b.state === 'completed') return null;
      if (b.state === 'failed') return <FailedMenu b={b} turnMenu={turnMenu}><Failure code={b.code} retryAt={b.retryAt} retry={retryFor(b, last)} checking={!!checking && checking === b.retry} ended eng={eng} t={t} /></FailedMenu>;
      return <FailedMenu b={b} turnMenu={turnMenu}><p className={s.outcome}>{t(b.state === 'cancelled' ? 'ask.o.cancelled' : b.unstarted ? 'ask.o.unstarted' : 'ask.o.interrupted')}</p></FailedMenu>;
    case 'error': return <FailedMenu b={b} turnMenu={turnMenu}><Failure code={b.code} retryAt={b.retryAt} retry={null} ended={false} eng={eng} t={t} /></FailedMenu>;
    case 'unsure':
      return (
        // An outcome that could not be read is pending, never a failure: the warn band, and only the read-back action.
        <Band tone="warn" size="table" actions={<CheckAgain eng={eng} t={t} />}>{t('ask.o.unsure')}</Band>
      );
    case 'stopUnsure': return <Band tone="warn" size="table" actions={<CheckAgain eng={eng} t={t} />}>{t('ask.stopUnsure')}</Band>;
    case 'hooks': return <HooksHeld t={t} />;
    // The agent's summary of the earlier conversation: folded, opened to the summary as a reply is drawn.
    case 'summary': { const text = shownReply(b.text); return text ? <SummaryNote text={text} /> : null; }
    // A workflow's run, or one the agent saved: one quiet line with the way to its page.
    case 'run':
    case 'flow': {
      const { text, link } = b.k === 'run' ? runLine(b.run, eng.realmUsed) : flowLine(b.name, eng.realmUsed);
      const go = link && !runsElsewhere(eng.slot?.computer) ? <ToPageButton page="ai" path={link.href} label={link.label} quiet /> : null;
      if (b.k === 'run' && b.run.state === 'failed') return <Band tone="danger" size="table" live="off" actions={go} /* noDetails: the run's page holds its error */>{text}</Band>;
      return <div className={s.runLine}><p className={s.outcome}>{text}</p>{go}</div>;
    }
  }
}

/** Hooks in the computer's settings hold the agent until someone trusts them. The card only says so, with the way to the
 *  AI settings where they are reviewed (Rules & safety, Hooks; nothing while this load has no AI page): no trust is
 *  sent from here. */
export function HooksHeld({ t }: { t: T }) {
  return (
    <CardFrame label={t('ask.hooksTitle')}>
      <CardHead>{t('ask.hooksTitle')}</CardHead>
      <CardBody>
        <p className={s.hooksText}>{t('ask.hooksBody')}</p>
        <ToPageButton page="ai" path={aiLinks.rules} label={t('ask.openHooks')} />
      </CardBody>
    </CardFrame>
  );
}

export interface ColumnProps {
  eng: AskEngine;
  snap: Snapshot;
  /** Unused: the column draws no gate card. Kept so its callers need no change. */
  typing?: boolean;
  /** Shown when the conversation is empty (first use). */
  empty: ReactNode;
  /** A band at the top of the column (cannot reach, connection lost). */
  top?: ReactNode;
  /** A Not sent message with files goes back to the composer (AskPanel puts its text there). */
  onEdit?: (uid: string) => void;
  /** A menu on each finished reply that carries its turn index (Fork from here): the host owns the items. */
  turnMenu?: TurnMenu;
}

/** Renders the dock transcript and actions for each message. */
export function Column({ eng, snap, empty, top, onEdit, turnMenu }: ColumnProps) {
  const t = useStrings(strings);
  const live = snap.status !== null && snap.status !== 'waiting';
  const now = useNow(live);
  const bs = displayBlocks(C.blocks(snap.conv, now), snap.gates);
  const candidate = retryOutcome(bs);
  const retry = candidate && !bs.some(b => b.k === 'user' && b.msg.id === candidate.retry && incoming(b.sender)) ? candidate : undefined;
  if (snap.conv.memory && !snap.savedCuts) turnMenu = undefined;
  // Where the newest turn starts: its message (the whole log when there is none).
  const lastTurn = bs.reduce((at, b, i) => (b.k === 'user' ? i : at), 0);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [behind, setBehind] = useState(false);
  const size = bs.length + ':' + JSON.stringify(bs[bs.length - 1] ?? null).length;
  // Follow the bottom while the person is there; otherwise offer the way back.
  // Scroll positions are DOM members: a terminal draws the log in its own scroll box, which follows the bottom itself.
  const dom = hostEnv().browserPage === true;
  useLayoutEffect(() => dom ? chatRows(scroller.current) : undefined, [dom]);
  useFootPress(scroller, dom);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !dom) return;
    // The greeting is read from its start; the first message then follows the bottom.
    if (!bs.length) el.scrollTop = 0;
    else if (atBottom.current && !selectsIn(el)) el.scrollTop = el.scrollHeight;
    else if (el.scrollHeight - el.scrollTop - el.clientHeight > 1.5) { atBottom.current = false; setBehind(true); }
  }, [size, dom]);
  // Any move up leaves the bottom, however short; a move down to its last line is back there.
  const topSeen = useRef(0);
  const onScroll = () => {
    const el = scroller.current;
    if (!el || !dom) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight, by = el.scrollTop - topSeen.current;
    topSeen.current = el.scrollTop;
    atBottom.current = !bs.length || left <= 1.5 || (left < 24 && (by > 0.5 || (atBottom.current && by > -0.5)));
    if (atBottom.current) setBehind(false);
  };
  useEffect(onScroll, [size, dom]);
  const toBottom = () => {
    const el = scroller.current;
    if (!el || !dom) return;
    letWordsGo(el);
    el.scrollTop = el.scrollHeight;
    topSeen.current = el.scrollTop;
    atBottom.current = true;
    el.focus({ preventScroll: true });
    setBehind(false);
  };
  // Announcement: a finished reply (polite).
  const lastReply = [...bs].reverse().find((b) => b.k === 'reply' && b.final && !b.streaming) as Extract<C.Block, { k: 'reply' }> | undefined;
  const nothing = !bs.length;
  return (
    <div className={s.columnWrap}>
      {top}
      <div ref={scroller} className={s.column} role="log" tabIndex={-1} aria-label={t('ask.log')} onScroll={onScroll}>
        {snap.conv.gapTop && <p className={s.outcome}>{t('ask.gap')}</p>}
        {/* The newest turn's blocks (from its message on) are marked: its reply keeps its actions in sight (kit
            Conversation.module.css), as SessionView's newest turn. */}
        {nothing ? empty : bs.map((b, i) => {
          // Who answers: once per turn, above the Agent's first block, as SessionView draws it, with the time it was finished.
          const writing = b.k === 'reply' ? b.streaming || b.unfinished || b.underReview : b.k === 'trail' && !b.done;
          const head = b.k !== 'user' && b.k !== 'notice' && (i === 0 || bs[i - 1]?.k === 'user' || bs[i - 1]?.k === 'notice');
          return (
            <Fragment key={b.key}>
              {head && <div className={s.blk} data-k="author" {...(i >= lastTurn ? { 'data-latest': '' } : {})}><Author who="agent" at={answeredAt(bs, i)} /></div>}
              <div data-chat-row="" data-writing={writing ? '' : undefined} className={cx(s.blk, b.k === 'user' && i > 0 && s.turnGap)} {...(i >= lastTurn ? { 'data-latest': '' } : {})}><BlockView b={b} eng={eng} t={t} last={b === retry} checking={snap.retryChecking} live={snap.status === 'working'} onEdit={onEdit} turnMenu={turnMenu} /></div>
            </Fragment>
          );
        })}
        {snap.dormant && <p className={s.outcome}>{t('ask.dormant')}</p>}
      </div>
      {behind && (
        <div className={s.pillWrap}>
          <Button size="sm" variant="secondary" chip={false} icon="arrow-down" onPress={toBottom}>{t('ask.newActivity')}</Button>
        </div>
      )}
      <div className={s.srOnly} aria-live="polite">{lastReply ? clean(hideSecrets(lastReply.text), 300).text : ''}</div>
    </div>
  );
}
