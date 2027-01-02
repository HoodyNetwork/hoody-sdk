// source.ts: the conversation source, the one seam every agent surface reads a conversation through (the dock, the AI
// tab, a Board tile, Bots Activity). The read side lives here: a snapshot, a subscription and a watch level.
// Sending, stopping, deciding, answering and checking exist only on an ACTIVE source (activate.ts), which needs the journal,
// by-key recovery, the attachment lease and, for a Strict chat, the approver lease. A read-only
// source has no such method at all, so no surface can send around the prerequisites.
// Engine-free: ask/ implements it; nothing here imports ask/, a page or the shell.
import type { Sender } from './messageText';
import type { ApproverPhase } from './approver-types';
import type { Capability, Action, CapFacts } from './capability';
import type { DecidedView, GateView, GateChoice } from './GateCard';
import type { RateLimitReading } from './rateLimit';
import type { ShellJobStops } from './shellJobStop';
import type { NoteCall } from './things/calls.pure';
import type { agent } from '@core';
import type { ReactNode } from 'react';

/** The canonical conversation reference: a computer by handle, a realm, a session id. */
export interface ConvRef {
  /** The computer's handle (name.last4), never its id. */
  computer: string;
  /** 'global' or a 24-hex realm id. */
  realm: string;
  sid: string;
}
/** Build a stable lookup key for a conversation. */
export const convKey = (r: ConvRef): string => `${r.computer}|${r.realm}|${r.sid}`;

/** How much of the conversation this holder wants live: the stream, the state reads, or nothing (aggregated per handle). */
export type Watch = 'stream' | 'state' | 'off';
/** Where this holder's stream ranks in the stream budget (core/stream-budget.ts), best first: the open chat, a focused tile, the
 *  dock, a tile in view, a Bot's own session. A holder that never says counts as `dock`. */
export type WatchRank = 'open' | 'focused' | 'dock' | 'visible' | 'bot';

/** What a send or decision came to. `unknown` is never shown as done or failed. */
export type AskRetryConfirmation = (confirm: () => Promise<SendOutcome>) => void;
/** `why`: the host's own sentence, where it knows more than "not sent" (the agent is signed out). `inChat`: the message stands in the
 *  chat as Not sent, with its own Send again, because the page's box no longer held it (Draft.inBox): the page says nothing more.
 *  `pick`: `why` asks for the chat's computer to be picked in the top bar (ComposerNote.pick). */
export type SendOutcome = { k: 'done' } | { k: 'refused'; code: string; why?: string; pick?: true; inChat?: true } | { k: 'unknown' };

export interface GateRef { id: string; generation: number }
export type Decision = { choice: GateChoice; reason?: string };
/** Words, one answer per question id, or one of the question's own choices (`text`: the words that choice asks for). */
export type Answer = string | Record<string, string> | { choice: string; text?: string };
export interface Draft {
  /** A decline belongs to the question the person saw, even if a new card has replaced it. */
  decline?: GateRef;
  text: string;
  images?: readonly { name: string; mime: string; data: string }[];
  /** Text files, each its own part of the message (the host's file and message size rules), never folded into `text`. */
  files?: readonly { name: string; text: string; from?: string }[];
  /** The person's explicit "Send anyway" for a message the host holds as a possible duplicate. Honoured only by a send `can('send')`
   *  allows; it never makes a refused send go. */
  anyway?: boolean;
  /** Asked once, when the message turns out not to have been sent: does the page's box still hold exactly this message? Then it
   *  stands there alone, to be sent from there; else it stays in the chat. Absent: the page has no such box. */
  inBox?: () => boolean;
}
/** A send whose outcome is not known: what Check again reads. */
export interface PendingRef { key: string; kind: 'create' | 'turn' | 'message' | 'interrupt' | 'stop' | 'decision' }

/** What a user row offers besides Check. Only a DEFINITE outcome offers one: `resend` a message the agent did not take
 *  (Not sent), `retry` the prompt of a turn that failed, `takeBack` a Not sent message into the draft. A row whose outcome is
 *  unknown or still sending offers none of them (Check only). A queued follow-up offers `editQueued` and `withdraw` (Edit, Remove):
 *  both ASK the agent to take it back (the source's `withdraw`); the row goes, and Edit's text comes back, only on `withdrawn`. */
