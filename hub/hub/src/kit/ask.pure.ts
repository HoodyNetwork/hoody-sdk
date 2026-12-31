// The Ask dock's pure part (split out of ask.ts so the terminal build shares it; the dock's state is in ask.ts): the
// switch, the dock's width bounds, the start message rules and the panel's focus registration. ask.ts re-exports
// every name here. focusFn (the registered focus, a live binding) is for ask.ts.
import type { ComputerRow } from '@core';
// From strings.ts itself, not bidiCopy.ts: bidiCopy reads the DOM (its copy listener), which the terminal build may not
// reach (graph R3); ask.pure is shared with the terminal.
import { deliveries, replyBody } from './agent/messageText';
import { timerTitle } from './agent/timerMessage';
import { mentionsUnpacked } from './mention/mention.pure';
import { unisolateShown } from './strings';

/**
 * The one Ask switch: on.
 * Were it off, the dock would never open, open()/toggle() would do nothing, and the shell would hide every Ask entry
 * (top bar, phone tab, ⌘J).
 */
export const ASK_ENABLED: boolean = true;

export const DOCK_MIN = 320;
export const DOCK_MAX = 560;

/** What a page starts the dock with: the question, and which page asked (for the agent's context). */
export interface AskDraft {
  text: string;
  /** A short label of the asking page, its shown title ("Logs"); never a url or a resource id. */
  source?: string;
  /** Send this text as the first message of a NEW conversation (Home's quick ask); the conversation open before
   *  stays in Recent, untouched. Without it the text fills the composer of a new conversation and is not sent. */
  start?: boolean;
  /** Told each time the start's outcome changes (it may be unknown first, then sent). */
  onStart?: (o: AskStartOutcome) => void;
  /** The computer (container id) the start is for: only that computer's panel takes it. Without it: any. */
  computer?: string;
  /** A start's own AI (a picker spec) and how hard it thinks, chosen on the asking page: for this conversation only. */
  model?: string;
  level?: string;
  /** The realm chosen on the asking page, for a computer in several. */
  realm?: string;
  /** The files that go with the message: pictures (base64) and text files, as a start of the chat page carries them. */
  images?: readonly { name: string; mime: string; data: string }[];
  files?: readonly { name: string; text: string }[];
}

/** How a start ended: the agent took it, nothing reached the agent, or it may have (never shown as either). */
export type AskStartOutcome = 'sent' | 'notSent' | 'unknown';

// The Ask panel's focus (src/ask registers it while mounted): pages reach it only through AskDock.focus.
export let focusFn: (() => boolean) | null = null;

/** The Ask panel registers how to focus itself (its gate card, else its composer); null when it unmounts. */
export function setAskFocus(fn: (() => boolean) | null): void {
  focusFn = fn;
}

/** The longest message the agent takes, in characters as the engine counts them (ask/logic MAX_TEXT, textLength;
 *  a test keeps them equal). */
export const ASK_MAX_TEXT = 4000;
// U+2060 (word joiner, invisible) makes the marker unambiguous: it is taken out of every text a person or a page
// hands in (dock starts, page context, the composer), so only startAgentConversation ever writes the marker.
const WJ = '\u2060';
/** Where a page's context starts inside the sent message. The agent reads "Context" as written; the panel shows the
 *  part after it as the message's Context block, never hidden. */
export const ASK_CONTEXT_MARK = `\n\n${WJ}Context${WJ}\n`;
const CLIP_NOTE = '\n[…]';

/** Text a person or a page hands in, with the marker's invisible character taken out (it carries no meaning), and the
 *  isolate marks an RTL page draws its Latin runs with (kit/strings.ts unisolateShown): a prompt a page builds with
 *  `t()` reaches the agent as the words, never with a path or a command wrapped in invisible characters. */
export function askPlain(text: string): string {
  return unisolateShown(text.includes(WJ) ? text.split(WJ).join('') : text);
}

/** Characters as the engine counts them: a surrogate pair is one. */
function chars(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c < 0xd800 || c > 0xdbff) n++; }
  return n;
}
/** The first n characters of s, never splitting a pair. */
function headChars(s: string, n: number): string {
  let i = 0;
  for (let k = 0; k < n && i < s.length; k++) { const c = s.charCodeAt(i); i += c >= 0xd800 && c <= 0xdbff && i + 1 < s.length ? 2 : 1; }
  return s.slice(0, i);
}

/** Where an action's own instructions start inside the sent message, after its one-line title. The agent reads
 *  "Instructions" as written; the panel shows the title as the request and keeps the rest with the context. */
