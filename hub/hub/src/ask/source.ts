// source.ts: a pinned Ask engine read as a kit/agent ConversationSource, for the surfaces that draw a
// conversation with SessionView (the AI tab's chat). READ ONLY: the source has no send, stop, decide, answer or
// check, and its facts answer every write `read_only`: sending is activated only through activateSource (ask/active.ts). The
// words are the dock's (Column.tsx), so one step, outcome or note reads the same in the dock and the page; a send or a
// step whose outcome is unknown is never shown as done or failed.
import { agent, CHAT_SESSION_PAGE, computerHandle } from '@core';
import { makeT } from '@kit';
import { deliveries, endedBy, replyBody } from '@kit/agent/messageText';
import { chatTitle } from '@kit/ask';
import { can, gateBlockOf, type CapFacts } from '@kit/agent/capability';
import type { ConversationProvider, ConvListAnswer, ConvListRow } from '@kit/agent/conversations';
import type { ConvActivity, ConvBlock, ConvComputer, ConvMeta, ConvRef, ConvSnapshot, ConversationSource, EditView, FileView, GateEntry, LineWay, PendingRef, RowAction, Watch, WatchRank } from '@kit/agent/source';
// The pure hrefs, not ../pages/files/links: that re-exports Files components that load '@kit' (app/kitGraph.test.ts).
import { chatLink, links as aiLinks, type ChatRef } from '../pages/ai/links';
import { links as billingLinks } from '../pages/billing/links';
import { links as filesLinks } from '../pages/files/hrefs';
import { clean } from './code';
import { clock, shownText, trailSteps } from './columnText';
import * as C from './conv';
import { displayBlocks } from './display';
import { editRows } from './edits';
import { loadPhase } from './loadPhase';
import type { AskEngine, CardView, Snapshot } from './engine';
import { failureKey } from './logic';
import { refusalWays, refusalWords } from './refusal';
import { forgetConversation, openRef, sessionsFor } from './registry';
import { actionsOf, queuedWords, requestOf, retryFor, retryOutcome, retryWaits } from './rowActions';
import { flowLine, runLine, runningWords, runsElsewhere } from './runLine';
import strings from './strings.en.json';
import { savedOf } from './saved';
import { cacheAccount, forgetCached, readCached, removeEarlier } from './transcriptCache';

const t = makeT(strings);
type Key = Parameters<typeof t>[0];

/** What the page knows that the engine does not: where the chat runs, in words, and its title from the chat list. */
export interface Host {
  computer: string;
  realm: string;
  folder?: string;
  title?: string | null;
}

const NOTE: Partial<Record<C.SendState, { key: Key; bad?: true }>> = {
  sending: { key: 'ask.sending' },
  queued: { key: 'ask.queued' },
  unknown: { key: 'ask.mayHave' },
  notSent: { key: 'ask.notSent', bad: true },
  refused: { key: 'ask.refused', bad: true },
  superseded: { key: 'ask.superseded' },
};

function userBlock(key: string, m: C.UserMsg, id?: { req?: PendingRef; actions: readonly RowAction[] }, gate = false): Extract<ConvBlock, { k: 'user' }> {
  const files: FileView[] = [
    ...(m.pics ?? []).map((p, i): FileView => ({ id: `${m.id}:pic${i}`, kind: 'image', name: p.name || t('ask.attPicture', { n: i + 1 }), ...(p.id ? { stored: p.id } : { gone: true as const }) })),
    ...(m.imgs ?? []).map((a): FileView => ({ id: a.id, kind: 'image', name: a.name, ...(a.url ? { url: a.url } : { gone: true as const }), ...(a.resized ? { meta: t('ask.attResizedShort') } : {}) })),
    ...(m.files ?? []).map((f): FileView => ({ id: f.id, kind: 'text', name: f.name, meta: f.from ? t('ask.attLinesFrom', { count: f.lines, n: f.lines, from: f.from }) : t('ask.attLines', { count: f.lines, n: f.lines }) })),
  ];
  // A refused message says why when the engine knows (a strings key), as the dock does.
  // A queued row says what taking it back came to (queuedWords); a message taken back says so, never "Not sent" as a failure.
  // A sent row with no text waits for it ("Reached the agent") while its turn goes on, unless the agent's record shows it was pictures only.
  const n = m.over === 'away' ? NOTE.refused : (m.state === 'refused' || (m.state === 'notSent' && (m.reason === 'ask.questionChanged' || m.reason === 'ask.attImgLater' || m.reason === 'ask.otherChat'))) && m.reason ? { key: m.reason as Key, bad: true as const }
    : m.state === 'queued' ? { key: queuedWords(m, gate) as Key }
      : m.state === 'notSent' && m.reason === 'ask.withdrawn' ? { key: 'ask.withdrawn' as Key }
        // A message no client tagged, right after a requested review sent its findings: it may be those findings.
        : m.state === 'sent' && m.reason === 'ask.maybeReviewFix' ? { key: 'ask.maybeReviewFix' as Key }
          : NOTE[m.state];
  // Any other message that was not sent: "Not sent", and why, as the dock's column says it.
  const why = n === NOTE.notSent && m.reason && m.reason !== 'ask.failed' && m.reason in strings ? ` · ${t(m.reason as Key)}` : '';
  const note = n ? { text: t(n.key) + why,...(n.bad ? { bad: true } : {}) } : m.state === 'sent' && !m.text && !m.pics?.length ? { text: t(m.over ? 'ask.textNotKept' : 'ask.reachedAgent') } : undefined;
  return {
    k: 'user', key, text: clean(m.text, 8000).text, at: m.at, ...(files.length ? { files } : {}), ...(note ? { note } : {}),
    ...(id?.req ? { req: id.req } : {}), ...(id?.actions.length ? { actions: id.actions } : {}), ...(m.state === 'queued' ? { queued: true as const } : {}),
    ...(m.via === 'command' ? { followUp: true as const } : {}), ...(m.state === 'sending' ? { sending: true as const } : {}), ...(m.over === 'away' ? { turnedAway: true as const } : {}),
  };
}