export type RowAction = 'resend' | 'retry' | 'takeBack' | 'editQueued' | 'withdraw' | 'check';
/** What asking the agent to take a queued message back came to. `withdrawn`: it will never be delivered (with Edit, its text, when the
 *  host still had it). `taken`: the agent already had it; nothing was taken back. `ended`: it had ended without being delivered. `refused`:
 *  nothing was taken back (`not_found`: this agent cannot take it back). `unknown`: the answer was lost; never asked again, only read. */
export type WithdrawOutcome = { k: 'withdrawn'; text?: string } | { k: 'taken' } | { k: 'ended' } | { k: 'refused'; code: string } | { k: 'unknown' };
/** What taking a message back came to: its text (the files, when it had any, stay in the host's draft and only their count crosses),
 *  or a refusal. Nothing is sent either way. */
export type TakeBack = { k: 'text'; text: string; files: number } | { k: 'refused'; code: string };

// ---- the read model (strings are the host's words; the kit draws them) ----
/** A picture a step saved where the agent runs: the path its tool named (the host reads it), the file's name, its size. */
export interface StepPicture { path: string; name: string; size?: number }
export interface StepView {
  id: string;
  /** `denied`: a person refused it at its approval, so it never ran; never drawn as a failure. */
  state: 'running' | 'ok' | 'failed' | 'unknown' | 'waits' | 'notDone' | 'denied' | 'notDecided';
  verb: string;
  /** The step wrote, edited or deleted the file `summary` names. */
  changes?: true;
  /** With `changes`: it deleted that file. */
  removes?: true;
  /** The notes its command worked on, by their ids. */
  notes?: readonly NoteCall[];
  /** What the step worked on, on one line, already cleaned: the agent's own summary of the call (a command as `$ …`, a path, a
   *  pattern), not the call itself. */
  summary?: string;
  /** The same text with its line breaks kept, for a row that opens; absent: `summary` is all there is. */
  text?: string;
  /** The text is not all of it (the agent cut a long command, or the host's own bound did): it is then named as shortened and
   *  never offered as the exact command. */
  cut?: boolean;
  /** `note`: the agent's own words between steps, not a tool call (drawn as prose and not counted as a step). */
  kind?: 'note';
  time?: string;
  /** Why it failed, or "may have run". */
  note?: string;
  /** What the tool answered on a failure, alone, for a sentence that says itself that the step failed. */
  why?: string;
  /** The pictures the step made, shown in its open detail. */
  pictures?: readonly StepPicture[];
  /** A command: what is known of it beyond its line (kit/chat/run draws it). */
  ran?: RanView;
}
/** One command that ran, its keys hidden and its text cleaned. */
export interface RanView {
  /** The whole command, line breaks kept. Absent: only its summary is known. */
  command?: string;
  /** What it is for, in the agent's own words. */
  purpose?: string;
  /** What it wrote, or the end of that. */
  output?: string;
  /** Its result was read: without `output` it wrote nothing. */
  known?: true;
  /** Lines before `output` that are not here. */
  outputCut?: number;
  /** Not 0. */
  exit?: number;
  /** How long it took, in ms. */
  ms?: number;
  /** When it started (Unix ms), when this page saw it start. */
  at?: number;
}
export interface FileView {
  id: string; kind: 'image' | 'text'; name: string; url?: string | null; meta?: string;
  /** A picture the agent keeps for this chat (a reopened chat): its id there, read through the host when the row is drawn. */
  stored?: string;
  /** A picture that was sent but can no longer be shown (the agent cannot serve it). */
  gone?: true;
}
export type CreditLinks = { switchHref: string } & ({ upgradeHref: string } | { modelsHref: string });
/** One way on after a refusal. `model`: to another model for this chat (the host's own switch where it has one, SessionView
 *  onSwitchModel, else the address). */
export type LineWay = { label: string; href: string; model?: true;
  /** The page sets something up on the computer the Hub shows: the chat's own computer, shown first where it is another one. */
  on?: { id: string; project_id: string; server_name?: string } };

