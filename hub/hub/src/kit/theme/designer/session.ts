// The designer session: the one seam between the Settings → Theme panel (UI) and the client (route, pinning, loop).
// The panel renders only what this interface returns; it never calls a route itself.
import type { EndWhy } from './loop';

/** A string key of the designer's strings table, with its values. */
export interface Line { key: string; vars?: Readonly<Record<string, string>> }

/** A chat model the designer offers (scoped catalogue, list(cat, 'explain', …); hoody-ai is hidden here). */
export interface ModelChoice {
  spec: string;
  label: string;
  /** USD per million tokens, or null when the row lists no price. */
  price: { in: number; out: number } | null;
}

/** The computer the calls run on (the one Ask would send to now). */
export interface ComputerChoice {
  id: string;
  name: string;
  running: boolean;
  /** Stopped, so a start would run it (not paused, starting or failed). */
  startable?: boolean;
}

/** A conform() note: shown on the card, never a refusal. */
export interface ConformNote { code: string; path: string }

/** What the cost line shows: already worded, the panel only renders it. */
export interface UsageView { lines: readonly Line[] }

export type MessageOutcome =
  | { k: 'card'; doc: unknown; name: string; reason: string; summary: readonly Line[]; notes: readonly ConformNote[]; usage: UsageView }
  /** `detail`: what the reader refused last, worded (codes.ts), when the message ends refusedTwice. */
  | { k: 'end'; why: EndWhy | 'noComputer' | 'noModel' | 'modelsUnread'; text: Line; detail?: Line; usage: UsageView }
  | { k: 'stale' };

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
  /** One person message: at most 2 admitted completions. Never rejects. */
  send(wish: string, spec: string): Promise<MessageOutcome>;
  /** Cancels the message in flight (its late answer is dropped). */
  cancel(): void;
  /** The panel calls this on a model or computer change: the message in flight is aborted and its late answer is
   *  dropped (the attempt number moves on). Target, realm and account changes arrive through core on their own. */
  changed(): void;
  /** Starts the computer computer() names (core's lifecycle change). Absent where the Hub offers no start. */
  start?(): Promise<StartOutcome>;
  /** Calls back when the scope moved (the target computer, the realm or the account): the session has already dropped
   *  the message in flight, the wishes, the last accepted document and every per-model memory, so nothing of one scope
   *  reaches another. The panel then clears what it shows and reads the models again. Returns the unsubscribe. */
  onScope?(changed: () => void): () => void;
  /** The panel closed: cancels, and every later answer is dropped. */
  close(): void;
}