/** `said`: the agent's own words, where they say more than the code (logic.ts ownWords). A sentence that names an address for programs is
 *  left out: the line's buttons are the way a person takes. */
function failureWords(code: string, retryAt: string | null = null, said = ''): string {
  const refused = refusalWords(code);
  if (refused) return refused;
  const own = clean(said, 400).text.split(/(?<=\.)\s+(?=[A-Z])/).filter((x) => !x.includes('/api/')).join(' ').trim();
  if (own) return own;
  const key = failureKey(code);
  // A rate limit names the time the agent said to try again, as the dock's column does.
  if (key === 'ask.rateLimited' && retryAt && clock(retryAt)) return t('ask.rateLimitedAt', { time: clock(retryAt) });
  return t((key === 'ask.failed' ? 'ask.o.failed' : key) as Key);
}

/** Where the next step is taken after a failure no Retry helps. This chat's model cannot be used: its own model switch, and the models
 *  page where a key or a sign-in would help as well. Else (a conversation too long for its model, or a chat with no address) the models
 *  page alone. A refusal by xAI has its own ways. */
function failureLink(code: string, switchHref?: string, on?: LineWay['on']): Pick<Extract<ConvBlock, { k: 'line' }>, 'link' | 'ways'> {
  const ways = refusalWays(code, switchHref, on);
  if (ways.length) return { ways };
  const key = failureKey(code);
  if (key === 'ask.noModel' && switchHref) return { ways: [{ label: t('ask.switchModel'), href: switchHref, model: true },
    ...(code === 'model_unavailable' ? [] : [{ label: t('ask.openModels'), href: aiLinks.list, ...(on ? { on } : {}) }])] };
  return key === 'ask.noModel' || key === 'ask.tooLong' ? { link: { label: t('ask.openModels'), href: aiLinks.list } } : {};
}

/** The failure is the model's limit (a used-up plan or a busy minute): the page may offer another model for the conversation. */
const limitOf = (code: string): { limit?: true } => (failureKey(code) === 'ask.rateLimited' ? { limit: true } : {});

/** The turn failed on the sign-in of the plan it runs on, or the plan is not on, not there or its program too old for this chat (the
 *  codes a Bot's chat asks for a sign-in or an update on, pages/bots/logic.ts claudeFailOf): a page with a chat on such a plan draws
 *  the way on under it. */
const SIGN_IN_CODES: ReadonlySet<string> = new Set(['auth', 'delegated_not_enabled', 'delegated_not_installed', 'delegated_connect_timeout', 'acp_stalled']);
const signInOf = (code: string): { signIn?: true } => (SIGN_IN_CODES.has(code) || agent.claudeTooOld(code) ? { signIn: true } : {});

// An older browser copy holds already projected rows, not a transcript. Its raw text needs the same
// presentation, but it cannot supply request identities or prove an outcome.
function olderBlocks(blocks: readonly ConvBlock[]): ConvBlock[] {
  return blocks.flatMap<ConvBlock>(b => {
    if (b.k === 'user') {
      const parts = deliveries(b.text);
      if (parts.length) return parts.map(({ sender, text, at }, i) => ({
        ...b, sender, text, at: b.at || at, files: i ? undefined : b.files, key: i ? b.key + ':part' + i : b.key,
      }));
    }
    if (b.k === 'reply') {
      const { text, code } = replyBody(b.text);
      if (code) return [...(text ? [{ ...b, text }] : []), diagnosticLine(b.key + ':failure', code, text ? undefined : b.turn)];
    }
    return [b];
  });
}

function diagnosticLine(key: string, code: string, turn?: number): ConvBlock {
  const state = endedBy(code);
  if (state) return { k: 'line', key, tone: 'muted', text: t(state === 'cancelled' ? 'ask.o.cancelled' : 'ask.o.interrupted'), end: { state, code: '' }, ...(turn !== undefined ? { turn } : {}) };
  return { k: 'line', key, tone: 'bad', diagnostic: true, text: failureWords(code), ...limitOf(code), ...failureLink(code), ...(turn !== undefined ? { turn } : {}) };
}

