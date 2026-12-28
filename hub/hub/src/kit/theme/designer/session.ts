// The designer session: the one seam between the Settings → Theme panel (UI) and what makes the design (agentSession.ts).
// The panel renders only what this interface returns; it never calls a route itself.
import type { agent } from '@core';
import type { EndWhy } from './loop';

/** How hard a chat's model thinks; '' is the model's own setting. */
export type Level = agent.Effort | '';

/** A string key of the designer's strings table, with its values. */
export interface Line { key: string; vars?: Readonly<Record<string, string>> }

/** A chat model the designer offers. `usual`: the one a new chat on this computer takes; it is picked until the person picks. */
export interface ModelChoice {
  spec: string;
  label: string;
  usual?: true;
  /** USD per million tokens, or null when the row lists no price. */
  price: { in: number; out: number } | null;
  /** The thinking levels it takes, lowest first; absent or empty: none can be set. */
  levels?: readonly agent.Effort[];
}

/** The computer the calls run on (the one Ask would send to now). */
export interface ComputerChoice {
  id: string;
  name: string;
  running: boolean;
  /** Stopped, so a start would run it (not paused, starting or failed). */
  startable?: boolean;
}

/** A conform() note, or a contrast note on the document's own colours (`half` and `ratio`, look/contrast.ts): shown on
 *  the card, never a refusal. */
export interface ConformNote { code: string; path: string; half?: 'light' | 'dark' | 'both'; ratio?: number }

/** The note of a design in place of Home without the "Needs you" strip (v3adapter.ts conformNotes): nothing else on that page
 *  tells of a computer in trouble or a change that was not confirmed. The preview's bar says it too, because Keep is there. */
export const NO_NEEDS_YOU = 'no-needs-you';

/** What the cost line shows: already worded, the panel only renders it. */
export interface UsageView { lines: readonly Line[] }

/** What a card shows of one design. `cannot`: what the agent could not do of the wish, in its words. `open`: how many of the
 *  design's own data entries nothing stands behind yet. */
export interface CardView { doc: unknown; name: string; reason: string; summary: readonly Line[]; notes: readonly ConformNote[]; cannot?: readonly string[]; open?: number }

/** How a wish given to the dashboard agent can end without a design (agentSession.ts). */
export type AgentEnd =
  | 'oldAgent' | 'agentUnread' | 'noAgent' | 'oneRealm' | 'notStarted' | 'startUnknown' | 'notSent' | 'sendUnknown' | 'designTooLong'
  | 'recordUnread' | 'noDesign' | 'gap' | 'stopped' | 'agentFailed' | 'notShown';

export type MessageOutcome =
  /** `answer`: the agent's own words. `others`: more designs of the same wish. `show`: the design is new, so the panel
   *  previews it at once. */
  | (CardView & { k: 'card'; usage: UsageView; answer?: string; others?: readonly CardView[]; show?: true })
  /** `detail`: what the reader refused last, worded (codes.ts). `answer`: the agent's or the chat's own words. */
  | { k: 'end'; why: EndWhy | AgentEnd | 'noComputer' | 'noModel' | 'modelsUnread'; text: Line; detail?: Line; answer?: string; usage: UsageView }
  | { k: 'stale' };

/** Where the agent's chat is: the computer by its handle and id, the realm and the chat. */
export interface ChatPlace { readonly computer: string; readonly realm: string; readonly sid: string; readonly id: string }
/** The agent's chat beside the panel. `waits`: it needs the person there, or cannot be reached. The same object until
 *  something of it changes. */
export interface ChatState { readonly place: ChatPlace; readonly running: boolean; readonly waits: 'question' | 'approval' | 'reach' | null }
/** The last chat of this computer, found again when the panel opens. `spec` and `level`: its model and how hard that
 *  thinks, null when it is not known. */
export interface Resumed { wish: string; spec: string | null; level: Level | null; running: boolean; outcome: Promise<MessageOutcome> }

/** What a Start press did: sent (core holds the change; the computer line follows its state), refused because another
 *  change to that computer is out, or failed. */
export type StartOutcome = 'sent' | 'busy' | 'failed';

export interface DesignerSession {
  /** The models to offer; [] when none can be used. */
  models(): Promise<readonly ModelChoice[]>;
  /** The computer the next message runs on, or null (no computer, or not running). */
  computer(): ComputerChoice | null;
  /** "Estimate: about $X" (labelled an estimate), or "Price not listed". */
  estimate(spec: string, wish: string): Line;
  /** One person message: at most 2 admitted completions. Never rejects. `level`: how hard the model thinks from this message
   *  on; absent: as the chat has it. */
  send(wish: string, spec: string, level?: Level): Promise<MessageOutcome>;
  /** Cancels the message in flight (its late answer is dropped). */
  cancel(): void;
  /** The panel calls this on a model or computer change: the message in flight is aborted and its late answer is
   *  dropped (the attempt number moves on). Target, realm and account changes arrive through core on their own. */
  changed(): void;
  /** Start over: the message in flight, the earlier wishes and the last accepted document are dropped, so the next wish
   *  starts from the account's theme. What was learned about the models stays (the scope is the same). */
  startOver(): void;
  /** Starts the computer computer() names (core's lifecycle change). Absent where the Hub offers no start. */
  start?(): Promise<StartOutcome>;
  /** Calls back when the scope moved (the target computer, the realm or the account): the session has already dropped
   *  the message in flight, the wishes, the last accepted document and every per-model memory, so nothing of one scope
   *  reaches another. The panel then clears what it shows and reads the models again. Returns the unsubscribe. */
  onScope?(changed: () => void): () => void;
  /** The agent's chat of this conversation, null before there is one. */
  chat?(): ChatState | null;
  onChat?(changed: () => void): () => void;
  /** Takes the last chat of this computer up again (a reload, the page opened anew); null when there is none to go on with. */
  resume?(): Promise<Resumed | null>;
  /** The person looks at this card's design: the next wish changes that one. */
  look?(doc: unknown): void;
  /** The panel closed: every later answer is dropped. An agent at work goes on in its chat. */
  close(): void;
}
