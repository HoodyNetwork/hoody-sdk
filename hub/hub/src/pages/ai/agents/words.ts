// Words of the Agents index and overview: one place, so the list and the overview never say two things.
import type { StringKey, Translate } from '@kit';
import { OTHER, OWNED, toolsWord, whereOf, type AgentRow, type Where } from './logic';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Key = StringKey<typeof strings>;

const GROUPS: Record<string, Key> = {
  yours: 'group.yours', core: 'group.core', coding: 'group.coding', diagnostics: 'group.diagnostics', memory: 'group.memory',
  editors: 'group.editors', todo: 'group.todo', automation: 'group.automation', system: 'group.system', [OWNED]: 'group.owned',
};
/** A group's heading: Hoody's labels in words, any other label as the agent file writes it. */
export function groupWord(t: T, group: string): string {
  if (group === OTHER) return t('group.other');
  const k = GROUPS[group];
  return k ? t(k) : group;
}

const WHERE_WORD: Record<Where, Key> = { yours: 'prov.user', project: 'prov.project', modified: 'prov.userShipped', bundled: 'prov.embedded', builtin: 'prov.owned' };
/** A place in words ("Yours", "Copy of a built-in"). */
export function whereWord(t: T, w: Where): string {
  return t(WHERE_WORD[w]);
}
export function provenanceWord(t: T, r: AgentRow): string {
  const w = whereOf(r);
  return w ? whereWord(t, w) : t('prov.unknown');
}
/** The small tag of a row: only what its group does not say already (a copy of a built-in, this folder's). */
export function rowTag(t: T, r: AgentRow): string | null {
  const w = whereOf(r);
  return w === 'modified' || w === 'project' ? whereWord(t, w) : null;
}

/** Who starts an agent Hoody owns: every Bot runs on `bot`; the others Hoody starts where it needs them. */
export function startedBy(t: T, r: Pick<AgentRow, 'name'>): string {
  return t(r.name === 'bot' ? 'owned.bot' : 'owned.other');
}
/** What an agent is good for, in one line: its own description, else who starts it, else quietly that it has none. */
export function goodFor(t: T, r: AgentRow): string {
  return r.description.trim() || (r.productOwned ? startedBy(t, r) : t('ov.noDescription'));
}

/** The tool list in words ("4 tools", "Every tool", "Hoody's default tools", "No tools"). */
export function toolsLong(t: T, r: AgentRow): string {
  const w = toolsWord(r);
  if (w.kind === 'count') return t('tools.count', { count: w.count });
  return t(w.kind === 'every' ? 'tools.every' : w.kind === 'default' ? 'tools.default' : 'tools.none');
}
/** The list cell's tool list: a count, "All tools", "Default tools" or "No tools" (the long forms are the overview's). */
export function toolsCell(t: T, r: AgentRow): string {
  const w = toolsWord(r);
  if (w.kind === 'count') return t('tools.count', { count: w.count });
  return t(w.kind === 'every' ? 'tools.cell.every' : w.kind === 'default' ? 'tools.cell.default' : 'tools.none');
}