/** The engine's column as kit blocks. */
export function blocksOf(bs: readonly C.Block[], ctx: { createKey?: string; now?: number; gate?: boolean; gates?: readonly CardView[]; switchHref?: string; retryChecking?: string; visitRunning?: boolean; realm?: string; away?: boolean; on?: LineWay['on'] } = {}): ConvBlock[] {
  const out: ConvBlock[] = [];
  // The prompt a failed turn's Retry belongs to: the newest block's failure, as the dock's column judges it (rowActions.ts), unless the
  // failure says to wait (a rate limit).
  let heldTrail: Extract<ConvBlock, { k: 'steps' }> | undefined;
  const last = retryOutcome(bs);
  const retryUid = !ctx.visitRunning && last && last.k === 'outcome' && !retryWaits(last, ctx.now ?? Date.now()) ? retryFor(last, true) : null;
  for (const b of displayBlocks(bs, ctx.gates)) {
    const start = out.length;
    switch (b.k) {
      case 'user': out.push({
        ...userBlock(b.key, b.msg, { ...(b.msg.key ? { req: requestOf(b.msg, ctx) } : {}), actions: actionsOf(b.msg, b.sender ? null : retryUid) }, ctx.gate),
        ...(b.sender ? { sender: b.sender } : {}),
        ...(b.msg.id === ctx.retryChecking ? { retryChecking: true } : {}),
      }); break;
      case 'trail': {
        const trail = trailSteps(b, t);
        if (b.rows.some((row) => row.k === 'step' && row.step.held)) heldTrail = trail;
        out.push(trail);
        break;
      }
      case 'reply': {
        const text = shownText(b);
        if (!text) break;
        // While the turn waits on a decision nothing streams: no caret beside the text.
        out.push({ k: 'reply', key: b.key, text,
          streaming: b.streaming && !ctx.gate, final: b.final, cost: b.cost, at: b.at, ...(b.underReview ? { underReview: true as const } : {}),
          // (still unfinished while an approval waits: the caret goes, the turn has not ended)
          ...(b.unfinished ? { unfinished: true as const } : {}), ...(b.cut ? { cut: t('ask.replyCut') } : {}), ...(b.turn !== undefined ? { turn: b.turn } : {}), ...(b.files ? { files: b.files } : {}) });
        break;
      }
      case 'review': out.push({ k: 'review', key: b.key, review: b.review, ...(b.since !== null ? { since: b.since } : {}), ...(b.lost ? { lost: true as const } : {}) }); break;
      // The agent's summary of the earlier conversation: shown as replies are (secrets hidden), as a note of its own.
      case 'summary': { const text = shownText(b); if (text) out.push({ k: 'summary', key: b.key, text }); break; }
      // The runs page shows the top bar's computer and its address names none: a chat on another computer says the run without a link.
      case 'run': { const { text, link } = runLine(b.run, ctx.realm); out.push({ k: 'line', key: b.key, tone: b.run.state === 'failed' ? 'bad' : 'muted', run: true, text, ...(link && !ctx.away ? { link } : {}) }); break; }
      case 'flow': { const { text, link } = flowLine(b.name, ctx.realm); out.push({ k: 'line', key: b.key, tone: 'muted', text, ...(link && !ctx.away ? { link } : {}) }); break; }
      case 'notice': {
        const visitHelp = b.label === 'ask.visitHelp' || b.label === 'ask.visitOnly';
        if (visitHelp && ctx.visitRunning) break;
        out.push({
          k: 'line', key: b.key, text: t(b.label), tone: 'muted',
          ...(b.label === 'ask.visit' || b.label === 'ask.savedProgress' || b.label === 'ask.savedHistory' ? { heading: true } : {}),
          ...(b.label === 'ask.shorter' || b.label === 'ask.historyChanged' || b.label === 'ask.trimUnknown' ? { recheck: true } : {}),
          ...(b.label === 'ask.retrySuperseded' || b.label === 'ask.retryBusy' || b.label === 'ask.retryUnavailable' ? { retryRefused: true } : {}),
        });
        break;
      }
      case 'decided': out.push({ k: 'decided', key: b.key, d: { kind: b.d.kind, tool: b.d.tool, text: b.d.text, ...(b.d.answer !== undefined ? { answer: b.d.answer } : {}), ...(b.d.typed ? { typed: true as const } : {}), ...(b.d.more ? { more: b.d.more } : {}) } }); break;
      case 'outcome': {
        if (b.state === 'completed') break;
        const end = { state: b.state, code: b.code };
        if (b.state === 'failed') {
          const credit = failureKey(b.code) === 'ask.creditNeeded';
          const hoody = b.creditProvider === 'hoody';
          out.push({ k: 'line', key: b.key, text: credit && !hoody ? t('ask.providerCreditNeeded') : failureWords(b.code, b.retryAt, b.said), tone: credit ? 'info' : 'bad', end, ...(b.turn !== undefined ? { turn: b.turn } : {}), ...limitOf(b.code), ...signInOf(b.code),
            ...(credit ? { credit: { switchHref: ctx.switchHref || aiLinks.list,
              ...(hoody ? { upgradeHref: billingLinks.plans } : { modelsHref: aiLinks.list }) } } : failureLink(b.code, ctx.switchHref, ctx.on)) });
        }
        else out.push({ k: 'line', key: b.key, text: t(b.state === 'cancelled' ? 'ask.o.cancelled' : b.unstarted ? 'ask.o.unstarted' : 'ask.o.interrupted'), tone: 'muted', end, ...(b.turn !== undefined ? { turn: b.turn } : {}) });
        break;
      }
      case 'error': out.push(b.diagnostic ? diagnosticLine(b.key, b.code, b.turn)
        : { k: 'line', key: b.key, text: failureWords(b.code, b.retryAt, b.said), tone: 'bad', ...(b.turn !== undefined ? { turn: b.turn } : {}), ...limitOf(b.code), ...failureLink(b.code, ctx.switchHref, ctx.on) }); break;
      // Not known how the turn ended: the line offers Check again (recheck), which reads the conversation again and sends nothing.
      case 'unsure': out.push({ k: 'line', key: b.key, text: t('ask.o.unsure'), tone: 'info', recheck: true }); break;
      // A Stop whose answer was lost: the same Check again, which reads the turn's receipt (engine checkOutcome). Marked `stop`: the
      // composer then shows no Stop note of its own beside it.
      case 'stopUnsure': out.push({ k: 'line', key: b.key, text: t('ask.stopUnsure'), tone: 'info', recheck: true, stop: true }); break;
      case 'hooks':
        // Fold the saved explanation into the affected steps. A live hold still gets
        // its own notice so the dock can offer the trust card while work is blocked.
        if (heldTrail && b.key.startsWith('saved-')) {
          heldTrail.rows = [...heldTrail.rows, {
            kind: 'note', id: b.key, state: 'ok', verb: t('ask.hooksTitle'), summary: t('ask.hooksBody'),
          }];
        } else {
          // The whole chat has no card (the dock draws one in place of this line), so the line carries the way there itself.
          out.push({ k: 'line', key: b.key, text: t('ask.hooksBody'), tone: 'info', link: { label: t('ask.openHooks'), href: aiLinks.rules } });
        }
        heldTrail = undefined;
        break;
    }
    if (b.area) for (let i = start; i < out.length; i++) {
      out[i]!.area = b.area;
      out[i]!.operation = b.operation;
    }
  }
  return out;
}

