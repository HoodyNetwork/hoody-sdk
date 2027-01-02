// conv.ts: the Ask conversation as data. One conversation is one agent session; each turn is
// one logic.ts AskState (the per-turn reducer), and a follow-up that reaches a running turn
// splits it into chunks. Everything here is pure: the engine (engine.ts) owns the network and the clock and calls
// these functions; the components draw `blocks()`.
//
// Rules:
//   - typed text lives in memory only (UserMsg.text); the store holds references (putConv: session, keys, phase);
//   - a send whose outcome is unknown keeps its key and text, and Check status repeats exactly that;
//   - only the text after a turn's last tool call is its reply; earlier text is a Note row in the trail.
import { chatTitle } from '@kit/ask';
import { deliveries, endedBy, replyBody } from '@kit/agent/messageText';
import { notesOf } from '@kit/agent/things/calls.pure';
import type { Img, TextFile } from './attach';
import { addEdit, editOf, settleEdit, turnFiles } from './edits';
import type { Saved } from './saved';
import * as L from './logic';
import type { AskRecord, AskState, AskStore, Step } from './logic';
import { callFacts, logsAsked } from './ranFacts';
import { answerSeg, runAt, savedRun, savesFlow, type RunView } from './run';

export type SendState = 'sending' | 'unknown' | 'queued' | 'sent' | 'notSent' | 'refused' | 'superseded';
/** How a message is sent: the session's first turn (create, then turns), a turn on an idle session, or a command
 *  read by a running turn at its next step. */
export type Via = 'create' | 'turn' | 'command';

export interface UserMsg {
  /** Which visit turn preceded a message that has no destination yet. */
  afterTurn?: string | null;
  id: string;
  text: string;
  at: number;
  key: string;
  via: Via;
  /** When it took along the open thing its context names (kit askAboutEnded): checked again at dispatch. In memory only. */
  pageAt?: number;
  /** The question this message replaces. In memory only, checked again at dispatch. */
  skipQuestion?: { id: string; generation: number };
  /** An explicit card decline cannot turn into an ordinary message on retry. */
  decline?: true;
  /** The first message of a page's start with choices of its own (Strict, a folder, an agent): never carried into another chat, which
   *  would not have them. In memory only. */
  ownChoices?: true;
  /** Such a start, not sent, in a chat that another message made: the chat does not have its choices, so it is never sent here. In
   *  memory only. */
  otherChat?: true;
  /** Unused or refused admission replaced by a waiting command during this send. */
  replaces?: string;
  turnEnd?: true;
  state: SendState;
  /** Only on a row as it is drawn (blocks): the turn this sent message began has ended. `away`: the agent never took it in
   *  (L.turnedAway), so its words stand nowhere else. `ended`: the row has no words, and no read of the record brings them. */
  over?: 'away' | 'ended';
  /** Turned away, and its words and files are back at the message box: offered once. In memory only. */
  back?: true;
  turnId: string | null;
  commandId: string | null;
  /** A strings key: why it was not sent (refused/notSent). */
  reason: string;
  /** Not sent because the model does not have the thinking level it was to start with: the levels it takes, where the agent named them. In
   *  memory only. */
  level?: { readonly efforts?: readonly string[] };
  /** Images and text files sent with it, in memory only: a retry sends these same bytes. */
  imgs?: Img[];
  files?: TextFile[];
  /** Pictures the agent's record holds for this message (a reopened chat): never bytes, only what names them there. */
  pics?: HistPic[];
  /** A row a reload left whose turn request carried files (the record's wf): its key never takes retyped text. */
  lostFiles?: true;
  /** Sent with "Auto-approve this reply" (`?policy=auto_approve` on its turn). Fixed when its key is born and kept with it:
   *  every request under that key carries it, and a row that cannot go as a turn is not sent at all. In memory only. */
  auto?: true;
  /** A queued follow-up the person pressed Edit or Remove on (in memory only). `sending`: the request to take it back is on its way.
   *  `unknown`: its answer was lost; only a read (Check status) can tell. `taken`: the agent already had it, so it was not taken back.
   *  `off`: this agent cannot take this message back. `closed`: the chat ended first. Absent: Edit and Remove are on offer. */
  wd?: 'sending' | 'unknown' | 'taken' | 'off' | 'closed';
}

// The agent's own line after a restart, with which it goes on with the message it had not answered. It carries no mark, so it is told
// exactly as the agent tells it itself (IsContinueNote): the whole text is this sentence, or the answered question follows it at once.
const RESTART_NOTE = '[The agent restarted before it finished its reply. Answer the message above.]';
const RESTART_ASKED = '\nBefore the restart you asked the user: ';
export const isRestartNote = (text: unknown): boolean =>
  typeof text === 'string' && (text === RESTART_NOTE || text.startsWith(RESTART_NOTE + RESTART_ASKED));
const RESTART_ANSWERED = '\nThe user has answered: ';
/** The questions such a line carries, each with the person's answer. In a chat of another program's agent the record holds the answer
 *  nowhere else, so it is always drawn; a part that can't be told apart is given whole as the answer. */
export const restartAnswers = (note: string): { question: string; answer: string }[] =>
  note.slice(RESTART_NOTE.length).split(RESTART_ASKED).slice(1).map((x) => {
    const at = x.indexOf(RESTART_ANSWERED);
    return at < 0 ? { question: '', answer: x.trim() } : { question: x.slice(0, at).trim(), answer: x.slice(at + RESTART_ANSWERED.length).trim() };
  });

/** A follow-up committed into a running turn: the turn's steps from `step` and segments from `seg` follow it. */
/** Where a follow-up joined its turn: after `step` steps and `seg` reply segments, and (`dec`) after that many decided cards. */
export interface Mark { run?: RunView; unsupported?: true; restarted?: true; commands?: readonly string[]; user: string; step: number; seg: number; dec?: number;
  /** Committed after the turn ended (a replay or a receipt told it late): where it reached the turn is not known, so it cuts nothing;
   *  its message is drawn just before the turn's final answer. */
  late?: true }
/** A decided card, folded to one line where it was decided (after `step` steps of its turn). An answered question: `text` is its
 *  question, `answer` the listed option sent, `typed` an answer the person wrote (never kept: it may hold a secret), `more` how many
 *  further questions the card asked. `notUsed`: an answer sent from here that the agent did not take, the question was already
 *  answered; `text` is its question alone. */
export interface Decided { step: number; kind: 'once' | 'session' | 'deny' | 'answered' | 'declined' | 'elsewhere' | 'notUsed'; tool: string; text: string; answer?: string; typed?: true; more?: number }

export interface TurnBlock {
  /** Command ids that supplied the initial prompt, in commit order. */
  batch?: readonly string[];
  /** A single-command receipt names the destination, but cannot enumerate the other senders. */
  awaitingBatch?: boolean;
  /** A passive command turn follows the turn that received its prompt. */
  afterTurn?: string | null;
  recovered?: boolean;
  superseded?: true;
  retryNote?: 'ask.retrySuperseded' | 'ask.retryBusy' | 'ask.retryUnavailable' | 'ask.queuedNext.pageEnded';
  blind?: { since: number; incarnation: string | null };
  /** An operation with its own receipt, outside the active execution. */
  background?: boolean;
  s: AskState;
  /** The messages of this turn, in order: its prompt first, then follow-ups that reached it. */
  users: string[];
  /** Started without its prompt (another client's or a command's turn, an adopted one): `users` holds only follow-ups. */
  noPrompt?: true;
  marks: Mark[];
  decided: Decided[];
  startedAt: number | null;
  endedAt: number | null;
  /** Rebuilt from the transcript: no outcome line, no live state. */
  history: boolean;
  /** The agent put this turn to sleep with its approval still open. */
  slept?: true;
  /** History only: this turn's 0-based index in the transcript's turn_boundaries (what fork and trim take), set only when the turn's own
   *  boundary lies inside it (a transcript whose turns and boundaries disagree names no turn). */
  idx?: number;
  /** With `idx`: the boundary (the message index that ends the turn) the page read for it, which a fork re-reads at press. */
  pin?: number;
  /** History only: the agent's summary of the conversation before this turn (it compacted its context and keeps the summary
   *  in place of the earlier messages). Drawn above the turn as a note, never as a message of the person's. */
  summary?: string;
  /** History only, the last turn: the record says its turn failed, but the agent's turn list could not confirm that
   *  this is that turn (its two reads disagreed, or one failed). Neither failed nor done is shown: Check again. */
  unsure?: true;
  /** This turn was started by a review's findings a person asked to have fixed (the review machinery's message, never the person's). */
  reviewFix?: true;
  /** With `reviewFix`: no review started it, the agent did, after a restart in the middle of its reply (isRestartNote). */
  restarted?: true;
  /** History only: a turn of the saved progress (after the last turn boundary): it may still be running, so an answer a correction
   *  followed is not known to be its last. */
  open?: true;
  /** This visit only: how many closed turns saved history held when the turn started here (absent: not known). The saved record
   *  can hold this turn only after those (foldedTurns). */
  savedBase?: number;
}

export interface Conv {
  /** Saved records never participate in request, gate or receipt lookup. */
  saved?: Saved;
  /** The reports of turns' own reviews as the agent keeps them, by turn id: the record itself has no word of a review. */
  savedReviews?: ReadonlyMap<string, L.AskState['review'] & object>;
  /** xAI's refusals of the person's Grok sign-in by turn id, as one code each (core's grokCode), from the session's list of turns: the
   *  record itself holds only a general code. */
  refusals?: ReadonlyMap<string, string>;
  observed?: boolean;
  unnamedBusy?: boolean;
  rewritePending?: boolean;
  trimUnknown?: object;
  shorter?: boolean;
  updated?: object;
  /** Open progress already visible when a new prompt was dispatched. */
  priorProgress?: { blocks: Block[]; end: number };
  memory?: boolean;
  notices?: Block[];
  sid: string | null;
  users: Record<string, UserMsg>;
  turns: TurnBlock[];
  /** The conversation was read back with no turn to carry the note, and its last turn's outcome could not be told
   *  (see TurnBlock.unsure): the note shows on its own. */
  unsure?: true;
  /** Messages not attached to a turn yet (sending, unknown, queued, refused), in send order. */
  loose: string[];
  /** Some earlier steps are no longer available (the replay did not reach the turn's start). */
  gapTop: boolean;
}

/** Creates the starting conversation state for a session. */
export function emptyConv(sid: string | null = null): Conv {
  return { sid, users: {}, turns: [], loose: [], gapTop: false };
}

/** Finds the turn that currently owns the conversation. */
export function current(c: Conv): TurnBlock | null {
  return c.turns.length ? (c.turns[c.turns.length - 1] as TurnBlock) : null;
}

/** A turn still runs (it has not reached its receipt's terminal state). */
export function running(t: TurnBlock | null): boolean {
  return !!t && !t.background && !t.history && !t.s.terminal && !t.s.done && !t.s.discarded;
}

/** Which call a new message takes now. */
export function routeFor(c: Conv): Via {
  if (!c.sid) return 'create';
  const t = current(c);
  return running(t) && !!t?.s.turnId && !t.s.done && !t.s.discarded ? 'command' : 'turn';
}

/** Another message may be sent now: nothing of ours is still in flight or of unknown outcome, loose or the
 *  prompt of a turn the agent has not named yet. A text-less unknown row (a reload lost its text) does not hold
 *  Send: for a first message or turn the next message is its retyped text, under its key (engine send); a
 *  follow-up row never takes new text (it is read back by its command id, or dismissed). */
export function canSendMore(c: Conv): boolean {
  return sendHeldBy(c) === null;
}

/** What holds the next message back: an earlier one still going out (`sending`), or one that may have reached the agent and
 *  needs its Check again (`unknown`, which wins: it never settles by waiting); null when nothing does (canSendMore). */
export function sendHeldBy(c: Conv): 'sending' | 'unknown' | null {
  const heldBy = (id: string): 'sending' | 'unknown' | null => {
    const u = c.users[id];
    return !u ? null : u.state === 'sending' ? 'sending' : u.state === 'unknown' && !!u.text ? 'unknown' : null;
  };
  const t = current(c);
  const ids = [...c.loose, ...(t && running(t) && !t.s.turnId ? t.users : [])];
  let held: 'sending' | 'unknown' | null = null;
  for (const id of ids) {
    const h = heldBy(id);
    if (h === 'unknown') return 'unknown';
    if (h) held = h;
  }
  return held;
}

// ---- turns ----

/** Starts a turn for message `user` (null for a turn another client or a command started). */
export function addTurn(c: Conv, o: { turnId?: string | null; user?: string | null; loose?: boolean; now: number }): Conv {
  const prev = current(c);
  const s = prev ? L.nextTurn(prev.s, { turnId: o.turnId, loose: o.loose }) : L.initial({ turnId: o.turnId, loose: o.loose });
  const users = o.user ? [o.user] : [];
  // A chat not created yet has no saved turn before this one.
  const savedBase = c.saved ? c.saved.turns.length : c.sid ? undefined : 0;
  const t: TurnBlock = { s, users, marks: [], decided: [], startedAt: o.now, endedAt: null, history: false, ...(o.user ? {} : { noPrompt: true as const }),
    ...(savedBase === undefined ? {} : { savedBase }) };
  const priorProgress = o.user && c.saved?.progress.length
    ? { blocks: c.saved.progress, end: c.saved.body.messages.length - 1 } : c.priorProgress;
  return { ...c, priorProgress, turns: [...c.turns, t], loose: o.user ? c.loose.filter((x) => x !== o.user) : c.loose };
}

/** Applies a reducer action to the current turn. */
export function onTurn(c: Conv, a: L.Action, now?: number): Conv {
  const t = current(c);
  if (!t || t.history) return c;
  const s = L.reduce(t.s, a);
  if (s === t.s) return c;
  const nt: TurnBlock = { ...t, s };
  if (s.terminal && !t.s.terminal) nt.endedAt = now ?? null;
  return { ...c, turns: [...c.turns.slice(0, -1), nt] };
}

/** Updates a user message by its stable id. */
export function patchUser(c: Conv, id: string, p: Partial<UserMsg>): Conv {
  const u = c.users[id];
  if (!u) return c;
  // The refused level belongs to the reason it was given with: another reason stands without it.
  return { ...c, users: { ...c.users, [id]: { ...u, ...(u.level && p.reason !== undefined ? { level: undefined } : {}), ...p } } };
}

