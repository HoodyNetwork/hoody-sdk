// What goes along with a ticket besides the person's own words: a few plain lines under them, which the window shows word for
// word before anything is sent. Support reads English, so the lines are English in every language of the Hub.
import type { PixelSignName } from '@kit';
import type { Category } from './logic';

export interface Along {
  readonly sign: PixelSignName;
  /** What it is, in the Hub's language ("Program"). */
  readonly name: string;
  /** What is sent of it. */
  readonly line: string;
  /** The line's first word for Support. */
  readonly kind: 'Computer' | 'Program' | 'Disk' | 'Payment';
}

const HEAD = 'Sent along by the Hub:';

/** The message as it is sent. */
export function withAlong(message: string, along: readonly Along[]): string {
  return along.length === 0 ? message : `${message.trimEnd()}\n\n${HEAD}\n${along.map((a) => `${a.kind}: ${a.line.replace(/\s+/gu, ' ').trim()}`).join('\n')}`;
}

/** The person's own words of a message that was sent so: a refused one comes back to be changed. */
export function withoutAlong(message: string): string {
  const at = message.lastIndexOf(`\n\n${HEAD}\n`);
  return at < 0 ? message : message.slice(0, at);
}

/** What Support is told of a computer. */
export function computerNote(c: { readonly name: string; readonly running?: boolean; readonly lifecycle?: string; readonly server?: { readonly name: string } }): string {
  return `${c.name}, ${c.lifecycle ?? (c.running ? 'running' : 'not running')}${c.server ? `, on server ${c.server.name}` : ''}`;
}

/** The categories in which the computer in use says something to Support. */
const ON_A_COMPUTER: ReadonlySet<Category> = new Set<Category>(['computers', 'files', 'networking', 'ai', 'bots', 'bug']);
export const namesComputer = (category: Category | undefined): boolean => category !== undefined && ON_A_COMPUTER.has(category);
