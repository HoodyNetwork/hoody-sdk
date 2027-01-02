// An owner survives the handoff between dock and pinned views. Only a transcript
// read can set saved. Requests, gates and dispatches never borrow those rows.
import { providers } from '@core';
import * as C from './conv';
import * as L from './logic';
import type { Saved, Transcript } from './saved';
import type { Publication } from './transcriptCache';

type Command = NonNullable<ReturnType<typeof C.commandFrame>>;
export interface Origin { turn: string | null; generation: number; incarnation: string | null }
export interface ReadStamp {
  binding: number;
  request: number;
  required: number;
  publication?: Publication;
  explicit?: boolean;
}
/** Encode the session and turn references for record comparisons. */
export const pointer = (r?: L.AskRecord | null): string => JSON.stringify(r && [r.k1, r.k2, r.t] || null);

type Observation =
  | { kind: 'local'; value: C.Conv }
  | { kind: 'frame'; env: unknown; historical: boolean }
  | { kind: 'receipt'; id: string; body: unknown; now: number }
  | { kind: 'turn'; action: L.Action; id?: string; now?: number }
  | { kind: 'state'; body: Record<string, unknown>; watermark: number | null }
  | { kind: 'command'; value: Command; receipt?: boolean }
  | { kind: 'decision'; origin: Origin; gate: string; request: string; decision: Omit<C.Decided, 'step'> }
  | { kind: 'journal'; row: C.UserMsg }
  | { kind: 'gap'; suspended?: boolean }
  | { kind: 'require' };

type Rewrite = { kind: 'clear' | 'compact' | 'trim'; before?: Transcript; keep?: number; requestId?: string; replay?: boolean };

function sameMessage(a: Transcript['messages'][number] | undefined, b: Transcript['messages'][number] | undefined): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function sameCuts(prefix: readonly number[], cuts: readonly number[]): boolean {
  return prefix.every((end, i) => end === cuts[i]);
}

function samePrefix(a: Transcript, b: Transcript, end: number): boolean {
  for (let i = 0; i <= end; i++) if (!sameMessage(a.messages[i], b.messages[i])) return false;
  return true;
}

function losesOpenProgress(before: Transcript, next: Transcript): boolean {
  const cuts = before.turn_boundaries, oldEnd = cuts.at(-1) ?? -1;
  if (cuts.length !== next.turn_boundaries.length || !sameCuts(cuts, next.turn_boundaries) ||
      !samePrefix(before, next, oldEnd)) return false;
  return before.messages.slice(oldEnd + 1).some((message, offset) => {
    const read = next.messages[oldEnd + offset + 1];
    if (!read) return true;
    if (read.role !== message.role) return false;
    return message.blocks.some((part, i) => {
      const block = read.blocks[i];
      return !block || part.kind === 'text' && block.kind === 'text' && typeof part.text === 'string' &&
        typeof block.text === 'string' && part.text !== block.text && part.text.startsWith(block.text);
    });
  });
}

function rewriteObserved(pending: Rewrite, next: Transcript): boolean {
  const before = pending.before;
  if (!before) return pending.kind === 'clear' && !next.messages.length;
  const old = before.turn_boundaries, cuts = next.turn_boundaries;
  if (pending.kind === 'clear') return !next.messages.length ||
    cuts.length < old.length && !sameMessage(before.messages[0], next.messages[0]);
  if (pending.kind === 'compact') {
    return cuts.length <= old.length
      ? !sameCuts(cuts, old) || !samePrefix(before, next, cuts.at(-1) ?? -1)
      : !sameCuts(old, cuts) || !samePrefix(before, next, old.at(-1) ?? -1);
  }
  const keep = pending.keep;
  if (keep === undefined) return sameCuts(cuts, old) && cuts.length < old.length &&
    samePrefix(before, next, cuts.at(-1) ?? -1);
  const prefix = old.slice(0, keep);
  if (!sameCuts(prefix, cuts) || !samePrefix(before, next, prefix.at(-1) ?? -1)) return false;
  const discarded = old[keep];
  return discarded !== undefined && (discarded !== cuts[keep] || !samePrefix(before, next, discarded));
}

/** The part of a turn's state a late frame may change on an ended turn: its text, steps and edits, and every boundary the reducer keeps
 *  over that text (responses, acceptance, rejection, carried copies, a cancel's check), its workflow runs (how one ended), and the
 *  history those are read in (its incarnation, the ones left behind, the epoch): a new history's backlog moves to it once, not on every
 *  frame. Never the outcome or a response's counts. */
function lateText(r: L.AskState): Partial<L.AskState> {
  const { runs, segs, replyLen, steps, stepsTotal, edits, editsSeen, editsFailed, editsLost, cut, seq, respAt, lastResp, lastDoneEmpty, doneAt, prevDoneAt,
    replayedTo, unsureTo, unsureHard, hole, missed, acceptedTo, doneRetired, carried, rejectPending, rejectFrom, rejectWhy, cancelFrom, cancelChecked, gapWithheld, bareFlushes, replayAt, replayAnchor, placed,
    inc, retired, epoch } = r;
  return { runs, segs, replyLen, steps, stepsTotal, edits, editsSeen, editsFailed, editsLost, cut, seq, respAt, lastResp, lastDoneEmpty, doneAt, prevDoneAt,
    replayedTo, unsureTo, unsureHard, hole, missed, acceptedTo, doneRetired, carried, rejectPending, rejectFrom, rejectWhy, cancelFrom, cancelChecked, gapWithheld, bareFlushes, replayAt, replayAnchor, placed,
    inc, retired, epoch };
}