/** Adds a user message to the conversation. */
export function addUser(c: Conv, u: UserMsg): Conv {
  return { ...c, users: { ...c.users, [u.id]: { ...u, afterTurn: current(c)?.s.turnId ?? null } }, loose: [...c.loose, u.id] };
}

/** A follow-up reached the running turn (receipt how next_step, or event.command_committed): it is attached
 *  where the turn stands now. `late`: placed by its request's receipt, not its frame (a turn that ended then is not split). */
export function commitIntoTurn(c: Conv, id: string, o: { late?: boolean } = {}): Conv {
  const t = current(c);
  if (!t || !c.users[id] || t.users.includes(id)) return c;
  // (placed late, by its request's receipt, not its frame, after the turn ended: the turn's text is whole, and a split there would
  // make its final answer an earlier part; a frame, live or replayed, places it in the stream's order, so it splits there)
  if (o.late && (t.s.terminal || t.s.done)) {
    const late: Mark = { user: id, step: t.s.stepsTotal, seg: t.s.segs.length - 1, dec: t.decided.length, late: true };
    const lt: TurnBlock = { ...t, users: [...t.users, id], marks: [...t.marks, late] };
    return { ...patchUser({ ...c, turns: [...c.turns.slice(0, -1), lt] }, id, { state: 'sent', turnId: t.s.turnId }), loose: c.loose.filter((x) => x !== id) };
  }
  const s = L.reduce(t.s, { type: 'split' });
  // A card decided before the follow-up reached the turn (a message queued while an approval waited reaches it only once the
  // approval is answered) stays above it: the decision is the earlier turn's, never an answer to the message.
  const mark: Mark = { user: id, step: s.stepsTotal, seg: s.segs.length - 1, dec: t.decided.length };
  const nt: TurnBlock = { ...t, s, users: [...t.users, id], marks: [...t.marks, mark] };
  return { ...patchUser({ ...c, turns: [...c.turns.slice(0, -1), nt] }, id, { state: 'sent', turnId: t.s.turnId }), loose: c.loose.filter((x) => x !== id) };
}

/** Records a completed gate decision with its step. */
export function addDecided(c: Conv, d: Omit<Decided, 'step'>): Conv {
  const t = current(c);
  if (!t) return c;
  const nt: TurnBlock = { ...t, decided: [...t.decided, { ...d, step: t.s.stepsTotal }] };
  return { ...c, turns: [...c.turns.slice(0, -1), nt] };
}

/** The frame's command fields, for event.command_committed / event.command_settled (the reducer ignores them). A committed frame
 *  is a settlement only with the fields a commit carries (the turn it reached and how): one that lacks either is not read (null), so
 *  neither the row nor the journal treats it as settled, and the row stays recoverable by its id. */
export function commandFrame(name: string, data: unknown): { kind: 'committed' | 'settled'; ids: string[]; turnId: string; how: string; state: string; reason: string } | null {
  if (name !== 'command_committed' && name !== 'command_settled') return null;
  if (!L.isObj(data) || !L.isObj(data.event) || data.event.type !== 'event.' + name) return null;
  const d = L.isObj(data.event.data) ? data.event.data : {};
  const ids = Array.isArray(d.command_ids) ? (d.command_ids as unknown[]).filter((x): x is string => L.seg(x)) : [];
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  if (name === 'command_committed' && (!L.seg(d.turn_id) || (d.how !== 'next_step' && d.how !== 'new_turn'))) return null;
  return { kind: name === 'command_committed' ? 'committed' : 'settled', ids, turnId: L.seg(d.turn_id) ? d.turn_id : '', how: str(d.how), state: str(d.state), reason: str(d.reason) };
}

// ---- history (GET /sessions/{id}/transcript) ----

const PATH_KEYS = ['path', 'file_path', 'filepath', 'file', 'dir', 'directory'];
function summaryOf(name: string, input: unknown): string {
  if (!L.isObj(input)) return '';
  // As the agent's own line for this step (SummarizeToolInput): it is also what names the helper on its approvals.
  if (name === 'spawn_agent') {
    const type = typeof input.agent_type === 'string' && input.agent_type ? input.agent_type : 'general';
    const prompt = [...(typeof input.prompt === 'string' ? input.prompt : '')];
    return `${type}${input.background === true ? ' (background)' : ''}: ${prompt.slice(0, 60).join('')}${prompt.length > 60 ? '...' : ''}`;
  }
  if (typeof input.command === 'string' && /bash|shell|exec/i.test(name)) return '$ ' + input.command;
  // What a search looked for, as the agent's own line says it: the folder it looked in is the same for every search.
  if (name === 'grep' && typeof input.pattern === 'string') return input.pattern;
  if (name === 'glob_files' && typeof input.pattern === 'string') return input.pattern + (typeof input.path === 'string' && input.path ? ` in ${input.path}` : '');
  for (const k of PATH_KEYS) if (typeof input[k] === 'string') return input[k] as string;
  if (typeof input.pattern === 'string') return input.pattern;
  if (typeof input.url === 'string') return input.url;
  if (typeof input.query === 'string') return input.query;
  return logsAsked(name, input);
}

// The prefix is ordinary text on the wire.
export const COMPACTION_SUMMARY_PREFIX = '[Summary of earlier conversation, compacted to save context]\n\n';

/**
 * The conversation's finished turns from its transcript, oldest first. A message with a user text block starts a
 * user entry; assistant text goes into the reply segments, a tool_use is a step (closing the segment before it),
 * and a tool_result settles its step. `liveTail`: the messages after the last turn boundary (a turn still running)
 * are left out, because the replay rebuilds that turn.
 */
export function historyFrom(body: unknown, o: { liveTail: boolean; idOf: (i: number) => string; at: number; uncertain?: boolean; open?: boolean }): { users: UserMsg[]; turns: TurnBlock[]; unsure?: true } {
  const ms = L.isObj(body) && Array.isArray(body.messages) ? (body.messages as unknown[]) : [];
  const bounds = L.isObj(body) && Array.isArray(body.turn_boundaries) ? (body.turn_boundaries as unknown[]).filter((x): x is number => typeof x === 'number' && Number.isInteger(x)) : [];
  const lastEnd = bounds.reduce((m, b) => Math.max(m, b), -1);
  const users: UserMsg[] = [];
  const turns: TurnBlock[] = [];
  const starts: number[] = [];
  let t: TurnBlock | null = null;
  let tStart = 0;
  const ends = new Set(bounds);
  let closedAt = -1;
  // A message of the person's at index i: a new turn, or a follow-up inside the current one.
  const person = (i: number, blocks: Record<string, unknown>[], said: string): void => {
    const raw = said;
    for (const b of blocks) if (b.kind === 'tool_result' && t) settle(t.s, b);
    const { text, pics } = historyPics(raw, blocks);
    if (!text && !pics.length) return;
    if (!pics.length && text.startsWith(COMPACTION_SUMMARY_PREFIX)) {
      const s = L.initial();
      s.terminal = { state: 'completed', code: '', retryAt: null, effects: false };
      t = { s, summary: text, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: true };
      tStart = i;
      starts.push(i);
      turns.push(t);
      return;
    }
    const u: UserMsg = { id: o.idOf(users.length), text, at: o.at, key: '', via: 'turn', state: 'sent', turnId: null, commandId: null, reason: '', ...(pics.length ? { pics } : {}) };
    users.push(u);
    if (t && bounds.length && closedAt < tStart) {
      // a follow-up inside the same turn
      const cur: TurnBlock = t;
      const s = L.reduce(cur.s, { type: 'split' });
      t = { ...cur, s, users: [...cur.users, u.id], marks: [...cur.marks, { user: u.id, step: s.stepsTotal, seg: s.segs.length - 1 }] };
      turns[turns.length - 1] = t;
    } else {
      const s = L.initial();
      s.terminal = { state: 'completed', code: '', retryAt: null, effects: false };
      t = { s, users: [u.id], marks: [], decided: [], startedAt: null, endedAt: null, history: true };
      tStart = i;
      starts.push(i);
      turns.push(t);
    }
  };
  const begin = (i: number): TurnBlock => {
    const s = L.initial();
    s.terminal = { state: 'completed', code: '', retryAt: null, effects: false };
    const next: TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: true };
    turns.push(next);
    starts.push(i);
    tStart = i;
    return next;
  };
  const end = o.liveTail ? lastEnd + 1 : ms.length;
  for (let i = 0; i < end && i < ms.length; i++) {
    if (ends.has(i - 1)) closedAt = i - 1;
    const m = ms[i];
    if (!L.isObj(m) || !Array.isArray(m.blocks)) continue;
    const blocks = (m.blocks as unknown[]).filter(L.isObj);
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    if (m.role === 'user' && typeof m.provenance === 'string' && m.provenance !== '') {
      // Written by the agent's own review machinery (provenance auto_review, turn_check, or one this Hub does not know): never the
      // person's words. Inside a turn it splits the answer before it from the answer after (the turn's answer is the later one);
      // after a closed turn it starts a turn of its own (the findings of a review a person asked to have fixed).
      for (const b of blocks) if (b.kind === 'tool_result' && t) settle(t.s, b);
      if (t && (!bounds.length || closedAt < tStart)) {
        L.markFix(t.s, m.provenance === 'auto_review' ? 'review' : 'other');
      } else {
        t = begin(i);
        t.reviewFix = true;
      }
      continue;
    }
    if (m.role === 'user' && blocks.length === 1 && blocks[0]!.kind === 'text' && isRestartNote(blocks[0]!.text)) {
      // The agent's own line after a restart: one quiet line, never the person's message.
      if (t && (!bounds.length || closedAt < tStart)) {
        const s = t.s;
        if (s.segs.at(-1)) s.segs.push('');
        t.marks.push({ user: '', step: s.stepsTotal, seg: s.segs.length - 1, restarted: true });
      } else {
        t = begin(i);
        t.reviewFix = true;
        t.restarted = true;
      }
      // A question it had asked before the restart is the agent's text, the answer the person's own message.
      for (const { question, answer } of restartAnswers(blocks[0]!.text as string)) {
        const s: AskState = t!.s;
        if (question) {
          if (s.segs.at(-1)) s.segs.push('');
          s.segs[s.segs.length - 1] = question;
        }
        person(i, [], answer);
      }
      continue;
    }
    const saved = savedRun(ms, i);
    if (saved) {
      // The agent's own note of a workflow run and its fixed answer: a turn of its own, one line with what else the note tells folded
      // under it, nothing the person or the agent said. (Where the record cut no turn before it, a turn that broke off, it stands at
      // that turn's end: the turns keep to their boundaries.)
      if (!t || !bounds.length || closedAt >= tStart) t = begin(i);
      const s = t.s;
      if (s.segs.at(-1)) s.segs.push('');
      const seg = s.segs.length - 1;
      s.segs[seg] = saved.rest;
      s.runs = [...s.runs, runAt(saved.run, seg, s.stepsTotal, [[seg, seg]])];
      i++;
      continue;
    }
    if (m.role === 'user') {
      // Unknown content is a notice between runs of authored words. Never
      // put the placeholder inside the prompt or move a picture past it.
      let start = 0;
      for (let j = 0; j <= blocks.length; j++) {
        if (j < blocks.length && blocks[j]!.kind !== 'unsupported') continue;
        const part = blocks.slice(start, j);
        const said = part.filter(b => b.kind === 'text' && typeof b.text === 'string').map(b => b.text).join('\n');
        person(i, part, said);
        if (j < blocks.length) {
          if (!t || closedAt >= tStart) t = begin(i);
          const s = t.s;
          if (s.segs.at(-1)) s.segs.push('');
          t.marks.push({ user: '', step: s.stepsTotal, seg: s.segs.length - 1, unsupported: true });
        }
        start = j + 1;
      }
      continue;
    }
    if (!t || closedAt >= tStart) t = begin(i);
    for (const b of blocks) {
      if (b.kind === 'text' && typeof b.text === 'string') {
        const s = t.s;
        s.segs[s.segs.length - 1] += b.text;
        s.replyLen += b.text.length;
      } else if (b.kind === 'unsupported') {
        const s = t.s;
        if (s.segs.at(-1)) s.segs.push('');
        t.marks.push({ user: '', step: s.stepsTotal, seg: s.segs.length - 1, unsupported: true });
      } else if (b.kind === 'tool_use') {
        const s = t.s, name = typeof b.tool_name === 'string' ? b.tool_name : '';
        if (s.segs[s.segs.length - 1] !== '') s.segs.push('');
        const id = typeof b.tool_id === 'string' ? b.tool_id : '';
        s.steps.push({ id, name, summary: summaryOf(name, b.input), ok: null, n: s.stepsTotal, seg: s.segs.length - 1, ...savesFlow(name, b.input), ...callFacts(name, b.input), ...notesOf(name, b.input) });
        s.stepsTotal++;
        const e = editOf(id, name, b.input);
        if (e) addEdit(s, e);
        if (s.steps.length > 200) s.steps.shift();
      } else if (b.kind === 'tool_result') settle(t.s, b);
    }
  }
  // The turn index fork and trim take is the turn's place among the boundaries: named only for a turn whose own boundary lies inside it.
  // (Boundaries are ascending; a turn is the messages from its first user text to the next turn's.)
  const sorted = bounds.every((b, i) => i === 0 || b >= (bounds[i - 1] as number));
  if (sorted) {
    turns.forEach((tb, i) => {
      const b = bounds[i];
      if (b !== undefined && b >= (starts[i] as number) && (i + 1 >= starts.length || b < (starts[i + 1] as number))) { tb.idx = i; tb.pin = b; }
    });
  }
  if (o.open) for (const tb of turns) tb.open = true;
  if (o.uncertain && !o.liveTail) {
    const last = turns.at(-1);
    if (last) last.unsure = true;
    else return { users, turns, unsure: true };
  }
  return { users, turns };
}
function settle(s: AskState, b: Record<string, unknown>): void {
  if (typeof b.tool_id === 'string') settleEdit(s, b.tool_id, L.resultOf(b));
  for (let i = s.steps.length - 1; i >= 0; i--) {
    const st = s.steps[i] as Step;
    if (st.id && st.id === b.tool_id) { s.steps[i] = { ...st, ...L.endOfStep(st, b) }; return; }
  }
}

// ---- what the column draws ----

