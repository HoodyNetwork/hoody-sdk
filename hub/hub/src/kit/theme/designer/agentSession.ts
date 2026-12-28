// The panel's session over the dashboard agent (`hub-designer`): an ordinary chat on the person's computer, started with the
// kit's starter and followed with its active source (kit/agent/conversationsActive.ts). There is no engine here: sending
// once, a lost answer, Stop, questions and approvals are the chat's.
//
// - A wish starts a chat, the next one goes on in it and carries the design the person sees now (agentDrafts.ts turnText).
//   Another model is another chat, with the same design open. Another thinking level is set in the chat before the wish goes
//   there; a chat that does not take it is left for another one, so a wish never runs with a level the person did not pick.
// - The chat asks before it writes or runs a script (askFirst). Its question and its approvals are answered in the chat;
//   the panel only says that one waits.
// - When the turn is over, the designs are read from the chat's record, and each has to pass the Hub's own reader.
// - An agent without the capability starts nothing, and nothing else is tried in its place.
// - Closing the panel lets go of the chat, it does not stop it: resume() finds it again.
import type { ActiveConversationProvider, HeldActive, StartAt, Starter, StartOpts, StartPhase } from '../../agent/conversationsActive';
import type { ActiveSource, ConvRef, ConvSnapshot } from '../../agent/source';
import { turnText, HUB_DESIGNER, type Design, type DraftOfSession } from './agentDrafts';
import { talkOf, type Talk } from './agentTalk';
import type { AgentEnd, CardView, ChatState, ComputerChoice, DesignerSession, Level, Line, MessageOutcome, ModelChoice } from './session';

/** The kind of page this start is made on (StartOpts.from): New chat never goes to a chat of this kind. */
export const FROM = 'designer';
/** The longest message a chat takes, in characters (ask/logic.ts MAX_TEXT). */
const MESSAGE_MAX = 4000;
/** How long the chat may take to get ready for a start, and a check of a start whose answer was lost. */
const READY_MS = 20_000;
/** A turn that seems over is looked at again after this: the next step or a question may be on its way. */
const SETTLE_MS = 600;
/** A record that does not hold the turn yet is read again this often, this many times. */
const AGAIN_MS = 1500;
const AGAIN_TIMES = 6;

/** The newest designer chat of a computer, the model it runs with and how hard that thinks (null: not known). */
export interface NewestChat { sid: string; spec: string | null; level: Level | null }
/** One design as a card, or the Hub's own reader refused it. */
export type Shown = { ok: true; card: CardView } | { ok: false; detail: Line };

export interface AgentDeps<C> {
  captureCtx(): C;
  alive(ctx: C): boolean;
  identityEpoch(): number;
  watch(changed: () => void): () => void;
  nowComputer(): ComputerChoice | null;
  /** The computer and its one realm; null while several realms are possible. */
  where(ctx: C): StartAt | null;
  account(ctx: C): string;
  /** How a chat names this computer (its handle). */
  handle(at: StartAt): string;
  provider(): ActiveConversationProvider | null;
  /** Whether the agent there has the designer. Rejects when it did not answer. */
  capable(ctx: C): Promise<boolean>;
  models(ctx: C, signal: AbortSignal): Promise<readonly ModelChoice[]>;
  /** The start's model fields for a spec of models(). */
  runsWith(spec: string): Pick<StartOpts, 'model' | 'claude'>;
  newest(ctx: C, at: StartAt): Promise<NewestChat | null>;
  /** Sets how hard a chat's model thinks from its next message on; true only when the chat then says that level. */
  setLevel(at: StartAt, sid: string, level: Level): Promise<boolean>;
  /** The chat's record; null when it was not read. */
  record(ctx: C, at: StartAt, sid: string): Promise<unknown>;
  language(): string;
  show(design: DraftOfSession): Shown;
  wait(ms: number): Promise<void>;
}