/** Who wrote a user_echo. `machine`: it says the review machinery wrote it (`provenance`): never the person's. `maybe`: a requested
 *  review's report just said its findings went to the agent (`fixNext`), and no client, loop, task or auto-reply sent this one: it may
 *  be those findings, or a person's message from a client that tags nothing, so it is kept and shown, with a note, never hidden.
 *  `restart`: the agent's own line after a restart (isRestartNote). */
function echoAuthor(d: Record<string, unknown>, fixNext: boolean, turnId?: unknown, fixTurn?: string | null): 'machine' | 'restart' | 'maybe' | 'person' {
  // The fix turn the requested review's report named (`fix_turn_id`): its echo is the machinery's, exactly.
  if (fixTurn && turnId === fixTurn) return 'machine';
  // The agent's field (`provenance: "auto_review"`, a word as on a transcript message); omitted on a person's message.
  if (typeof d.provenance === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(d.provenance)) return 'machine';
  const untagged = d.echo_tag === undefined && d.loop_id === undefined && d.task_ids === undefined && d.auto_model === undefined;
  // The agent's own line after a restart: no client sent it, and its text is the agent's exact one.
  if (untagged && C.isRestartNote(d.text)) return 'restart';
  return fixNext && untagged ? 'maybe' : 'person';
}