/** What the helper that call `id` started was asked to do, as its step says it: the agent's own id of a helper means nothing to a person. */
function helperNameOf(conv: C.Conv | undefined, id: string | undefined): { helperName?: string } {
  if (!conv || !id) return {};
  // The turns this page watched, then the saved history (closed turns, and progress not closed yet).
  const saved = conv.saved;
  const steps = [
    ...conv.turns.flatMap((t) => t.s.steps),
    ...(saved ? [...saved.turns.flatMap((t) => t.s.steps), ...saved.progress.flatMap((b) => (b.k === 'trail' ? b.rows.flatMap((r) => (r.k === 'step' ? [r.step] : [])) : []))] : []),
  ];
  const step = steps.find((x) => x.id === id && x.summary.trim());
  return step ? { helperName: step.summary } : {};
}

/** Each card names the gate it was drawn for (a decision never goes to a gate that replaced it). */
export function gatesOf(cards: readonly CardView[], conv?: C.Conv): GateEntry[] {
  return cards.map((c) => ({ key: c.key, ...(c.declineRefused ? { declineRefused: c.declineRefused } : {}), ...(c.answerRefused !== undefined ? { answerRefused: c.answerRefused } : {}), ref: { id: c.gate.id, generation: c.gate.generation }, gate: c.gate, helper: c.helper, ...helperNameOf(conv, c.helperCall), addressing: c.addressing, held: c.held, decision: c.decision }));
}

/** The agent answers, but not for this conversation (Band `chat`): what is said is said of the chat. */
const chatOnly = (s: Snapshot): boolean => s.band?.k === 'unreachable' && s.band.chat === true;

/** Whether the conversation can be read now. The engine says it can't in two ways: a blocked or ended phase, or a band
 *  over a ready (or still checking) column: stopped, starting, being set up, cannot reach, connection lost. */
export function reachOf(s: Snapshot): CapFacts['reach'] {
  if (s.phase === 'ended') return 'unreachable';
  if (s.phase === 'blocked') {
    const k = s.blocked?.key;
    return k === 'ask.accessRefused' || k === 'ask.otherAccount' ? 'forbidden' : k === 'ask.gone' || k === 'ask.goneOrUnreachable' ? 'missing' : 'unreachable';
  }
  if (chatOnly(s)) return 'missing';
  if (s.band && s.band.k !== 'busy') return 'unreachable';
  // The engine's own connection state (band null): a stream lost mid-turn.
  return s.status === 'lost' ? 'unreachable' : 'ok';
}


const BAND: Record<Exclude<NonNullable<Snapshot['band']>, null>['k'], { key: Key; tone: 'muted' | 'bad' | 'info' }> = {
  stopped: { key: 'ask.stopped', tone: 'muted' },
  starting: { key: 'ask.starting', tone: 'muted' },
  provisioning: { key: 'ask.provisioning', tone: 'muted' },
  unreachable: { key: 'ask.unreachable', tone: 'bad' },
  lost: { key: 'ask.lost', tone: 'info' },
  busy: { key: 'ask.busy', tone: 'info' },
};
/** The engine's own reason, in the dock's words, as the first line of the transcript (the dock draws it as its band or
 *  blocked state). A blocked key the dock has no words for reads as "can't reach". None for an ended engine: its holder
 *  opens again under the new context. */
/** The one rule for the "Reconnecting…" line: only after a stream that was open broke (Snapshot.streamBroke).
 *  Any other catch-up (a first read finding a running turn, a dock reopened, the watch raised again) shows the normal
 *  loading state: the status stays `reconnecting`, so the chat is still loading and unsure (factsOf, metaStatus). */
export function showsReconnecting(s: Snapshot): boolean {
  return s.status === 'reconnecting' && s.streamBroke !== false;
}

/** The engine's word on the computer when it cannot serve the chat (kit ConvComputer), from its band or its blocked state: the
 *  same facts reachLine words, as data, so a host can draw its own recovery without reading the line's text. A stream lost
 *  mid-turn is the chat's (status `lost`), never the computer's. */
