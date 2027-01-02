// SessionView.term: one conversation in a terminal: the transcript (your messages, step trails, replies, decided lines,
// notes) and the open gates, read through the same ConversationSource as the web, with the web's rules:
//   - The follow rule: while the reader is at the end the view follows any change at the end (the engine's sticky edge);
//     once they scroll up it never moves under them, and a "New messages below" line offers End to come back. Reaching
//     the end again by scrolling resumes following.
//   - Gate cards decide only when the source is active and can('decide' | 'answer') allows it (GateCard.term adds the
//     terminal safety rules). A waiting gate whose card is not on screen gets the "Waiting for you" line with Show.
// Terminal additions:
//   - Windowed: only the blocks near the viewport are mounted (one screen of overscan above and below); the rest are
//     spacers as tall as the block last measured (or an estimate before it ever drew). The first visible block is the
//     scroll anchor while the reader is up the transcript, so a block above that turns from spacer to text (or is
//     measured anew) never moves what they read. 10 000-line chats stay at a few dozen mounted blocks.
//   - Keys: the transcript is a Tab stop ("Conversation"): ↑ ↓ a line, PgUp PgDn a page, Home End; PgUp / PgDn also work
//     from anywhere a field does not take them (the composer passes them on). End or the line's button jumps to newest.
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import type * as Web from './SessionView';
import type { ConvStop, SessionViewProps, TurnMenu } from './SessionView';
import { Box, Text } from '@term/prim';
import { useInFrontNow, Pressable, Scroll, mergeRefs, useFocusable, useKeys, useSem, focusInk, type Key, type BoxRenderable, type ScrollBoxRenderable } from '@term/kit';
import { Button, LinkButton } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { Link, TextButton } from '../controls/Link';
import { WayButton } from './WayButton';
import { formatDateTime } from '../format';
import { HeldBand } from '../states/HeldBand';
import { Band } from '../states/Band';
import { Skeleton } from '../states/States';
import { useStrings } from '../strings';
import { DecidedLine } from './GateCard';
import { NeedsBar } from './NeedsBar';
import { GateAskedContext, GateBringContext, type GateBring } from './gateBring';
import { estimateRows, windowOf } from './sessionWindow';
import { MessageCopy, Prose, ReplyBox, ReplyFooter } from './Reply';
import { ResultRow } from './ResultRow';
import { Things } from './things/Things';
import { RetryDialog } from './RetryDialog';
import { ReviewStrip } from './ReviewStrip';
import { StepTrail } from './StepTrail';
import { SummaryNote } from './SummaryNote';
import { Author, SentText, useAgentName } from './SentMessage';
import { incoming, sentCopy } from './SentMessage.pure';
import { gateIdOf, isActive, limitKeyOf, signInFailureOf, signInKeyOf, type ConversationSource, type ConvBlock, type SendOutcome, type GateEntry, type RowAction, type StepView } from './source';
import { useKeepChatDrafts } from './gateDraft';
import { useNotUsed } from './notUsed';
import { NotUsedCard } from './NotUsedCard';
import { SourceGate } from './SourceGate';
import { useGateArm } from './useGateArm';
import { turnPhase, type TurnPhase } from './turnPhase';
import { useWhy } from './why';
import { chatEnd, holdsTurn, useEndHeld } from '../endShown';
import approvalStrings from './ApprovalMode.strings.en.json';
import strings from './SessionView.strings.en.json';
import jumpStrings from './JumpToNewest.strings.en.json';
import termStrings from './SessionView.term.strings.en.json';

export type { ConvStop, SessionViewProps, TurnMenu } from './SessionView';

interface RowCtx { source: ConversationSource; onTakeBack?: (text: string) => void; takeBackFiles?: boolean }
const LABEL: Record<RowAction, 'sv.resend' | 'sv.retry' | 'sv.edit' | 'sv.remove' | 'sv.checkAgain'> = { resend: 'sv.resend', retry: 'sv.retry', takeBack: 'sv.edit', editQueued: 'sv.edit', withdraw: 'sv.remove', check: 'sv.checkAgain' };
/** The source method and capability each row action goes through (the web's table): Edit on a queued message asks the agent to
 *  take it back, as Remove does; Check again only reads the row back. */
const METHOD: Record<RowAction, 'resend' | 'retry' | 'takeBack' | 'withdraw' | 'check'> = { resend: 'resend', retry: 'retry', takeBack: 'takeBack', editQueued: 'withdraw', withdraw: 'withdraw', check: 'check' };

