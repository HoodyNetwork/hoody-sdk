// askAbout.pure: what a page tells the AI panel about the one thing open on it (a note, an email, a file, a script), and how a sent
// message names it, so that a chat can be asked later which thing it is about. Nothing here keeps or draws anything (askAbout.ts does).
import type { ComputerRow } from '@core';
import { ASK_ITEM_MARK as MARK, ASK_LABEL_MAX, askContexts, askPlain, parseAskMessage, splitAskMessages } from './ask.pure';
import type { PixelSignName } from './PixelSign';

/** One of the page's own first requests: `words` go into the message box, `onPress` runs the page's own function instead. */
export type AskAboutAsk = { id: string; label: string } & ({ words: string; onPress?: undefined } | { onPress: () => void; words?: undefined });

export interface AskAbout {
  /** The thing's own address, the same for as long as it is the same thing: it goes with the message. On one line. */
  id: string;
  /** What it is, in the page's words, for the agent: "note", "email", "file". */
  kind: string;
  /** Its name as the page shows it: the chip over the message box. */
  title: string;
  /** What is selected in it, in words ("selected text"). It goes with every message sent while it is selected; where it is belongs in
   *  `context`. */
  part?: string;
  sign: PixelSignName;
  /** How the agent reads and changes it (a command, an address). The panel adds kind, title, id and computer itself. */
  context?: string;
  /** Where it lies: a new chat about it runs there. */
  computer: ComputerRow & { name: string };
  /** Up to three; without any, the panel offers the page's usual ones. */
  asks?: readonly AskAboutAsk[];
}

/** What a chat is about, read from what was sent in it. */
export interface KeptAbout { id: string; title: string }

export const ABOUT_ASKS_MAX = 3;

// The first line of the context (MARK) is never translated: a chat is recognised by it in every language. So is the second, there only
// with a selection: the label names it after the title, and the title alone is what the chat is about.
const PART = 'Selected in it: ';

const flat = (text: string): string => askPlain(text).replace(/\s+/gu, ' ').trim();
/** On one line, within a label's length. */
export const aboutLine = (text: string): string => Array.from(flat(text)).slice(0, ASK_LABEL_MAX).join('').trim();
const tail = (part: string): string => ` · ${part}`;
/** The title with what is selected in it ("Pricing · selected text"): a long title is cut, never the selection. */
export function aboutLabel(title: string, part?: string): string {
  const name = aboutLine(title), end = part ? tail(flat(part)) : '';
  const room = ASK_LABEL_MAX - Array.from(end).length;
  return Array.from(name).length <= room ? name + end : Array.from(name).slice(0, Math.max(0, room - 1)).join('').trim() + '…' + end;
}

/** The id first: a long context is cut at its end, never in the id. Without blank lines, also once it is made plain for sending: one
 *  ends it where messages were joined. */
export function aboutContext(id: string, lines: readonly string[], part?: string): string {
  return askPlain([MARK + askPlain(id).replace(/[\r\n]+/gu, ' ').trim(), part ? PART + flat(part) : '', ...lines].filter(Boolean).join('\n')).replace(/\n\s*\n/gu, '\n');
}

/** Whether this context of a sent message says that something was selected in the thing. */
export const aboutPart = (context: string): boolean => context.startsWith(MARK) && (context.split('\n', 2)[1] ?? '').startsWith(PART);

/** Whether the message really carries the whole id (one with no room for its context may not). */
export function carriesAbout(sent: string, id: string): boolean {
  return idIn(parseAskMessage(sent).context) === askPlain(id).replace(/[\r\n]+/gu, ' ').trim();
}

/** Every thing a sent text names: a Retry may have joined several messages, the first of them with a page's context. */
export function aboutIds(sent: string): string[] {
  return sent.includes(MARK) ? askContexts(sent).flatMap((context) => idIn(context) ?? []) : [];
}

function idIn(context: string | null): string | null {
  if (!context?.startsWith(MARK)) return null;
  const end = context.indexOf('\n');
  return context.slice(MARK.length, end < 0 ? undefined : end).trim() || null;
}

/** The thing the chat is about: the first one its messages name, or null. */
export function aboutIn(texts: Iterable<string>): KeptAbout | null {
  for (const text of texts) {
    if (!text.includes(MARK)) continue;
    for (const one of splitAskMessages(text)) {
      const m = parseAskMessage(one);
      const id = idIn(m.context);
      if (!id) continue;
      const second = m.context?.split('\n', 2)[1] ?? '';
      const end = second.startsWith(PART) ? tail(second.slice(PART.length)) : '';
      const label = m.contextLabel ?? id;
      return { id, title: end && label.endsWith(end) ? label.slice(0, -end.length) : label };
    }
  }
  return null;
}