export type ConvBlock = { trimHold?: object; area?: 'current' | 'recent' | 'pending'; operation?: string } & (
  | { k: 'user'; key: string; sender?: Sender; text: string; at: number; files?: readonly FileView[]; note?: { text: string; bad?: boolean };
      /** The request this row stands for, named as the journal names it (the identity Check, resend, retry and take-back bind to; the
       *  block `key` is not one). Absent when the host cannot name it. */
      req?: PendingRef;
      /** The row actions on offer now, in display order; absent or empty: none. */
      actions?: readonly RowAction[]; retryChecking?: true;
      /** Queued for the agent and not read by it yet: while a card waits, such a message at the end is drawn after the cards. */
      queued?: true;
      /** Sent into a turn that was already running (the agent reads it at a later step): it does not start a turn of its own. */
      followUp?: true;
      /** On its way to the agent. Its note says so only once that lasts (Late). */
      sending?: true;
      /** The agent turned it away and kept nothing of it: with `takeBack` on offer, its words wait to go back to the box
       *  (useConvComposer). */
      turnedAway?: true }
  // `label` names the trail in one line (while it runs: the running step's input). `count`: how many steps and, once known, how
  // long ("3 steps · 7 s"), whatever runs; a view that previews the step itself beside the trail's name reads this one.
  | { k: 'steps'; key: string; label: string; count?: string; state: StepView['state']; rows: readonly StepView[] }
  // The agent's summary of the conversation before this point (it compacted its context): a note, folded, opened to the summary
  // drawn as a reply's markdown; never a message of the person's (no "You", no row actions).
  | { k: 'summary'; key: string; text: string }
  | { k: 'reply'; key: string; text: string; streaming: boolean; final: boolean; cost: number | null; at: number | null; cut?: string;
      /** The turn's own automatic review runs: this answer may still be replaced. Drawn with an "Under review" mark. */
      underReview?: true;
      /** Its turn has not ended, whatever `streaming` (the caret) says: never a finished answer. Its code draws with no Copy, it has
       *  no footer, and an export marks it unfinished. */
      unfinished?: true;
      /** Plain-language explanation for a saved diagnostic. Copy and turn actions retain the original reply. */
      explanation?: { text: string; link?: { label: string; href: string } };
      /** The 0-based index of the completed turn this reply closes (the transcript's turn_boundaries, the index fork and trim take). Absent
       *  while the reply streams, for the live tail, or when the host has not read the boundaries: such a reply has no turn menu. */
      turn?: number;
      /** A finished turn's last reply only: how many files its edit tools changed (or may have). A count: the files themselves are
       *  the snapshot's `edits` (memory only), never a block's. */
      files?: number }
  | { k: 'decided'; key: string; d: DecidedView }
  // The automatic review of a turn's work, as the agent reported it (core's parser), drawn by the kit in its own words: the step that
  // runs (Stop on it is the turn's Stop, or for a review a person asked for the cancel of the task that records it), then the report.
  // `since`: when this page saw it start (Unix ms); absent: it did not, and no time is shown. Never a turn of the person's.
  // `stop`: this page's Stop of a review a person asked for (a turn's own review stops with the turn): on its way, forwarded, its answer
  // lost (may have gone through: only Check again), or refused.
  | { k: 'review'; key: string; review: agent.AutoReview; since?: number; stop?: 'sending' | 'sent' | 'unknown' | 'refused';
      /** The turn ended while this review was shown running and its report could not be read: it no longer runs, and how it ended
       *  is not known. */
      lost?: true }
  // `recheck`: the turn's outcome is not known ("Couldn't tell"); an active source with `recheckOutcome` offers Check again on it.
  // `stop`: the line says a Stop's answer never came (it may have gone through): a composer adds no Stop note beside it
  // (useConvComposer stopShown), so the chat says it once.
  // `link`: the Hub page where the next step is taken (a failure no Retry helps: the models page), drawn as a button beside it.
  // `ways`: a refusal with more than one way on, or with one that is not a Hub page: a button each, in this order.
  // `end`: the line says how a turn that did not complete ended, with the agent's own code ('' for none). Read, never drawn.
  // `limit`: the model was busy or its plan's limit is reached; the host's way on (SessionView limitOffer) is drawn under
  // the last one while nothing was sent after it (`limitKeyOf`).
  // `signIn`: the model's sign-in or its plan did not hold; the host's way on (SessionView signIn) is drawn the same way.
  | { k: 'line'; key: string; text: string; tone: 'muted' | 'bad' | 'info'; end?: { state: 'failed' | 'cancelled' | 'interrupted'; code: string }; heading?: boolean; diagnostic?: true; recheck?: true; stop?: true; retryRefused?: true; limit?: true; signIn?: true; credit?: CreditLinks; link?: { label: string; href: string }; ways?: readonly LineWay[];
      /** The line stands for a whole saved answer that failed: the 0-based turn whose menu is drawn under it, as on a reply. */
      turn?: number;
      /** A `signIn` line only: SignInTurn failedAt. */
      failedAt?: number;
      /** How a workflow run went: a failed one is the run's failure, never this turn's (no Retry of the message goes with it). */
      run?: true });