export function computerOf(s: Snapshot): { computer?: ConvComputer } {
  if (s.phase === 'ended') return {};
  if (s.phase === 'blocked') return s.blocked?.key === 'ask.computerFailed' ? { computer: { k: 'failed' } } : {};
  const k = s.band?.k;
  if (s.band?.k === 'stopped' && s.band.expired) return { computer: { k: 'stopped', expired: true } };
  if (k === 'stopped') return { computer: { k, ...(s.starting ? { starting: true as const } : s.band?.k === 'stopped' && s.band.refused ? { refused: true as const } : {}) } };
  return k === 'starting' || k === 'provisioning' || k === 'unreachable' ? { computer: { k, ...(chatOnly(s) ? { chat: true as const } : {}) } } : {};
}

/** Explain why the selected computer cannot answer. */
export function reachLine(s: Snapshot, computer: string): ConvBlock | null {
  if (s.phase === 'blocked' && s.blocked) {
    const key = (s.blocked.key in strings ? s.blocked.key : 'ask.unreachable') as Key;
    return { k: 'line', key: 'reach', text: t(key, { computer }), tone: s.blocked.tone === 'muted' ? 'muted' : 'bad' };
  }
  if (s.phase === 'ended') return null;
  if (!s.band) {
    if (s.status === 'lost') return { k: 'line', key: 'reach', text: t('ask.lost'), tone: 'info' };
    if (showsReconnecting(s)) return { k: 'line', key: 'reach', text: t('ask.status.reconnecting'), tone: 'info' };
    return null;
  }
  const b = BAND[s.band.k];
  const key = chatOnly(s) ? 'ask.goneOrUnreachable' : s.band.k === 'stopped' && s.band.expired ? 'ask.expired' :s.band.k === 'busy' && s.band.waits ? 'ask.busyWaits' : b.key;
  return { k: 'line', key: 'reach', text: t(key, { computer }), tone: b.tone };
}

/** The capability facts of a READ source: nothing was activated, so every write is `read_only`. A conversation that
 *  can't be read is never idle or running: its state is loading until a read says otherwise. */
/** The rows Check status can read: an unknown row, and a queued one whose take-back has an unknown outcome (rowActions `check`). */
export function checkableRows(users: Readonly<Record<string, C.UserMsg>>): number {
  return Object.values(users).filter((u) => u.state === 'unknown' || (u.state === 'queued' && u.wd === 'unknown')).length;
}

/** Collect the engine facts that determine available conversation actions. */
export function factsOf(s: Snapshot): CapFacts {
  const lead = s.gates.find((c) => !c.helper) ?? s.gates[0];
  const reach = reachOf(s);
  // Reconnecting: the turn's state is not known until the stream answers again.
  const unsure = reach !== 'ok' || s.status === 'reconnecting';
  return {
    mode: 'read',
    backend: 'native',
    reach,
    state: s.phase === 'checking' || unsure ? 'loading' : s.status !== null ? 'running' : 'idle',
    daemonPaused: false,
    approval: 'unknown',
    firstTurnStarted: !!s.conv.saved?.body.messages.length || s.conv.turns.length > 0,
    turn: !unsure && s.status !== null,
    gate: lead ? lead.gate.kind : 'none',
    ...(s.skipQuestion ? { skipQuestion: s.skipQuestion } : {}),
    ...(lead?.helper ? { helperOnly: true as const } : {}),
    gateBlocked: lead ? gateBlockOf(lead) : false,
    decisionPending: s.decision.pending || s.decision.unknown,
    queued: false,
    children: false,
    shells: false,
    // Only what Check status can read: an unknown row. A row still sending is refused by Check (`still_sending`), so counting it
    // would make can('check') promise what the source then refuses.
    unsettledSends: checkableRows(s.conv.users),
    // The finished turns the conversation shows: a fork needs one (capability.ts `fork`).
    canTrimSaved: !s.conv.memory || s.phase === 'ready' && !s.dormant && !unsure && !lead && (s.savedCuts ?? 0) > 1,
    completedTurns: s.conv.memory ? s.savedCuts ?? 0 : s.conv.turns.filter((x) => !C.running(x) && x.s.terminal?.state === 'completed').length,
    // Asleep on the computer (GET /state live:false): a message wakes it; the live-only changes are refused until then (capability.ts).
    asleep: s.dormant,
    // Auto-approve as the stream says it (a yolo_mode frame from any client): the page reads the approvals again when it moves.
    // A snapshot without the switch (a partial one) says nothing about it.
    auto: s.auto?.on ?? null,
    prereq: { journal: false, recovery: false, attachment: false, approver: 'missing' },
  };
}

/** The header's status: a gate waiting for the person is "needs you"; one whose decision is on its way is not. A
 *  conversation that can't be read says so ("Can't reach"); an ended engine is loading (its holder opens again). */
export function metaStatus(s: Snapshot): ConvMeta['status'] {
  if (s.phase === 'checking' && !s.band) return 'loading';
  if (s.phase === 'ended') return 'loading';
  if (reachOf(s) !== 'ok') return 'unreachable';
  if (s.status === 'reconnecting') return 'loading';
  if (s.gates.some((c) => c.decision === null)) return 'needs';
  return s.status !== null ? 'running' : 'idle';
}

function firstText(c: C.Conv): string | null {
  const saved = c.saved?.closed.find(b => b.k === 'user');
  const first = saved?.msg ?? Object.values(c.users).sort((a, b) => a.at - b.at)[0];
  return first?.text ? C.titleOf(first.text) : null;
}

/** The running turn's agent id (absent while nothing runs or the agent has not named it yet). */
function runningTurnOf(c: C.Conv): { turnId?: string } {
  const t = C.current(c);
  return t && C.running(t) && t.s.turnId ? { turnId: t.s.turnId } : {};
}

