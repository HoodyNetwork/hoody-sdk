// What a new role can start from: three written examples and nothing. A press fills the name, the instructions, when to use it and, where
// its words set a limit, the tools; everything can be changed. What was typed under one start stays there while another one is looked at.
import type { AgentDraft } from './create';

export const STARTS = ['none', 'notes', 'review', 'bugs'] as const;
export type Start = (typeof STARTS)[number];
export type RoleWords = Pick<AgentDraft, 'name' | 'description' | 'instructions'>;

export const NO_WORDS: RoleWords = { name: '', description: '', instructions: '' };

/** The name each example brings; one that is taken gets a number. */
const NAMES: Readonly<Record<Exclude<Start, 'none'>, string>> = { notes: 'release-notes', review: 'code-reviewer', bugs: 'bug-finder' };

/** What an example may use, where its words set a limit: "Change nothing yourself" holds only when the tools that change things are not
 *  there. An example without a line here starts with all tools. */
const TOOLS: Partial<Readonly<Record<Start, readonly string[]>>> = { review: ['read_file', 'read_minified_file', 'grep', 'glob_files', 'lsp_query'] };

/** The tools a role may use: all of them, or only the ticked ones (kept while "All tools" is on). */
export interface RoleTools { some: boolean; ticked: string }
/** The tools a start brings. `there`: what this computer's agent has (undefined: not read yet); a tool it does not have is not ticked. */
export function startTools(start: Start, there: readonly string[] | undefined): RoleTools {
  const own = TOOLS[start];
  return own ? { some: true, ticked: own.filter((x) => !there || there.includes(x)).join(',') } : { some: false, ticked: '' };
}

export function freeName(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function startWords(start: Start, taken: readonly string[], say: (start: Exclude<Start, 'none'>, part: 'what' | 'when') => string): RoleWords {
  return start === 'none' ? NO_WORDS : { name: freeName(NAMES[start], taken), instructions: say(start, 'what'), description: say(start, 'when') };
}

/** A name as it may be written: spaces become dashes and capitals small letters while it is typed. */
export const asName = (typed: string): string => typed.toLowerCase().replace(/\s+/g, '-');