export class ConversationStore {
  /** The requested review's report just said its findings were sent to the agent as a new turn: the next agent-started echo is
   *  that turn's message (the review machinery's). Set by the engine; one echo clears it. */
  reviewFixNext = false;
  /** The fix turn a requested review's report named (fix_turn_id): that turn's opening message is the review machinery's. */
  reviewFixTurn: string | null = null;
  /** The newest review a person asked for in this session, as the engine keeps it (its own shape). Kept here, not in an engine, so
   *  a Stop still out when the engine that sent it ends (the chat was left, the page released it) is still marked by its answer and
   *  still shown to the engine that opens the chat next. */
  requested: unknown = null;
  /** How many review reports this page has seen end in this session (a requested review's, a turn's own, one read back): a list of
   *  the session's reports reads again when it moves, whether or not the report is still drawn in the conversation. */
  reviewsDone = 0;
  /** The reports of the saved turns' reviews were read, or are being read (the engine reads them once for each opened chat). */
  reviewsRead = false;
  view: C.Conv;
  readonly identified = new Map<string, C.TurnBlock>();
  readonly commands = new Map<string, Command>();
  // Replay may reach a new command turn before the POST identifies its
  // sender. Retain only bounded reducer state, never raw tool arguments.
  private readonly deferred = new Map<string, { command: Command; s: L.AskState; echo?: string }>();
  private echo?: { turn: string; text: string; seq: number };
  readonly draftImages = new Set<string>();
  readonly attempts = new Map<string, C.UserMsg>();
  readonly withdrawals = new Map<string, 'remove' | 'edit'>();
  readonly receipts = new Map<string, L.Terminal>();
  readonly awaiting = new Set<string>();
  private readonly decisions = new Set<string>();
  private readonly retired = new Set<string>();
  private segment: string | null = null;
  private rewrite?: Rewrite;
  private lastTrim?: { keep?: number; requestId?: string };
  private checks = 0;
  readonly thumbnails = new Map<string, (url: string) => void>();
  private ledger?: Set<string>;
  private watermark: number | null = null;
  private dormant = false;
  private observedState = false;
  incarnation: string | null = null;
  sequence = 0;
  holders = 0;
  binding = 0;
  request = 0;
  required = 0;
  satisfied = 0;
  automatic: ReadStamp | null = null;
  failures = 0;
  busy = false;
  ids = 0;
  deleted = false;
  get owed(): boolean { return this.required > this.satisfied; }
  get incomplete(): boolean { return this.owed || !!this.view.rewritePending || !!this.view.shorter || !!this.view.trimUnknown || this.deleted; }
  get actionable(): boolean {
    return !!this.view.saved?.cuts.length && this.observedState && !this.busy && !this.incomplete &&
      !C.running(C.current(this.view)) && !this.view.loose.some(id => C.unresolved(this.view.users[id]));
  }
  constructor(readonly sid: string | null = null, private readonly onRelease?: () => void) {
    this.view = { ...C.emptyConv(sid), memory: true };
  }
  stamp(publication?: Publication): ReadStamp {
    return { binding: this.binding, request: ++this.request, required: this.required, publication };
  }
  current(s: ReadStamp): boolean {
    return !this.deleted && s.binding === this.binding && s.request === this.request;
  }
  install(stamp: ReadStamp, saved: Saved): boolean {
    if (!this.current(stamp)) return false;
    const pending = this.rewrite, prior = this.view.saved;
    const cuts = saved.body.turn_boundaries, old = prior?.body.turn_boundaries ?? [];
    const contracts = !!prior && (cuts.length < old.length || (cuts.at(-1) ?? -1) < (old.at(-1) ?? -1) ||
      losesOpenProgress(prior.body, saved.body));
    const relevant = pending && (!pending.replay || contracts || this.view.shorter || pending.kind === 'clear' && !saved.body.messages.length);
    const explained = !!pending && rewriteObserved(pending, saved.body);
    const mismatch = !!relevant && !explained;
    const shorter = contracts && !relevant;
    const hold = !stamp.explicit && (shorter || mismatch);
    this.satisfied = stamp.required;
    if (hold) {
      if (++this.checks < 3) this.required++;
      this.view = { ...this.view, observed: true, shorter, rewritePending: mismatch, updated: undefined };
      return true;
    }
    if (pending && (relevant || explained || pending.replay || stamp.explicit || prior?.body !== saved.body)) {
      if (pending.kind === 'trim') this.lastTrim = { keep: pending.keep, requestId: pending.requestId };
      this.rewrite = undefined;
    }
    this.checks = 0;
    const progress = this.view.priorProgress;
    this.view = { ...this.view, saved, observed: true, shorter: false, rewritePending: false,
      updated: stamp.explicit && (shorter || mismatch || this.view.shorter || this.view.rewritePending) ? {} : this.view.updated,
      priorProgress: progress && !relevant && (cuts.at(-1) ?? -1) < progress.end ? progress : undefined,
      gapTop: C.running(C.current(this.view)) && this.view.gapTop };
    return true;
  }
  refuseRetry(id: string, note: NonNullable<C.TurnBlock['retryNote']>): void {
    const turn = this.identified.get(id);
    if (turn && !turn.superseded) this.put({ ...turn, superseded: true, retryNote: note }, turn);
  }
  get retainedTranscript(): Transcript | undefined { return this.view.saved?.body ?? this.rewrite?.before; }
  releaseTranscript(): void {
    this.view = { ...this.view, saved: undefined };
    if (this.rewrite) this.rewrite = { ...this.rewrite, before: undefined };
    this.binding++;
    this.required++;
  }
  clearUpdate(note: object): boolean {
    if (this.view.updated !== note) return false;
    this.view = { ...this.view, updated: undefined };
    return true;
  }
  trim(version?: object, last?: number): boolean {
    if (this.rewrite && !this.rewrite.replay || version && version !== this.view.saved?.version) return false;
    this.lastTrim = undefined;
    this.changed('trim', last === undefined ? undefined : last + 1);
    return true;
  }
  unknownTrim(): void {
    this.required++;
    this.request++;
    this.view = { ...this.view, trimUnknown: {} };
  }
  stopTrackingTrim(attempt: object): void {
    if (this.view.trimUnknown === attempt) this.view = { ...this.view, trimUnknown: undefined };
  }
  private changed(kind: Rewrite['kind'], keep?: number, replay = false, requestId?: string): void {
    const before = this.view.saved?.body;
    if (replay && (!before || this.rewrite && !this.rewrite.replay)) return;
    this.rewrite = { kind, before, keep, requestId, replay };
    this.request++;
    if (replay) return;
    this.checks = 0;
    this.required++;
    this.view = { ...this.view, ...(kind === 'clear' ? { saved: undefined, priorProgress: undefined } : {}),
      shorter: false, rewritePending: true, updated: undefined };
  }
  /** The first ledger is a baseline. Only a sleeping session with a
   * restart and an interruption needs cold recovery without a journal id. */
  observeLedger(rows: unknown[], sleeping: boolean): string[] {
    const previous = this.ledger;
    const next = new Set<string>(), fresh: string[] = [];
    for (const row of rows) {
      if (!L.isObj(row) || !L.seg(row.turn_id)) continue;
      const id = row.turn_id;
      if (next.has(id)) continue;
      next.add(id);
      if (this.receipts.has(id) || !L.isTerminalState(row.state)) continue;
      if (this.identified.has(id) || this.awaiting.has(id)) fresh.push(id);
      else if (previous && !previous.has(id) && row.state !== 'completed' && fresh.length < 8) fresh.push(id);
      else if (!previous && sleeping && next.size === 1 && row.state === 'interrupted') fresh.push(id);
    }
    this.ledger = next;
    return fresh;
  }
  /** What the list of turns says xAI refused: a reopened chat has no other word of it. True when it says something new. */
  observeRefusals(rows: unknown[]): boolean {
    const known = this.view.refusals, all = new Map(known);
    for (const row of rows) {
      if (!L.isObj(row) || !L.seg(row.turn_id) || row.state !== 'failed') continue;
      const code = providers.grokCode(row.error_provider, row.error_reason);
      if (providers.grokReasonOf(code)) all.set(row.turn_id, code!);
    }
    if (all.size === (known?.size ?? 0)) return false;
    this.view = { ...this.view, refusals: all };
    return true;
  }
  releaseImages(all = false): void {
    const keep = new Set(all ? [] : Object.values(this.view.users).flatMap(u => u.imgs?.map(i => i.url) ?? []));
    if (!all) for (const url of this.draftImages) keep.add(url);
    for (const [url, revoke] of this.thumbnails) if (!keep.has(url)) {
      revoke(url);
      this.thumbnails.delete(url);
    }
  }
  detach(): void {
    let c: C.Conv = { ...this.view, updated: undefined };
    for (const u of Object.values(c.users)) {
      if (u.wd === 'sending') c = C.patchUser(c, u.id, { wd: 'unknown' });
      if (u.state !== 'sending') continue;
      c = C.patchUser(c, u.id, { state: 'unknown' });
      const t = C.current(c);
      if (t && !t.s.turnId && t.users.includes(u.id)) {
        c = { ...c, turns: c.turns.slice(0, -1), loose: [...new Set([...c.loose, ...t.users])] };
      }
    }
    this.merge({ kind: 'local', value: c });
    this.observedState = false;
    this.busy = false;
    this.onRelease?.();
  }
  accepts(raw: unknown): boolean {
    return !this.deleted && L.isObj(raw) && (raw.session_id === undefined || raw.session_id === this.sid) &&
      (raw.incarnation === undefined || typeof raw.incarnation === 'string' &&
        /^[a-zA-Z0-9._:-]{1,128}$/.test(raw.incarnation) && !this.retired.has(raw.incarnation));
  }
  private learn(inc: unknown): void {
    if (typeof inc !== 'string' || inc === this.incarnation) return;
    if (this.incarnation) {
      this.retired.add(this.incarnation);
      this.required++;
      this.request++;
      this.blind();
    }
    this.incarnation = inc;
    this.segment = null;
    this.echo = undefined;
    this.reviewFixNext = false;
    this.sequence = 0;
    this.watermark = null;
  }
  envelope(raw: unknown): unknown {
    // The agent's word that output is missing names no turn when the page had only just joined: it is about the one that runs here.
    if (L.isObj(raw) && L.isObj(raw.event) && raw.event.type === 'event.replay_gap' && !raw.turn_id) {
      this.didMore();
      const t = C.current(this.view), id = this.segment ?? (C.running(t) ? t?.s.turnId : null);
      return id ? { ...raw, turn_id: id } : raw;
    }
    if (!this.segment || !L.isObj(raw) || !L.isObj(raw.event) || raw.turn_id ||
        (raw.incarnation && raw.incarnation !== this.incarnation) || Number(raw.seq) <= this.sequence ||
        !/^event\.(stream_chunk|stream_done|tool_call|tool_result|agent_done|confirm_request|user_question|workflow_(start|step_start|step_done|complete))$/.test(String(raw.event.type))) return raw;
    return { ...raw, turn_id: this.segment };
  }
  /** A turn whose receipt (nothing saved) came before its own end did more than fail: `id` names it. Without one, frames were lost and it may
   *  have been any of them, also one that a later turn stands below. */
  didMore(id?: string): void {
    for (const t of this.view.turns)
      if (t.s.terminal?.nothingKept && !t.s.more && (id ? t.s.turnId === id : !t.s.done)) this.put({ ...t, s: { ...t.s, more: true } }, t);
  }
  private blind(): void {
    this.didMore();
    const t = C.current(this.view);
    if (!t || !C.running(t) || t.blind) return;
    this.put({ ...t, blind: { since: this.sequence, incarnation: this.incarnation } }, t);
  }
  covered(inc: unknown, floor: unknown, max: unknown): void {
    const t = C.current(this.view), lost = t?.blind;
    if (!t || !lost || inc !== lost.incarnation || inc !== this.incarnation || typeof floor !== 'number' ||
        floor > lost.since + 1 || typeof max !== 'number' || max < lost.since || max < (this.watermark ?? 0)) return;
    this.put({ ...t, blind: undefined }, t);
  }
  private joinWaiting(id: string): void {
    const pending = this.deferred.get(id);
    if (pending) {
      this.deferred.delete(id);
      const t = this.identified.get(id)!;
      const next = { ...t, s: pending.s, batch: pending.command.ids };
      this.put(next, t);
      if (pending.echo) this.addEcho(next, pending.echo, false);
    }
    for (const uid of this.view.loose) {
      const u = this.view.users[uid];
      if (u?.turnId === id && u.state === 'sent') this.join(uid, id,
        (u.commandId && this.commands.get(u.commandId)?.how) || 'next_step');
    }
  }
  private put(t: C.TurnBlock, previous?: C.TurnBlock): void {
    const id = t.s.turnId;
    const first = id && !this.identified.has(id);
    if (id) {
      this.identified.set(id, t);
      if (t.s.terminal) {
        if (!this.receipts.has(id)) this.required++;
        this.receipts.set(id, t.s.terminal);
        this.awaiting.delete(id);
      }
    }
    const turns = this.view.turns.slice();
    const i = previous ? turns.indexOf(previous) : -1;
    if (i >= 0) turns[i] = t;
    else if (t.background && C.running(turns.at(-1) ?? null)) turns.splice(-1, 0, t);
    else turns.push(t);
    this.view = { ...this.view, turns, gapTop: !previous && !t.background ? false : this.view.gapTop };
    if (id && first) this.joinWaiting(id);
  }
  private operation(id: string, now: number, background: boolean, after?: string | null): C.TurnBlock {
    const t = C.current(C.addTurn({ ...C.emptyConv(this.sid), saved: this.view.saved }, { turnId: id, now }))!;
    this.put({ ...t, background, afterTurn: after });
    return this.identified.get(id)!;
  }
  admit(uid: string, id: string, now: number): void {
    if (!this.identified.has(id)) this.operation(id, now, true);
    this.join(uid, id, 'new_turn');
  }
  /** `late`: placed by the request's receipt, not its frame (C.commitIntoTurn). */
  join(uid: string, id: string, how: string, late = false): boolean {
    const u = this.view.users[uid], t = this.identified.get(id);
    if (!u || !t) return false;
    const c = C.patchUser(this.view, uid, { state: 'sent', turnId: id });
    const user = c.users[uid]!;
    if (user.key) this.attempts.set(user.key, user);
    const active = C.current(c);
    const pair = active && !active.s.turnId && active.users.includes(uid);
    this.view = { ...c, loose: c.loose.filter(k => k !== uid), turns: pair ? c.turns.slice(0, -1) : c.turns };
    const command = user.commandId && this.commands.get(user.commandId);
    const ids = how === 'new_turn' && t.batch ? t.batch : command && command.kind === 'committed' ? command.ids : undefined;
    const mark = t.marks.find(m => m.commands === ids && !!ids);
    if (ids && (how === 'new_turn' || mark)) {
      const prompt = how === 'new_turn';
      const echo = prompt ? (t.noPrompt ? undefined : t.users[0]) : mark?.user;
      const keys = t.users.includes(uid) ? t.users : [...t.users, uid];
      const byCommand = new Map(keys.map(k => [this.view.users[k]?.commandId, k]));
      const rows = ids.flatMap(i => byCommand.get(i) ?? []);
      const full = !(prompt && t.awaitingBatch) && rows.length === ids.length && rows.every(k => {
        const row = this.view.users[k];
        return row?.key && !row.lostFiles && (row.text || row.files?.length || row.imgs?.length);
      });
      // A partial batch has only one copy of another sender's contribution.
      // Keep that echo until all the contributing requests have been identified.
      const original = echo && !this.view.users[echo]?.key ? echo : undefined;
      const group = !full && original ? [original, ...rows] : rows;
      const rest = keys.filter(k => k !== original && !rows.includes(k));
      const users = prompt ? [...group, ...rest] : [...rest, ...group];
      if (original && full) {
        const remaining = { ...this.view.users };
        delete remaining[original];
        this.view = { ...this.view, users: remaining };
      }
      const marks = t.marks.map(m => m === mark ? { ...m, user: group[0]! } : m);
      this.put({ ...t, users, marks, ...(prompt ? { noPrompt: undefined, batch: ids } : {}) }, t);
      return true;
    }
    if (t.users.includes(uid)) return true;
    const start = how === 'new_turn' && (t.noPrompt || !c.users[t.users[0]!]?.key);
    const next = start && (u.text || u.files?.length || u.imgs?.length)
      ? { ...t, noPrompt: undefined, users: [uid, ...t.users.slice(t.noPrompt ? 0 : 1)] }
      : C.current(C.commitIntoTurn({ ...this.view, turns: [t] }, uid, { late }))!;
    this.put(pair ? { ...next, background: false } : next, t);
    return true;
  }
  /** A requested review's report named `turnId` as its fix turn (fix_turn_id). From now on that turn's echo is the machinery's; if
   *  it came first (the agent may queue the fix before it publishes the report), the message it put at the turn's top is taken
   *  away again and the turn says the review started it. A message this page sent is never taken away. */
  bindReviewFix(turnId: string): boolean {
    this.reviewFixTurn = turnId;
    this.reviewFixNext = false;
    const t = this.identified.get(turnId);
    if (!t) return false;
    const first = t.noPrompt ? undefined : t.users[0];
    const u = first ? this.view.users[first] : undefined;
    const drop = !!u && first!.startsWith('echo-') && !u.key;
    if (t.reviewFix && !drop) return false;
    this.put({ ...t, reviewFix: true, ...(drop ? { users: t.users.slice(1), noPrompt: true as const } : {}) }, t);
    return true;
  }
  /** A requested review's report said its findings were sent, without naming the fix turn: the opening message of the first turn
   *  started since that review began (`from`, a turn count), if an echo put it there (not this page's own send), may be those
   *  findings. It stays shown, with that note (never hidden on a guess). */
  noteMaybeFix(from: number): boolean {
    for (const t of this.view.turns.slice(from)) {
      if (t.reviewFix) return false;
      const first = t.noPrompt ? undefined : t.users[0];
      const u = first ? this.view.users[first] : undefined;
      if (!u || !first!.startsWith('echo-') || u.key || u.reason) return false;
      this.view = { ...this.view, users: { ...this.view.users, [first!]: { ...u, reason: 'ask.maybeReviewFix' } } };
      return true;
    }
    return false;
  }
  /** A waiting approval survived sleep. Its cancellation receipt may already be here or still on the way. */
  noteSleep(): void {
    const t = C.current(this.view);
    if (!t || t.history || t.background || !t.s.turnId) return;
    const end = t.s.terminal?.state ?? t.s.done?.outcome;
    if (!end || end === 'cancelled') this.put({ ...t, slept: true }, t);
  }
  clearSleep(id: string): boolean {
    const t = this.identified.get(id);
    if (!t?.slept) return false;
    const next = { ...t };
    delete next.slept;
    this.put(next, t);
    return true;
  }
  private addEcho(t: C.TurnBlock, text: string, follow: boolean, reason = ''): C.TurnBlock {
    const uid = 'echo-' + ++this.ids;
    const user: C.UserMsg = { id: uid, text, at: 0, key: '', via: 'turn', state: 'sent', reason, turnId: t.s.turnId, commandId: null };
    this.view = { ...this.view, users: { ...this.view.users, [uid]: user } };
    const next = follow ? C.current(C.commitIntoTurn({ ...this.view, turns: [t] }, uid))! :
      { ...t, noPrompt: undefined, users: [uid, ...t.users] };
    this.put(next, t);
    return next;
  }
  merge(o: Observation): boolean {
    switch (o.kind) {
      case 'require': this.required++; return true;
      case 'gap':
        this.required++;
        this.blind();
        if (o.suspended) this.watermark = null;
        return true;
      case 'local': {
        const c = o.value;
        const last = C.current(c);
        const turns = c.turns;
        this.view = { ...c, turns, memory: true, gapTop: last && !last.background &&
          last.s.turnId !== C.current(this.view)?.s.turnId ? false : c.gapTop };
        for (const [key, u] of this.attempts) if (!c.users[u.id]) this.attempts.delete(key);
        for (const u of Object.values(c.users)) if (u.key) this.attempts.set(u.key, u);
        const fresh: string[] = [];
        for (const t of turns) if (t.s.turnId) {
          if (!this.identified.has(t.s.turnId)) fresh.push(t.s.turnId);
          this.identified.set(t.s.turnId, t);
        }
        for (const id of fresh) this.joinWaiting(id);
        if (this.deferred.size && !c.loose.some(uid => c.users[uid]?.via === 'command' && C.unresolved(c.users[uid])))
          this.deferred.clear();
        return true;
      }
      case 'journal':
        if (this.attempts.has(o.row.key)) return false;
        return this.merge({ kind: 'local', value: C.addUser(this.view, o.row) });
      case 'state': {
        const b = o.body;
        if (!this.accepts(b)) return false;
        this.learn(b.incarnation);
        const busy = b.live !== false && (b.state === 'running' || b.state === 'parked' || L.seg(b.current_turn_id));
        if (this.busy !== busy || this.dormant !== (b.live === false) ||
            this.observedState && this.watermark !== o.watermark && (o.watermark ?? Infinity) > this.sequence) this.required++;
        this.busy = busy;
        this.observedState = true;
        this.dormant = b.live === false;
        this.watermark = o.watermark;
        this.view = { ...this.view, unnamedBusy: busy && !L.seg(b.current_turn_id) };
        return true;
      }
      case 'frame': {
        const e = o.env;
        if (!this.accepts(e) || !L.isObj(e) || !L.isObj(e.event) || typeof e.event.type !== 'string' ||
            !Number.isSafeInteger(e.seq) || Number(e.seq) < 1) return false;
        this.learn(e.incarnation);
        if (Number(e.seq) <= this.sequence) return false;
        this.sequence = Number(e.seq);
        const name = e.event.type, data = e.event.data;
        const commit = C.commandFrame('command_committed', e);
        if (name === 'event.user_echo' && L.seg(e.turn_id) && L.isObj(data) && typeof data.text === 'string' &&
            (!data.turn_id || data.turn_id === e.turn_id) && !['machine', 'restart'].includes(echoAuthor(data, this.reviewFixNext, e.turn_id, this.reviewFixTurn))) this.echo = { turn: e.turn_id, text: data.text, seq: this.sequence };
        if (commit?.how === 'new_turn') this.segment = commit.turnId;
        else if (/^event\.(agent_done|turn_discarded|user_echo|clear|replay)$/.test(name) ||
            (e.turn_id && e.turn_id !== this.segment)) this.segment = null;
        if (/^event\.(agent_done|turn_discarded|clear|trim_result|compacted|replay|command_committed|command_settled)$/.test(name)) this.required++;
        const waiting = L.seg(e.turn_id) && this.deferred.get(e.turn_id);
        if (waiting && o.historical && /^event\.(stream_chunk|stream_done|retry|account_rotated|tool_call|tool_result|agent_done|turn_discarded|error|command_committed|workflow_(start|step_start|step_done|complete))$/.test(name))
          // (replayed frames: `backlog`, so a replay's text keeps its floor once the command is known)
          waiting.s = L.reduce(waiting.s, { type: 'frame', name: name.slice(6), data: e, backlog: true });
        if (name === 'event.clear') this.changed('clear', undefined, o.historical);
        if (name === 'event.trim_result' && L.isObj(data)) {
          if (data.outcome === 'done' && Number.isSafeInteger(data.turn_idx) && Number(data.turn_idx) >= 0) {
            const keep = Number(data.turn_idx) + 1;
            const requestId = L.seg(data.request_id) ? data.request_id : undefined;
            if (this.rewrite?.kind === 'trim' && !this.rewrite.replay) this.rewrite.requestId ??= requestId;
            else if (this.lastTrim && (requestId && requestId === this.lastTrim.requestId ||
                this.lastTrim.keep === keep && !this.lastTrim.requestId)) this.lastTrim.requestId = requestId;
            else this.changed('trim', keep, true, requestId);
          }
          if (!o.historical && data.outcome === 'outcome_unknown') this.unknownTrim();
        }
        if (name === 'event.compacted' && L.isObj(data) && Number(data.summarized_turns) > 0 &&
            Number.isSafeInteger(data.kept_turns)) this.changed('compact', undefined, o.historical);
        return true;
      }
      case 'command': {
        if (!o.value.ids.length) return false;
        const known = this.commands.get(o.value.ids[0]!);
        // A single receipt cannot narrow a full commitment already seen.
        const command = o.receipt && known?.kind === 'committed' ? known : o.value;
        const id = command.turnId;
        let turn = this.identified.get(id);
        const local = Object.values(this.view.users).find(u => u.commandId && command.ids.includes(u.commandId));
        const completesBatch = !o.receipt && command.how === 'new_turn' && turn?.awaitingBatch;
        const duplicate = !completesBatch && command.ids.every(cid => this.commands.get(cid)?.kind === 'committed');
        if (!duplicate) for (const cid of command.ids) this.commands.set(cid, command);
        if (command.kind !== 'committed' || !id) return true;
        const after = command.how === 'new_turn' && local?.afterTurn;
        const echo = this.echo?.turn === id && this.echo.seq + 1 === this.sequence ? this.echo.text : undefined;
        if (local && !turn) {
          turn = this.operation(id, 0, true, after || null);
          if (echo && turn.noPrompt) turn = this.addEcho(turn, echo, command.how === 'next_step');
        }
        if (!turn) {
          if (command.how === 'new_turn' && !duplicate && this.view.loose.some(uid => {
            const u = this.view.users[uid];
            return u?.via === 'command' && !u.commandId && C.unresolved(u);
          })) {
            if (this.deferred.size >= 8) this.deferred.delete(this.deferred.keys().next().value!);
            this.deferred.set(id, { command, s: L.initial({ turnId: id }), echo });
          }
          return true;
        }
        if (after && !turn.afterTurn) {
          const previous = turn;
          turn = { ...turn, afterTurn: after };
          this.put(turn, previous);
        }
        if (duplicate && (o.receipt || command.how === 'new_turn' && turn.batch)) return true;
        if (command.how === 'new_turn') {
          const batch = o.receipt && turn.batch ? [...new Set([...turn.batch, ...command.ids])] : command.ids;
          // An early receipt may have installed one local prompt before the actual echo.
          const attached = completesBatch && turn.users.find(k => {
            const cid = this.view.users[k]?.commandId;
            return cid && batch.includes(cid);
          });
          if (attached && this.echo?.turn === id && this.echo.seq + 1 === this.sequence && this.view.users[turn.users[0]!]?.key)
            turn = this.addEcho(turn, this.echo.text, false);
          this.put({ ...turn, batch, awaitingBatch: o.receipt }, turn);
          if (attached) this.join(attached, id, 'new_turn');
        } else {
          // One boundary for the entire commit, even without a local prompt.
          const last = turn.marks.at(-1);
          const echoed = echo && last && !last.commands && !this.view.users[last.user]?.key ? last : undefined;
          const matches = (m: C.Mark) => m.commands?.every(cid => command.ids.includes(cid));
          const prior = turn.marks.find(matches);
          // A receipt (not the commitment's frame) for a turn that already ended: where it reached the turn is not known, so it cuts
          // nothing (a split would make the final answer an earlier part); a late mark keeps its commands (C.commitIntoTurn).
          const late = !!o.receipt && !prior && !echoed && (!!turn.s.terminal || !!turn.s.done);
          const s = prior || echoed || late ? turn.s : L.reduce(turn.s, { type: 'split' });
          const mark = echoed ?? prior ?? { user: '', step: s.stepsTotal, seg: s.segs.length - 1, dec: turn.decided.length, ...(late ? { late: true as const } : {}) };
          const full = { ...mark, commands: command.ids };
          const marks = turn.marks.map(m => m === mark ? full : matches(m) ? { ...m, user: '', commands: undefined } : m);
          if (!prior && !echoed) marks.push(full);
          this.put({ ...turn, s, marks }, turn);
          if (prior && local) this.join(local.id, id, command.how);
        }
        return true;
      }
      case 'decision': {
        const { origin, request } = o;
        const key = JSON.stringify([origin.incarnation, o.gate, origin.generation, request]);
        if (this.decisions.has(key)) return false;
        this.decisions.add(key);
        const t = origin.turn ? this.identified.get(origin.turn) : null;
        const d = { ...o.decision, step: t?.s.stepsTotal ?? 0 };
        if (t) this.put({ ...t, decided: [...t.decided, d] }, t);
        else this.view = { ...this.view, notices: [...(this.view.notices ?? []), { k: 'decided', key: 'decision-' + this.decisions.size, d }] };
        return true;
      }
      case 'receipt': {
        if (!this.accepts(o.body) || !L.isObj(o.body) || o.body.turn_id !== o.id || !L.isTerminalState(o.body.state)) return false;
        if (!this.identified.has(o.id)) {
          const t = this.operation(o.id, o.now, true);
          if (!t.users.length) this.put({ ...t, recovered: true }, t);
        }
        return this.merge({ kind: 'turn', id: o.id, action: { type: 'receipt', body: o.body }, now: o.now });
      }
      case 'turn': {
        const a = o.action;
        let t = o.id ? this.identified.get(o.id) : C.current(this.view);
        // (a workflow runs in a turn of its own with no echo: its start is the turn's first frame)
        if (!t && o.id && a.type === 'frame' && /^(user_echo|stream_chunk|tool_call|tool_result|agent_done|turn_discarded|confirm_request|user_question|error|workflow_start|workflow_complete)$/.test(a.name)) {
          const active = C.current(this.view);
          t = this.operation(o.id, a.now ?? 0, C.running(active));
          // A turn that starts with no echo (the agent need not send the fix turn's): the next untagged echo is nobody's in particular.
          if (a.name !== 'user_echo') this.reviewFixNext = false;
        }
        if (!t) return false;
        if (a.type === 'receipt' && t.s.terminal && (!L.isObj(a.body) || a.body.state !== t.s.terminal.state)) return false;
        if (a.type === 'frame' && L.isObj(a.data) && L.isObj(a.data.event)) {
          if (!o.id) return false;
          const d = a.data.event.data;
          if (a.name === 'user_echo' && L.isObj(d) && typeof d.text === 'string' && (!d.turn_id || d.turn_id === o.id)) {
            let who = echoAuthor(d, this.reviewFixNext, o.id, this.reviewFixTurn);
            this.reviewFixNext = false;
            // Only the fix turn's opener is the machinery's by its id: a later message in that turn is a person's follow-up, unless it
            // says otherwise itself (provenance).
            if (who === 'machine' && t.reviewFix && !(typeof d.provenance === 'string' && d.provenance !== '')) who = 'person';
            // A message this page is sending with those very words is the person's (its own echo, untagged).
            if ((who === 'maybe' || who === 'restart') && Object.values(this.view.users).some((u) => C.unresolved(u) && u.text === d.text)) who = 'person';
            // The review's findings sent to the agent: the turn says what started it, and the findings are never the person's. The
            // turn has its opening message (the machinery's, kept out of `users`), so a person's message after it is a follow-up.
            if (who === 'machine' || who === 'restart') {
              if (!t.reviewFix) {
                const next = { ...t, reviewFix: true as const, ...(who === 'restart' ? { restarted: true as const } : {}) };
                this.put(next, t);
                t = next;
                // An answer the line carries is the person's (the question stands on its card, and with the answer in the record).
                if (who === 'restart') for (const { answer } of C.restartAnswers(d.text)) if (answer) t = this.addEcho(t, answer, true);
              }
            }
            else if (t.noPrompt || t.s.replyLen || t.s.stepsTotal) t = this.addEcho(t, d.text, !t.noPrompt || !!t.reviewFix, who === 'maybe' ? 'ask.maybeReviewFix' : '');
            if (t.s.terminal) return true;
          }
          if (t.s.terminal) {
            // The review's report is sent before the turn's end, but a receipt read may have ended the turn here first: it is still
            // this turn's, and the reducer keeps only a report of the turn's own review.
            if (a.name === 'auto_review' && a.data.turn_id === o.id) {
              // A report is taken; a step only for where a correction starts (its answer boundary), never to show the review as running.
              const done = L.isObj(a.data.event.data) && a.data.event.data.state === 'done';
              const { review, reviewSince, seq, segs, fixes, reviewSeg } = L.reduce(t.s, a);
              if (review === t.s.review && fixes === t.s.fixes && reviewSeg === t.s.reviewSeg) return false;
              // Where the answer under review was is kept too (the first review frame names it), so a correction missed later still
              // demotes that answer and not a follow-up's.
              this.put({ ...t, s: { ...t.s, segs, fixes, seq, reviewSeg, ...(done ? { review, reviewSince } : {}) } }, t);
              return true;
            }
            if (a.data.turn_id !== o.id) return false;
            if (!['stream_chunk', 'stream_done', 'retry', 'account_rotated', 'tool_call', 'tool_result', 'error', 'agent_done', 'command_committed', 'replay_gap',
              'workflow_start', 'workflow_step_start', 'workflow_step_done', 'workflow_complete'].includes(a.name)) {
              // (only that there was more of it than an error and its end)
              if (t.s.more || !L.reduce(t.s, a).more) return false;
              this.put({ ...t, s: { ...t.s, more: true } }, t);
              return true;
            }
            // The text and its boundaries (rejection, acceptance, carried copies, a cancel's check), with one rule for every late frame;
            // never the turn's outcome or a response's counts (the receipt has them). An error frame also brings itself (the agent's own words
            // for it), its payment failure, or xAI's refusal, on a failed turn; the end frame, that the turn was seen to its end (a cancel's check).
            const r = L.reduce(t.s, a);
            // Both as they are after it: a later error that is neither takes an earlier one's words away.
            const credit = a.name === 'error' && t.s.terminal.state === 'failed' ? { error: r.error, creditFailure: r.creditFailure, refusal: r.refusal } : {};
            this.put({ ...t, s: { ...t.s, ...lateText(r), ...credit, ...(r.more ? { more: true as const } : {}), ...(a.name === 'agent_done' ? { done: r.done } : {}) } }, t);
            return true;
          }
        }
        const s = L.reduce(t.s, a);
        this.put({ ...t, s, ...(s.terminal && !t.s.terminal ? { endedAt: o.now ?? null } : {}) }, t);
        return true;
      }
    }
  }
}