/** The key of the line that says the newest turn met its model's limit, or null: a message after it makes it old news. */
export function limitKeyOf(blocks: readonly ConvBlock[]): string | null {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i] as ConvBlock;
    if (b.k === 'user') return null;
    if (b.k === 'line' && b.limit) return b.key;
  }
  return null;
}

/** The newest turn stopped because the model's sign-in or its plan does not hold: that line, or null (as limitKeyOf). */
export function signInKeyOf(blocks: readonly ConvBlock[]): string | null {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i] as ConvBlock;
    if (b.k === 'user') return null;
    if (b.k === 'line' && b.signIn) return b.key;
  }
  return null;
}

/** That line's failure by name (null without one): its chat and its turn, or the message above it where the source names no turn. The
 *  next failure may stand in the same row, under the same key: only this tells the two apart. */
export function signInFailureOf(ref: ConversationSource['ref'], blocks: readonly ConvBlock[]): string | null {
  const key = signInKeyOf(blocks);
  if (key === null) return null;
  const at = blocks.findIndex((b) => b.key === key);
  const turn = blocks[at]!.operation;
  return JSON.stringify(['sid' in ref ? convKey(ref) : ref.bot, ...(turn ? [turn] : ['', key, blocks.slice(0, at).findLast((b) => b.k === 'user')?.key ?? ''])]);
}

/** What a host needs to draw the way on under such a line (SessionView signIn). */
export interface SignInTurn {
  /** The agent's own code of the failure. Read, never drawn. */
  code: string;
  /** What the person had written, '' when the line answers no message of theirs. When they wrote it is not told: a message sent again
   *  keeps its first time, so it says nothing of when the turn failed. */
  text: string;
  /** This very failure by name (`signInFailureOf`): what a host knows of one says nothing of the next. */
  failure: string;
  /** When the turn failed (epoch ms, by this browser's clock where the turn began on this page); absent where the agent does not say. */
  failedAt?: number;
  /** The turn's own Retry as "Send again", null where the turn offers none. A host that can tell shows it only once the plan can
   *  answer; one that cannot (a Board tile) leaves it beside its way on. */
  again: ReactNode;
  /** The host says whether what stopped the turn is put right: then the line above, which says that it is not, goes. The same function
   *  for as long as the failure is the same. */
  onOver?: (over: boolean) => void;
}

export interface GateEntry {
  key: string;
  /** A queued reply was refused while this same question stayed open. */
  declineRefused?: true;
  /** The agent refused the last answer and the question still waits: the agent's reason, '' when it gave none. */
  answerRefused?: string;
  /** The gate this card was drawn for: a decision names it, never a gate that replaced it before the repaint. */
  ref: GateRef;
  gate: GateView;
  /** A helper's gate (asked by a sub-task). Answered here like the lead's when the source can decide it (`can()`). */
  helper: boolean;
  /** The helper's name as the agent gives it (its id), when the host knows it. */
  helperName?: string;
  addressing: boolean;
  held: 'claiming' | 'full' | null;
  /** 'sending': on its way; 'unknown': the answer was lost. */
  decision: 'sending' | 'unknown' | null;
  /** With 'unknown': the gate no longer waits and no evidence (our request_id named, another decision named, or an end
   *  without a decision) says what happened, so it stays unknown. */
  gone?: boolean;
  /** The decision this page sent, for the lost-answer words; absent when the host does not know it. */
  sent?: GateChoice;
}

/** Where and how a conversation runs, in the host's words (the header and Details read the same record). */
export interface ConvMeta {
  /** The computer as the person knows it, never an id. */
  computer: string;
  /** The realm's name. */
  realm: string;
  folder?: string;
  agent?: string;
  botName?: string;
  /** Where that agent's own page is, when the host has one: its name then links there. */
  agentHref?: string;
  model?: string;
  status: 'loading' | 'idle' | 'running' | 'needs' | 'paused' | 'closed' | 'unreachable';
  /** The computer's own state as the host's computer list says it (core computerState), for the header's computer chip: the
   *  computer, never the conversation (that is `status`). Absent while the host does not know it: no state is drawn. */
  computerState?: 'running' | 'stopped' | 'starting' | 'attention';
}

/** The header's "Can't reach" says nothing the computer chip does not already: the chip names the computer stopped, starting or
 *  needing attention (the host draws why, and what to do, below the header). Web and terminal headers alike leave it out then. */