/** The newest named turn the conversation shows ended. */
function endedTurnOf(c: C.Conv): { endedTurnId?: string } {
  for (let i = c.turns.length - 1; i >= 0; i--) {
    const t = c.turns[i]!;
    if (t.s.terminal && t.s.turnId) return { endedTurnId: t.s.turnId };
  }
  return {};
}

/** The newest turn of the saved record the conversation shows, where the agent named it. */
function savedTurnOf(c: C.Conv): { savedTurnId?: string } {
  const id = c.saved?.ids?.at(-1);
  return id ? { savedTurnId: id } : {};
}

/** The agent's last state read (since this engine opened) names the turn shown running, or none while none runs. */
function turnConfirmed(s: Snapshot): boolean {
  return s.stateTurn !== undefined && (runningTurnOf(s.conv).turnId ?? null) === s.stateTurn;
}

/** A file as an absolute path, or null: a relative path is joined to the chat's folder when that one is absolute. */
function wholePath(path: string, folder: string | undefined): string | null {
  return path.startsWith('/') ? path : folder && folder.startsWith('/') ? `${folder.replace(/\/+$/, '')}/${path}` : null;
}

/** The chat's edits for Details, memory only: built from the engine's state on every snapshot, never stored. `handle`: the
 *  chat's computer, for Open in Files (a call that named another computer gets none). */
function editsOf(s: Snapshot, host: Host, handle: string | undefined): { edits: EditView[]; editsMore?: number } {
  const { rows, more } = editRows([...(s.conv.saved?.turns ?? []), ...s.conv.turns].map((x) => x.s));
  const edits = rows.map((e): EditView => {
    const file = handle && !e.computer ? wholePath(e.path, host.folder) : null;
    return {
      id: e.key, path: e.path, verb: e.verb,
      ...(e.verb === 'edited' && e.old !== undefined && e.new !== undefined ? { diff: { old: e.old, new: e.new, ...(e.all ? { all: true } : {}) } } : {}),
      ...(e.cut ? { cut: true } : {}),
      ...(e.unsure ? { unsure: true } : {}),
      ...(e.computer ? { computer: e.computer } : {}),
      // Files shows the file itself; one that is gone, the folder it was in.
      ...(file ? { open: e.verb === 'deleted' ? filesLinks.at(handle as string, file.slice(0, file.lastIndexOf('/')) || '/') : filesLinks.file(handle as string, file) } : {}),
    };
  });
  return { edits, ...(more > 0 ? { editsMore: more } : {}) };
}

/** The engine's word on what the chat waits for (loadPhase), when the facts cannot say it: a message on its way, catching up, a
 *  connection being opened again or lost, a Stop on its way. Working, waiting on a card and idle the kit reads from the facts. */
export function activityOf(s: Snapshot): { activity?: ConvActivity } {
  const p = loadPhase(s);
  return p === 'sending' || p === 'catching_up' || p === 'reconnecting' || p === 'lost' || p === 'stopping' ? { activity: { phase: p } } : {};
}

/** What a running turn is at, as the kit's working row reads it: the agent compacting the conversation, a workflow that runs in the
 *  turn (named: the row says it for the whole run), else the model (said when no step runs and no reply streams). Only while the engine
 *  says the turn is working; every other phase has its own words. */
export function workOf(s: Snapshot): { work?: 'compacting' | 'thinking'; workOn?: string } {
  if (loadPhase(s) !== 'working') return {};
  const now = C.current(s.conv)?.s;
  if (now?.compacting) return { work: 'compacting' };
  const on = runningWords(now?.runs.at(-1)?.run);
  return { work: 'thinking', ...(on ? { workOn: on } : {}) };
}

/** When a turn ended (epoch ms), {} where the agent did not say. The computer's clock may not be this browser's: a turn that began on this
 *  page ended as long after its start here as the computer says it ran. Only for another one the computer's own time stands. */
function failedAtOf(t: C.TurnBlock | undefined): { failedAt?: number } {
  const end = t?.s.terminal;
  if (!t || end?.endedAt === undefined) return {};
  return { failedAt: t.startedAt && !t.recovered && end.ran !== undefined ? t.startedAt + end.ran : end.endedAt };
}