export class Conversations {
  private sessions = new Map<string, ConversationStore>();
  get(account: string, computer: string, realm: string, sid: string): ConversationStore {
    const key = JSON.stringify([account, computer, realm, sid]);
    const store = this.sessions.get(key) ?? new ConversationStore(sid, () => this.prune());
    this.sessions.delete(key);
    this.sessions.set(key, store);
    this.prune(store);
    return store;
  }
  private sizes = new WeakMap<Transcript, number>();
  // Limit the serialized size and number of idle transcripts independently
  // from the unique operations and from the marker against stale previews.
  private prune(opening?: ConversationStore): void {
    let kept = opening ? 1 : 0, bytes = 0;
    for (const old of [...this.sessions.values()].reverse()) {
      const saved = old.retainedTranscript;
      if (old === opening || !saved || old.holders) continue;
      const size = this.sizes.get(saved) ?? new TextEncoder().encode(JSON.stringify(saved)).length;
      this.sizes.set(saved, size);
      if (++kept <= 32 && bytes + size <= 32 * 1024 * 1024) { bytes += size; continue; }
      old.releaseTranscript();
    }
  }
  forget(account: string, computer: string, realm: string, sid: string): void {
    const key = JSON.stringify([account, computer, realm, sid]);
    const store = this.sessions.get(key);
    if (store) { store.releaseImages(true); store.deleted = true; store.binding++; }
    this.sessions.delete(key);
  }
  clear(): void {
    for (const s of this.sessions.values()) { s.releaseImages(true); s.binding++; s.deleted = true; }
    this.sessions.clear();
  }
}