export interface TrailRow { k: 'step'; step: Step }
export interface NoteRow { k: 'note'; text: string }
export type Row = TrailRow | NoteRow;

export type Block = { area?: 'current' | 'recent' | 'pending'; operation?: string } & (
  | { k: 'notice'; key: string; label: NonNullable<TurnBlock['retryNote']> | 'ask.unsupportedItem' | 'ask.visit' | 'ask.visitHelp' | 'ask.visitOnly' | 'ask.visitRunning' | 'ask.shorter' | 'ask.historyUpdated' | 'ask.savedProgress' | 'ask.historyChanged' | 'ask.trimUnknown' | 'ask.gap' | 'ask.missedPart' | 'ask.effects' | 'ask.savedHistory' | 'ask.recovered' | 'ask.reviewCorrected' | 'ask.reviewChecked' | 'ask.reviewSentFindings' | 'ask.reviewNoAnswer' | 'ask.reviewAnswerMissing' | 'ask.rejectedWithheld' | 'ask.uncheckedWithheld' | 'ask.reviewFix' | 'ask.restarted' }
  | { k: 'user'; key: string; msg: UserMsg }
  | { k: 'trail'; key: string; rows: Row[]; total: number; shown: number; live: Step | null; failed: boolean; unknown: boolean; done: boolean; ms: number | null;
      /** A person refused one of its steps (never counted as failed). */
      denied?: true;
      /** Under a workflow run's line, no tool step in it: only what the run wrote. */
      output?: true }
  | { k: 'reply'; key: string; text: string; streaming: boolean; cut: boolean; cost: number | null; at: number | null; final: boolean; turn?: number;
      /** A saved turn that xAI refused (Conv.refusals): its code, in place of the general one the text ends with. */
      refused?: string;
      /** The final chunk of a finished turn only: how many files the turn's edit tools changed (or may have), a count, never the list. */
      files?: number;
      /** The turn's own automatic review runs: this answer may still be replaced (event.auto_review `answer: provisional`). */
      underReview?: true;
      /** Its turn has not ended (no receipt, no end frame), or it is saved progress that may still be running (TurnBlock.open): every
       *  part of it, whatever the caret shows (an earlier part before a follow-up, a background turn's reply, a reply drawn while an
       *  approval waits). Never a finished answer: nothing copies it or its code as one, and an export marks it unfinished. */
      unfinished?: true }
  | { k: 'decided'; key: string; d: Decided }
  /** `unstarted`: an interrupted turn whose message the agent never began to work on (L.Terminal), and nothing here says otherwise. */
  | { k: 'outcome'; key: string; state: L.Terminal['state']; code: string; retryAt: string | null; effects: boolean; retry: string | null; creditProvider?: L.AskState['creditFailure']; unstarted?: true; turn?: number;
      /** The agent's own sentence for this failure (AskState.error `said`). */
      said?: string }
  | { k: 'error'; key: string; code: string; retryAt: string | null; said?: string }
  | { k: 'unsure'; key: string }
  /** The running turn's Stop got no answer and the turn never showed it ended (AskState.stopUnsure): may have gone through, Check again. */
  | { k: 'stopUnsure'; key: string }
  /** Hooks held a step: the trust card, once, after the last turn with such a step. */
  | { k: 'hooks'; key: string }
  /** The agent's summary of the conversation before this turn (TurnBlock.summary). */
  | { k: 'summary'; key: string; text: string }
  /** A workflow run, where it began in its turn (AskState.runs): its step while it runs, then how it ended. */
  | { k: 'run'; key: string; run: RunView }
  // A workflow a step above it saved (by name): the way to it.
  | { k: 'flow'; key: string; name: string }
  /** The automatic review of the turn's work (AskState.review), under its reply: the step that runs, then the report. `since`: when
   *  this page saw it start (null: it did not). */
  | { k: 'review'; key: string; review: L.AskState['review'] & object; since: number | null; lost?: true });

export const SHOW_STEPS = 5;

/** Retry a combined prompt only when the entire message is available here. */
export function retryText(c: Conv, turn: TurnBlock): string | undefined {
  if (turn.awaitingBatch) return;
  const first = c.users[turn.users[0] ?? ''];
  if (!turn.batch || turn.batch.length === 1 && first?.commandId === turn.batch[0]) return first?.text;
  const rows = turn.batch.map(id => c.users[turn.users.find(key => c.users[key]?.commandId === id) ?? '']);
  if (!rows.every(u => u?.key && u.text && u.state === 'sent' && !u.decline && !u.lostFiles &&
    !u.pics?.length && !u.files?.length && !u.imgs?.length)) return;
  const text = rows.map(u => u!.text).join('\n\n');
  return L.checkText(text) ? undefined : text;
}

/** A /compact is an order, not a message: nothing of it is ever saved, and its summary may have been asked for when it failed. */
const isAway = (c: Conv, t: TurnBlock): boolean => !t.history && !t.blind && L.turnedAway(t.s) && !t.users.some((id) => /^\s*\/compact\b/.test(c.users[id]?.text ?? ''));
/** Whether the agent turned this message away with its turn (UserMsg `over`). */
export const wentAway = (c: Conv, u: UserMsg): boolean => u.state === 'sent' && c.turns.some((t) => t.users.includes(u.id) && isAway(c, t));
/** Whether a message the agent turned away is over: a later turn of this visit is answered. Saved history never holds it, so it would stand
 *  below that answer for good. It stays while its words or files are only here. */
const pastAway = (c: Conv, ti: number): boolean => isAway(c, c.turns[ti]!) && c.turns.slice(ti + 1).some((t) => t.s.terminal?.state === 'completed') &&
  c.turns[ti]!.users.every((id) => { const u = c.users[id]; return !u || u.back || !(u.text || u.files?.length || u.imgs?.length); });

/** Checks whether the conversation allows a retry. */
export function retryable(user: UserMsg, turn: TurnBlock): boolean {
  return !turn.history && !!user.key && !!user.turnId && user.turnId === turn.s.turnId && turn.users[0] === user.id &&
    user.state === 'sent' && !user.lostFiles && !user.pics?.length && !user.decline &&
    !!(user.text || user.files?.length || user.imgs?.length) && turn.s.terminal?.state === 'failed';
}

/**
 * The turns of this visit that saved history already draws, so each is drawn once. A turn folds only when it ended completed with
 * nothing the saved copy cannot show (its review, a step hooks held, a decided approval or question, files or pictures sent
 * with it, a message sent into it that the saved copy does not hold), and the record holds it: it says so by the agent's turn id
 * (Saved.proven), or it names that id and tells the same turn (namedSame), or, in a record that names no turn at all (an older agent),
 * the turn is the next saved turn after those saved history held when it started here (savedBase, taken in order) and that saved turn
 * has the same prompt and the same answer. Where the record names its turns a place in it never says whose turn stands there: the same
 * words sent twice, of which the record holds one so far, would both go. A turn still running, or one that ended otherwise (its outcome
 * and Retry are this visit's), stays in this visit; so does every turn while a rewrite (clear, trim, compaction) or a shorter read is
 * unsettled. When unsure, both are drawn.
 */
export function foldedTurns(c: Conv): Set<TurnBlock> {
  const out = new Set<TurnBlock>(), saved = c.saved;
  if (!saved || c.rewritePending || c.shorter || c.trimUnknown) return out;
  const names = !!saved.ids?.some(id => id);
  let next = 0;
  for (const t of c.turns) {
    if (t.history) continue;
    if (!t.s.terminal) break;
    const u = c.users[t.users[0] ?? ''];
    const alone = t.users.length <= 1 && !t.marks.length;
    const plain = t.s.terminal.state === 'completed' && !t.s.review && !t.s.steps.some(s => s.held) && !t.decided.length &&
      !u?.files?.length && !u?.imgs?.length && !u?.pics?.length, fits = plain && alone;
    if (plain && t.s.turnId && (saved.proven?.has(t.s.turnId) || namedSame(c, t)) && (alone || heldInto(c, t))) { out.add(t); continue; }
    if (names || t.savedBase === undefined) continue;
    const at = Math.max(t.savedBase, next), copy = saved.said?.[at];
    next = at + 1;
    const prompt = !t.noPrompt ? u?.text : undefined;
    if (fits && copy && prompt !== undefined && prompt.trim() === copy.prompt.trim() &&
      (t.s.segs.at(-1) ?? '').trim() === copy.answer.trim()) out.add(t);
  }
  return out;
}

/**
 * Whether the record names this turn, once, without proving it, and tells all that this visit shows of it: the question, every word the
 * agent said (before its steps too), the very same steps and the edits. A chat through Claude or another program is like that: the agent
 * names its turns but proves none (Saved.proven is empty). A question whose text is not known here (the page was loaded again since) is
 * not compared. It stays with a workflow run, a correction or a review, when the agent said that output is missing, and without a word.
 */
function namedSame(c: Conv, t: TurnBlock): boolean {
  const s = t.s, copy = namedTurn(c.saved, s.turnId);
  if (copy?.prompt === undefined || !plainState(s) || !plainState(copy.s) || s.hole || s.cut || c.turns.some(x => x !== t && x.s.turnId === s.turnId)) return false;
  // (two messages that waited can begin a turn together: the record's question holds both)
  const asked = t.noPrompt ? [] : delivery(c, t, t.batch, t.users[0] ?? '').drawn.map(id => c.users[id]?.text ?? '');
  // (spaces and line breaks do not count: the page parts two paragraphs around a wait by itself)
  const words = (x: AskState) => x.segs.join('').replace(/\s+/g, ''), all = words(s), theirs = new Set(copy.s.steps.map(x => x.id));
  return !!all && all === words(copy.s) && (!asked.some(w => w.trim()) || tells(asked, copy.prompt)) &&
    s.stepsTotal === copy.s.stepsTotal && s.steps.every(x => x.id && theirs.has(x.id)) && s.edits.length <= copy.s.edits.length;
}

/** One delivery of the agent, as this visit has it. `drawn`: the rows blocks() draws of it, '' for a message without a row here (a Bot's).
 *  `all`: every row that is part of it. The agent's own copy (its echo, a row without a key) stands for the whole delivery while not every
 *  message of it is known here (ConversationStore.join). */
function delivery(c: Conv, t: TurnBlock, commands: readonly string[] | undefined, user: string): { drawn: readonly string[]; all: readonly string[] } {
  const own = (commands ?? []).map(id => t.users.find(key => c.users[key]?.commandId === id) ?? ''), u = c.users[user];
  if (commands && (!u || u.key)) { const rows = u && !own.includes(user) ? [user, ...own] : own; return { drawn: rows, all: rows }; }
  return { drawn: user ? [user] : [], all: user ? [user, ...own] : own };
}
/** Whether a saved message is the delivery with these words. The agent saves what it delivered together as one message, its texts a
 *  blank line apart. '' is a text not known here (a Bot's, or one a reload lost): then each known one must stand in the message, whole
 *  and in this order, with other words where the '' is and only there. */
function tells(words: readonly string[], saved: string): boolean {
  return tellsAs(words, saved) || tellsAs(words.map(spoken), spoken(saved));
}
/** A person's message without the line the agent writes before one that came as a command ("[Message from the user, sent …]"): the row
 *  of this page holds the words as they were typed. Any other text, and one with a part from somebody else, stays as it is. */
function spoken(text: string): string {
  const parts = deliveries(text);
  return parts.length && parts.every((p) => p.sender === 'you' || p.sender === 'viaBot') ? parts.map((p) => p.text).join('\n\n') : text;
}
const sameWords = (a: string, b: string): boolean => a.trim() === b.trim() || spoken(a).trim() === spoken(b).trim();
function tellsAs(words: readonly string[], saved: string): boolean {
  if (words.every(w => w)) return saved.trim() === words.join('\n\n').trim();
  let rest = `\n\n${saved.trim()}\n\n`, gap = false;
  for (const w of words) {
    if (!w) { gap = true; continue; }
    const i = rest.indexOf(`\n\n${w.trim()}\n\n`, gap ? 1 : 0);
    if (i < 0 || !!rest.slice(0, i).trim() !== gap) return false;
    rest = rest.slice(i + w.trim().length + 2);
    gap = false;
  }
  return !!rest.trim() === gap;
}

/**
 * Whether the saved copy of this turn holds every message of it, in their order. A delivery with a text known here is the next saved
 * message that tells it. One without any (the page was loaded again since) needs a saved message of its own before the next known one, or
 * at the end. With one message missing none counts as held: a saved one could then be another's, and a row without text may be the only
 * trace of the one that is missing. Two messages that waited and began the turn together are its question, one saved message too.
 */
function heldInto(c: Conv, t: TurnBlock): boolean {
  const copy = namedTurn(c.saved, t.s.turnId), theirs = copy?.into, left = new Set(t.users);
  if (!theirs || t.s.runs.length) return false;
  const words = (ids: readonly string[]) => ids.map(id => c.users[id]?.text ?? '');
  const sure = (ids: readonly string[]) => ids.every(id => {
    const u = c.users[id];
    return !u || u.state === 'sent' && !u.files?.length && !u.imgs?.length && !u.pics?.length && !u.lostFiles;
  });
  const hold = (ids: readonly string[]) => { for (const id of ids) left.delete(id); };
  if (!t.noPrompt) {
    const first = t.users[0] ?? '', open = delivery(c, t, t.batch, first), one = open.all.every(id => !id || id === first);
    // (one question alone is compared where that matters: foldedTurns, namedSame; without its text here the record must have one)
    if (one ? copy.prompt || !first || words([first])[0] : copy.prompt && sure(open.all) && tells(words(open.drawn), copy.prompt)) hold([first, ...open.all]);
  }
  let at = 0, unknown: (readonly string[])[] = [];
  /** The deliveries without a text have room before this place. */
  const place = (until: number): boolean => { const room = until - at >= unknown.length; unknown.forEach(hold); unknown = []; return room; };
  for (const m of t.marks) {
    if (m.unsupported || m.restarted || m.run) return false;
    const d = delivery(c, t, m.commands, m.user);
    if (!d.all.length) continue;
    if (!sure(d.all)) return false;
    const said = words(d.drawn), from = (i: number) => theirs.findIndex((x, k) => k >= i && tells(said, x));
    if (!said.some(w => w)) { unknown.push(d.all); continue; }
    // (room for the ones before it whose text is not known, when the same words stand in the record again further on)
    let i = from(at + unknown.length);
    if (i < 0) i = from(at);
    if (i < 0 || !place(i)) return false;
    hold(d.all);
    at = i + 1;
  }
  return place(theirs.length) && !left.size;
}