export const ASK_REQUEST_MARK = `\n\n${WJ}Instructions${WJ}\n`;
/** The context marker, plain or naming what the context is ("Context: access rules of 3 computers"). `u`: the label
 *  bound counts characters (code points), as oneLine cuts them, never UTF-16 units. */
const CONTEXT_RE = /\n\n\u2060Context(?:: ([^\n\u2060]{1,120}))?\u2060\n/u;
const contextMark = (label: string): string => (label ? `\n\n${WJ}Context: ${label}${WJ}\n` : ASK_CONTEXT_MARK);
/** The longest title or context label a start carries (characters); a longer one is cut. */
export const ASK_LABEL_MAX = 120;
/** A title or label as it travels: plain, on one line, within ASK_LABEL_MAX. */
function oneLine(text: string | undefined): string {
  return headChars(askPlain(text ?? '').replace(/\s+/g, ' ').trim(), ASK_LABEL_MAX).trim();
}

/** A sent message split into what the person asked and the context a page attached (null when none). */
export function splitAskContext(text: string): { text: string; context: string | null } {
  const m = CONTEXT_RE.exec(text);
  return m ? { text: text.slice(0, m.index), context: text.slice(m.index + m[0].length) } : { text, context: null };
}

/** A sent message as the thread shows it: the request's one-line title when an action gave one, the words (the person's
 *  own, or the action's instructions), and the context a page attached with its label. Nothing is dropped: title, text
 *  and context are all of the message but the markers. */
export interface AskMessage {
  title: string | null;
  text: string;
  context: string | null;
  contextLabel: string | null;
}
export function parseAskMessage(sent: string): AskMessage {
  const m = CONTEXT_RE.exec(sent);
  const head = m ? sent.slice(0, m.index) : sent;
  const context = m ? sent.slice(m.index + m[0].length) : null;
  const i = head.indexOf(ASK_REQUEST_MARK);
  // A title is one line; anything else before the marker is the person's own text, shown whole.
  const title = i > 0 && !head.slice(0, i).includes('\n') ? head.slice(0, i) : null;
  return { title, text: title === null ? head : head.slice(i + ASK_REQUEST_MARK.length), context, contextLabel: m?.[1] ?? null };
}

/** How the context of the one open thing starts (askAbout.pure), never translated. That context has no blank line inside. */
export const ASK_ITEM_MARK = 'Open item ID: ';

/** Every context in a sent text from its first line on, also behind one that cannot be told apart from what follows it. */
export function askContexts(sent: string): string[] {
  return [...sent.matchAll(new RegExp(CONTEXT_RE.source, 'gu'))].map((m) => sent.slice(m.index + m[0].length));
}

/** The messages in one sent text: Retry joins several with a blank line, and each may carry its own open thing. Any other context goes
 *  to the end of the text, as before. */
export function splitAskMessages(sent: string): string[] {
  const parts: string[] = [];
  for (;;) {
    const mark = CONTEXT_RE.exec(sent);
    const start = mark ? mark.index + mark[0].length : 0;
    const blank = mark && sent.startsWith(ASK_ITEM_MARK, start) ? sent.indexOf('\n\n', start) : -1;
    if (blank < 0) return [...parts, sent];
    parts.push(sent.slice(0, blank));
    sent = sent.slice(blank + 2);
  }
}

/** A sent message as it returns to the message box: the person's own words. The page the panel sent along (a labelled context, without an
 *  action's title) is not theirs to edit, and the panel adds the page anew when they send. Any other message comes back whole. */
export function askOwnWords(sent: string): string {
  const parts = splitAskMessages(sent);
  if (parts.length > 1) return parts.map(askOwnWords).join('\n\n');
  const m = parseAskMessage(sent);
  // The list of what the words mention is made again when they are sent.
  const own = mentionsUnpacked(m.contextLabel !== null && m.title === null && m.text.trim() !== '' ? m.text : sent);
  return own.words + own.rest;
}

/** A chat's title, the one rule every list of chats uses (the AI page's chat list, the Board's chat picker, the dock's Recent):
 *  its name when it has one, else its first message's request title (an action's one-line title), else that message's first
 *  line that is not blank; spaces collapsed, never cut ('' when neither gives one). A list may shorten it to fit (Recent does). */