/** Project a single engine snapshot into the conversation view. */
export function convSnapshot(s: Snapshot, host: Host, now: number, at?: string | ChatRef, away = false, on?: LineWay['on']): ConvSnapshot {
  const handle = typeof at === 'string' ? at : at?.computer;
  const switchHref = at && typeof at !== 'string' ? chatLink(at, 'model') : undefined;
  const blocks = blocksOf(C.blocks(s.conv, now), { createKey: s.createKey, now, gate: !!s.gate, gates: s.gates, switchHref, away, ...(on ? { on } : {}), ...(at && typeof at !== 'string' ? { realm: at.realm } : {}),
    retryChecking: s.retryChecking, visitRunning: s.status !== null || s.gates.length > 0 });
  for (const b of blocks) if (b.k === 'line' && b.signIn && b.operation) Object.assign(b, failedAtOf(s.conv.turns.find((x) => x.s.turnId === b.operation)));
  if (s.conv.memory && !s.savedCuts) for (const block of blocks) if (block.k === 'reply' || block.k === 'line') delete block.turn;
  const trim = blocks.find(b => b.key === 'ask.trimUnknown');
  if (trim) trim.trimHold = s.conv.trimUnknown;
  const why = reachLine(s, host.computer);
  if (why) blocks.unshift(why);
  // A review a person asked for is the session's, never a turn's: it stands after the conversation.
  const rq = s.requestedReview;
  if (rq) blocks.push({ k: 'review', key: 'rq:' + rq.review.turnId, review: rq.review, ...(rq.since !== null ? { since: rq.since } : {}), ...(rq.stop ? { stop: rq.stop } : {}), ...(rq.lost ? { lost: true as const } : {}) });
  if (s.dormant) blocks.push({ k: 'line', key: 'dormant', text: t('ask.dormant'), tone: 'muted' });
  // A decision refused because the chat is marked bound elsewhere: one line says why the card stays (never "not kept").
  if (s.decision.elsewhere) blocks.push({ k: 'line', key: 'elsewhere', text: t('ask.chatElsewhere'), tone: 'info' });
  // An answer whose record could not be stored was not sent and the card stays: said, or the press looks as if it did nothing.
  else if (s.decision.notKept && s.gates.some((c) => c.decision === null)) blocks.push({ k: 'line', key: 'notKept', text: t('ask.notRemembered'), tone: 'bad' });
  return {
    facts: factsOf(s),
    ...activityOf(s),
    ...workOf(s),
    title: chatTitle(host.title, null) || firstText(s.conv),
    blocks,
    gates: gatesOf(s.gates, s.conv),
    ...(s.conv.saved ? { historyVersion: s.conv.saved.version } : {}),
    ...(s.reviewsRev ? { reviewsRev: s.reviewsRev } : {}),
    ...(s.conv.gapTop ? { gapTop: true } : {}),
    ...runningTurnOf(s.conv),
    ...(turnConfirmed(s) ? { turnConfirmed: true as const } : {}),
    ...endedTurnOf(s.conv),
    ...savedTurnOf(s.conv),
    meta: { computer: host.computer, realm: host.realm, ...(host.folder ? { folder: host.folder } : {}), status: metaStatus(s) },
    ...computerOf(s),
    ...editsOf(s, host, handle),
    usage: s.usage ?? C.usageTurns(s.conv),
    usageRev: C.usageRev(s.conv),
  };
}

/** A read source on a pinned engine. `refresh()`: the host's words changed. `release()`: lets the engine go, once. */
export interface EngineSource extends ConversationSource {
  refresh(): void;
  release(): void;
}

/** Follow an engine handle across swaps and release it when the consumer closes. */
export function engineSource(handle: { current(): AskEngine; release(): void; again?(): void; copied?(): void; onSwap?(fn: () => void): () => void; watch?(level: Watch, rank?: WatchRank): void }, ref: ConvRef, host: () => Host): EngineSource {
  const subs = new Set<() => void>();
  let cache: { eng: AskEngine; snap: Snapshot; host: Host; away: boolean; view: ConvSnapshot } | null = null;
  let stale = false;
  let released = false;
  let saved: { blocks: ConvBlock[]; at: number } | null = null;
  let older: ConvBlock[] = [];
  let answered = false;
  let standsIn = false;
  const snapshot = (): ConvSnapshot => {
    const eng = handle.current();
    const s = eng.getSnapshot();
    const away = runsElsewhere(eng.slot?.computer);
    if (cache && !stale && cache.eng === eng && cache.snap === s && cache.away === away) return cache.view;
    const h = host();
    let view = convSnapshot(s, h, Date.now(), { ...ref, id: eng.slot.computer }, away, { id: eng.slot.computer, project_id: eng.slot.project, ...(eng.slot.server ? { server_name: eng.slot.server } : {}) });
    // A reachability failure is not an answer. A fresh empty record is. What is said on this visit is one too, unless the copy stands in.
    if (s.conv.observed || s.conv.saved || s.conv.rewritePending || s.phase === 'ended' ||
        (!s.conv.memory && s.phase === 'ready') || (!standsIn && (s.conv.turns.length || s.conv.loose.length || s.gates.length))) {
      answered = true;
      saved = null;
    }
    const lines = view.blocks.filter(b => b.key === 'reach' || b.key === 'dormant');
    if (saved && !answered && (standsIn || lines.length === view.blocks.length)) {
      // The session itself answered (its /state) and only its saved history did not: the copy stands in for the history until that is
      // read, above what is said meanwhile, and the chat goes on.
      if (view.facts.reach === 'ok' && s.stateTurn !== undefined) standsIn = true;
      view = { ...view, blocks: [...lines, ...saved.blocks, ...view.blocks.filter(b => !lines.includes(b))], saved: { at: saved.at },
        facts: standsIn ? view.facts : { ...view.facts, state: 'loading', completedTurns: 0 } };
    }
    if (older.length && s.phase !== 'ended') view = { ...view, older };
    cache = { eng, snap: s, host: h, away, view };
    stale = false;
    return cache.view;
  };
  const notify = () => { for (const f of [...subs]) f(); };
  void readCached(ref).then((c) => {
    if (!c || released) return;
    older = olderBlocks(c.legacy ?? (c.transcript ? [] : c.blocks));
    if (!answered) {
      if (c.transcript) {
        const record = savedOf(c.transcript, c.at);
        const blocks = blocksOf(C.blocks({ ...C.emptyConv(ref.sid), saved: record }, c.at), { realm: ref.realm, away: runsElsewhere(handle.current().slot?.computer) });
        for (const b of blocks) if (b.k === 'reply' || b.k === 'line') delete b.turn;
        saved = { blocks, at: c.at };
        if (c.transcript.messages.length) handle.copied?.();
      }
    }
    stale = true;
    notify();
  });
  return {
    kind: 'session',
    ref,
    stopTrackingTrim: attempt => { if (!released) handle.current().stopTrackingTrim(attempt); },
    refreshHistory: () => { if (!released) handle.current().checkOutcome(); },
    again: () => { if (!released) handle.again?.(); },
    validateTrim: (turn, version) => released ? Promise.resolve(false) : handle.current().validateTrim(turn, version),
    async removeEarlier() {
      if (released || !older.length || !await removeEarlier(ref)) return false;
      older = [];
      stale = true;
      notify();
      return true;
    },
    snapshot,
    subscribe(fn) {
      subs.add(fn);
      let off = handle.current().subscribe(fn);
      // The conversation passes from the dock's engine to its pinned one (registry openRef): the watch follows it.
      const offSwap = handle.onSwap?.(() => { off(); off = handle.current().subscribe(fn); fn(); });
      return () => { subs.delete(fn); off(); offSwap?.(); };
    },
    // This holder's level, aggregated per engine by the registry (openRef's RefHandle.watch): stream > state > off.
    watch(w, rank) { if (!released) handle.watch?.(w, rank); },
    can: (a) => can(a, snapshot().facts),
    refresh() { stale = true; notify(); },
    release() { if (released) return; released = true; handle.release(); },
  };
}