/** The agent's whole reply for a turn that failed before any answer. */
const FAILED_MARK = /^\[response failed: \w+\]$/;
/** A longer message is cut where it is drawn (source.ts userBlock). */
const DRAWN_WHOLE = 8000;
/**
 * Where a failure goes that saved history has gone past, so that it does not stand below a later answer: right after its own saved copy
 * (a place in `out`, whose first `end` blocks are saved history). -1: it stays in this visit. Only the plain case goes: `made`, all
 * that this visit draws of the turn, is one message without files, the agent's mark, and how it ended, with no Retry; the agent names
 * the turn once in the record, with a saved turn behind it; and that saved turn, as it is drawn, is the same message, whole, and the
 * same mark. Its message and mark are then drawn twice and go; the line that says how it ended is what moves. Anything else (a message
 * sent into it, a step, a card, a partial answer, a stop, an older agent that names no turns) stays where it is, drawn twice or not.
 */
function pastFailure(c: Conv, out: readonly Block[], end: number, t: TurnBlock, made: readonly Block[]): number {
  const saved = c.saved, ids = saved?.ids, id = t.s.turnId;
  if (!saved || !ids || !id || t.s.terminal?.state !== 'failed' || c.rewritePending || c.shorter || c.trimUnknown) return -1;
  const mark = made[1]?.k === 'reply' ? made[1].text.trim() : null;
  const asked = made[0], rest = made.slice(mark === null ? 1 : 2), ended = rest.at(-1);
  if (asked?.k !== 'user' || ended?.k !== 'outcome' || ended.retry !== null || (mark !== null && !FAILED_MARK.test(mark))) return -1;
  if (rest.length > 2 || (rest.length === 2 && !(rest[0]!.k === 'notice' && rest[0]!.label === 'ask.effects'))) return -1;
  // (nor one that may be a review's findings: the saved copy does not say so)
  const bare = (m: UserMsg): boolean => m.state === 'sent' && m.reason !== 'ask.maybeReviewFix' && !m.files?.length && !m.imgs?.length && !m.pics?.length && !m.lostFiles;
  const words = asked.msg.text.trim();
  if (!bare(asked.msg) || !words || asked.msg.text.length > DRAWN_WHOLE) return -1;
  // Its saved turn, by the boundary that names it (`idx`: that boundary lies inside this very turn).
  const n = ids.indexOf(id), turn = saved.turns[n];
  if (!turn || turn.idx !== n || ids.lastIndexOf(id) !== n || n === saved.turns.length - 1 || c.turns.some(x => x !== t && x.s.turnId === id)) return -1;
  if (turn.users.length !== 1 || turn.marks.length || turn.s.steps.length || !plainState(turn.s) || turn.s.segs.join('').trim() !== (mark ?? '')) return -1;
  const at = out.findIndex((b, i) => i < end && b.key === 'saved-u' + turn.users[0]), copy = out[at], reply = out[at + 1];
  if (copy?.k !== 'user' || !bare(copy.msg) || copy.msg.text.length > DRAWN_WHOLE || copy.msg.text.trim() !== words) return -1;
  if (mark === null) return at + 1;
  return at + 1 < end && reply?.k === 'reply' && reply.text.trim() === mark ? at + 2 : -1;
}

/** What the saved record holds as the answer of turn `turnId` (the text after its last tool call; '' when it ends in one), when the
 *  read proves the record holds that turn as the agent saved it (Saved.proven, Saved.ids); undefined otherwise. The agent saves only
 *  accepted text, so this settles an answer the page could not check. */
export function savedAnswer(saved: Saved | undefined, turnId: string | null): string | undefined {
  const turn = savedTurn(saved, turnId);
  return turn && (turn.s.segs.at(-1) ?? '');
}
/** A saved turn as the record tells it: its text in parts, cut at its steps as a live turn's (AskState.segs, the answer is the last
 *  one), and the steps. `plain`: one prompt at most and nothing that parts it but its steps, so it can stand for the live turn. */
interface SavedTurn { s: AskState; plain: boolean;
  /** The span holds this one turn and nothing else, also when a correction or a message sent into it parts it. */
  single: boolean;
  /** Its prompt ('' for a turn started without one); not known when the span holds more than one turn. */
  prompt?: string;
  /** The messages sent into it while it ran, after its prompt; none known when the span holds more than one turn. */
  into?: readonly string[] }
/** The saved turn the record proves (Saved.proven). */
function savedTurn(saved: Saved | undefined, turnId: string | null): SavedTurn | undefined {
  return turnId && saved?.proven?.has(turnId) ? namedTurn(saved, turnId) : undefined;
}
/** The saved turn the record names, proven or not. */
function namedTurn(saved: Saved | undefined, turnId: string | null): SavedTurn | undefined {
  if (!saved || !turnId || !saved.ids) return undefined;
  let turns = savedTurnsOf.get(saved);
  if (!turns) { turns = savedTurns(saved); savedTurnsOf.set(saved, turns); }
  return turns.get(turnId) ?? undefined;
}
const savedTurnsOf = new WeakMap<Saved, ReadonlyMap<string, SavedTurn | null>>();
/** Each turn id's own turn: the last one of the messages its own boundary closes (from the boundary before it), read alone. An id
 *  that names more than one boundary, or a boundary that closes no message (an empty turn: boundaries may repeat, or be -1), has
 *  none (null): the answers projected for the whole record can be fewer than the boundaries, so a position never stands for a turn. */
function savedTurns(saved: Saved): ReadonlyMap<string, SavedTurn | null> {
  const out = new Map<string, SavedTurn | null>(), body = saved.body, ids = saved.ids ?? [];
  if (ids.length !== body.turn_boundaries.length) return out;
  const known = new Set(['text', 'image', 'tool_use', 'tool_result', 'thinking', 'outcome_claims']);
  let prev = -1;
  body.turn_boundaries.forEach((end, i) => {
    const id = ids[i] ?? '', span = body.messages.slice(prev + 1, end + 1);
    prev = Math.max(prev, end);
    if (!id) return;
    if (out.has(id) || !span.length) { out.set(id, null); return; }
    const display = span.map((m) => ({ ...m, blocks: m.blocks.map((p) => (known.has(String(p.kind)) ? p : { kind: 'unsupported' })) }));
    const { turns, users } = historyFrom({ messages: display, turn_boundaries: [span.length - 1] }, { liveTail: false, idOf: (k) => 'settle-' + k, at: 0 });
    const last = turns.at(-1);
    const words = last && turns.length === 1 ? last.users.map((k) => users.find((u) => u.id === k)?.text ?? '') : undefined;
    out.set(id, last ? { s: last.s, plain: turns.length === 1 && !last.marks.length && !last.reviewFix && plainState(last.s),
      single: turns.length === 1 && !last.reviewFix && !last.s.runs.length && !last.marks.some((m) => m.unsupported || m.restarted),
      ...(words ? { prompt: last.noPrompt ? '' : words[0] ?? '', into: words.slice(last.noPrompt ? 0 : 1) } : {}) } : null);
  });
  return out;
}
/** Nothing parts the turn's text but its steps: no workflow run, no correction, no review of its own. */
const plainState = (s: AskState): boolean => !s.runs.length && !s.fixes.length && !s.review;

/** `saved` says everything `live` says, in the same order, and more: pieces of it never reached this page. Spaces and line breaks do
 *  not count (the page parts two paragraphs around a wait by itself). */
function missesPieces(live: string, saved: string): boolean {
  if (live === saved) return false;
  const a = live.replace(/\s+/g, ''), b = saved.replace(/\s+/g, '');
  if (a.length >= b.length) return false;
  let i = 0;
  for (let j = 0; i < a.length && b.length - j >= a.length - i; j++) if (a[i] === b[j]) i++;
  return i === a.length;
}

/** How the turn ended, by its receipt or its end frame; undefined while neither is known. */
const endOf = (s: AskState): string | undefined => s.terminal?.state ?? s.done?.outcome;

/** A turn the agent said misses output (AskState.hole), once it completed and the record proves it holds it: the record's text and
 *  steps take the place of what this page put together, all of them (a lost step leaves two parts in one here, so no part is compared
 *  with another). The record holds accepted text only, so nothing of it is withheld. The turn itself when it is not that, or when the
 *  record cannot stand for it: a message sent into it, a review, a correction, a run, a step hooks held. */
function fromRecord(t: TurnBlock, saved: Saved | undefined): TurnBlock {
  if (!t.s.hole || t.history || endOf(t.s) !== 'completed' || t.marks.length || !plainState(t.s) || t.s.steps.some((x) => x.held)) return t;
  const turn = savedTurn(saved, t.s.turnId);
  if (!turn?.plain) return t;
  const { segs, replyLen, stepsTotal, edits, editsLost, editsSeen, editsFailed } = turn.s;
  const seen = new Map(t.s.steps.map((x) => [x.id, x]));
  // (the record has no times, and words a step in its own way: those stay as this page saw them)
  const steps = turn.s.steps.map((x) => {
    const here = x.id ? seen.get(x.id) : undefined;
    return here ? { ...x, summary: here.summary || x.summary, ...(here.ran ? { ran: here.ran.known ? here.ran : { ...x.ran, ...here.ran } } : {}), ...(here.at === undefined ? {} : { at: here.at }), ...(here.end === undefined ? {} : { end: here.end }) } : x;
  });
  return { ...t, blind: undefined, s: { ...t.s, segs, replyLen, cut: false, gap: false, steps, stepsTotal, edits, editsLost, editsSeen, editsFailed, hole: false, rejectPending: false, gapWithheld: false } };
}

/** The text of a turn of this visit as it is drawn, in its parts. Once the turn completed and the saved record proves it holds it, a
 *  part that misses pieces is the saved one, whole: whatever kept them from this page, also when nothing said so. After the agent's
 *  word that output is missing (AskState.hole, and fromRecord could not take the whole turn) the answer is the saved one in any case.
 *  A run's turn keeps its own (the record tells it another way). */
function wholeText(t: TurnBlock, saved: Saved | undefined): readonly string[] {
  const own = t.s.segs;
  const parts = t.history || endOf(t.s) !== 'completed' || t.s.runs.length ? undefined : savedTurn(saved, t.s.turnId)?.s.segs;
  if (!parts) return own;
  const end = own.length - 1, answer = parts.at(-1) ?? '';
  return own.map((x, i) => {
    if (i === end && t.s.hole && answer.trim()) return answer;
    const y = i === end ? answer : parts.length === own.length ? parts[i] ?? '' : x;
    return missesPieces(x, y) ? y : x;
  });
}

/** The turn misses output and nothing will bring it: it ended another way than completed, the agent says it did not save it, or a
 *  record that holds a later state than the turn's start does not give it whole. While that is open (the turn runs, the record is
 *  still to be read) nothing is said. */
function missesForGood(t: TurnBlock, saved: Saved | undefined): boolean {
  const state = endOf(t.s);
  if (!t.s.hole || state === undefined) return false;
  if (state !== 'completed' || t.s.terminal?.unsaved || t.s.done?.unsaved) return true;
  return !!savedTurn(saved, t.s.turnId) || (!!saved && t.savedBase !== undefined && saved.turns.length > t.savedBase);
}

/** Identifies a request that still needs a definitive result. */
export function unresolved(u?: UserMsg): boolean {
  return u?.state === 'queued' || u?.state === 'sending' || u?.state === 'unknown';
}

/** A turn's marks with its workflow runs among them, in the turn's order: a run cuts the turn where it began, as a follow-up does. */
function withRuns(marks: readonly Mark[], runs: AskState['runs']): readonly Mark[] {
  if (!runs.length) return marks;
  const all = [...marks, ...runs.map((r): Mark => ({ user: '', step: r.step, seg: r.seg, run: r.run }))];
  return all.map((m, i) => ({ m, i })).sort((a, b) => a.m.seg - b.m.seg || a.m.step - b.m.step || a.i - b.i).map((x) => x.m);
}

/** The text of the reply part at segment `seg` with what the withheld spans cover taken out (`held`, with the steps); a span with no
 *  end runs through the turn's end. */
function cutSpans(raw: string, seg: number, spans: { from: L.TextPos; to: L.TextPos | null }[]): { raw: string; held: string } {
  const iv: [number, number][] = [];
  for (const sp of spans) {
    const a = sp.from.seg < seg ? 0 : sp.from.seg === seg ? Math.min(sp.from.len, raw.length) : raw.length;
    const b = !sp.to || sp.to.seg > seg ? raw.length : sp.to.seg === seg ? Math.min(sp.to.len, raw.length) : 0;
    if (a < b) iv.push([a, b]);
  }
  if (!iv.length) return { raw, held: '' };
  iv.sort((x, y) => x[0] - y[0]);
  let kept = '', pos = 0;
  const held: string[] = [];
  for (const [a, b] of iv) {
    if (b <= pos) continue;
    const from = Math.max(a, pos);
    kept += raw.slice(pos, from);
    held.push(raw.slice(from, b));
    pos = b;
  }
  kept += raw.slice(pos);
  return { raw: kept, held: held.join('').trim() };
}

/** What a run printed, as its saved note quotes it: plain line ends, without the line that names the command. */
const printed = (text: string): string => text.replace(/\r\n?/g, '\n').trim().replace(/^> .*\n/, '').trim();
/** The Output part of a saved note, up to the next part or the end. */
const NOTE_OUTPUT = /^Output:\n([\s\S]*?)(?=\n(?:Outputs|Steps):\n|$(?![\s\S]))/m;
/**
 * A finished turn of this visit that only ran a workflow, whose run the saved chat (the blocks before `saved`) tells of too: what this
 * visit drew of it (the blocks from `offset` on: its steps, their answer) takes the place of the saved line, so the run stands once and
 * above what was said after it. The agent never proves such a turn saved (foldedTurns), but the run's id names it. How the run ended is
 * the saved chat's word when this visit did not see it. What else the saved note tells (the error, a warning, the outputs, the steps)
 * stays too, unless the run finished well, this visit saw all of it, and the note neither warns nor names outputs (the live turn
 * draws none). Answers by how many blocks the saved part grew.
 */