export function chatTitle(name: string | null | undefined, firstMessage: string | null | undefined): string {
  const one = (s: string): string => s.replace(/\s+/g, ' ').trim();
  const words = (s: string) => {
    const part = deliveries(s)[0];
    return timerTitle(replyBody(part?.text ?? s).text, part?.sender);
  };
  const n = one(words(name ?? ''));
  if (n) return n;
  const first = words(firstMessage ?? '');
  // The agent's own note at the end of a workflow run is no title: the workflow it names is, and a list that has only its first line has none.
  if (/^\s*\[App-generated note, not typed by the user\. Workflow run /.test(first)) return one(/^Workflow: "(.+)"\s*$/m.exec(first)?.[1] ?? '');
  const m = parseAskMessage(first);
  return one(m.title ?? m.text.split('\n').find((l) => l.trim()) ?? '');
}

/** How a start names itself in the thread: sent with it, so every view of the conversation shows the same. */
export interface AskStartNames {
  /** The request in one line ("Check who can open these computers"): the thread shows it in place of the instructions. */
  title?: string;
  /** What the context is, after "Context sent:" ("access rules of 3 computers"). */
  contextLabel?: string;
}

/** The characters left for a start's question and context once its markers, title and context label are counted
 *  (a page sizes its context to this, so the kit never has to cut it). */
export function askStartRoom(o: AskStartNames = {}): number {
  const title = oneLine(o.title);
  return ASK_MAX_TEXT - chars(contextMark(oneLine(o.contextLabel))) - (title ? chars(title) + chars(ASK_REQUEST_MARK) : 0);
}

/** What a page hands startAgentConversation. */
export interface AgentStart {
  /** The person's question: shown, and sent as the new conversation's first message. */
  text: string;
  /** Extra text the page built (what it shows the person): sent with the question and shown under it as Context.
   *  Clipped (marked) so the whole message stays within ASK_MAX_TEXT. */
  context?: string;
  /** The computer to ask on; shown everywhere first when it is another one. Without it: the computer shown now
   *  (none shown: not started). */
  computer?: ComputerRow;
  /** The asking page's shown title ("Access"); never a url or a resource id. */
  source?: string;
  /** Told each time the outcome changes ('unknown' may later become 'sent'). Never re-send on 'unknown'. */
  onStart?: (o: AskStartOutcome) => void;
  /** The request in one line: the thread shows it as your message, with the question and context one press away. */
  title?: string;
  /** What the context is, in a few words: the thread's "Context sent: …" row. */
  contextLabel?: string;
  /** The AI chosen on the asking page (a picker spec) and how hard it thinks; without it, what the panel uses. */
  model?: string;
  level?: string;
  /** Under All realms: the realm chosen on the asking page. The conversation starts there, whatever the panel shows. */
  realm?: string;
  /** The files that go with the message: pictures (base64) and text files, as a start of the chat page carries them. */
  images?: readonly { name: string; mime: string; data: string }[];
  files?: readonly { name: string; text: string }[];
}

/** What a text says: its letters and digits alone, so spaces, dots and capitals make no difference in any script. */
const said = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

/** Whether a draft is still one of the open starters ("Create a Bot that ") with nothing added to it: such a message says
 *  nothing yet, so Send, Enter and the queue wait. `starts`: the starters in the page's language. Compared as a whole,
 *  never by how it ends: some languages set no space there, and the missing words may belong before or inside it. A
 *  starter the person shortened or rewrote is their own sentence. */
export function unfinishedStart(draft: string, starts: readonly string[]): boolean {
  const now = said(draft);
  return now !== '' && starts.some((s) => said(s) === now);
}

/** The message startAgentConversation sends: the question, then the context after ASK_CONTEXT_MARK; null when it
 *  cannot be sent as asked (no question, a question over the limit, or no room left for any of the context; the
 *  context is never dropped silently). A context that does not fit whole is cut at a character and marked. With a
 *  title the message opens with it, then the question after ASK_REQUEST_MARK; a context label rides in the marker. */
export function agentStartText(text: string, context?: string, names: AskStartNames = {}): string | null {
  const ask = askPlain(text).trim();
  const title = oneLine(names.title);
  const q = title && ask ? title + ASK_REQUEST_MARK + ask : ask;
  const c = askPlain(context ?? '').trim();
  if (!q || chars(q) > ASK_MAX_TEXT) return null;
  if (!c) return q;
  const mark = contextMark(oneLine(names.contextLabel));
  const room = ASK_MAX_TEXT - chars(q) - chars(mark);
  if (chars(c) <= room) return q + mark + c;
  const keep = room - chars(CLIP_NOTE);
  if (keep < 1) return null;
  return q + mark + headChars(c, keep) + CLIP_NOTE;
}
