import type english from './export.strings.en.json';
import type { Catalog, Delegates, Log,Row, Step, Task, Transcript, Usage } from './answers.js';

export interface Source {
  id: string;
  kind: 'chat' | 'bot' | 'task';
  computer: string;
  computerName?: string;
  realmName?: string;
  realm: string;
  title?: string;
  folder?: string;
  bot?: string;
  started?: string;
  agent?: string;
}

export interface Reads {
  transcript(id: string, signal: AbortSignal): Promise<Transcript>;
  tasks(id: string, signal: AbortSignal): Promise<Catalog>;
  task(id: string, tid: string, signal: AbortSignal): Promise<Task>;
  usage(id: string, after_id: number, signal: AbortSignal): Promise<Usage>;
  log(id: string, since: number, limit: 500, signal: AbortSignal): Promise<Log>;
  archive(id: string, since: number, limit: 500, signal: AbortSignal): Promise<Log>;
  /** Every agent the Bot started, open or finished. */
  delegates?(id: string, signal: AbortSignal): Promise<Delegates>;
}
export type Words = typeof english;
export type Hide = (text: string) => { text: string; count: number };
export interface Writing {
  hide: Hide;
  clean(text: string): string;
  hideKeys?: boolean;
  words?: Words;
}
export interface Unread { title: string; reason: string }
export type Missing =
  | { code: 'times' | 'files' | 'trimmed' | 'unfinished' | 'summary' | 'pending' | 'incomplete' | 'noArchive' | 'noHelpers' | 'noSteps' | 'rules' | 'approvals' }
  | { code: 'skipped'; id: string }
  | { code: 'before'; since: string; count: number }
  | { code: 'untimed'; count: number }
  | { code: 'preview'; id: string | number }
  | { code: 'failed' | 'stalled'; part: 'log' | 'archive' | 'usage'; after: number }
  | { code: 'failed'; part: 'catalog' }
  | { code: 'failed'; part: 'task' | 'helper'; id: string };
export type Senders = (text: string) => Pick<Message, 'who' | 'name' | 'at' | 'text'>[] | null;
export interface Options {
  senders?: Senders;
  words?: Words;
  archive?: boolean;
  helpers?: boolean;
  retry?: (error: unknown) => boolean;
  signal?: AbortSignal;
  progress?: (read: number, total: number | null) => void;
  exportedAt?: string;
}
export type Speaker = 'person' | 'bot' | 'agent' | 'helper' | 'system';
export interface Attachment { name: string; type?: string; size?: number; id?: string }
export interface Message {
  who: Speaker;
  defaultName?: boolean;
  name: string;
  at: string | null;
  text: string;
  thinking: string;
  steps: Step[];
  tools: { id?: string; name?: string; input?: unknown; result?: string; error?: boolean }[];
  files: Attachment[];
  ids: Row;
  model?: string;
  thinkingLevel?: string;
  tokens?: number;
  cost?: number;
}
export interface ExportDoc extends Source {
  title: string;
  exportedAt: string;
  messages: Message[];
  missing: Missing[];
  hidden: number;
  agentMasked: boolean;
  helpers: ExportDoc[];
  metadata: Row;
  usage?: Pick<Usage, 'items' | 'totals'>;
  model?: string;
}
