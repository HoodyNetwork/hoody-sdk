// shape.ts: what a chat IS for the one chat library, whoever answers in it. A Bot and an agent (Claude Code, Codex, Gemini, Hoody Free)
// are drawn by the same parts from this one shape; what differs between them is data (`can`, `who`, and what the talk holds), never a
// second component. bot.ts and agent.ts turn today's reads into it; nothing here reads, sends or decides by itself.
//
// Rules for every part:
//   - A part never asks `kind` to decide what it offers: it asks `can`. `kind` picks a face and a word, nothing else.
//   - `can[x]` missing: this one does not have it, and nothing is drawn. `ok: false`: it has it but not now, and the part says `why`.
//   - All text is ready to show (the adapters hid keys and cleaned it); a part never shows a code or an id.
//   - The talk reuses the agent source's blocks (steps, reply, decided ...), so the kit's own StepTrail, Prose, ReviewStrip and SourceGate
//     draw them unchanged.
import type { ReactNode } from 'react';
import type { FileView, GateEntry, ConvBlock, GateRef, Decision, Answer, SendOutcome, PendingRef, RowAction, EditView } from '../agent/source';
import type { RateLimitReading } from '../agent/rateLimit';
import type { TalkBy } from '../agent/talkParts';

export type ChatKind = 'bot' | 'agent';

/** Whose AI answers: the mark, and the row in the model's dropdown. `other`: a key of the person's own at another provider. */
export type ChatProvider = 'claude' | 'openai' | 'google' | 'hoody' | 'other';

// ---- what may be done here ----

/** Whether something may be done now. `why`: one plain sentence, ready to show. */
export type May = { readonly ok: true } | { readonly ok: false; readonly why: string };
export const MAY: May = Object.freeze({ ok: true });

/** Everything that can differ between two chats. Each names one thing a person does or sets, in one place of the page. Which kind has
 *  which, with its call: CAN.md at the root of this copy. `schedule`, `pause` and `share` are given by neither adapter: no chat of
 *  either kind has a call or a control for them today. */
export type ChatAbility =
  // the message box. `queue`: written while it works, it waits; `steer`: it may interrupt; `takeBack`: a waiting one can be taken back.
  | 'send' | 'queue' | 'steer' | 'takeBack' | 'retry' | 'attach' | 'slash' | 'mention' | 'voice' | 'stop'
  // how it works. `askFirst`: approvals asked always or when needed (an agent); a Bot has guardrails, under `permissions`.
  | 'switchModel' | 'thinking' | 'helpers' | 'permissions' | 'askFirst' | 'allowSession' | 'review' | 'verbosity'
  // where it works
  | 'folder' | 'changes' | 'branch' | 'files' | 'tasks' | 'usage'
  // how others reach it
  | 'chatApps' | 'publicLink' | 'schedule' | 'share'
  // the chat itself
  | 'pause' | 'rename' | 'close' | 'remove' | 'restart' | 'archive' | 'compact' | 'export' | 'fork' | 'trim';

export type ChatCan = Readonly<Partial<Record<ChatAbility, May>>>;

/** It has this at all: draw it. */
export const has = (c: ChatCan, a: ChatAbility): boolean => c[a] !== undefined;
/** It may be done now. */
export const may = (c: ChatCan, a: ChatAbility): boolean => c[a]?.ok === true;
/** Why it may not be done now; undefined when it may, or when this one does not have it. */
export const whyNot = (c: ChatCan, a: ChatAbility): string | undefined => { const m = c[a]; return m && !m.ok ? m.why : undefined; };

// ---- who and where ----

export interface ChatWho {
  readonly name: string;
  /** A Bot: its colour or picture key as the host's BotMark takes it. An agent: absent (its provider's mark is the face). */
  readonly sign?: string;
  readonly provider: ChatProvider;
  /** A Bot's job in one line, as the person wrote it. */
  readonly job?: string;
  /** The Bot that started this agent chat. */
  readonly startedBy?: { readonly name: string; readonly href: string };
}

export interface ChatPlace {
  /** The computer by name, never an id, and its own state (never the chat's). */
  readonly computer: string;
  /** Its page; absent: its name is plain words. */
  readonly computerHref?: string;
  readonly computerState?: 'running' | 'stopped' | 'starting' | 'attention';
  readonly realm?: string;
  /** Whole path; the parts shorten it. */
  readonly folder?: string;
  readonly branch?: string;
}

export interface ChatModel {
  /** As the person knows it ("Claude Opus 5.6"); '' while it is not read. */
  readonly label: string;
  readonly provider: ChatProvider;
  /** How hard it thinks, in the person's words; absent: the model's own setting or not known. */
  readonly thinking?: string;
}