export function reachSaidByChip(m: ConvMeta): boolean {
  return m.status === 'unreachable' && m.computerState !== undefined && m.computerState !== 'running';
}

/** The host's word on the computer a chat runs on when that computer cannot serve the chat now: `stopped` (stopped or paused),
 *  `starting`, `provisioning` (being set up), `failed` (the computer failed), `unreachable` (its agent does not answer).
 *  `starting` on a stopped one: a Start this page asked for is on its way. A host that draws its own recovery for these says so
 *  once, and the source's own reach line can be left out then. */
export interface ConvComputer {
  k: 'stopped' | 'starting' | 'provisioning' | 'failed' | 'unreachable';
  starting?: true;
  /** A stopped computer whose last Start was refused (never while a start runs). */
  refused?: true;
  /** A stopped computer whose server ended: nothing can start it, so no Start is offered. */
  expired?: true;
  /** With `unreachable`: the agent does answer, but not for this chat (gone, or not reachable for this account). */
  chat?: true;
}
/** One file the chat's edit tools changed, from the tools' own inputs: `diff` is an edit's replaced and new text (each
 *  possibly cut, `cut`), `meta` the host's one-line size, `unsure` a call whose outcome is not known (it may have run),
 *  `open` the Hub path that shows the file's folder in Files (absent when the host cannot name one). Memory only: a host never
 *  stores these. 'written' is a whole-file write: its content is never kept or shown. */
export interface EditView {
  id: string;
  path: string;
  verb: 'edited' | 'written' | 'created' | 'deleted';
  meta?: string;
  diff?: { old: string; new: string; all?: boolean };
  cut?: boolean;
  unsure?: boolean;
  /** The call named another computer than the chat's: the row says which, as written. */
  computer?: string;
  open?: string;
}

/** What the newest turn is doing now, when the host can say more than the facts do (the working row, turnPhase.ts). `sending`: the
 *  message left this page and the agent has not taken it yet. `catching_up`: the chat is shown from what this browser remembers
 *  while the agent is asked what happened meanwhile (nothing is proven running). `step`: the tool step running now, in the trail's
 *  own words. */
export interface ConvActivity {
  phase: 'sending' | 'working' | 'waiting' | 'stopping' | 'reconnecting' | 'catching_up' | 'lost';
  step?: { verb: string; summary?: string; /** What it is for, in the agent's own words: said in place of the two. */ purpose?: string };
}

export interface ConvSnapshot {
  /** What `can()` reads. */
  facts: CapFacts;
  /** The host's own word on the running turn; absent: the working row derives its phase from `facts`, `gates` and `blocks`. */
  activity?: ConvActivity;
  /** What a running turn waits on while no step runs and no reply streams, when the host knows: `compacting` (the agent is making
   *  the conversation shorter) or `thinking` (the model is working on the next step). Absent: the working row keeps its generic line. */
  work?: 'compacting' | 'thinking';
  /** What runs in the turn, in the host's own words ("Running nightly-check, step 2 of 3"): the working row says it for as long as it is
   *  given, instead of a tool's step, a reply being written or `thinking`. */
  workOn?: string;
  title: string | null;
  blocks: readonly ConvBlock[];
  gates: readonly GateEntry[];
  /** True while the transcript above the first block has not been read (a gap). */
  gapTop?: boolean;
  /** The blocks are this browser's saved copy of the chat (`at`: when it was kept), shown while its computer is read; they go
   *  as soon as the computer answers. A saved copy is never merged with the answer and nothing in it can be acted on. */
  saved?: { at: number };
  older?: readonly ConvBlock[];
  /** Opaque identity of the accepted snapshot. A changed target invalidates confirmation. */
  historyVersion?: object;
  /** Moves whenever the host saw a review's report end (shown in the conversation or not): Details > Reviews reads again. */
  reviewsRev?: number;
  /** Where it runs; absent while unknown. */
  meta?: ConvMeta;
  /** The computer cannot serve the chat now, and why (ConvComputer); absent while it can, or while the host cannot tell. */
  computer?: ConvComputer;
  /** The running turn's id as the agent named it; absent while no turn runs or before the agent named it. The same turn keeps
   *  it across follow-ups, transcript rebuilds and reopened sources, so it is the one turn identity an attempt may bind to
   *  (a transcript row's key is not). */
  turnId?: string;
  /** The turn facts agree with the agent's own state, read since this source opened (the turn it names is the one shown running,
   *  or none runs and it names none). Without it they may come from a stored record only, so an idle chat or a missing turnId is
   *  no proof that an earlier turn ended. */
  turnConfirmed?: true;
  /** The newest turn shown ended (its end came from the agent: a done frame or its receipt), by its agent id. */
  endedTurnId?: string;
  /** The newest turn of the saved record shown here, by its agent id: one that ran on another device is known by this alone. */
  savedTurnId?: string;
  /** Edits made with the edit tools in this chat (inputs only; commands and shell changes are not listed). */
  edits?: readonly EditView[];
  /** How many more files changed than `edits` lists (it lists the newest; a host caps it). */
  editsMore?: number;
  /** Details > Usage: the turns this viewer saw run, in order, one entry per turn whatever its blocks are, with the foreground model
   *  responses the stream reported for it (the four counts a usage row carries); kept when the chat is rebuilt from its transcript or
   *  opened again in this tab. `key`: the turn's own, the same across follow-ups and rebuilds. `turn`: its 1-based place among the turns
   *  shown. `asked`: the turn's own question, '' when it is not shown (a turn started elsewhere, above the read part). A turn with none
   *  (one this viewer did not see run, every count unreadable) is not listed: its requests stay Other spend. */
  usage?: readonly { key: string; turn: number; asked: string; responses: readonly { input: number; output: number; cacheRead: number; cacheWrite: number }[] }[];
  /** Moves each time a response of the chat finishes, also one with no usage row (a cost-only one): Details > Usage reads again. */
  usageRev?: number;
}