function runInSaved(out: Block[], offset: number, saved: number, t: TurnBlock): number {
  const id = t.s.runs[0]?.run.id;
  if (t.history || !id || t.s.runs.length !== 1 || t.users.length || t.marks.length || running(t)) return 0;
  const at = out.findIndex((b, i) => i < saved && b.k === 'run' && b.run.id === id);
  if (at < 0) return 0;
  const known = (out[at] as Extract<Block, { k: 'run' }>).run;
  const next = out[at + 1];
  const told = at + 1 < saved && next?.k === 'trail' && next.output ? next : null;
  const old = told ? 2 : 1;
  const mine = out.splice(offset).map((b) => (b.k === 'run' && (b.run.state === 'ended' || b.run.state === 'running') ? { ...b, run: known } : b));
  const r = t.s.runs[0]!.run;
  const whole = r.state === 'completed' && r.idx > 0 && r.nums.length === r.idx && !t.s.gap && !t.s.hole && !t.s.cut && !t.blind;
  if (told && (!whole || told.rows.some((x) => x.k === 'note' && /^(Warning: |Outputs:$)/m.test(x.text)))) {
    const i = mine.findIndex((b) => b.k === 'trail' && b.output);
    const own = mine[i];
    // What the note quotes line for line was printed here too: it stands once.
    const said = `\n${told.rows.map((x) => (x.k === 'note' ? x.text : '')).join('\n')}\n`;
    if (own?.k === 'trail') mine[i] = { ...own, rows: [...told.rows, ...own.rows.filter((x) => x.k !== 'note' || !said.includes(`\n${printed(x.text)}\n`))], failed: told.failed, unknown: told.unknown };
    else {
      // (drawn as the step's answer, or folded with the agent's steps: the note's own copy goes, its other parts stay)
      const drawn = new Set(mine.flatMap((b) => (b.k === 'reply' ? [printed(b.text)] : b.k === 'trail' ? b.rows.flatMap((x) => (x.k === 'note' ? [printed(x.text)] : [])) : [])));
      const rows = told.rows.flatMap((x): Row[] => {
        const text = x.k === 'note' ? x.text.replace(NOTE_OUTPUT, (all: string, body: string) => (drawn.has(body.trim()) ? '' : all)).trim() : '';
        return x.k !== 'note' ? [x] : text === '' ? [] : [{ ...x, text }];
      });
      if (rows.length) mine.splice(mine.findIndex((b) => b.k === 'run') + 1, 0, { ...told, rows });
    }
  }
  out.splice(at, old, ...mine);
  return mine.length - old;
}

/** The person's words of a saved message, without the lines the agent put on top of them for its images ("[Image: name]"). */
const withoutImageLines = (text: string, images: number): string => {
  const lines = text.split('\n');
  return images && lines.slice(0, images).every((l) => PIC_LINE.test(l)) ? lines.slice(images).join('\n') : text;
};
/**
 * A completed turn of this visit that shows more than its saved copy can: the images or files sent with it, or what the person decided at
 * an approval, or a turn the person stopped (which else stands below the answers after it). foldedTurns keeps it, and what this visit drew of it (the blocks from `offset` on) then takes the place of the saved copy
 * (in the blocks before `saved`), so that it stands once, with all of it. Only where the two are surely the same turn, told whole: one
 * message at most, the record names the turn once, with the same words of the agent and no step this visit lacks, and where it does not
 * prove the turn also the same message. A turn that ran already when this page came (an approval that waited) has no message here: the
 * saved one stays above it. A turn with its automatic review is such a turn too (the record has no word of the review), also with a
 * correction or a message sent into it that the record holds. Answers by how many blocks the saved part grew.
 */
function wholeInSaved(c: Conv, out: Block[], offset: number, saved: number, t: TurnBlock): number {
  const s = t.s, u = c.users[t.users[0] ?? ''], ids = c.saved?.ids, copy = namedTurn(c.saved, s.turnId);
  if (!c.saved || !ids || !s.turnId || !copy || c.rewritePending || c.shorter || c.trimUnknown || offset >= out.length) return 0;
  // A turn the person stopped after it did something: the record tells it as far as it was saved, this visit to the end, with its line.
  // (words this page could not check stay with both: the record shows the accepted ones as the answer)
  // (without a step only when the record itself says that it was stopped: its closing line is no word of the answer)
  const saidOf = (x: AskState) => {
    const last = x.segs.at(-1) ?? '', { text, code } = replyBody(last), ended = code !== undefined && endedBy(code) !== undefined;
    return { text: [...x.segs.slice(0, -1), ended ? text : last].join(''), ended };
  };
  // (nor do they once the record proves the turn and says that it was stopped: what this visit draws then has the record's own words)
  const ends = saidOf(copy.s).ended, settled = ends && !!c.saved.proven?.has(s.turnId);
  const stopped = s.terminal?.state === 'cancelled' && (s.stepsTotal > 0 || ends) && !(s.rejectPending && (s.rejectWhy !== 'unchecked' || (!settled && saidOf(s).text.trim() !== '')));
  const reviewed = !!s.review && !s.review.requested;
  // (more than one message in a reviewed turn: the record holds them all, in their order)
  const into = reviewed && (t.marks.length > 0 || t.users.length > 1) && !t.awaitingBatch && heldInto(c, t);
  // (words that went with a reload, or a message this page knows by its command alone: the record then has more messages than this page can
  // show, and they stay as the record has them)
  const worded = t.users.filter((id) => !!c.users[id]?.text.trim()).length;
  const wordless = (commands: readonly string[] | undefined, user: string): boolean => delivery(c, t, commands, user).drawn.some((id) => !c.users[id]?.text.trim());
  const lost = into && (worded < t.users.length || worded < (copy.into?.length ?? 0) + (!t.noPrompt && copy.prompt ? 1 : 0) ||
    (!t.noPrompt && wordless(t.batch, t.users[0] ?? '')) || t.marks.some((m) => wordless(m.commands, m.user)));
  if (t.history || t.slept || !(stopped || s.terminal?.state === 'completed') || (t.marks.length > 0 && !into)) return 0;
  const joined = !!t.noPrompt;
  // (a message the agent read together with one this page does not know, or may have: only the record has all the words)
  if (joined ? t.users.length > 0 && !into : (t.users.length !== 1 && !into) || !u || u.state !== 'sent' || u.lostFiles || t.awaitingBatch || ((t.batch?.length ?? 0) > 1 && !into)) return 0;
  const images = u?.imgs?.length ?? 0, files = !!(images || u?.files?.length);
  // The words of the message went with a reload: the saved ones stay, and this visit's empty row goes.
  const blank = !joined && !u?.text.trim() && !u?.files?.length && withoutImageLines(copy.prompt ?? '', images).trim() !== '';
  if (blank && images || !(stopped || files || t.decided.length || reviewed)) return 0;
  if (!(copy.plain || (reviewed && copy.single)) || s.runs.length || !(reviewed || plainState(s)) || s.hole || s.cut || s.gap || t.blind || s.steps.some((x) => x.held)) return 0;
  const words = (x: AskState) => saidOf(x).text.replace(/\s+/g, '');
  const own = new Set(s.steps.map((x) => x.id));
  if (!(stopped ? words(s).startsWith(words(copy.s)) : words(s) === words(copy.s)) || s.stepsTotal < copy.s.stepsTotal || !copy.s.steps.every((x) => own.has(x.id))) return 0;
  if (!joined && !into && !(blank && reviewed) && !c.saved.proven?.has(s.turnId) && (u?.files?.length || !sameWords(u?.text ?? '', withoutImageLines(copy.prompt ?? '', images)))) return 0;
  const n = ids.indexOf(s.turnId), turn = c.saved.turns[n];
  if (!turn || turn.idx !== n || ids.lastIndexOf(s.turnId) !== n || (turn.users.length !== 1 && !into) || turn.noPrompt || c.turns.some((x) => x !== t && x.s.turnId === s.turnId)) return 0;
  const asked = out.findIndex((b, i) => i < saved && b.key === 'saved-u' + turn.users[0]);
  const had = out[asked];
  if (had?.k !== 'user') return 0;
  // (pictures only the record knows, as of a message sent in another tab, stay with their message)
  if (!joined && !blank && (had.msg.pics?.length ?? 0) > Math.max(images, u?.pics?.length ?? 0)) return 0;
  const at = joined || blank ? asked + 1 : asked;
  let end = asked + 1;
  // (of a reviewed turn also the messages sent into it, and the line that says a correction came)
  const theirs = new Set(turn.users.map((id) => 'saved-u' + id));
  // (a workflow a step saved has its own line, which this visit draws too; by the turn's number: the next turn may have no message)
  const work = (b: Block): boolean => b.k === 'trail' || b.k === 'reply' || b.k === 'flow';
  const part = (b: Block): boolean => work(b) ? b.key.startsWith(`saved-${b.k === 'trail' ? 't' : b.k === 'reply' ? 'r' : 'f'}${n}:`)
    : reviewed && (b.k === 'user' ? theirs.has(b.key) : b.k === 'notice' && b.key.startsWith(`saved-rvc${n}:`));
  while (end < saved && part(out[end]!)) end++;
  // (what follows is the next turn, this one's review as the agent keeps it, or the end of the closed ones; anything else may belong to this turn: then both stay)
  if (end < saved && !work(out[end]!) && !['user', 'summary', 'run', 'hooks', 'review'].includes(out[end]!.k) && out[end]!.key.startsWith('saved-')) return 0;
  if (lost) {
    // The saved turn stays, with its messages. This visit gives it what the record does not know: its times, its price, its review and
    // what was decided. (Part by part only where both have the same parts.)
    const mine = out.splice(offset), region = out.slice(asked, end);
    const same = (k: 'trail' | 'reply') => mine.filter((b) => b.k === k).length === region.filter((b) => b.k === k).length;
    const trails = same('trail') ? mine.filter((b) => b.k === 'trail') : [], replies = same('reply') ? mine.filter((b) => b.k === 'reply') : [];
    const told = region.map((b): Block => {
      if (b.k === 'trail') return trails.shift() ?? b;
      const own = b.k === 'reply' ? replies.shift() : undefined;
      return b.k === 'reply' && own?.k === 'reply' ? { ...own, ...(b.turn !== undefined ? { turn: b.turn } : {}) } : b;
    });
    const rest = mine.filter((b) => b.k === 'review' || b.k === 'outcome');
    const decided = mine.filter((b) => b.k === 'decided'), last = told.findLastIndex((b) => b.k === 'reply');
    told.splice(last < 0 ? told.length : last, 0, ...decided);
    out.splice(asked, end - asked, ...told, ...rest);
    return told.length + rest.length - (end - asked);
  }
  const mine = out.splice(offset).filter((b) => !blank || b.k !== 'user' || b.msg.id !== u?.id);
  // The number of the saved turn goes with it, for the menu of its last answer (or of the line that says how it ended).
  const nth = out.slice(at, end).flatMap((b) => (b.k === 'reply' && b.turn !== undefined ? [b.turn] : [])).at(-1);
  const to = mine.findLast((b) => b.k === 'reply') ?? mine.findLast((b) => b.k === 'outcome');
  if (nth !== undefined && (to?.k === 'reply' || to?.k === 'outcome')) mine[mine.indexOf(to)] = { ...to, turn: nth };
  out.splice(at, end - at, ...mine);
  return mine.length - (end - at);
}

/** Whether this visit's own reply holds every step and every word of what was saved of it so far (or nothing was, but its question). */
function toldAgain(progress: readonly Block[], s: AskState): boolean {
  const ids = new Set(s.steps.map((x) => x.id)), all = s.segs.join('').replace(/\s+/g, '');
  const said = (text: string): boolean => all.includes(text.replace(/\s+/g, ''));
  return progress.every((b) => (b.k === 'reply' ? said(b.text)
    : b.k !== 'trail' || b.rows.every((row) => (row.k === 'note' ? said(row.text) : !!row.step.id && ids.has(row.step.id)))));
}

/**
 * Whether the saved progress (what the record holds after its last ended turn) is a turn this visit draws whole itself. Read while that
 * turn ran, it would stand above it a second time from the turn's end until the record is read again. The steps say so by their own ids.
 * Without a step the words alone never do (the same ones may be sent twice): then also nothing was open when the turn started here, and no
 * turn was saved since.
 */
function ownProgress(c: Conv, progress: readonly Block[], prior: boolean): boolean {
  const stepped = progress.some((b) => b.k === 'trail' && b.rows.some((r) => r.k === 'step' && !!r.step.id));
  return c.turns.some((t) => {
    const s = t.s;
    if (t.history || t.background || t.noPrompt || t.blind || s.gap || s.cut || s.hole || s.rejectPending || s.discarded) return false;
    if (!stepped && (prior || t.savedBase === undefined || t.savedBase !== c.saved?.turns.length)) return false;
    // Each saved message is one message here: an older one in the same words, never answered, is not this turn's.
    const mine = t.users.flatMap((id) => c.users[id] ?? []);
    // (a message's text files stand written out after its words in the record)
    const asked = (m: UserMsg): boolean => {
      const i = mine.findIndex((u) => (sameWords(u.text, m.text) || (!!u.files?.length && m.text.startsWith(`${u.text}\n\n\`\`\``))) &&
        (m.pics?.length ?? 0) <= Math.max(u.imgs?.length ?? 0, u.pics?.length ?? 0));
      if (i >= 0) return mine.splice(i, 1).length === 1;
      // (messages that waited are read together, as one saved message; sent from another page, they are one row here too, found above)
      const parts = m.pics?.length ? [] : deliveries(m.text);
      return parts.length > 1 && parts.every((p) => (p.sender === 'you' || p.sender === 'viaBot') && asked({ ...m, text: p.text }));
    };
    // (only what this visit draws too: anything else, a workflow's run for one, stays)
    const known = (b: Block): boolean => b.k === 'user' ? asked(b.msg) : b.k === 'trail' || b.k === 'reply' || b.k === 'flow' || (b.k === 'notice' && b.key.startsWith('progress-rvc'));
    return progress.every(known) && toldAgain(progress, s);
  });
}