/** `turn`: the last turn number given out here; the record may not hold it yet when a turn was cancelled. */
interface Chat { ref: ConvRef; at: StartAt; spec: string | null; level: Level | null; source: ActiveSource; hold: HeldActive; off: () => void; turn: number }
/** What the record has to hold before the turn counts as written down; null: whatever is there. */
type Mark = { turn: number } | { asks: number } | null;

const STALE: MessageOutcome = { k: 'stale' };
const NO_USAGE = { lines: [] };
const end = (why: AgentEnd | 'noComputer', more: { detail?: Line; answer?: string } = {}): MessageOutcome =>
  ({ k: 'end', why, text: { key: `end.${why}` }, usage: NO_USAGE, ...(more.detail ? { detail: more.detail } : {}), ...(more.answer ? { answer: more.answer } : {}) });

const lost = (s: ConvSnapshot): boolean => s.facts.state === 'gone' || s.facts.reach === 'missing' || s.facts.reach === 'forbidden';
const working = (s: ConvSnapshot): boolean => s.facts.turn || s.facts.state === 'running' || s.facts.gate !== 'none';
const over = (s: ConvSnapshot): boolean => lost(s) || (s.facts.reach === 'ok' && s.facts.state !== 'loading' && !working(s));
/** How the last turn ended when it did not complete, in the chat's words. */
function brokenOff(s: ConvSnapshot): { stopped: boolean; words: string } | null {
  for (const b of s.blocks.toReversed()) {
    if (b.k === 'user') return null;
    if (b.k === 'line' && (b.end || b.tone === 'bad')) return { stopped: b.end !== undefined && b.end.state !== 'failed', words: b.text };
  }
  return null;
}