/** The read side. */
export interface ConversationSource {
  stopTrackingTrim?(attempt: object): void;
  refreshHistory?(): void;
  /** Reads the conversation again after it had no saved history (facts.reach 'missing'), for every holder of it at once. */
  again?(): void;
  validateTrim?(turn: number, version: object): Promise<boolean>;
  removeEarlier?(): Promise<boolean>;
  readonly kind: 'session' | 'bot';
  readonly ref: ConvRef | { bot: string };
  snapshot(): ConvSnapshot;
  subscribe(fn: () => void): () => void;
  watch(w: Watch, rank?: WatchRank): void;
  /** `g`: the card a decision or an answer is for; without it, the first card that waits. */
  can(a: Action, g?: GateRef): Capability;
}

/** Why a fork came to what it did (ActiveSource.fork / checkFork): the host chooses tone and actions from this alone, never from the words. */
export type ForkReason =
  | 'opened' | 'none' | 'gone' | 'unconfirmed' | 'busy' | 'pending' | 'lost' | 'handoff' | 'inFlight'
  | 'untracked' | 'full' | 'refused' | 'notOpen' | 'changed' | 'approval' | 'notRead' | 'notRemembered' | 'unreadable' | 'account';
/** What a fork came to (ActiveSource.fork), in the host's words. `opened` is the only outcome a host navigates on, and it exists only
 *  once the create is settled. `refused`: this action ended with nothing of its own pending (for `gone` and `unconfirmed` the target is
 *  free again, which does not mean that none was made). `unknown`: a record of this fork remains pending under create key `k1`, and
 *  `checkFork(k1)` recovers it. */
export type ForkOutcome =
  | { k: 'opened'; sid: string; guard?: ForkGuard }
  | { k: 'refused'; words: string; reason: ForkReason; guard?: ForkGuard }
  | { k: 'unknown'; words: string; reason: ForkReason; k1: string; guard?: ForkGuard };
/** Set by a host that decided an outcome for ONE account. `still()` says whether that account is the shown one; a host reads it in the very turn it
 *  acts on the outcome (`forkNow`), because a Check's answer travels through promise reactions in which the shown account can change. `moved` is what
 *  the outcome then becomes: unknown (reason `account`) under the create key that was checked. */
export interface ForkGuard {
  readonly still: () => boolean;
  readonly moved: { readonly words: string; readonly k1: string };
}

/** One unconfirmed fork as a list or a band shows it. */
export interface ForkRowView {
  readonly k1: string;
  /** The parent chat and the 0-based turn it copies through (null: the whole chat). Null parent: its stored origin could not be read. */
  readonly parent: string | null;
  readonly turn: number | null;
  /** The whole chat continued on a Hoody model (`continueOnHoody`), not a plain fork of it. */
  readonly hoody?: true;
  readonly bad: boolean;
  readonly hidden: boolean;
  /** A press on this page is making it now. */
  readonly mine: boolean;
}

