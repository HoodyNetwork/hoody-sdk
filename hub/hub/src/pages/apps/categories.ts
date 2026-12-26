// What the launcher's starters are for. The run kit's catalogue has no category
// (hoody-run's catalogue entry), so the Hub keeps this table, keyed by catalog_id, in the spirit of agents.ts.
// An id the table does not know is "More apps", so a starter the run kit adds still shows. The table is
// pinned to the catalogue's ids (fixtures.ts starterIds, copied from the run kit's starter catalogue) by categories.test.ts, because
// the run kit has no `category` field. Pure: no DOM, no network.
import type { IconName } from '@kit';
import type { Item, Starter } from './logic';

/** The starter groups, in the order the launcher shows them; 'more' (an unknown id) is last. */
export const CATEGORIES = ['code', 'web', 'graphics', 'monitors', 'data', 'more'] as const;
export type Category = (typeof CATEGORIES)[number];

const TABLE: Readonly<Record<string, Exclude<Category, 'more'>>> = {
  firefox: 'web',
  miniserve: 'web',
  pcmanfm: 'web',
  mousepad: 'code',
  vscodium: 'code',
  gimp: 'graphics',
  htop: 'monitors',
  ncdu: 'monitors',
  btop: 'monitors',
  jupyterlab: 'data',
};

/** A starter's category by its catalog_id; an id the table does not know is 'more'. */
export function categoryOf(catalogId: string): Category {
  return Object.hasOwn(TABLE, catalogId) ? TABLE[catalogId]! : 'more';
}

/** The kit icon that fits an app, by its catalogue id or its name in lower case. Icons of one drawing style only, so a
 *  list of apps reads as one set. */
const ICONS: Readonly<Record<string, IconName>> = {
  firefox: 'browser',
  miniserve: 'files',
  'shared folder': 'files',
  pcmanfm: 'files',
  mousepad: 'pen',
  vscodium: 'file-code',
  'code-server': 'file-code',
  'vs code': 'file-code',
  gimp: 'file-image',
  htop: 'terminal',
  ncdu: 'terminal',
  btop: 'terminal',
  jupyterlab: 'notes',
  jupyter: 'notes',
  'jupyter-notebook': 'notes',
  'sqlite-web': 'database',
  'open-webui': 'message',
  'open webui': 'message',
  vlc: 'video',
};

/** An app's icon, the same in every list that shows it; undefined for an app the table does not know. */
export function appIcon(...keys: (string | undefined)[]): IconName | undefined {
  const key = keys.map((k) => k?.trim().toLowerCase()).find((k) => k !== undefined && Object.hasOwn(ICONS, k));
  return key === undefined ? undefined : ICONS[key];
}

/** The launcher's one Category filter (kit FilterChips, id `category`), in menu order. 'all' is the default. From GitHub
 *  is a mode of the panel, not an option here. */
export const CATEGORY_OPTIONS = ['all', 'installed', 'agents', ...CATEGORIES] as const;
export type CategoryOption = (typeof CATEGORY_OPTIONS)[number];

/** The starters in category groups: groups in CATEGORIES order, an empty group left out, and inside a group the
 *  catalogue's own order (`ord`, then the order given). Every starter is in exactly one group. */
export function groupStarters(starters: readonly Starter[]): { category: Category; starters: Starter[] }[] {
  const ordered = starters.map((s, i) => ({ s, i })).sort((a, b) => (a.s.ord ?? a.i) - (b.s.ord ?? b.i) || a.i - b.i);
  return CATEGORIES.map((category) => ({ category, starters: ordered.filter((x) => categoryOf(x.s.id) === category).map((x) => x.s) })).filter((g) => g.starters.length > 0);
}

/** Whether a result row stays under a Category option. "On this computer" keeps the system source only; "Coding agents"
 *  keeps the rows a coding agent's card made; a starter category keeps the starters of that category. */
export function categoryKeeps(option: CategoryOption, i: Pick<Item, 'type' | 'id' | 'provider' | 'agent'>): boolean {
  if (option === 'all') return true;
  if (option === 'installed') return i.type === 'row' && i.provider === 'system';
  if (option === 'agents') return i.agent !== undefined;
  return i.type === 'starter' && categoryOf(i.id) === option;
}