export function createAgentSession<C>(deps: AgentDeps<C>): DesignerSession {
  let attempt = 0;
  let closed = false;
  let cancelled = 0;
  /** Wishes, starts over and scope changes so far: each ends a resume() still reading. */
  let acts = 0;
  let chat: Chat | null = null;
  let talk: Talk | null = null;
  /** The design the person sees now, and whether it is the agent's own last one (then the agent still has it). */
  let open: { design: Design; last: boolean } | null = null;
  /** The wish of a start whose answer was lost: found later, it is not sent a second time. */
  let unsure: { wish: string; spec: string; level: Level } | null = null;
  const designs = new WeakMap<object, { design: Design; last: boolean }>();
  let state: ChatState | null = null;
  let reads = new AbortController();
  const scopeListeners = new Set<() => void>();
  const chatListeners = new Set<() => void>();
  /** Woken when a wait has to look again though its source said nothing (a cancel, a scope change, the end). */
  const wakers = new Set<() => void>();

  const bump = (): number => {
    attempt += 1;
    for (const w of [...wakers]) w();
    return attempt;
  };
  function publish(): void {
    let next: ChatState | null = null;
    if (chat) {
      const s = chat.source.snapshot();
      const waits = s.facts.reach !== 'ok' && s.facts.state !== 'loading' ? 'reach' : s.facts.gate === 'question' ? 'question' : s.facts.gate === 'confirm' ? 'approval' : null;
      next = { place: { ...chat.ref, id: chat.at.computer.id }, running: working(s), waits };
    }
    if (state?.place.sid === next?.place.sid && state?.running === next?.running && state?.waits === next?.waits) return;
    state = next;
    for (const l of [...chatListeners]) l();
  }
  function letGo(): void {
    const c = chat;
    chat = null;
    talk = null;
    c?.off();
    c?.hold.release();
    publish();
  }
  function openChat(at: StartAt, ref: ConvRef, { spec, level }: Pick<Chat, 'spec' | 'level'>, ctx: C): Chat | null {
    let hold: HeldActive | null;
    try { hold = deps.provider()?.open(deps.account(ctx), ref, at.computer) ?? null; } catch { hold = null; }
    if (!hold) return null;
    const { source } = hold;
    source.watch('stream', 'visible');
    return { ref, at, spec, level, source, hold, off: source.subscribe(publish), turn: 0 };
  }
  function attach(c: Chat | null): Chat | null {
    letGo();
    chat = c;
    publish();
    return c;
  }

  /** Waits until `read` gives something; undefined when `mine` ended first or the time ran out. */
  function until<T>(subscribe: (l: () => void) => () => void, read: () => T | undefined, mine: () => boolean, ms?: number): Promise<T | undefined> {
    return new Promise((resolve) => {
      let done = false;
      let off: (() => void) | null = null;
      const finish = (v: T | undefined): void => {
        if (done) return;
        done = true;
        wakers.delete(look);
        off?.();
        resolve(v);
      };
      function look(): void {
        const v = read();
        if (v !== undefined) finish(v);
        else if (!mine()) finish(undefined);
      }
      wakers.add(look);
      off = subscribe(look);
      if (done) off();
      else look();
      if (ms !== undefined) void deps.wait(ms).then(() => finish(undefined));
    });
  }

  const readTalk = async (c: Chat, ctx: C): Promise<Talk | null> => {
    try { return talkOf(await deps.record(ctx, c.at, c.ref.sid)); } catch { return null; }
  };

  /** The outcome of a turn that is over: its designs as cards, or why there is none. */
  function outcomeOf(t: Talk, made: readonly DraftOfSession[], s: ConvSnapshot, show: boolean): MessageOutcome {
    // The agent's last change is missing here, so what is there is not what it made.
    if (t.gap) return end('gap', { answer: t.said });
    let refusal: Line | undefined;
    const cards = made.flatMap((d): { d: DraftOfSession; card: CardView }[] => {
      const r = deps.show(d);
      if (r.ok) return [{ d, card: { ...r.card, cannot: d.cannot, open: d.unconnected.length } }];
      refusal ??= r.detail;
      return [];
    });
    const first = cards[0];
    if (first) {
      for (const { d, card } of cards) {
        const { document, place, bindings, cannot } = d;
        designs.set(card.doc as object, { design: { document, place, bindings, cannot }, last: d.nr === 1 });
      }
      open = designs.get(first.card.doc as object) ?? null;
      return {
        k: 'card', ...first.card, usage: NO_USAGE, others: cards.slice(1).map((c) => c.card),
        ...(t.said ? { answer: t.said } : {}), ...(show ? { show: true as const } : {}),
      };
    }
    const broken = brokenOff(s);
    if (refusal) return end('notShown', { detail: refusal, answer: t.said });
    if (broken) return end(broken.stopped ? 'stopped' : 'agentFailed', { answer: broken.stopped ? t.said : broken.words });
    return end('noDesign', { answer: t.said });
  }

  /** Follows the chat until its turn is over and written down. */
  async function follow(c: Chat, ctx: C, mark: Mark, sure: boolean, mine: () => boolean): Promise<MessageOutcome> {
    const holds = (t: Talk): boolean => mark === null || ('turn' in mark ? t.turn >= mark.turn : t.asks >= mark.asks);
    for (let misses = 0; ;) {
      await until(c.source.subscribe, () => over(c.source.snapshot()) || undefined, mine);
      if (mine()) await deps.wait(SETTLE_MS);
      if (!mine()) return STALE;
      if (!over(c.source.snapshot())) continue;
      const t = await readTalk(c, ctx);
      if (!mine()) return STALE;
      const s = c.source.snapshot();
      if (!over(s)) continue;
      if (t && holds(t) && (t.answered || brokenOff(s) !== null || misses >= AGAIN_TIMES)) {
        talk = t;
        return outcomeOf(t, t.fresh, s, true);
      }
      misses += 1;
      if (misses > AGAIN_TIMES) return end(t !== null && !sure ? 'sendUnknown' : 'recordUnread');
      await deps.wait(AGAIN_MS);
    }
  }

  /** The wish as a message, with the design it changes. One too long for a message goes without the design when the agent
   *  still has it; null when it does not. */
  function messageOf(wish: string, turn: number, at: StartAt, sameChat: boolean): { text: string; plain: boolean } | null {
    const text = turnText({ wish, turn, language: deps.language(), computer: at.computer.id, open: open?.design ?? null });
    if ([...text].length <= MESSAGE_MAX) return { text, plain: false };
    return sameChat && open?.last ? { text: wish.trim(), plain: true } : null;
  }

  async function goOn(c: Chat, ctx: C, wish: string, mine: () => boolean): Promise<MessageOutcome> {
    talk ??= await readTalk(c, ctx);
    if (!mine()) return STALE;
    if (!talk) return end('recordUnread');
    const turn = Math.max(talk.turn, c.turn) + 1;
    const m = messageOf(wish, turn, c.at, true);
    if (!m) return end('designTooLong');
    const mark: Mark = m.plain ? { asks: talk.asks + 1 } : { turn };
    if (!m.plain) c.turn = turn;
    // The record is read anew whatever comes of it.
    talk = null;
    let r: Awaited<ReturnType<ActiveSource['send']>>;
    try { r = await c.source.send({ text: m.text }); } catch { r = { k: 'unknown' }; }
    if (!mine()) return STALE;
    return r.k === 'refused' ? end('notSent') : follow(c, ctx, mark, r.k === 'done', mine);
  }

  const settled = (s: Starter, before: StartPhase) => (): StartPhase | undefined => {
    const p = s.state().phase;
    return p !== before && (p.k === 'opened' || p.k === 'notSent' || p.k === 'unknown') ? p : undefined;
  };

  async function begin(at: StartAt, ctx: C, wish: string, spec: string, level: Level, mine: () => boolean): Promise<MessageOutcome> {
    const s = deps.provider()?.starter?.(deps.account(ctx), at) ?? null;
    if (!s) return end('noAgent');
    const from = { cancelled, acts };
    try {
      // A start of this place whose answer was lost: only read back, never made twice. New chat shares the place, so a
      // chat that is found is taken only when this page made it.
      if (s.state().phase.k === 'unknown') {
        s.check();
        const found = await until(s.subscribe, () => (s.state().phase.k === 'unknown' ? undefined : s.state().phase), mine, READY_MS);
        if (!mine()) return STALE;
        if (!found) return end('startUnknown');
        if (found.k === 'opened' && found.from === FROM && unsure !== null) {
          const first = unsure;
          unsure = null;
          s.settle(found);
          const c = attach(openChat(at, found.ref, first, ctx));
          if (!c) return end('noAgent');
          c.turn = 1;
          return first.wish === wish ? await follow(c, ctx, { turn: 1 }, true, mine) : await goOn(c, ctx, wish, mine);
        }
      }
      await until(s.subscribe, () => s.state().door.ok || undefined, mine, READY_MS);
      if (!mine()) return STALE;
      const { door } = s.state();
      if (!door.ok) return end('notStarted', { answer: door.why });
      const m = messageOf(wish, 1, at, false);
      if (!m) return end('designTooLong');
      const before = s.state().phase;
      if (!s.start(m.text, { ...deps.runsWith(spec), ...(level ? { effort: level } : {}), agent: HUB_DESIGNER, strict: false, askFirst: true, from: FROM })) return end('notStarted');
      // Followed to its end also after a cancel: a chat that opens then is stopped, not forgotten.
      const p = await until(s.subscribe, settled(s, before), () => !closed && deps.alive(ctx));
      if (!p) return STALE;
      if (p.k === 'unknown') {
        unsure = { wish, spec, level };
        return mine() ? end('startUnknown') : STALE;
      }
      s.settle(p);
      if (p.k !== 'opened') return mine() ? end('notStarted', p.k === 'notSent' ? { answer: p.why } : {}) : STALE;
      const c = openChat(at, p.ref, { spec, level }, ctx);
      if (!c) return mine() ? end('recordUnread') : STALE;
      c.turn = 1;
      const stopping = cancelled !== from.cancelled ? c.source.stop('turn').catch(() => undefined) : null;
      if (acts !== from.acts) {
        // The person has gone on without it.
        await stopping;
        c.off();
        c.hold.release();
        return STALE;
      }
      attach(c);
      return mine() ? await follow(c, ctx, { turn: 1 }, true, mine) : STALE;
    } finally {
      s.release();
    }
  }

  function scope(): { ctx: C; mine: () => boolean } {
    const at = attempt;
    const epoch = deps.identityEpoch();
    const ctx = deps.captureCtx();
    return { ctx, mine: () => !closed && attempt === at && deps.identityEpoch() === epoch && deps.alive(ctx) };
  }

  const unwatch = deps.watch(() => {
    acts += 1;
    bump();
    reads.abort();
    reads = new AbortController();
    open = null;
    letGo();
    for (const l of [...scopeListeners]) l();
  });

  return {
    models: () => deps.models(deps.captureCtx(), reads.signal),
    computer: deps.nowComputer,
    estimate: () => ({ key: 'estimate.agent', vars: { name: deps.nowComputer()?.name ?? '' } }),
    async send(wish, spec, level) {
      if (closed) return STALE;
      acts += 1;
      bump();
      const { ctx, mine } = scope();
      if (!deps.nowComputer()?.running) return end('noComputer');
      const at = deps.where(ctx);
      if (!at) return end('oneRealm');
      const c = chat;
      if (c && (c.spec === null || c.spec === spec) && !lost(c.source.snapshot())) {
        if (level === undefined || level === c.level) return goOn(c, ctx, wish, mine);
        const set = await deps.setLevel(c.at, c.ref.sid, level).catch(() => false);
        if (set) c.level = level;
        if (!mine()) return STALE;
        if (set) return goOn(c, ctx, wish, mine);
      }
      let capable: boolean;
      try { capable = await deps.capable(ctx); } catch { return mine() ? end('agentUnread') : STALE; }
      if (!mine()) return STALE;
      return capable ? begin(at, ctx, wish, spec, level ?? '', mine) : end('oldAgent');
    },
    async resume() {
      if (closed || chat) return null;
      const { ctx } = scope();
      const epoch = deps.identityEpoch();
      const from = acts;
      // A model picked meanwhile does not end this; a wish sent, a start over or another scope does.
      const free = (): boolean => !closed && acts === from && deps.identityEpoch() === epoch && deps.alive(ctx);
      const at = deps.nowComputer()?.running ? deps.where(ctx) : null;
      if (!at) return null;
      let found: NewestChat | null;
      try { found = await deps.newest(ctx, at); } catch { return null; }
      if (!found || !free()) return null;
      const c = openChat(at, { computer: deps.handle(at), realm: at.realm, sid: found.sid }, found, ctx);
      if (!c) return null;
      const t = await readTalk(c, ctx);
      await until(c.source.subscribe, () => c.source.snapshot().facts.state !== 'loading' || undefined, free, READY_MS);
      const s = c.source.snapshot();
      if (!free() || !t || (!working(s) && t.drafts.length === 0)) {
        c.off();
        c.hold.release();
        return null;
      }
      attach(c);
      const { spec, level } = c;
      if (working(s)) return { wish: t.wish, spec, level, running: true, outcome: follow(c, ctx, null, true, scope().mine) };
      talk = t;
      return { wish: t.wish, spec, level, running: false, outcome: Promise.resolve(outcomeOf(t, t.drafts, s, false)) };
    },
    look(doc) {
      open = (typeof doc === 'object' && doc !== null ? designs.get(doc) : undefined) ?? open;
    },
    chat: () => state,
    onChat(l) {
      chatListeners.add(l);
      return () => chatListeners.delete(l);
    },
    onScope(l) {
      scopeListeners.add(l);
      return () => scopeListeners.delete(l);
    },
    cancel() {
      cancelled += 1;
      bump();
      talk = null;
      if (chat) void chat.source.stop('turn').catch(() => undefined);
    },
    changed() {
      bump();
    },
    startOver() {
      acts += 1;
      bump();
      open = null;
      letGo();
    },
    close() {
      if (closed) return;
      closed = true;
      bump();
      unwatch();
      reads.abort();
      letGo();
      scopeListeners.clear();
      chatListeners.clear();
    },
  };
}