/** Builds the ordered display blocks from saved and live conversation state. */
export function blocks(c: Conv, now: number): Block[] {
  const out: Block[] = [];
  const notice = (label: Extract<Block, { k: 'notice' }>['label']) => out.push({ k: 'notice', key: label, label });
  const active = current(c);
  const newest = c.turns.findLast(t => !!t.s.turnId);
  const canRetry = !running(active) && !c.unnamedBusy && !c.loose.some(id => unresolved(c.users[id]));
  const gap = c.gapTop || running(active) && (active?.s.gap || active?.s.cut || active?.blind);

  let again = false;
  if (c.saved) {
    for (const b of c.saved.closed) {
      const id = b.k === 'reply' && b.turn !== undefined ? c.saved.ids?.[b.turn] : undefined;
      const refused = id ? c.refusals?.get(id) : undefined;
      if (b.k !== 'hooks' || !c.turns.some(t => t.s.steps.some(s => s.held))) out.push(refused && b.k === 'reply' ? { ...b, refused } : b);
      // The review of a saved turn, under its answer. Never beside the one this visit draws of the same turn itself, and
      // once: an id that names two saved turns stands for the last of them.
      const review = id && b.k === 'reply' && c.saved.ids?.lastIndexOf(id) === b.turn ?c.savedReviews?.get(id) : undefined;
      if (b.k === 'reply' && review && !c.turns.some(t => t.s.turnId === id && t.s.review)) out.push({ k: 'review', key: 'saved-rv' + b.turn, review, since: null });
    }
    const prior = c.priorProgress;
    const progress = prior && (!gap || !c.saved.progress.length) ? prior.blocks : c.saved.progress;
    if (progress.length && !ownProgress(c, progress, !!prior) && (prior || gap || !running(active) || !active?.s.turnId || active.noPrompt || active.s.provisional || !active.s.replyLen && !active.s.stepsTotal && c.saved.progress.some(b => b.k !== 'user'))) {
      // A reply that ran already when this page came: the agent sends it again from its start, so what was saved of it so far is not
      // said a second time above it. The question stays: only the record has it. Then nothing stands in two parts, and no heading parts it.
      // So too in the moment between its end and the record that has it whole: else the list would be drawn anew twice.
      // (Told by what was saved of it beside its question: another turn's end says nothing about this one.)
      const ended = !!active && c.turns.length === 1 && progress.some((b) => b.k === 'reply' || b.k === 'trail') &&(!!active.s.terminal || !!active.s.done) && !active.background && !active.history && !active.s.discarded && !active.s.rejectPending && !foldedTurns(c).has(active) &&!active.s.gap && !active.s.cut && !active.blind;
      again = !prior && !gap && (running(active) || ended) && !!active?.noPrompt && toldAgain(progress, active.s);
      if (!again) notice('ask.savedProgress');
      for (const b of progress) if (!again || (b.k !== 'trail' && b.k !== 'reply')) out.push(b);
    }
  }
  let visitStart = out.length;
  if (c.notices) out.push(...c.notices);
  const trailing = new Map<string | null, Block[]>();
  for (const id of c.loose) {
    const u = c.users[id];
    if (!u) continue;
    const after = u.afterTurn ?? null;
    const list = trailing.get(after) ?? [];
    list.push({ k: 'user', key: 'u' + u.id, msg: u, area: unresolved(u) ? 'pending' : 'recent' });
    trailing.set(after, list);
  }
  const drawFollowing = (id: string | null) => {
    const list = trailing.get(id);
    if (list) { out.push(...list); trailing.delete(id); }
  };
  drawFollowing(null);
  let heldTurn = -1;
  const ahead = new Set<string>();
  c.turns.forEach((t, ti) => {
    if (t.s.steps.some((x) => x.held)) heldTurn = ti;
    if (t.s.turnId) ahead.add(t.s.turnId);
  });
  // What followed a turn here is drawn after it; a turn that reads after one not drawn yet waits for that one.
  const follow = (t: TurnBlock, offset: number) => {
    if (t.s.turnId) {
      ahead.delete(t.s.turnId);
      drawFollowing(t.s.turnId);
    }
    // Receipt recovery cannot take over the running dispatch. A new turn
    // that it identifies still reads after the prompt's original dispatch.
    if (t.afterTurn && ahead.has(t.afterTurn)) {
      const list = trailing.get(t.afterTurn) ?? [];
      list.push(...out.splice(offset));
      trailing.set(t.afterTurn, list);
    }
  };
  const folded = foldedTurns(c);
  /** What this visit draws of a turn, by its first block (pastFailure). */
  const made = new Map<Block, { t: TurnBlock; all: Block[] }>();
  c.turns.forEach((kept, ti) => {
    const offset = out.length;
    // Saved history already draws this turn, or it is over (pastAway): only what followed it here is drawn.
    if (folded.has(kept) || pastAway(c, ti)) { follow(kept, offset); return; }
    const isCurrent = kept === active && running(kept);
    const t = fromRecord(kept, c.saved);
    if (t.summary) out.push({ k: 'summary', key: 'c' + ti, text: t.summary });
    if (t.reviewFix) out.push({ k: 'notice', key: 'rvf' + ti, label: t.restarted ? 'ask.restarted' : 'ask.reviewFix' });
    const live = running(t);
    // THE rule for a rejected response: on a turn whose refused or filtered response this page has not placed (rejectPending), every
    // text from the withheld start on is never drawn as an answer, in whatever part it ended up (a follow-up's boundary, a recovered
    // command, a replay may put parts after it): it goes with the steps, under one line. A rejection placed by its error frame is
    // dropped from the text itself (logic.ts), so nothing of it is left to draw.
    // (a cancelled turn with a stretch this page did not see, the stream lost or a replay failed, is unchecked too, from the cancel's
    // snapshot, until it was seen to its end frame)
    const blindCancel = !t.s.rejectPending && (t.s.terminal?.state === 'cancelled' || t.s.terminal?.state === 'interrupted') && !!t.blind && !!t.s.cancelFrom && !t.s.cancelChecked;
    // A reply is final only on the turn's own end (its receipt or its end frame): a turn not running here for another reason (a
    // background turn whose answer is still coming) shows no final answer, nothing to copy as finished.
    const ended = !!t.s.terminal || !!t.s.done;
    // (a turn that ended over missed stretches withholds the response they left unsettled, through its next boundary: L.gapSpan)
    const gap = L.gapSpan(t.s);
    const unchecked = (t.s.rejectPending && t.s.rejectWhy === 'unchecked') || blindCancel || !!gap;
    // An unchecked answer (this page could not check its last response) is settled by the saved transcript read after the turn ended
    // (the agent saves only accepted text): its answer is drawn as the turn's final one, and the withheld text of that part goes.
    const settled = unchecked && ended ? savedAnswer(c.saved, t.s.turnId) : undefined;
    const withheldFrom: L.TextPos | null = t.s.rejectPending ? t.s.rejectFrom ?? L.rejectedFrom(t.s) ?? { seg: 0, len: 0, replyLen: 0, cut: false }
      : blindCancel ? t.s.cancelFrom : null;
    // (withheld text keeps this page's own parts: where it starts and ends is counted in them, and `settled` puts the answer right)
    const segs = withheldFrom || gap ? t.s.segs : wholeText(t, c.saved);
    let withheldSaid = false;
    // (the same fact for every part of the turn, kept apart from the caret: the caret is the last part only, and goes while an
    // approval waits; a saved turn of the progress past the last closed one may still be running, so it is unfinished too)
    const unfinished = (!t.history && !ended) || !!t.open;
    // The turn's own review while it runs (its answer so far may be replaced), or a saved turn that may still run and whose answer a
    // correction followed: that answer is not known to be its last.
    const own = t.s.review && !t.s.review.requested ? t.s.review : null;
    const provisional = (!!own && own.state !== 'done' && own.answer === 'provisional' && live) || (!!t.open && t.s.fixes.length > 0);
    // The review's report says it replaced the answer, and this page never saw its last correction begin (its frames were lost in a
    // gap or a reconnect): the text shown for the answer under review may be one it replaced, so none of it is shown as the answer.
    // Earlier rounds this page missed change nothing once the last one was seen (the text after it is the answer). Corrections run
    // in consecutive rounds from the first, so the last correction is round `corrections`.
    const unseen = !!own && own.state === 'done' && own.answerRevised && own.corrections > 0 &&
      !t.s.fixes.some((f) => f.by === 'review' && f.round === own.corrections);
    // (the part the answer under review is in: a person's follow-up after it starts a part the review never covered)
    const reviewedSeg = t.s.reviewSeg;
    // The first chunk opens with the turn's prompt. A turn started without it (noPrompt: a chat opened while another client's turn
    // runs) holds only follow-ups in `users`, and each of those is drawn at its own mark: never a second time as the prompt.
    // (a follow-up committed after the turn ended cuts nothing: it is drawn before the final answer, below)
    const cuts: Mark[] = [{ commands: t.batch, user: t.noPrompt ? '' : (t.users[0] ?? ''), step: 0, seg: 0 }, ...withRuns(t.marks.filter((x) => !x.late), t.s.runs)];
    const drawn = new Set<string>();
    // A message whose text a reload lost: no empty one beside its saved copy, once saved history holds all of this turn's. Until then its
    // row stands.
    let held: boolean | null = null;
    const emptyHeld = (u: UserMsg): boolean => ended && u.state === 'sent' && !u.text && !u.pics?.length && !u.files?.length && !u.imgs?.length &&
      (held ??= heldInto(c, t));
    const away = ended && isAway(c, t);
    const asDrawn = (u: UserMsg): UserMsg => (u.state !== 'sent' || !ended || t.history ? u : away ? { ...u, over: 'away' } : !u.text && !u.pics?.length && t.s.terminal?.unsaved ? { ...u, over: 'ended' } : u);
    const said = (code: string): { said?: string } => (t.s.error?.said && t.s.error.code === code ? { said: t.s.error.said } : {});
    cuts.forEach((m, ci) => {
      const next = cuts[ci + 1];
      const lastChunk = !next;
      const u = m.user ? c.users[m.user] : undefined;
      if (m.unsupported) out.push({ k: 'notice', key: 'unsupported-' + ti + ':' + ci, label: 'ask.unsupportedItem' });
      if (m.restarted) out.push({ k: 'notice', key: 'restarted-' + ti + ':' + ci, label: 'ask.restarted' });
      if (m.run) out.push({ k: 'run', key: 'run' + ti + ':' + ci, run: m.run });
      const members = m.commands && (!u || u.key) ? m.commands.flatMap(id => {
        const row = t.users.find(key => c.users[key]?.commandId === id);
        return row ? [c.users[row]!] : [];
      }) : u ? [u] : [];
      for (const msg of members) {
        if (drawn.has(msg.id)) continue;
        drawn.add(msg.id);
        if (!emptyHeld(msg)) out.push({ k: 'user', key: 'u' + msg.id, msg: asDrawn(msg) });
      }
      const stepEnd = next ? next.step : Number.MAX_SAFE_INTEGER;
      const segEnd = next ? next.seg : t.s.segs.length;
      const steps = t.s.steps.filter((x) => x.n >= m.step && x.n < stepEnd);
      const total = (next ? next.step : t.s.stepsTotal) - m.step;
      const replyIdx = segEnd - 1;
      const rows: Row[] = [];
      let noteAt = m.seg;
      // A workflow run's part: its answer is the last text of an agent step, whatever a command or a silent step brought after it (an
      // agent that names no step's type: a command's output is known at its end). All else its steps wrote goes with the steps.
      const ofRun = t.s.runs.some((x) => x.seg <= m.seg && x.step <= m.step);
      const byRun = ofRun && !t.s.fixes.length && !t.s.review;
      const runReply = byRun ? answerSeg(t.s.runs, t.s.segs, steps, m.seg, segEnd) : -1;
      const pushNotes = (upTo: number, cap = byRun ? segEnd : replyIdx) => {
        for (; noteAt < upTo && noteAt < cap; noteAt++) {
          if (byRun && noteAt === runReply) continue;
          const text = (segs[noteAt] ?? '').trim();
          if (text) rows.push({ k: 'note', text });
        }
      };
      for (const st of steps) { pushNotes(st.seg); rows.push({ k: 'step', step: st }); }
      // A correction in this chunk (the review's findings, or another message of the review machinery): every answer before it goes
      // with the steps, so only an answer after it can be a reply. A correction right where the next part starts (a person's
      // follow-up came before any new answer) ends this part: its answer goes with the steps too. An earlier answer exists only when
      // text came before the correction; an end-of-turn check the agent answered nothing after leaves its earlier answer standing.
      const said = (from: number, to: number) => segs.slice(from, to).some((x) => x.trim() !== '');
      let fix = [...t.s.fixes].reverse().find((f) => f.seg > m.seg && f.seg <= segEnd && (next || f.seg < segEnd));
      let atEnd = !!fix && fix.seg >= segEnd;
      // Replaced only by an answer this part draws: its reply segment with text (a progress line before a step is not an answer).
      const replaced = !!fix && !atEnd && (segs[replyIdx] ?? '').trim() !== '';
      // An end-of-turn check the agent answered nothing after is no correction at all, wherever it sits (also right before a
      // person's follow-up): the earlier answer stands. (Its own empty segment is then not this part's answer: the one before it is.)
      let replyAt = byRun ? runReply : replyIdx;
      if (fix && fix.by === 'other' && !replaced && !(live && lastChunk)) {
        if (!atEnd && fix.seg === replyIdx && replyIdx > m.seg) replyAt = replyIdx - 1;
        fix = undefined;
        atEnd = false;
      }
      const earlier = !!fix && said(m.seg, fix.seg);
      if (fix) pushNotes(fix.seg, atEnd ? segEnd : replyIdx);
      // (the part under review, when its correction was not seen: everything it wrote goes with the steps; the last part when this
      // page never saw the review start)
      const holdsReviewed = reviewedSeg === null ? lastChunk : m.seg <= reviewedSeg && (lastChunk || reviewedSeg < segEnd);
      // (not when the saved transcript settles this part: the corrected answer is the one drawn, so nothing of it is missing)
      const missed = unseen && holdsReviewed && (!live || !lastChunk) && !(settled !== undefined && lastChunk);
      if (missed) pushNotes(segEnd, segEnd);
      if (byRun) pushNotes(segEnd);
      // (a run's steps part the text without a tool call between them)
      else if (ofRun) pushNotes(segEnd, Math.min(replyIdx, replyAt));
      if (total > 0 || rows.length) {
        const liveStep = live && lastChunk ? [...steps].reverse().find((x) => x.ok === null) ?? null : null;
        const first = steps.find((x) => x.at !== undefined), last = [...steps].reverse().find((x) => x.end !== undefined || x.at !== undefined);
        const span = lastChunk && t.startedAt !== null ? (t.endedAt ?? (live ? now : null)) : null;
        const ms = span !== null && t.startedAt !== null ? span - t.startedAt : first && last ? (last.end ?? last.at ?? 0) - (first.at ?? 0) : null;
        out.push({ k: 'trail', key: 't' + ti + ':' + ci, rows, total, shown: steps.length, live: liveStep, failed: steps.some((x) => x.ok === false && !x.unknown && !x.denied && !x.notDecided && !x.waits), unknown: steps.some((x) => !!x.unknown), ...(steps.some((x) => x.denied) ? { denied: true as const } : {}), done: !live || !lastChunk, ms, ...(ofRun && total <= 0 ? outputOf(t.s.runs.findLast((x) => x.seg <= m.seg && x.step <= m.step)?.run.state) : {}) });
      }
      // A decided card belongs to the chunk it was decided in: by the count of cards decided before each mark when the mark keeps it
      // (a card decided at the very step a follow-up joined is above it), else by its step.
      t.decided.forEach((d, di) => {
        const from = m.dec !== undefined ? di >= m.dec : d.step >= m.step;
        const to = !next ? true : next.dec !== undefined ? di < next.dec : d.step < stepEnd;
        // Keyed by the decision's own place in the turn (decided only grows): two cards decided the same way at the same step are two blocks.
        if (from && to) out.push({ k: 'decided', key: 'd' + ti + ':' + di + ':' + d.kind, d });
      });
      for (const name of new Set(steps.flatMap((x) => (x.saves && x.ok === true ? [x.saves] : [])))) out.push({ k: 'flow', key: 'f' + ti + ':' + ci + ':' + name, name });
      let raw = replyAt >= m.seg && !atEnd && !missed ? segs[replyAt] ?? '' : '';
      let held = '';
      if (withheldFrom || gap) {
        const cut = cutSpans(raw, replyAt, [...(withheldFrom ? [{ from: withheldFrom, to: null }] : []), ...(gap ? [gap] : [])]);
        raw = cut.raw; held = cut.held;
      }
      // (the withheld text goes with the steps: into this part's trail when it has one, else a trail of its own; in the last part of
      // a settled turn the saved answer takes its place)
      const replacedBySaved = settled !== undefined && lastChunk;
      if (held && !replacedBySaved) {
        const trail = out.findLast((b) => b.k === 'trail' && b.key === 't' + ti + ':' + ci) as Extract<Block, { k: 'trail' }> | undefined;
        if (trail) trail.rows.push({ k: 'note', text: held });
        else out.push({ k: 'trail', key: 't' + ti + ':' + ci, rows: [{ k: 'note', text: held }], total: 0, shown: 0, live: null, failed: false, unknown: false, done: true, ms: null });
      }
      // (settled: nothing is left unchecked, so no line says so)
      const withheld = !!held && settled === undefined;
      const text = replacedBySaved ? settled : raw;
      // (a background turn without its own end is still being written somewhere: unfinished, never a finished answer to copy or export)
      // (an earlier part of a running turn draws no caret, and is never a finished answer either: `unfinished` says so for every part)
      const streaming = lastChunk && (live || (!!t.background && !ended && !t.history));
      // What is said about it matches what is there: an answer after the correction, none yet in this part, or none at all.
      if (withheld && !withheldSaid) { withheldSaid = true; out.push({ k: 'notice', key: 'rjw' + ti, label: unchecked ? 'ask.uncheckedWithheld' : 'ask.rejectedWithheld' }); }
      if (missed) out.push({ k: 'notice', key: 'rvm' + ti, label: 'ask.reviewAnswerMissing' });
      else if (fix && earlier && !provisional && (replaced || !streaming)) {
        // "Ended before it answered again" only when that is known: the turn's end is read, every event of it reached this page (no
        // gap, no blind stretch), and its text was not cut at the limit (a cut reply drops whatever came after); otherwise neutral words.
        const known = !!t.s.terminal && !t.s.cut && !t.s.gap && !t.s.hole && !t.blind;
        const label = replaced ? (fix.by === 'review' ? 'ask.reviewCorrected' : 'ask.reviewChecked') : atEnd || !known ? 'ask.reviewSentFindings' : 'ask.reviewNoAnswer';
        out.push({ k: 'notice', key: 'rvc' + ti + ':' + ci, label });
      }
      // (follow-ups committed after the turn ended: before its final answer, their place among its steps not known)
      if (lastChunk) for (const lm of t.marks) {
        const msg = lm.late ? c.users[lm.user] : undefined;
        if (msg && !drawn.has(msg.id)) { drawn.add(msg.id); if (!emptyHeld(msg)) out.push({ k: 'user', key: 'u' + msg.id, msg: asDrawn(msg) }); }
      }
      if (text || streaming) {
        out.push({ k: 'reply', ...(provisional && lastChunk ? { underReview: true as const } : {}), ...(unfinished ? { unfinished: true as const } : {}), key: 'r' + ti + ':' + ci, text, streaming, cut: lastChunk && t.s.cut && !replacedBySaved && segs[replyAt] === t.s.segs[replyAt], cost: lastChunk ? t.s.cost : null, at: lastChunk ? t.endedAt : null, final: lastChunk && !live && !t.open && ended, ...(lastChunk && !live && t.history && t.idx !== undefined ? { turn: t.idx } : {}), ...(lastChunk && !live && turnFiles(t.s) > 0 ? { files: turnFiles(t.s) } : {}) });
      }
    });
    if (t.s.review) out.push({ k: 'review', key: 'rv' + ti, review: t.s.review, since: t.s.reviewSince, ...(!live && t.s.review.state !== 'done' ? { lost: true as const } : {}) });
    // Execution can end before a receipt is available. Show the observed
    // result, but only an identified failure with its payload offers Retry.
    const sleeping = t.slept && (live || endOf(t.s) === 'cancelled');
    if (!sleeping && !t.s.terminal && (t.s.done || t.s.discarded)) {
      const outcome = t.s.done?.outcome;
      if (outcome === 'failed' || outcome === 'cancelled' || outcome === 'interrupted') {
        const code = outcome === 'failed' ? L.failedCode(t.s, t.s.done?.code || t.s.error?.code || '') : t.s.done?.code || t.s.error?.code || '';
        out.push({ k: 'outcome', key: 'end' + ti, state: outcome, code, retryAt: t.s.error?.retryAt ?? null, effects: false, retry: null, creditProvider: t.s.creditFailure, ...said(code) });
      } else if (outcome !== 'completed') out.push({ k: 'unsure', key: 'pending' + ti });
    }
    if (t.s.terminal && (!t.history || t.s.terminal.state === 'failed')) {
      const tm = t.s.terminal;
      if (!sleeping && tm.state !== 'completed') {
        const first = t.users[0] ? c.users[t.users[0]] : undefined;
        if (tm.effects && tm.state === 'failed') out.push({ k: 'notice', key: 'effects' + ti, label: 'ask.effects' });
        const code = tm.state === 'failed' ? L.failedCode(t.s, tm.code) : tm.code;
        // (a message that was turned away goes back to the box: a Retry beside it would send it a second time)
        out.push({ k: 'outcome', key: 'o' + ti, state: tm.state, code, ...said(code), retryAt: tm.retryAt ?? t.s.error?.retryAt ?? null, effects: tm.effects, creditProvider: t.s.creditFailure, retry: tm.state === 'failed' && first && !away && !t.history && (!c.memory || t === newest && canRetry && !t.superseded && retryable(first, t) && retryText(c, t)) ? first.id : null,
          ...(tm.unstarted && !tm.effects && first && !L.sawWork(t.s) ? { unstarted: true as const } : {}) });
      }
    } else if (live && t.s.error && (t.s.refusal || t.s.error.code)) {
      const code = t.s.refusal ?? t.s.error.code;
      out.push({ k: 'error', key: 'e' + ti, code, retryAt: t.s.error.retryAt, ...said(code) });
    }
    if (t.retryNote) out.push({ k: 'notice', key: 'retry-note-' + ti, label: t.retryNote });
    if (t.history && t.unsure) out.push({ k: 'unsure', key: 'q' + ti });
    if (live && t.s.stopUnsure) out.push({ k: 'stopUnsure', key: 's' + ti });
    if (ti === heldTurn) out.push({ k: 'hooks', key: 'h' + ti });
    if (c.memory) {
      if (t.recovered) out.splice(offset, 0, { k: 'notice', key: 'recovered-' + ti, label: 'ask.recovered' });
      if (missesForGood(t, c.saved)) out.push({ k: 'notice', key: 'gap-' + ti, label: 'ask.missedPart' });
      else if (!sleeping && (t.blind || t.s.gap || t.s.cut)) {
        // Said where they are missing: over the answer, right under the message it is for.
        const first = out.findIndex((b, i) => i >= offset && b.k !== 'user' && b.k !== 'notice' && b.k !== 'summary');
        out.splice(first < 0 ? out.length : first, 0, { k: 'notice', key: 'gap-' + ti, label: 'ask.gap' });
      }
    }
    const grew = runInSaved(out, offset, visitStart, t) || wholeInSaved(c, out, offset, visitStart, t);
    visitStart += grew;
    const mine = offset + grew;
    if (t !== newest && mine < out.length) made.set(out[mine]!, { t, all: out.slice(mine) });
    for (let i = mine; i < out.length; i++) {
      const b = out[i]!;
      if (!t.history) {
        b.area = isCurrent ? 'current' : 'recent';
        b.operation = t.s.turnId ?? undefined;
      }
    }
    follow(t, mine);
  });
  if (c.unsure && !c.turns.length) out.push({ k: 'unsure', key: 'q' });
  for (const id of trailing.keys()) drawFollowing(id);
  // A failure must not jump ahead of a decision, a loose message or a turn we still need to show.
  // Match on the untouched arrays, in display order (follow may have reordered the turns). At each
  // match, put that stretch of the visit before the saved pair and its outcome, then resume history.
  // This keeps later saved answers below the failure even when an earlier turn stays in this visit.
  const matches: { start: number; end: number; visit: number; all: Block[] }[] = [];
  for (let i = visitStart; i < out.length; i++) {
    const next = made.get(out[i]!);
    if (!next) continue;
    const end = pastFailure(c, out, visitStart, next.t, next.all);
    if (end < 0) continue;
    const start = end - (next.all[1]?.k === 'reply' ? 2 : 1);
    matches.push({ start, end, visit: i, all: next.all });
  }
  if (matches.length) {
    const original = out.splice(0);
    const savedEnd = visitStart;
    let saved = 0, visit = visitStart;
    let firstKept: number | undefined;
    // If the two lists disagree on order, take each matched pair only at its own visit position.
    const paired = new Set(matches.flatMap(({ start, end }) => [start, end - 1]));
    const historyUntil = (end: number) => {
      for (; saved < end; saved++) if (!paired.has(saved)) out.push(original[saved]!);
    };
    for (const m of matches) {
      historyUntil(m.start);
      if (visit < m.visit) firstKept ??= out.length;
      for (; visit < m.visit; visit++) out.push(original[visit]!);
      for (let i = m.start; i < m.end; i++) out.push(original[i]!);
      for (const b of m.all) if (b.k === 'notice' || b.k === 'outcome') out.push({ ...b, area: undefined, operation: undefined });
      visit += m.all.length;
    }
    historyUntil(savedEnd);
    visitStart = firstKept ?? out.length;
    for (; visit < original.length; visit++) out.push(original[visit]!);
  }
  if (c.memory && out.length > visitStart && !(again && c.turns.length === 1)) {
    const help = running(active) || c.unnamedBusy || !c.turns.some(t => t.s.terminal) ? 'ask.visitRunning'
      : c.saved?.closed.length ? 'ask.visitHelp' : 'ask.visitOnly';
    out.splice(visitStart, 0, { k: 'notice', key: 'ask.visit', label: 'ask.visit' },
      { k: 'notice', key: help, label: help });
    if (visitStart && c.saved?.closed.length) out.unshift({ k: 'notice', key: 'ask.savedHistory', label: 'ask.savedHistory' });
  }
  if (c.shorter) notice('ask.shorter');
  if (c.updated) notice('ask.historyUpdated');
  if (c.trimUnknown) notice('ask.trimUnknown');
  else if (c.rewritePending) notice('ask.historyChanged');
  return out;
}