/** One file of the draft the host holds for this chat (a Not sent message taken back brings its files here). Never its bytes. */
export interface DraftFile {
  id: string;
  kind: 'image' | 'text';
  name: string;
  /** A thumbnail URL for an image, else null. */
  url: string | null;
  bytes: number;
  lines: number;
  resized?: { from: number; to: number };
}

/** The activated source: the only way to send, stop, decide, answer or check. */
/** A read of the session's review reports: the reports, or what refused it (`error` null: an answer that is not the contract's). */
/** `wait`: the chat is not bound to its session yet (it is still opening), so nothing was read: read again once it is. */
export type ReviewReportsRead = { ok: true; reports: readonly agent.ReviewReport[] } | { ok: false; error: unknown } | { ok: 'wait' };

export interface ActiveSource extends ConversationSource {
  /** While the person has this chat open, restore a saved approval. Return the cleanup for leaving the chat. */
  showChat?(onCleared?: () => void): () => void;
  /** A confirmed trim keeps the named turn and everything before it. */
  trimmed?(last: number, version?: object): void;
  send(d: Draft, o?: { autoApproveTurn?: boolean }): Promise<SendOutcome>;
  stop(scope: 'turn' | 'chat'): Promise<SendOutcome>;
  decide(g: GateRef, d: Decision): Promise<SendOutcome>;
  answer(g: GateRef, a: Answer): Promise<SendOutcome>;
  /** Who holds a Strict chat's approvals, as this page knows it (`subscribe` tells when it moves), and asking for them: the answer
   *  says whether this page holds them now. The agent hands them over only once the other holder let go or its time ran out. Absent
   *  on a source whose host has none. */
  approvals?: { phase(): ApproverPhase; take(): Promise<boolean> };
  /** A read (by key, or the row's read), then a by-key retire after a miss; never sends again. */
  check(p: PendingRef): Promise<SendOutcome>;
  /** Reads the conversation again for a turn whose outcome is not known (a line with `recheck`); never sends. Absent on a
   *  source whose host cannot. */
  recheckOutcome?(): void;
  /** Starts the chat's stopped computer (snapshot `computer.k === 'stopped'`), once: a press while one is on its way does nothing,
   *  a lost answer is read back from the computer's state (never sent again), and the chat opens by itself once its agent
   *  answers. Absent on a source whose host cannot. */
  startComputer?(): void;
  /** Reads the computer and its agent again from the start (a computer that failed, or an agent that did not answer); never
   *  sends. Absent on a source whose host cannot. */
  reopen?(): void;
  /** Stops the review a person asked for that task `taskId` records (a review block with `requested`): sent once, checked against
   *  can('stopReview') at the press. `done` says only that the agent took the request; the review's report says how it ended.
   *  `unknown`: the answer was lost, and only `checkReview` reads it back. Absent on a source whose host cannot. */
  stopReview?(taskId: string): Promise<SendOutcome>;
  /** Reads back how the review a person asked for ended, after a Stop whose answer was lost (its report); never sends. */
  checkReview?(): void;
  /** Reads the session's review reports (the agent keeps the newest 16), newest first: a read only. Absent on a source whose host
   *  cannot. */
  reviewReports?(): Promise<ReviewReportsRead>;
  /** Send again a message the agent definitely did not take (a row with `resend` on offer): the host's own resend, which never asks
   *  a key that was tried again. `done` only on proof it was taken; a refusal when the row is no longer Not sent; otherwise `unknown`.
   *  Absent on a source whose host offers no row actions (no row then lists any). */
  resend?(p: PendingRef): Promise<SendOutcome>;
  /** Retry the prompt of a turn that failed (a row with `retry` on offer), as a new message with its own text and files. */
  retry?(p: PendingRef, ask?: AskRetryConfirmation): Promise<SendOutcome>;
  /** Take a Not sent message back to the draft (a row with `takeBack` on offer). A local change: nothing is sent. */
  takeBack?(p: PendingRef): TakeBack;
  /** Ask the agent to take a queued follow-up back (a row with `withdraw` or `editQueued` on offer). `then`: what the press was for; with
   *  'edit' a withdrawn message's text comes back in the outcome. Once sent it is never sent again for that row: a lost answer is read
   *  back by the row's Check. Absent on a source whose host cannot. */
  withdraw?(p: PendingRef, then: 'remove' | 'edit'): Promise<WithdrawOutcome>;
  /** The person dismisses a "not sure" decision whose gate is gone from the agent and that no read could settle, after the
   *  card's warned Stop tracking question: the entry of exactly the attempt `tok` (canDismiss's answer when the card was
   *  drawn) is removed and the card is answerable again; another attempt there now frees nothing. Nothing is sent
   *  (engine.dismissDecision). */
  dismissDecision(g: GateRef, tok: number): void;
  /** The attempt the engine can dismiss for that gate (its tok: a journaled engine holding a "not sure" decision there), or
   *  false: the card offers Stop tracking only then, bound to that attempt. */
  canDismiss(g: GateRef): number | false;
  /** Switch auto-approve ("Allow everything") for this chat on or off as the person's own choice: the host's write, which the
   *  host then keeps (a host that guards its sends puts back an On it did not make itself). Sent once, under the conversation's
   *  shared approval attempt (kit/agent/useApproval.ts), so Details and every other switch see it; what it came to is what the
   *  approvals read shows. False: nothing was sent (no session yet, another change unsettled, the host busy with one, or
   *  `can('setYolo')` refuses). Absent on a source whose host cannot. The caller asks the person first before `true`.
   *  `at`: the computer as the caller's own approvals read names it, so that read sees this attempt (default: the host's own). */
  setAutoApprove?(want: boolean, at?: { project: { id: string }; container: { id: string; server_name?: string } }): boolean;
  /** This chat's approvals were changed outside the host (the mode, from a page): the host reads its own copy again. */
  approvalChanged?(): void;
  /** Forks this chat: from a turn (`turn`: its 0-based index in the chat's turn boundaries, the `turn` a reply block carries; `pin`: the
   *  boundary the page read for it, which is re-read at press, and which the source supplies from what it shows when left out) or,
   *  without `o`, the whole chat. Absent on a source that cannot fork. */
  fork?(o?: { turn: number; pin?: number }): Promise<ForkOutcome>;
  /** Forks the whole chat onto a Hoody model: a new chat with this conversation, this one stays as it is. For a chat on Claude Code or
   *  Antigravity. An outcome and a pending row like `fork`'s, a target of its own (`ForkRowView.hoody`). Absent on a source that cannot. */
  continueOnHoody?(): Promise<ForkOutcome>;
  /** The agent keeps the thinking level of a chat on a Hoody model (capability session_effort). An older one forgets it when it restarts
   *  or the chat rests, so none is offered there. Absent or false: it does not, or it is not known yet. */
  readonly keepsLevel?: boolean;
  /** Checks a fork that is pending under create key `k1` (what `unknown` carried, or a row): what the computer holds under the key, and
   *  when nothing does and nobody can be making it, a retire that proves it was never made. Never sends it. Absent with `fork`. */
  checkFork?(k1: string): Promise<ForkOutcome>;
  /** Hides the row of a pending fork (display only: it still counts and still blocks its target). */
  hideFork?(k1: string): Promise<boolean>;
  /** This chat's unconfirmed forks (its computer and realm; the host filters by parent), or null when they cannot be read now. */
  forks?(): readonly ForkRowView[] | null;
  /** The chat's shell jobs from the agent's per-session list, with a Stop of one (shellJobStop.ts): the same store for
   *  as long as this source is held, its Stop checked against can('stopJob') at the press. Absent for a source that has no shell
   *  jobs (a Bot); null while the chat's computer cannot be read. */
  shellJobs?(): ShellJobStops | null;
  /** The account's last usage-limit reading for this chat (rateLimit.ts), or null when none arrived. It
   *  changes only with a frame that supersedes it, so a host reads it under subscribe. Absent for a source with no agent
   *  stream (a Bot). */
  rateLimit?(): RateLimitReading | null;
  /** The files the host already holds for this chat's NEXT message (a Not sent message taken back brings its files here; they go with the
   *  next send), read-only; it changes only with the host's draft, so a surface reads it under subscribe, and the same list is returned until it
   *  does. A composer that offers Edit on a row with files draws these as chips the person can remove, or it must not offer it: they would
   *  otherwise go with a send unseen. Declared together with `dropDraftFile`. Absent for a source whose host keeps no such draft. */
  draftFiles?(): readonly DraftFile[];
  /** Removes one of `draftFiles` from the host's draft (nothing is sent). */
  dropDraftFile?(id: string): void;
}

/** A gate card's identity in the page (its wrap's data-gate-key): key, gate id and generation. */
export const gateIdOf = (g: GateEntry): string => `${g.key}:${g.ref.id}:${g.ref.generation}`;

/** Check whether the conversation source remains active. */
export const isActive = (s: ConversationSource): s is ActiveSource => typeof (s as Partial<ActiveSource>).send === 'function';
