// Column.tsx: the conversation column: user blocks, step trails, replies, decided lines and
// outcomes, top to bottom. role="log"; only finished replies are announced (a hidden live region), never each
// streamed token. Auto-follow while the person is at the bottom; once they scroll up the view stays put and "New
// activity" offers the way back. It draws no gate card: a decision goes only through the active
// source, whose prerequisites (attachment hold, approver lease) the column does not have; dock sessions are drawn by
// DockSession.
import { RetryDialog } from '@kit/agent/RetryDialog';
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AttachChip, AttachList, Band, Button, CardBody, CardFrame, CardHead, DecidedLine, MessageCopy, Prose, ReasonButton, ReplyBox, ReplyFooter, TextButton, cx, formatNumber, levelRefused, useNow, useStrings } from '@kit';
import { StoredPicture } from '@kit/agent/StepPictures';
import { parseAskMessage } from '@kit/ask';
import { Author, SentText } from '@kit/agent/SentMessage';
import { sentCopy } from '@kit/agent/SentMessage.pure';
import { StepTrail } from '@kit/agent/StepTrail';
import { SummaryNote } from '@kit/agent/SummaryNote';
import { links as aiLinks } from '../pages/ai/links';
import { ToPageButton } from './links';
import { clean } from './code';
import * as C from './conv';
import type { AskEngine, Snapshot } from './engine';
import { failureKey } from './logic';
import { hideSecrets } from './md';
import { PlanRow, waitsForPlan } from './ModelChoice';
import { canCheckRow, canEdit, canResend, canStopTracking, queuedWords, retryFor, retryOutcome, unknownWords, withoutWentAgain } from './rowActions';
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
export function UserBlock({ msg, eng, t, onEdit }: { msg: C.UserMsg; eng: AskEngine; t: T; onEdit?: (uid: string) => void }) {
  const [all, setAll] = useState(false);
  const sent = clean(msg.text, 8000).text;
  const m = parseAskMessage(sent);
  const words = m.title ?? m.text;
  const long = words.split('\n').length > 8 || words.length > 900;
  const names = [
    ...(msg.pics ?? []).map((p, i) => p.name || t('ask.attPicture', { n: i + 1 })),
    ...(msg.imgs ?? []).map((a) => a.name),
    ...(msg.files ?? []).map((f) => f.name),
  ];
  return (
    <div className={s.userWrap} data-copy-host="">
      <Author who="you" at={msg.at} />
      {(sent || names.length > 0) && <div className={s.userRow}>
        <div className={s.user}>
          <SentText text={sent} fold={long && !all} />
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
        <MessageCopy text={sentCopy(sent, names)} at="beside" />
      </div>}
      {long && <TextButton onPress={() => setAll((v) => !v)}>{all ? t('ask.showLess') : t('ask.showAll')}</TextButton>}
      <UserState msg={msg} eng={eng} t={t} onEdit={onEdit} />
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
    case 'sent': return msg.text || msg.pics?.length ? null : <p className={s.userState}>{t('ask.reachedAgent')}</p>;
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
function Failure({ code, retryAt, retry, ended, eng, t, checking }: { code: string; retryAt: string | null; retry: string | null; ended: boolean; eng: AskEngine; t: T; checking?: boolean }) {
  const key = failureKey(code);
  const words = key === 'ask.rateLimited' && retryAt && clock(retryAt) ? t('ask.rateLimitedAt', { time: clock(retryAt) }) : t(key === 'ask.failed' ? 'ask.o.failed' : (key as 'ask.noModel'));
  // `retry` names the failed message (rowActions.retryFor: the newest failed turn, never one Retry cannot help): Retry sends its own text and files, never the composer's.
  const [confirm, setConfirm] = useState<{ uid: string; run: () => Promise<boolean> } | null>(null);
  const onRetry = retry ? () => { void eng.retryMsg(retry, run => setConfirm({ uid: retry, run })); } : null;
  return (
    <Band
      tone="danger"
      size="table"
      actions={<>
        <FailureExtras kind={key} ended={ended} eng={eng} t={t} />
        {/* No plain Retry after a conversation got too long: the same prompt on the same model runs out of room again. */}
        {checking && retry ? <Button variant="secondary" size="sm" isDisabled>{t('ask.retryChecking')}</Button>
          : key === 'ask.rateLimited' && retryAt ? <RetryAt at={retryAt} onRetry={onRetry} t={t} /> : onRetry ? <Button variant="secondary" size="sm" onPress={onRetry}>{t('ask.retry')}</Button> : null}
      </>}
    >
      {words}
      {confirm && confirm.uid === retry && <RetryDialog confirm={confirm.run} close={() => setConfirm(null)} />}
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

/** When the Agent finished its answer in the turn that block `i` belongs to: the time of that turn's last finished reply. */
function answeredAt(bs: readonly C.Block[], i: number): number | undefined {
  let at: number | undefined;
  for (let j = i; j < bs.length && (bs[j] as C.Block).k !== 'user'; j += 1) {
    const b = bs[j] as C.Block;
    if (b.k === 'reply' && b.final && !b.streaming && b.at !== null) at = b.at;
  }
  return at;
}

function BlockView({ b, eng, t, last, live, onEdit, turnMenu, headAt, checking }: { b: C.Block; eng: AskEngine; t: T; last: boolean; live: boolean; onEdit?: (uid: string) => void; turnMenu?: TurnMenu; headAt?: number; checking?: string }): ReactNode {
  switch (b.k) {
    case 'user': return <UserBlock msg={b.msg} eng={eng} t={t} onEdit={onEdit} />;
    case 'trail': return <StepTrail b={trailSteps(b, t)} />;
    case 'reply': {
      const text = shownReply(b.text);
      if (!text) return null;
      return (
        <ReplyBox>
          <Prose text={text} caret={b.streaming && live} unfinished={b.streaming || b.unfinished} marks={!b.streaming} />
          {b.cut && <p className={s.muted}>{t('ask.replyCut')}</p>}
          {b.final && !b.streaming && <ReplyFooter text={text} cost={b.cost} at={b.at !== headAt ? b.at : null} menu={turnMenu && (b as TurnReply).turn !== undefined ? turnMenu({ key: b.key, turn: (b as TurnReply).turn as number }) : undefined} />}
        </ReplyBox>
      );
    }
    case 'notice': return <Band size="table" tone="neutral">{t(b.label)}</Band>;
    case 'decided': return <DecidedLine d={b.d} />;
    case 'outcome':
      if (b.state === 'completed') return null;
      if (b.state === 'failed') return <Failure code={b.code} retryAt={b.retryAt} retry={retryFor(b, last)} checking={!!checking && checking === b.retry} ended eng={eng} t={t} />;
      return <p className={s.outcome}>{t(b.state === 'cancelled' ? 'ask.o.cancelled' : b.unstarted ? 'ask.o.unstarted' : 'ask.o.interrupted')}</p>;
    case 'error': return <Failure code={b.code} retryAt={b.retryAt} retry={null} ended={false} eng={eng} t={t} />;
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
  const bs = withoutWentAgain(C.blocks(snap.conv, now));
  const retry = retryOutcome(bs);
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
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !dom) return;
    if (atBottom.current) el.scrollTop = el.scrollHeight;
    else setBehind(true);
  }, [size, dom]);
  const onScroll = () => {
    const el = scroller.current;
    if (!el || !dom) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom.current) setBehind(false);
  };
  useEffect(onScroll, [size, dom]);
  const toBottom = () => {
    const el = scroller.current;
    if (!el || !dom) return;
    el.scrollTop = el.scrollHeight;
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
          // Who answers and when it was finished: once per turn, above the Agent's first block, as SessionView draws it.
          const head = b.k !== 'user' && b.k !== 'notice' && (i === 0 || bs[i - 1]?.k === 'user' || bs[i - 1]?.k === 'notice');
          const headAt = b.k === 'user' ? undefined : answeredAt(bs, bs.slice(0, i + 1).reduce((at, x, j) => (x.k === 'user' ? j + 1 : at), 0));
          return (
            <Fragment key={b.key}>
              {head && <div className={s.blk} data-k="author" {...(i >= lastTurn ? { 'data-latest': '' } : {})}><Author who="agent" at={headAt} /></div>}
              <div className={cx(s.blk, b.k === 'user' && i > 0 && s.turnGap)} {...(i >= lastTurn ? { 'data-latest': '' } : {})}><BlockView b={b} eng={eng} t={t} last={b === retry} checking={snap.retryChecking} live={snap.status === 'working'} onEdit={onEdit} turnMenu={turnMenu} headAt={headAt} /></div>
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