/** One turn this viewer saw run, for Details > Usage (ConvSnapshot.usage). */
export interface UsageEntry {
  key: string; turn: number; asked: string;
  /** The turn started without its prompt (TurnBlock.noPrompt): its blank question is known, not missing. */
  promptless?: true;
  responses: readonly L.ResponseCounts[];
  /** mergeUsage's own: the turn's responses as the separate runs the views saw (`responses` is them in order), never shown. */
  runs?: readonly (readonly L.ResponseCounts[])[];
}
/**
 * The turns whose foreground responses the stream reported (AskState.responses), in order: one entry per turn, read from the turn and
 * never from its blocks, so a turn whose last chunk has no reply text (and so no reply block) keeps its responses, and each turn is
 * named by its own prompt (one that drew no block never names the next turn; a turn started without its prompt is named by none,
 * never by a follow-up). `key`: the agent's turn id (t:<id>), which follow-ups and transcript rebuilds keep; a turn without one (a
 * loose turn not named yet) is keyed by its prompt row (p:<row>), else its place (i:<index>). `turn`: the 1-based place among the
 * turns shown; `asked`: '' when the prompt is not shown. A turn with none (read from history, every count unreadable) is not listed.
 */
export function usageTurns(c: Conv): UsageEntry[] {
  const out: UsageEntry[] = [];
  c.turns.forEach((t, ti) => {
    if (t.s.responses.length === 0) return;
    const prompt = !t.noPrompt && t.users[0] ? c.users[t.users[0]] : undefined;
    const key = t.s.turnId ? 't:' + t.s.turnId : t.users[0] && !t.noPrompt ? 'p:' + t.users[0] : 'i:' + ti;
    out.push({ key, turn: ti + 1, asked: prompt?.text ?? '', ...(t.noPrompt ? { promptless: true as const } : {}), responses: t.s.responses });
  });
  return out;
}
/** How many foreground responses finished in the turns shown (event.stream_done), whatever their counts: it moves on every finished
 *  response, also one that lists no usage row (a cost-only frame), so Details > Usage knows to read again. */