/** One word for the head and the list. `needs`: a person must decide. `failed`: its last run failed and nobody wrote since. `off`: its
 *  computer does not run. `stateWhy` says the reason. On the face (Face.tsx): idle and loading rest; paused, closed and off rest, dimmed. */
export type ChatState = 'loading' | 'idle' | 'working' | 'needs' | 'failed' | 'paused' | 'closed' | 'off' | 'unreachable';

// ---- the talk ----

type Block<K extends ConvBlock['k']> = Extract<ConvBlock, { k: K }>;

/** Who wrote a message that is not the reader's own, and how it came (its `door`: a chat app, the Bot's link, a voice call, another Bot). */
export type ChatFrom = TalkBy;

export type TalkItem =
  /** A message to it. `from` missing: the reader wrote it here. */
  | (Block<'user'> & { readonly from?: ChatFrom; readonly spoken?: { readonly seconds: number } })
  | Block<'steps'> | Block<'summary'> | Block<'decided'> | Block<'review'> | Block<'line'>
  /** Its answer. `made`: files it handed over with it. */
  | (Block<'reply'> & { readonly made?: readonly FileView[] })
  /** Work it gave to a helper or an agent, and what came of it: one folded line, opened to the report. */
  | { readonly k: 'task'; readonly key: string; readonly at?: number; readonly title: string; readonly state: 'working' | 'waiting' | 'done' | 'failed' | 'stopped';
      readonly provider?: ChatProvider; readonly computer?: string; readonly report?: string; readonly href?: string }
  /** A card only the host can draw (a plan's sign-in, a workflow's plan, a Feed made here). It stands in the talk like an answer. */
  | { readonly k: 'card'; readonly key: string; readonly at?: number; readonly node: ReactNode };

/** What it does now, for the one living line at the end of the talk. */
export interface ChatDoing {
  readonly phase: 'sending' | 'working' | 'writing' | 'waiting' | 'stopping' | 'reconnecting' | 'catchingUp' | 'lost';
  /** In words, when known: "Run bun test". */
  readonly now?: string;
  /** Since when (epoch ms); absent: not known, and no time is shown. */
  readonly since?: number;
  readonly step?: number;
}

/** A message it has not read yet. */
export interface ChatQueued {
  readonly key: string;
  readonly text: string;
  readonly files?: readonly FileView[];
  readonly note?: { readonly text: string; readonly bad?: boolean };
  readonly req?: PendingRef;
  readonly actions?: readonly RowAction[];
}

/** An agent or helper at work for this chat. */
export interface ChatHelper {
  readonly key: string;
  readonly name: string;
  readonly provider?: ChatProvider;
  readonly state: 'working' | 'waiting' | 'done' | 'failed' | 'stopped';
  readonly now?: string;
  readonly since?: number;
  readonly href?: string;
}

/** What may be done, as calls. One is given exactly where `can` has its ability; a part checks `can` again at the press. */
export interface ChatDo {
  readonly stop?: () => void;
  readonly decide?: (g: GateRef, d: Decision) => Promise<SendOutcome>;
  readonly answer?: (g: GateRef, a: Answer) => Promise<SendOutcome>;
  /** A row action of a message or a queued one (send again, edit, remove, check). */
  readonly row?: (req: PendingRef, a: RowAction) => void;
  readonly older?: () => void;
  readonly retry?: () => void;
}

export interface Chat {
  readonly kind: ChatKind;
  /** The same for as long as it is the same chat (drafts, scroll place and open folds hang on it). */
  readonly key: string;
  readonly who: ChatWho;
  readonly place: ChatPlace;
  readonly model: ChatModel;
  readonly can: ChatCan;
  readonly state: ChatState;
  /** Why it stands so, in one sentence ready to show: what failed, why it cannot be reached. */
  readonly stateWhy?: string;
  readonly title: string;
  readonly talk: readonly TalkItem[];
  /** Requests that wait on a person, the oldest first. */
  readonly asks: readonly GateEntry[];
  readonly queue: readonly ChatQueued[];
  /** How many wait when their words are not known here (a Bot's from other doors); absent: `queue` is all. */
  readonly queued?: number;
  readonly doing: ChatDoing | null;
  readonly helpers: readonly ChatHelper[];
  /** Files its edit tools changed in this chat. */
  readonly edits: readonly EditView[];
  /** How many more changed files the source left out. */
  readonly editsMore?: number;
  readonly limit: RateLimitReading | null;
  /** Older messages exist above; `loading` while they are read. */
  readonly older?: { readonly loading: boolean; readonly failed: boolean };
  readonly do: ChatDo;
}