function rowActionsOn(b: Extract<ConvBlock, { k: 'user' }>, row: RowCtx): RowAction[] {
  const src = row.source;
  if (incoming(b.sender) || !isActive(src) || !b.req || !b.actions) return [];
  return b.actions.filter((a) => typeof src[METHOD[a]] === 'function'
    && (a !== 'takeBack' || (!!row.onTakeBack && (!!row.takeBackFiles || !b.files?.length)))
    && (a !== 'editQueued' || !!row.onTakeBack));
}

/** The message that the failure with the sign-in part answers: the one right above it, when both are of the same turn. */
function askedOf(blocks: readonly ConvBlock[], signInKey: string | null): Extract<ConvBlock, { k: 'user' }> | null {
  if (signInKey === null) return null;
  const end = blocks.findIndex((b) => b.key === signInKey);
  const b = blocks.slice(0, Math.max(end, 0)).findLast((x) => x.k === 'user');
  return b?.k === 'user' && b.operation && b.operation === blocks[end]!.operation ? b : null;
}

function RowActions({ b, row, on, onSendAgain }: { b: Extract<ConvBlock, { k: 'user' }>; row: RowCtx; on: readonly RowAction[]; /** Given: Retry is called Send again (what stopped the turn is put right), and this hears whether it stands there. */ onSendAgain?: (drawn: boolean) => void }): ReactElement | null {
  const t = useStrings(strings);
  const why = useWhy();
  const sendAgain = !!onSendAgain;
  useLayoutEffect(() => {
    onSendAgain?.(true);
    return () => onSendAgain?.(false);
  }, [onSendAgain]);
  const [full, setFull] = useState(false);
  const [retry, setRetry] = useState<{ source: ConversationSource; key: string; confirm: () => Promise<SendOutcome> } | null>(null);
  const src = row.source;
  if (incoming(b.sender) || !isActive(src) || !b.req) return null;
  const req = b.req;
  const press = (a: RowAction) => {
    if (!src.can(METHOD[a]).ok) return;
    if (a === 'resend') void src.resend?.(req);
    else if (a === 'retry') void src.retry?.(req, confirm => setRetry({ source: src, key: req.key, confirm }));
    else if (a === 'withdraw') void src.withdraw?.(req, 'remove');
    else if (a === 'check') void src.check(req);
    else if (a === 'editQueued') {
      // The text comes back only when the agent answered withdrawn; any other answer is the row's own note.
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
    <Box dir="row" gapX={1} wrap>
      {on.map((a) => <TextButton key={a} isDisabled={!src.can(METHOD[a]).ok || a === 'retry' && b.retryChecking} onPress={() => press(a)}>{t(a === 'retry' && b.retryChecking ? 'sv.retryChecking' : a === 'retry' && sendAgain ? 'sv.resend' : LABEL[a])}</TextButton>)}
      {blocked && !blocked.ok ? <Text colour="muted">{why(blocked)}</Text> : null}
      {full ? <Text colour="warn">{t('sv.editFull')}</Text> : null}
      {confirm && <RetryDialog computer={src.snapshot().meta?.computer} confirm={confirm} close={() => setRetry(null)} />}
    </Box>
  );
}

/** Whether the Agent's author row leads this block: once per turn, above its first block after your message. */
const agentLeads = (blocks: readonly ConvBlock[], i: number): boolean => {
  const b = blocks[i]!, prev = blocks[i - 1];
  return b.k !== 'user' && b.k !== 'summary' && b.k !== 'review' && !(b.k === 'line' && (b.heading || b.key.startsWith('ask.visit'))) &&
    (!prev || prev.k === 'user' || prev.k === 'summary' || prev.operation !== b.operation || prev.k === 'line' && !!prev.heading);
};

/** The steps of the turn whose last block is the reply at `i`. */
const madeBy = (blocks: readonly ConvBlock[], i: number): readonly StepView[] => {
  let from = i;
  while (from > 0 && blocks[from]?.k !== 'user') from -= 1;
  return blocks.slice(from, i).flatMap((x) => (x.k === 'steps' ? x.rows : []));
};

function BlockBody({ b, made, botName, turnMenu, row, retryBelow = false, onReview, onSwitchModel, upgradeHref }: { b: ConvBlock; made?: readonly StepView[] | undefined; botName?: string; turnMenu?: TurnMenu; row: RowCtx; /** This message's Retry stands at the sign-in part. */ retryBelow?: boolean; onReview?: () => void; onSwitchModel?: () => void; upgradeHref?: string }): ReactElement | null {
  const t = useStrings(strings);
  switch (b.k) {
    case 'user': {
      const on = rowActionsOn(b, row).filter((a) => a !== 'retry' || !retryBelow);
      return (
        <Box dir="column" shrink={0}>
          {/* Your message: a rail, who wrote it and when, then its words (an action's request with its context folded). */}
          <Box dir="row" shrink={0}>
            <Box border={['left']} borderColour={incoming(b.sender) ? "muted" : "blueText"} width={1} shrink={0} />
            <Box dir="column" grow={1} shrink={1} padX={1}>
              <Box dir="row" gap={1} shrink={0}>
                <Author who={b.sender ?? "you"} name={botName} at={b.at} fallbackTime={b.area === 'recent' ? t('sv.earlier') : undefined} />
                <MessageCopy text={sentCopy(b.text, b.files?.map((f) => f.name), b.sender)} at="line" />
              </Box>
              {b.text ? <SentText text={b.text} sender={b.sender} /> : null}
              {b.files && b.files.length > 0 ? (
                <Text colour="muted">{t('sv.attSent') + ': ' + b.files.map((f) => (f.kind === 'image' ? '▣ ' : '▤ ') + f.name + (f.meta ? ` (${f.meta})` : '')).join(', ')}</Text>
              ) : null}
            </Box>
          </Box>
          {b.note || on.length > 0 ? (
            <Box dir="row" gap={1} pad={{ left: 2 }} wrap>
              {b.note ? <Text colour={b.note.bad ? 'danger' : 'muted'}>{(b.note.bad ? '✗ ' : '') + b.note.text}</Text> : null}
              {on.length > 0 ? <RowActions b={b} row={row} on={on} /> : null}
            </Box>
          ) : null}
        </Box>
      );
    }
    case 'steps': return <StepTrail b={b} />;
    case 'summary': return <SummaryNote text={b.text} />;
    case 'reply':
      if (!b.text) return null;
      return (
        <ReplyBox>
          {/* An ordinary reply with more explanation keeps its words available under the explanation. */}
          {b.explanation && !b.streaming ? (
            <>
              <Text>{b.explanation.text}</Text>
              {b.explanation.link ? <Box dir="row" shrink={0}><Link href={b.explanation.link.href} variant="inline">{b.explanation.link.label}</Link></Box> : null}
              <Disclosure heading={false} title={t('sv.original')}>
                <Prose text={b.text} marks />
              </Disclosure>
            </>
          ) : <Prose text={b.text} caret={b.streaming} unfinished={b.unfinished} marks />}
          {b.cut ? <Text colour="muted">{b.cut}</Text> : null}
          {b.final && !b.streaming && !b.unfinished ? <ResultRow text={b.text} files={b.files} steps={made} onReview={onReview} /> : null}
          {b.final && !b.streaming && !b.unfinished ? <ReplyFooter text={b.text} cost={b.cost} at={b.at} menu={turnMenu && b.turn !== undefined ? turnMenu({ key: b.key, turn: b.turn, version: row?.source.snapshot().historyVersion, reply: b.text }) : undefined} /> : null}
        </ReplyBox>
      );
    case 'decided': return <DecidedLine d={b.d} />;
    case 'review': return <ReviewStrip b={b} source={row.source} />;
    case 'line': {
      if (b.credit) return <Box dir="column" shrink={0}>
        <Text>{b.text}</Text>
        <Box dir="row" shrink={0}>
          {onSwitchModel
            ? <Button variant="secondary" size="sm" onPress={onSwitchModel}>{t('sv.switchModel')}</Button>
            : <LinkButton variant="secondary" size="sm" href={b.credit.switchHref}>{t('sv.switchModel')}</LinkButton>}
          {'upgradeHref' in b.credit
            ? <LinkButton variant="secondary" size="sm" href={upgradeHref ?? b.credit.upgradeHref}>{t('sv.upgrade')}</LinkButton>
            : <LinkButton variant="secondary" size="sm" href={b.credit.modelsHref}>{t('sv.modelsAndKeys')}</LinkButton>}
        </Box>
      </Box>;
      const line = <Text colour={b.tone === 'bad' ? 'danger' : b.tone === 'muted' ? 'faint' : 'blueText'}>{(b.tone === 'bad' ? '✗ ' : b.tone === 'info' ? 'i ' : '') + b.text}</Text>;
      // A turn whose outcome is not known: Check again reads the chat again (never sends), on an active source that can.
      const src = row.source;
      const held = b.trimHold;
      if (held && src?.stopTrackingTrim && src.refreshHistory) return <HeldBand
        text={b.text} readOnly={false} attempt={held} overlayId="chat-trim-stop"
        onCheck={src.refreshHistory} onDismiss={() => src.stopTrackingTrim?.(held)}
      />;
      const recheck = b.recheck && isActive(src) ? src.recheckOutcome : undefined;
      const go = b.link;
      if (!recheck && !go && b.ways?.length) return (
        <Box dir="column" shrink={0}>
          {line}
          <Box dir="row" gapX={1} wrap shrink={0}>
            {b.ways.map((w) => <WayButton key={w.label} way={w} onSwitchModel={onSwitchModel} />)}
          </Box>
        </Box>
      );
      if (!recheck && !go) return line;
      return (
        // The sentence and its button on one row where they fit, else the button under it.
        <Box dir="row" gapX={2} wrap shrink={0}>
          {line}
          <Box dir="row" shrink={0}>
            {recheck
              ? <Button variant="secondary" size="sm" onPress={recheck}>{t('sv.checkAgain')}</Button>
              : <LinkButton href={go!.href} variant="secondary" size="sm" literal>{go!.label}</LinkButton>}
          </Box>
        </Box>
      );
    }
  }
}

function Block(p: Parameters<typeof BlockBody>[0]) {
  const { b, turnMenu, row } = p;
  if (b.k !== 'line' || b.turn === undefined || !turnMenu) return <BlockBody {...p} />;
  // A failed answer keeps its turn's menu. It has no words of its own to copy; the menu's dialog names it by the failure's sentence.
  const foot = <ReplyFooter text={null} cost={null} at={null} menu={turnMenu({ key: b.key, turn: b.turn, version: row?.source.snapshot().historyVersion, reply: b.text })} />;
  return <Box dir="column" shrink={0}><BlockBody {...p} />{foot}</Box>;
}

// ── The working row ──────────────────────────────────────────────────────────────────────────

const PHASE_WORD = {
  sending: 'sv.work.sending', working: 'sv.work.working', waiting: 'sv.work.waiting', stopping: 'sv.work.stopping', reconnecting: 'sv.work.reconnecting', catching_up: 'sv.work.catchingUp', lost: 'sv.work.lost',
} as const satisfies Record<Exclude<TurnPhase['k'], 'idle'>, keyof typeof strings>;

/** The working row's words: what the turn waits on when that is known (compacting, a step, the reply being written, the model
 *  thinking), else the phase's own line. */
export const workWord: typeof Web.workWord = (phase) => {
  if (phase.k !== 'working') return PHASE_WORD[phase.k];
  if (phase.doing === 'compacting') return 'sv.work.compacting';
  if (phase.on) return 'sv.work.thinking';
  if (phase.step) return 'sv.work.step';
  if (phase.writing) return 'sv.work.writing';
  if (phase.doing === 'thinking') return 'sv.work.thinking';
  return PHASE_WORD.working;
};

/** The host's Stop: held while its press is unresolved. */
function StopButton({ stop }: { stop: ConvStop }): ReactElement {
  const t = useStrings(strings);
  return <Button variant="secondary" size="sm" busy={stop.busy} onPress={stop.onPress} aria-label={t('sv.work.stopName')}>{t('sv.work.stop')}</Button>;
}

/** The working row, pinned under the transcript: what the newest turn is doing, its running step, and the host's Stop when given. */
function WorkRow({ phase, stop, computer }: { phase: Exclude<TurnPhase, { k: 'idle' }>; stop?: ConvStop | null; computer: string | undefined }): ReactElement {
  const ta = useStrings(approvalStrings);
  const t = useStrings(strings);
  const step = phase.k === 'working' ? phase.step : undefined;
  // The host's own words (a workflow by its name) give way to Stop: the step beside them first, then their own end ("…").
  const on = phase.k === 'working' ? phase.on : undefined;
  const words = on ?? t(workWord(phase), { computer: computer?.trim() || ta('computer.this') });
  return (
    <Box dir="row" gap={1} shrink={0} padX={1}>
      <Box shrink={on ? 1 : 0} sem={{ role: 'status', ...(on ? { name: on } : {}) }}><Text colour="blueText" truncate={!!on}>{words}</Text></Box>
      <Box grow={1} shrink={on ? 100 : 1}>{step ? <Text colour="muted" truncate>{step.verb + (step.summary ? ' ' + step.summary : '')}</Text> : phase.k === 'catching_up' ? <Text colour="muted">{t('sv.work.catchingUpWhy')}</Text> : phase.k === 'working' && phase.doing === 'compacting' ? <Text colour="muted">{t('sv.work.compactingWhy')}</Text> : null}</Box>
      {stop ? <Box shrink={0}><StopButton stop={stop} /></Box> : null}
    </Box>
  );
}

// ── Windowing ───────────────────────────────────────────────────────────────────────────────────────────────────

interface View { top: number; h: number; w: number; max: number }

/** The reading column's widest, in cells, by size class (the web caps its column too): long lines past ~100 cells read badly.
 *  Every other size takes the web's 760 px (95 cells): a pane of class s, m or l can be wider than that. Approval cards
 *  keep the same width, centred, as on the web, where they sit in the column. */
const READ_MAX: Partial<Record<SessionViewProps['size'], number>> = { xl: 100, xxl: 110 };
const READ_DEFAULT = 95;

/** Terminal SessionView — render saved history, current work and outstanding decisions. */
export const SessionView: typeof Web.SessionView = ({ source, botName, size, typing = false, empty, top, turnMenu, onTakeBack, takeBackFiles, onReview, stop, onSwitchModel, upgradeHref, limitOffer, signIn }: SessionViewProps) => {
  const t = useStrings(strings);
  const tj = useStrings(jumpStrings);
  const tt = useStrings(termStrings);
  const agentName = useAgentName();
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  const [prefixHeight, setPrefixHeight] = useState(0);
  const waiting = snap.gates.filter((g) => g.decision === null);
  // What the person typed for a question that was already answered: its card stays, with the words, until they close it.
  const unused = useNotUsed(source, snap.blocks);
  useKeepChatDrafts(source, snap);
  const box = useRef<ScrollBoxRenderable | null>(null);
  const [view, setView] = useState<View>({ top: 0, h: 24, w: 80, max: 0 });
  const measured = useRef(new Map<string, { w: number; h: number }>());
  const nodes = useRef(new Map<string, BoxRenderable>());
  const gateNode = useRef<BoxRenderable | null>(null);
  // The approvals area: its own scroll under the transcript, never inside it (below).
  const gateBox = useRef<ScrollBoxRenderable | null>(null);
  const [rootH, setRootH] = useState(24);
  const [gatesH, setGatesH] = useState<number | null>(null);
  const gateNodes = useRef(new Map<string, BoxRenderable>());
  const bring = useContext(GateBringContext);
  // Either Show (Activity's, the waiting bar's) also gives the card the keyboard (GateAskedContext).
  const [shown, setShown] = useState<GateBring>({ id: null, n: 0 });
  const askedFor = (id: string): number => (bring.id === id ? bring.n : 0) + (shown.id === id ? shown.n : 0);
  const [, bump] = useState(0);
  const [behind, setBehind] = useState(false);
  const atEnd = useCallback((): boolean => {
    const b = box.current;
    if (!b || b.isDestroyed) return true;
    const vh = b.viewport.height;
    return b.scrollTop >= b.scrollHeight - vh - 1;
  }, []);
  const read = useCallback(() => {
    const b = box.current;
    if (!b || b.isDestroyed) return;
    const vp = b.viewport;
    const next: View = { top: b.scrollTop, h: vp.height, w: vp.width, max: Math.max(0, b.scrollHeight - vp.height) };
    setView((v) => (v.top === next.top && v.h === next.h && v.w === next.w && v.max === next.max ? v : next));
    if (atEnd()) setBehind(false);
  }, [atEnd]);
  // Scroll and size changes of the transcript (the engine's own events).
  useEffect(() => {
    const b = box.current;
    if (!b) return undefined;
    const { verticalScrollBar: bar, viewport, content } = b;
    bar.on('change', read);
    viewport.on('resize', read);
    content.on('resize', read);
    read();
    return () => { bar.off('change', read); viewport.off('resize', read); content.off('resize', read); };
  }, [read]);
  // A new snapshot: following = the engine's sticky edge does it; up the transcript, new text below lights the line.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const b = box.current;
    if (!b || b.isDestroyed) return;
    if (!atEnd()) setBehind(true);
    b.afterLayout(() => { if (atEnd()) setBehind(false); read(); });
  }, [snap, atEnd, read]);

  const cap = READ_MAX[size] ?? READ_DEFAULT;
  const width = Math.max(10, cap ? Math.min(cap, view.w) : view.w);
  const blocks = unused.blocks;
  const turns = useMemo(() => [blocks], [blocks]);
  const heights = useMemo(() => blocks.map((b, i) => {
    const m = measured.current.get(b.key);
    return m && m.w === width ? m.h : estimateRows(b, width) + (agentLeads(blocks, i) ? 1 : 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-read when a block reports a new size (bump)
  }), [blocks, width, view]);
  const topRow = Math.max(0, view.top - (snap.saved || snap.gapTop ? prefixHeight : 0));
  const { from, to } = windowOf(heights, topRow, Math.max(1, view.h));
  // Keep what the reader reads in place: anchor the first mounted block that is on screen, while they are up the transcript.
  const release = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const b = box.current;
    release.current?.();
    release.current = null;
    if (!b || b.isDestroyed || !behindOrUp(b)) return;
    let y = 0;
    for (let i = 0; i < blocks.length; i++) {
      const h = heights[i]!;
      if (y + h > topRow && i >= from && i <= to) {
        const node = nodes.current.get(blocks[i]!.key);
        if (node && !node.isDestroyed) release.current = b.anchor(node);
        break;
      }
      y += h;
    }
  });
  function behindOrUp(b: ScrollBoxRenderable): boolean {
    const vh = b.viewport.height;
    return b.scrollTop < b.scrollHeight - vh - 1;
  }

  const onBlockSize = useCallback((key: string, w: number, h: number) => {
    const m = measured.current.get(key);
    if (m && m.w === w && m.h === h) return;
    measured.current.set(key, { w, h });
    bump((n) => n + 1);
  }, []);

  // Keys: the transcript's own (when it has the focus); PgUp / PgDn, and End while behind, from anywhere that passes them.
  const scrollKeys = (k: Key, own: boolean): boolean => {
    const b = box.current;
    if (!b || b.isDestroyed) return false;
    const page = Math.max(1, view.h - 2);
    if (k.name === 'pageup') { b.scrollBy(-page); return true; }
    if (k.name === 'pagedown') { b.scrollBy(page); return true; }
    // End from anywhere that passes it (an empty composer does) jumps to the newest while new messages wait below.
    if (!own) { if (k.name === 'end' && behind) { toNewest(); return true; } return false; }
    if (k.name === 'up') { b.scrollBy(-1); return true; }
    if (k.name === 'down') { b.scrollBy(1); return true; }
    if (k.name === 'home') { b.scrollTo(0); return true; }
    if (k.name === 'end') { toNewest(); return true; }
    return false;
  };
  const log = useFocusable({ onKey: (k) => scrollKeys(k, true) });
  // The log's sem carries its focus handle, so the accessible tree marks it focused when Tab reaches it (a sem on the Box
  // alone had no focus: with the log focused, the tree had no focused node at all).
  const logSem = useSem({ name: t('sv.log') }, { role: 'log', focus: log });
  const logRef = useMemo(() => mergeRefs(log.ref, logSem), [log.ref, logSem]);
  useKeys((k) => scrollKeys(k, false));
  const toNewest = () => {
    const b = box.current;
    setBehind(false);
    if (b && !b.isDestroyed) b.scrollTo(Infinity);
  };
  const showGate = () => {
    const b = gateBox.current;
    const g = gateNode.current;
    if (b && g && !g.isDestroyed) b.scrollChildIntoView(g, { align: 'nearest' });
    if (waiting[0]) { const id = gateIdOf(waiting[0]); setShown((v) => ({ id, n: v.n + 1 })); }
  };
  // Activity's Show (through the frame): that gate's card into view.
  useEffect(() => {
    if (bring.n === 0 || !bring.id) return;
    const b = gateBox.current, g = gateNodes.current.get(bring.id);
    if (!b || !g || g.isDestroyed) return;
    b.scrollChildIntoView(g, { align: 'nearest' });
  }, [bring]);
  // Whether the first waiting card is in sight (the Waiting line shows when it is not, or more than one waits): any part of it,
  // two rows high, as one of them is the frame's edge.
  const cardSeen = (() => {
    const b = gateBox.current, g = gateNode.current;
    if (!b || !g || g.isDestroyed || b.isDestroyed) return true;
    const vp = b.viewport;
    return Math.min(g.y + g.height, vp.y + vp.height) - Math.max(g.y, vp.y) >= Math.min(2, g.height);
  })();

  const needsBar = waiting.length > 0 && (waiting.length > 1 || !cardSeen);
  // The host hands a Stop only while a turn can be stopped: with it the row is never away, whatever else the snapshot says.
  // The source's own word counts beside the host's press: a Stop pressed in another view of this chat, or one whose answer is late.
  const stopping = (!!stop?.busy && !stop.unknown) || snap.activity?.phase === 'stopping';
  const phaseRead = turnPhase(snap, { stopping });
  const phase: TurnPhase = phaseRead.k === 'idle' && stop ? { k: 'working' } : phaseRead;
  const nothing = snap.blocks.length === 0 && snap.gates.length === 0;
  const reading = nothing && snap.facts.state === 'loading';
  // As on the web (SessionView.tsx): seen only when the end stands here and no turn runs. What stands behind a layer (the page behind
  // the window at the side as a full screen, that window behind the lock screen) is still drawn, but nobody sees it.
  const inFrontNow = useInFrontNow();
  useEndHeld('bot' in source.ref ? null : chatEnd(source.ref), (turnId) =>
    inFrontNow(box.current) && !nothing && !snap.saved && snap.facts.reach === 'ok' && snap.facts.state !== 'loading' && !snap.blocks.some((b) => b.key === 'reach') && snap.turnId === undefined && waiting.length === 0 && holdsTurn(snap, turnId) && atEnd());
  const row: RowCtx = { source, onTakeBack, takeBackFiles };
  // A request that goes moves the next card to its place, under a click meant for the first.
  const armed = useGateArm([...unused.cards.map((k) => `unused:${k.key}`), ...snap.gates.map(gateIdOf)].join(' '), { arrivals: false });
  const gateCard = (g: GateEntry) => (
    <SourceGate source={source} g={g} snap={snap} stopping={stopping} canStop={!!stop} typing={typing} armed={armed} onAnswer={unused.answer} />
  );

  // The transcript: spacers outside the window (one per run), blocks inside it.
  const items: ReactNode[] = [];
  const limitKey = limitKeyOf(blocks);
  const signInKey = signIn ? signInKeyOf(blocks) : null;
  const asked = askedOf(blocks, signInKey);
  const again = asked && rowActionsOn(asked, row).includes('retry') ? asked : null;
  // Retry leaves the message only while Send again really stands below: the host may still ask for the sign-in that somebody did elsewhere.
  const [againBelow, setAgainBelow] = useState(false);
  const failure = signIn ? signInFailureOf(source.ref, blocks) : null;
  // The failure whose cause the host says is put right (SignInTurn onOver): the host's part stands in its line's place. Never the next
  // failure's line, though it may stand in the same row.
  const [overFailure, setOverFailure] = useState<string | null>(null);
  const onOver = useCallback((over: boolean) => setOverFailure(over ? failure : null), [failure]);
  let gap = 0, gapKey = '';
  const flushGap = () => { if (gap > 0) items.push(<Box key={'gap:' + gapKey} height={gap} shrink={0} />); gap = 0; };
  blocks.forEach((b, i) => {
    if (i < from || i > to) { if (gap === 0) gapKey = b.key; gap += heights[i]!; return; }
    flushGap();
    items.push(
      <Box
        key={b.key}
        dir="column"
        shrink={0}
        pad={{ bottom: 1, top: b.k === 'user' && i > 0 ? 1 : 0 }}
        boxRef={(n: BoxRenderable | null) => { if (n) nodes.current.set(b.key, n); else nodes.current.delete(b.key); }}
        onSize={(w, h) => onBlockSize(b.key, w, h)}
      >
        {agentLeads(blocks, i) ? <Author who="agent" name={agentName(snap.meta)} fallbackTime={b.area === 'recent' && blocks[i - 1]?.operation !== b.operation ? t('sv.earlier') : undefined} /> : null}
        {overFailure !== null && overFailure === failure && b.key === signInKey ? null
          : <Block b={b} made={b.k === 'reply' && b.final ? madeBy(blocks, i) : undefined} botName={botName || snap.meta?.botName} turnMenu={turnMenu} row={row} retryBelow={againBelow && b.key === again?.key} onReview={onReview} onSwitchModel={onSwitchModel} upgradeHref={upgradeHref} />}
        {b.key === limitKey ? limitOffer : null}
        {/* The turn's own message or none: another one above may have been answered long ago. */}
        {signIn && b.k === 'line' && b.key === signInKey ? signIn({
          code: b.end?.code ?? '',
          text: asked?.text ?? '',
          failure: failure ?? '',
          failedAt: b.failedAt,
          again: again ? <RowActions b={again} row={row} on={['retry']} onSendAgain={setAgainBelow} /> : null,
          onOver,
        }) : null}
      </Box>,
    );
  });
  flushGap();

  return (
    <Box dir="column" grow={1} shrink={1} minHeight={3} onSize={(_w: number, h: number) => { setRootH((o) => (o === h ? o : h)); }}>
      {top}
      <Box dir="column" grow={1} shrink={1} boxRef={logRef as never /* contract-any: engine node type */}>
        <Scroll grow={1} shrink={1} stickBottom scrollRef={box} padX={1}>
          {snap.saved || snap.gapTop ? <Box dir="column" shrink={0} onSize={(_w, h) => setPrefixHeight(h)}>
            {snap.saved ? <Band size="table" tone="neutral">{t('sv.saved', { when: formatDateTime(snap.saved.at) })}</Band> : null}
            {snap.gapTop ? <Text colour="faint">{t('sv.gap')}</Text> : null}
          </Box> : null}
          {reading ? <Box dir="column" shrink={0}><Text colour="muted">{t('sv.reading')}</Text><Skeleton variant="text" rows={4} /></Box> : nothing ? empty : (
            <Box dir="column" shrink={0} {...(cap ? { maxWidth: cap, alignSelf: 'center' as const, width: '100%' as const } : {})}><Things turns={turns}>{items}</Things></Box>
          )}
        </Scroll>
      </Box>
      {snap.gates.length + unused.cards.length > 0 ? (
        // Approvals live OUTSIDE the transcript's scroll, pinned between it and the composer: nothing the agent writes can
        // draw here (the transcript clips to its own box), so a card is told apart by where it is, not only by how it looks
        // (a reply may print a look-alike frame; it stays in the transcript, above the area). The area takes what its
        // cards need, at most 60% of the conversation's rows; past that it scrolls on its own, so Allow and Deny are
        // always reachable and the transcript keeps at least its last rows. It follows the focus: a card's control below
        // the area's last row is still a Tab stop, and Tab brings it into view, as the web's page scroll does.
        <Box dir="column" shrink={0} height={Math.max(3, Math.min(gatesH ?? Infinity, Math.floor(rootH * 0.6)))}>
          <Scroll grow={1} shrink={1} scrollRef={gateBox} padX={1} followFocus>
            <Box dir="column" shrink={0} width="100%" maxWidth={cap} alignSelf="center" onSize={(_w: number, h: number) => { setGatesH((o) => (o === h ? o : h)); }}>
              {unused.cards.map((k, ki) => (
                <Box key={`unused:${k.key}`} dir="column" shrink={0} pad={{ bottom: ki < unused.cards.length - 1 || snap.gates.length > 0 ? 1 : 0 }}>
                  <NotUsedCard typed={k.typed} typing={typing} onClose={() => { if (armed()) unused.close(k.key); }} />
                </Box>
              ))}
              {snap.gates.map((g, gi) => (
                <Box key={gateIdOf(g)} dir="column" shrink={0} pad={{ bottom: gi < snap.gates.length - 1 ? 1 : 0 }} boxRef={(n: BoxRenderable | null) => { const id = gateIdOf(g); if (n) gateNodes.current.set(id, n); else gateNodes.current.delete(id); if (g === waiting[0]) gateNode.current = n; }}>
                  <GateAskedContext.Provider value={askedFor(gateIdOf(g))}>{gateCard(g)}</GateAskedContext.Provider>
                </Box>
              ))}
            </Box>
          </Scroll>
        </Box>
      ) : null}
      {needsBar ? (
        // One drawing of the needs row: the kit NeedsBar (its terminal sibling), as the web SessionView draws it.
        <NeedsBar gates={waiting} onShow={showGate} end={stop ? <StopButton stop={stop} /> : undefined} />
      ) : null}
      {/* One pinned row speaks at a time, as on the web: the needs row, which then carries the host's Stop, else the working row. */}
      {!needsBar && phase.k !== 'idle' && (phase.k !== 'waiting' || !!stop) ? <WorkRow phase={phase} stop={stop} computer={snap.meta?.computer} /> : null}
      {behind ? (
        <Box dir="row" gap={1} shrink={0} padX={1}>
          <Pressable onPress={toNewest} sem={{ role: 'button', name: tj('jump.label') }}>
            {({ focused }) => <Text colour="blueText" bold {...focusInk(focused)}>{'↓ ' + tt('newBelow') + ' · ' + tj('jump.label') + ' (End)'}</Text>}
          </Pressable>
        </Box>
      ) : null}
      {log.focused ? <Text colour="faint" truncate>{tt('logKeys')}</Text> : null}
    </Box>
  );
};