export function usageRev(c: Conv): number {
  let n = 0;
  for (const t of c.turns) n += t.s.streamDone ?? 0;
  return n;
}
/**
 * `kept` (what an earlier view of the same session listed, or several views' merged lists) brought up to date with `now` (C.usageTurns of
 * the view shown), so a conversation rebuilt from its transcript, whose turns carry no counts, keeps what this viewer saw stream. Kept
 * order first; new turns follow in order. A turn in both:
 * - responses: `now`'s run joined to the kept runs (addRun);
 * - question: the kept one when it is known (shown, or known blank because the turn started without its prompt), else the shown one,
 *   since a reopened turn's is read from the transcript's tail, which may be a follow-up;
 * - place: its current one.
 */
/** Entries as Snapshot.usage shows them: mergeUsage's runs left out. */
export function shownUsage(list: readonly UsageEntry[]): UsageEntry[] {
  return list.map(({ runs: _runs, ...e }) => e);
}
/** Combines reported usage for the conversation. */
export function mergeUsage(kept: readonly UsageEntry[], now: readonly UsageEntry[]): UsageEntry[] {
  const at = new Map(now.map((e) => [e.key, e]));
  const entry = (k: UsageEntry, runs: readonly (readonly L.ResponseCounts[])[], o: { turn: number; asked: string; promptless?: true }): UsageEntry => ({
    key: k.key, turn: o.turn, asked: o.asked, ...(o.promptless ? { promptless: true as const } : {}), responses: runs.flat(), runs,
  });
  const out = kept.map((k): UsageEntry => {
    const n = at.get(k.key);
    const runs = k.runs ?? [k.responses];
    if (!n) return k.runs ? k : entry(k, runs, k);
    const known = k.asked !== '' || !!k.promptless;
    return entry(k, addRun(runs, n.responses), { ...(known ? k : n), turn: n.turn });
  });
  const had = new Set(kept.map((e) => e.key));
  for (const e of now) if (!had.has(e.key)) out.push(entry(e, e.responses.length ? [e.responses] : [], e));
  return out;
}
/** The fold of what a run wrote carries the run's own mark: a failed or stopped run's output is no success. */
const outputOf = (state: L.AskState['runs'][number]['run']['state'] | undefined): { output: true; failed: boolean; unknown: boolean } =>
  ({ output: true, failed: state === 'failed', unknown: state === 'cancelled' || state === 'ended' });
const sameCounts = (a: L.ResponseCounts, b: L.ResponseCounts) => a.input === b.input && a.output === b.output && a.cacheRead === b.cacheRead && a.cacheWrite === b.cacheWrite;
/**
 * `y` laid on `x`, both one contiguous run of a turn's responses in order: at the first place of `x` where every response both hold
 * has the same four counts, with what runs past `x` added; null when there is no such place.
 */
function lay(x: readonly L.ResponseCounts[], y: readonly L.ResponseCounts[]): readonly L.ResponseCounts[] | null {
  for (let o = 0; o < x.length; o++) {
    const n = Math.min(y.length, x.length - o);
    let ok = true;
    for (let i = 0; i < n && ok; i++) ok = sameCounts(x[o + i]!, y[i]!);
    if (ok) return n === y.length ? x : x.concat(y.slice(n));
  }
  return null;
}
/**
 * One view's run of a turn's responses (contiguous, in order: a replay may start past the first ones and a live view adds at the end;
 * the frames carry no request id) joined to the runs kept for the turn, which share no response: the run absorbs every kept run it
 * overlaps (laid one on the other either way), again until none is left, and takes the place of the first it absorbed; a run that
 * overlaps none is added after them. So views that saw separate parts (one behind another, or each after a gap) keep each response
 * once, and one that reads them again adds nothing. Two responses of one turn with the same four counts, one in each of two runs that
 * meet there, are taken for one: without a request id they cannot be told apart.
 */
function addRun(runs: readonly (readonly L.ResponseCounts[])[], run: readonly L.ResponseCounts[]): readonly (readonly L.ResponseCounts[])[] {
  if (!run.length) return runs;
  let cur = run, first = -1, left = runs.map((r, i) => ({ r, i })), joined = true;
  while (joined) {
    joined = false;
    const rest: typeof left = [];
    for (const x of left) {
      const j = lay(x.r, cur) ?? lay(cur, x.r);
      if (j) { cur = j; joined = true; if (first < 0 || x.i < first) first = x.i; } else rest.push(x);
    }
    left = rest;
  }
  const out = left.map((x) => x.r);
  const at = first < 0 ? out.length : left.filter((x) => x.i < first).length;
  out.splice(at, 0, cur);
  return out;
}

/** The status line, or null at rest. */
export type Status = 'working' | 'waiting' | 'stopping' | 'reconnecting' | 'lost' | null;
/** Derives the visible chat status from turn and connection state. */
export function statusOf(c: Conv, conn: { lost: boolean; reconnecting: boolean }): Status {
  const t = current(c);
  if (!running(t)) return c.unnamedBusy ? 'working' : null;
  if (conn.lost) return 'lost';
  if (conn.reconnecting) return 'reconnecting';
  const ph = L.phase((t as TurnBlock).s);
  return ph === 'waiting' ? 'waiting' : ph === 'stopping' ? 'stopping' : 'working';
}

/** A title for Recent: the chat's title by the one rule (kit chatTitle: an unnamed chat's first message), cut to 48 code points. */
export function titleOf(text: string): string {
  const one = chatTitle(null, text);
  const cps = Array.from(one);
  return cps.length > 48 ? cps.slice(0, 47).join('') + '…' : one;
}

// ---- the store: references only (hub_ask_v1) ----
// A computer may hold several conversations (Recent); the first record of a slot (account, project, computer,
// realm) is its current conversation. Records are matched by their create key k1. Saving a record keeps its place;
// only `promote` (open from Recent) and a new conversation move it to the front. At most MAX_RECS per account:
// the oldest finished ones go first.

function cloneStore(store: AskStore | null): AskStore {
  const out: AskStore = { v: 1, a: {} };
  const src = store && store.a ? store.a : {};
  for (const k in src) if (L.own(src, k)) out.a[k] = (src[k] as AskRecord[]).slice();
  return out;
}
const LIVE: Readonly<Record<string, 1>> = { opening: 1, sending: 1, working: 1, waiting: 1, stopping: 1, finishing: 1, unknown: 1 };
/** Recognizes a phase in which work can still arrive. */
export function isLivePhase(ph: string): boolean { return L.own(LIVE, ph); }

/** A Recent row's state. A send whose outcome is unknown is its own state: never Running, Failed or Done. */
export type RowState = 'Waiting' | 'Unknown' | 'Running' | 'Failed' | 'Stopped' | 'Interrupted' | 'Gone' | 'Done';
/** Maps a session phase to the state shown on its row. */
export function rowState(ph: string): RowState {
  if (ph === 'waiting') return 'Waiting';
  if (ph === 'unknown') return 'Unknown';
  if (isLivePhase(ph)) return 'Running';
  if (ph === 'failed') return 'Failed';
  if (ph === 'cancelled') return 'Stopped';
  if (ph === 'interrupted') return 'Interrupted';
  if (ph === 'gone') return 'Gone';
  return 'Done';
}

/** The phase Recent shows for a stored conversation: its turn's own, except that a turn that ended while a message
 *  after it is still unsettled (a queued or maybe-sent follow-up, a pending turn key, one another tab's newer key
 *  replaced) reads as unknown until fresh proof or Dismiss settles it (never Done over an unsettled message). */
export function recentPhase(rec: Pick<AskRecord, 'ph' | 'k3' | 'w' | 'kw'> & Partial<Pick<AskRecord, 't' | 'u'>>): string {
  if (isLivePhase(rec.ph) || rec.ph === 'gone') return rec.ph;
  // A turn whose failure the turn list could not confirm reads unknown too.
  return rec.k3?.length || rec.w || rec.kw?.length || (!!rec.u && rec.u === rec.t) ? 'unknown' : rec.ph;
}

function bound(list: AskRecord[]): AskRecord[] {
  const out = list.slice();
  while (out.length > L.MAX_RECS) {
    let i = out.length - 1;
    while (i > 0 && isLivePhase((out[i] as AskRecord).ph)) i--;
    out.splice(i > 0 ? i : out.length - 1, 1);
  }
  return out;
}

/** Checks whether an account id can be used as a record key. */
export const validAccount = (account: string): boolean => /^(?!__proto__$)[A-Za-z0-9_-]{1,64}$/.test(account);
/** Whether putConv would take this record for this account (a valid record, a valid account). */
export const validPut = (account: string, rec: AskRecord): boolean => validAccount(account) && L.validRec(rec) !== null;
/** The store with rec saved in place (a new record goes first). Null for an invalid record or account. */
export function putConv(store: AskStore | null, account: string, rec: AskRecord, o: { front?: boolean } = {}): AskStore | null {
  const r = L.validRec(rec);
  if (!r || !validAccount(account)) return null;
  const out = cloneStore(store);
  const list = out.a[account] || [];
  const i = list.findIndex((x) => x.k1 === r.k1 && x.p === r.p && x.c === r.c && x.r === r.r);
  if (i >= 0 && !o.front) list[i] = r;
  else { if (i >= 0) list.splice(i, 1); list.unshift(r); }
  out.a[account] = bound(list);
  return out;
}

/** The store without the record of create key k1 in that slot (null when nothing changed). */
export function dropConv(store: AskStore | null, account: string, slot: { p: string; c: string; r: string }, k1: string): AskStore | null {
  const out = cloneStore(store);
  const list = out.a[account];
  if (!list) return null;
  const next = list.filter((x) => !(x.p === slot.p && x.c === slot.c && x.r === slot.r && x.k1 === k1));
  if (next.length === list.length) return null;
  if (next.length) out.a[account] = next; else delete out.a[account];
  return out;
}

// ---- the dock store takes per-key operations, never a snapshot ----
/** One change to the dock's record list. `put`: save this record (identity = k1 + p + c + r); `drop`: remove that record's reference. */
export type DockOp =
  | { k: 'put'; rec: AskRecord; front?: boolean }
  | { k: 'drop'; p: string; c: string; r: string; k1: string };
/** A dock store's answer: kept, not kept, or refused by the capacity rule (every other record is live, unknown or holds evidence). */
export type DockAnswer = boolean | 'recentFull';
type Identity = Pick<AskRecord, 'k1' | 'p' | 'c' | 'r'>;
/** The one identity of a dock record (putConv, overlayOp, the journal's extras and the engine's ops all match on it). */
export const sameRec = (a: Identity, b: Identity): boolean => a.k1 === b.k1 && a.p === b.p && a.c === b.c && a.r === b.r;
/** Encodes the fields that identify a conversation slot. */
export const idKey = (r: Identity): string => JSON.stringify([r.k1, r.p, r.c, r.r]);
/** The op applied to an in-memory store (stores without a journal): the same result putConv / dropConv give. Null: nothing to write. */
export function applyOp(store: AskStore | null, account: string, op: DockOp): AskStore | null {
  return op.k === 'put' ? putConv(store, account, op.rec, { front: op.front }) : dropConv(store, account, op, op.k1);
}
/** The op shown on a list (display only, no capacity rule and no evidence merge): a put replaces in place, moves to the front with
 *  `front`, or inserts at the front; a drop removes. */
export function overlayOp(list: readonly AskRecord[], op: DockOp): AskRecord[] {
  const out = list.slice();
  if (op.k === 'drop') return out.filter((x) => !sameRec(x, op));
  const r = L.validRec(op.rec);
  if (!r) return out;
  const i = out.findIndex((x) => sameRec(x, r));
  if (i >= 0 && !op.front) out[i] = r;
  else { if (i >= 0) out.splice(i, 1); out.unshift(r); }
  return out;
}

/** The slot's conversations, current first; `r` null: those of every realm on that computer. */
export function convsFor(store: AskStore | null, account: string, slot: { p: string; c: string; r: string | null }): AskRecord[] {
  const list = store && L.own(store.a, account) ? (store.a[account] as AskRecord[]) : [];
  // A fork whose create has no session yet is not a conversation: the page shows it by its own row (fork.ts), never as an empty chat.
  return list.filter((x) => x.p === slot.p && x.c === slot.c && (slot.r === null || x.r === slot.r) && !(x.fk && !x.s));
}

/** Records of this account whose conversation waits on a card (the "needs you" dot). */
export function waitingRecs(store: AskStore | null, account: string): AskRecord[] {
  const list = store && L.own(store.a, account) ? (store.a[account] as AskRecord[]) : [];
  return list.filter((x) => x.ph === 'waiting' && !!x.s);
}

/** One picture of a message in the agent's record: its id there (absent when the agent cannot serve it), its type and size,
 *  and the file's name when the message's own text names it. */
export interface HistPic { id: string | null; name: string; media?: string; bytes?: number }

const PIC_LINE = /^\[Image: ([^\]\n]{1,200})\]$/;
const PIC_MEDIA = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const PIC_BLOCKS_MAX = 16;
// Only an image block establishes a picture. Leading image labels can
// suggest display names but may be ordinary text, so retain every line.
export function historyPics(text: string, blocks: readonly Record<string, unknown>[]): { text: string; pics: HistPic[] } {
  const imgs = blocks.filter((b) => b.kind === 'image').slice(0, PIC_BLOCKS_MAX);
  if (!imgs.length) return { text, pics: [] };
  const lines = text.split('\n'), lead: string[] = [];
  for (const l of lines) {
    const m = PIC_LINE.exec(l);
    if (!m) break;
    lead.push(m[1] as string);
  }
  const named = lead.length === imgs.length && blocks.filter((b) => b.kind === 'image').length === imgs.length;
  const pics = imgs.map((b, i): HistPic => {
    const id = typeof b.image_id === 'string' && /^[0-9a-f]{64}$/.test(b.image_id) ? b.image_id : null;
    const media = typeof b.media_type === 'string' && PIC_MEDIA.has(b.media_type) ? b.media_type : undefined;
    const bytes = typeof b.bytes === 'number' && Number.isSafeInteger(b.bytes) && b.bytes > 0 ? b.bytes : undefined;
    return { id: id && media ? id : null, name: named ? lead[i] as string : '', ...(media ? { media } : {}), ...(bytes !== undefined ? { bytes } : {}) };
  });
  return { text, pics };
}