/** A chat list's answer (GET /sessions) as rows of `computer` in `realm`, newest first (an unknown time last); a title is the
 *  chat's by the one rule (kit chatTitle), as the AI tab's list and Recent title it. An answer that is not a list is a failed read,
 *  never "no chats". */
export function listRows(b: unknown, computer: string, realm: string): ConvListRow[] {
  const items = b !== null && typeof b === 'object' && Array.isArray((b as { items?: unknown }).items) ? (b as { items: unknown[] }).items : null;
  if (!items) throw new Error('not a chat list');
  const rows: ConvListRow[] = [];
  for (const x of items) {
    if (x === null || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id) continue;
    const first = typeof r.first_message === 'string' ? r.first_message : '';
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    const last = typeof r.last_request_at === 'string' ? Date.parse(r.last_request_at) : NaN;
    rows.push({ ref: { computer, realm, sid: r.id }, title: chatTitle(name, first) || null, at: Number.isFinite(last) ? last : null });
  }
  return rows.sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity));
}

/** The most pages one part of a chat list reads (CHAT_SESSION_PAGE each); the Board's Picker reads the next part on "More chats". */
export const LIST_PAGES = 20;
/** The pages of a chat list from `first`, up to LIST_PAGES of them: a page shorter than CHAT_SESSION_PAGE, or the answer's
 *  `meta.total` reached, is the last, and the answer is the whole list from there (an array). Stopped at LIST_PAGES with more
 *  to read, it is a part: its rows and `more`, which reads the next LIST_PAGES pages. A chat that a later page repeats (it
 *  became active during the walk and moved) is listed once within a part (the list hook drops it across parts). Any page
 *  that fails or is not a list fails that read (a list cut short is never shown as all the chats). */
export async function walkSessions(read: (page: number) => Promise<unknown>, computer: string, realm: string, first = 1): Promise<ConvListAnswer> {
  const seen = new Map<string, ConvListRow>();
  const sorted = (): ConvListRow[] => [...seen.values()].sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity));
  for (let page = first; page < first + LIST_PAGES; page++) {
    const b = await read(page);
    for (const r of listRows(b, computer, realm)) if (!seen.has(r.ref.sid)) seen.set(r.ref.sid, r);
    const n = (b as { items: unknown[] }).items.length;
    const meta = (b as { meta?: unknown }).meta;
    const total = meta !== null && typeof meta === 'object' && typeof (meta as { total?: unknown }).total === 'number' ? (meta as { total: number }).total : null;
    if (n < CHAT_SESSION_PAGE || (total !== null && page * CHAT_SESSION_PAGE >= total)) return sorted();
  }
  const next = first + LIST_PAGES;
  return { rows: sorted(), more: () => walkSessions(read, computer, realm, next) };
}

/** The provider pages reach through kit/agent/conversations (registered in ask/index.ts): a read source on the engine
 *  pinned to the reference. The host's words are the reference's own until a page gives better ones (refresh). */
export const askConversations: ConversationProvider = {
  open(account, ref, at) {
    if (!account) return null;
    const h = openRef(account, ref, at ?? undefined);
    if (!h) return null;
    // `at` names the computer only when it is the reference's own; else the directory resolved it and the handle stands.
    const shown = at && at.name && computerHandle(at) === ref.computer ? at.name : ref.computer;
    const src = engineSource(h, ref, () => ({ computer: shown, realm: ref.realm }));
    return { source: src, release: () => src.release() };
  },
  // The chats of the shown computer (the Board's Picker): its agent's list read page by page (most recently active first), no
  // engine opened, so a chat past the first page can be picked too.
  list(account, at, realm) {
    const computer = computerHandle(at);
    const read = account ? sessionsFor(account, { computer, realm }, at) : null;
    if (!read) return Promise.reject(new Error('computer not named'));
    return walkSessions(read, computer, realm);
  },
  // A deleted chat's saved copy goes (and a copy of it still being written is never stored).
  forget(chat, account, id) { forgetConversation(account ?? cacheAccount(), chat, id); void forgetCached(chat, undefined, account); },
};
