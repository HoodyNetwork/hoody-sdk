// The nav a theme draws: its resolved v3 nav (kit/theme/v3: groups of entries with labels and icons, the phone tabs, the
// marks, what More opens) laid over the pages this Hub serves, as the sidebar, the phone drawer and the tab bar draw it.
// Pure.
// - A group's kind comes from its label key (catalogue GROUP_LABEL_KEYS): `build` keeps the computer block and its
//   "On <computer>" heading, `account` its heading, `help` is the foot (after the server link); a group named by its
//   own text is a plain group with that heading; a "default" group has none.
// - An entry is a served page (by id) or one of a served page's commands ("<page>.<command>"); an entry this Hub does
//   not serve, the marketplace page and a second entry for the same destination are left out; an empty group goes.
// - FULL's nav draws today's placement (nav.ts navEntries), so a served page FULL's document does not list yet still
//   draws where it does today; navDoc.test.ts pins FULL's document to it.
// - More tools: the served nav pages the nav does not list, unless `more` is "none".
// - In the phone drawer the destinations the tab bar draws are left out.
import type { IconName } from '@kit/icons';
import type { PageManifest } from '@kit/page';
import { CURRENT, GROUP_LABEL_KEYS, NAV_GROUPS, type NavGroupId } from '@kit/theme/v3/catalogue';
import { fullNav } from '@kit/theme/v3/documents';
import { resolve, type Normalized } from '@kit/theme/v3/read';
import { fullDocument } from './grid/shellGrid';
import { navEntries } from './nav';

export type NavLabel = 'default' | { readonly key: string } | { readonly text: Readonly<Record<string, string>> };
export interface NavDocEntry {
  readonly id: string;
  readonly label: NavLabel;
  readonly icon: string;
}
export interface NavDocGroup {
  readonly label: NavLabel;
  readonly entries: readonly NavDocEntry[];
}
export type MoreMode = 'drawer' | 'menu' | 'none';
export type BotsMark = 'chip' | 'row' | 'none';
export type CountsMark = 'number' | 'dot' | 'none';
/** A resolved v3 nav (every key concrete). */
export interface ShellNav {
  readonly groups: readonly NavDocGroup[];
  readonly more: MoreMode;
  readonly drawerCols: 1 | 2 | 'auto';
  readonly tabs: readonly string[];
  readonly marks: { readonly bots: BotsMark; readonly counts: CountsMark };
}

const ALL_SERVED = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: new Set<string>() };

/** The nav of a normalized document ("account" expanded from FULL), as its document says it. */
export function navDocOf(doc: Normalized): ShellNav {
  return frozenNav(resolve(doc, fullDocument(), ALL_SERVED, CURRENT, 'desktop', {}).nav as unknown as ShellNav);
}
function frozenNav(nav: ShellNav): ShellNav {
  return Object.freeze({
    groups: Object.freeze(nav.groups.map((g) => Object.freeze({ label: g.label, entries: Object.freeze(g.entries.map((e) => Object.freeze({ id: e.id, label: e.label, icon: e.icon }))) }))),
    more: nav.more,
    drawerCols: nav.drawerCols,
    tabs: Object.freeze([...nav.tabs]),
    marks: Object.freeze({ bots: nav.marks.bots, counts: nav.marks.counts }),
  });
}

/** Today's Hub: the phone tab bar's four tabs and the Bots waiting count on its row. FULL's document says
 *  the same, so FULL draws its document as it is (navDoc.test.ts pins the document to these). */
export const TODAY_TABS: readonly string[] = Object.freeze(['home', 'ai', 'computers', 'bots']);
export const TODAY_BOTS_MARK: BotsMark = 'row';
/** The values of FULL's nav document that differ from today's Hub: none (navDoc.test.ts). A value owed again would
 *  need an override in fullShellNav until the document says it. */
export const FULL_NAV_OWED: readonly string[] = [];

let full: ShellNav | null = null;
let fullDoc: string | null = null;
/** FULL's nav as the shell draws it (the FULL shell, and every theme whose nav is FULL's), straight from its document's
 *  own nav: a Hub without a theme never pays for the reader. navDoc.test.ts holds it to what the reader gives. */
export function fullShellNav(): ShellNav {
  if (full) return full;
  full = frozenNav(fullNav() as unknown as ShellNav);
  fullDoc = JSON.stringify(full);
  return full;
}

/** The nav the shell draws for a normalized document: FULL's (the same object) when its nav is FULL's. */
export function shellNavOf(doc: Normalized): ShellNav {
  const nav = navDocOf(doc);
  const f = fullShellNav();
  return JSON.stringify(nav) === fullDoc ? f : nav;
}

type PageCommandOf = NonNullable<PageManifest['commands']>[number];
export type GroupKind = NavGroupId | 'generic';
const KIND_OF_KEY = new Map<string, NavGroupId>(Object.entries(GROUP_LABEL_KEYS).map(([g, k]) => [k, g as NavGroupId]));
/** The kind a group label names (its key one of the four group keys), else generic. */
export const groupKind = (label: NavLabel): GroupKind => (label !== 'default' && 'key' in label ? (KIND_OF_KEY.get(label.key) ?? 'generic') : 'generic');

export interface DrawnEntry {
  /** The destination id. */
  readonly id: string;
  /** The page the entry opens (a command's page for a command entry). */
  readonly page: PageManifest;
  /** The address it opens: the page's path, or the command's `to`. */
  readonly href: string;
  /** The command it opens, for a command entry. */
  readonly command?: PageCommandOf;
  /** One item of its page (a dashboard, myMenu.ts): current only at this very address. */
  readonly exact?: true;
  readonly label: NavLabel;
  readonly icon: IconName;
}
export interface DrawnGroup {
  /** Stable within one nav: kind + position. */
  readonly key: string;
  readonly kind: GroupKind;
  readonly label: NavLabel;
  readonly entries: readonly DrawnEntry[];
}

/** A destination against the served pages: a page id with a nav entry, or "<page>.<command>" of a served page's command. */
export function destinationOf(id: string, byId: ReadonlyMap<string, PageManifest>): { page: PageManifest; href: string; command?: PageCommandOf } | null {
  const page = byId.get(id);
  if (page) return page.nav ? { page, href: page.path } : null;
  const dot = id.indexOf('.');
  if (dot < 0) return null;
  const owner = byId.get(id.slice(0, dot));
  const command = owner?.commands?.find((c) => c.id === id.slice(dot + 1));
  return owner && command ? { page: owner, href: command.to ?? owner.path, command } : null;
}

const pageEntry = (page: PageManifest): DrawnEntry => ({ id: page.id, page, href: page.path, label: 'default', icon: page.nav?.icon ?? 'apps' });

/** FULL: today's groups, in today's order (nav.ts). */
function todayGroups(pages: readonly PageManifest[], leaveOut: readonly string[]): DrawnGroup[] {
  const entries = navEntries(pages).filter(({ page }) => page.id !== 'market' && !leaveOut.includes(page.id));
  return NAV_GROUPS.flatMap((g, i) => {
    const inIt = entries.filter((e) => e.group === g).map((e) => pageEntry(e.page));
    return inIt.length ? [{ key: `${g}-${i}`, kind: g, label: { key: GROUP_LABEL_KEYS[g] }, entries: inIt }] : [];
  });
}

/** The groups the sidebar draws (the drawer's when `drawerTabs` is given: those destinations are on the tab bar). */
export function drawnGroups(nav: ShellNav, pages: readonly PageManifest[], drawerTabs: readonly string[] = []): DrawnGroup[] {
  if (nav === fullShellNav()) return todayGroups(pages, drawerTabs);
  const byId = new Map(pages.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const out: DrawnGroup[] = [];
  nav.groups.forEach((g, i) => {
    const kind = groupKind(g.label);
    const entries: DrawnEntry[] = [];
    for (const e of g.entries) {
      if (e.id === 'market' || seen.has(e.id) || drawerTabs.includes(e.id)) continue;
      const to = destinationOf(e.id, byId);
      if (!to) continue;
      seen.add(e.id);
      const own = to.command?.icon ?? to.page.nav?.icon ?? 'apps';
      entries.push({ id: e.id, page: to.page, href: to.href, command: to.command, label: e.label, icon: (e.icon === 'default' ? own : e.icon) as IconName });
    }
    if (entries.length > 0) out.push({ key: `${kind}-${i}`, kind, label: g.label, entries });
  });
  return out;
}

/** More tools: the served nav pages the nav lists nowhere (none with `more: "none"`), in today's order (group by group);
 *  in the drawer without the tab bar's. */
export function moreTools(nav: ShellNav, pages: readonly PageManifest[], drawerTabs: readonly string[] = []): DrawnEntry[] {
  if (nav.more === 'none' || nav === fullShellNav()) return [];
  const listed = new Set(nav.groups.flatMap((g) => g.entries.map((e) => e.id)));
  const rank = (g: string) => (NAV_GROUPS as readonly string[]).indexOf(g);
  return navEntries(pages)
    .filter(({ page }) => page.id !== 'market' && !listed.has(page.id) && !drawerTabs.includes(page.id))
    .sort((a, b) => rank(a.group) - rank(b.group))
    .map(({ page }) => pageEntry(page));
}

export interface DrawnTab {
  readonly page: PageManifest;
  readonly label: NavLabel;
  readonly icon: IconName;
}
/** The tabs a nav asks for. A design that gives its own menu and no tabs has today's four from FULL, also when its menu
 *  lists other places: then the bar takes the first of the menu instead, so a phone shows the menu the person was shown. */
function tabIds(nav: ShellNav, pages: readonly PageManifest[]): readonly string[] {
  if (nav === fullShellNav() || nav.tabs.length !== TODAY_TABS.length || nav.tabs.some((id, i) => id !== TODAY_TABS[i])) return nav.tabs;
  const listed = drawnGroups(nav, pages).flatMap((g) => g.entries.filter((e) => !e.command).map((e) => e.id));
  if (listed.length === 0 || TODAY_TABS.every((id) => listed.includes(id) || !pages.some((p) => p.id === id))) return nav.tabs;
  return listed.slice(0, TODAY_TABS.length);
}

/** The phone tab bar's destinations: the nav's tabs this Hub serves (by page id), in order, without repeats; each with the
 *  label and icon its nav entry gives it (the page's own where the nav says "default" or lists it nowhere). */
export function drawnTabs(nav: ShellNav, pages: readonly PageManifest[]): DrawnTab[] {
  const out: DrawnTab[] = [];
  for (const id of tabIds(nav, pages)) {
    const tab = tabOf(nav, pages, id);
    if (tab && !out.some((t) => t.page === tab.page)) out.push(tab);
  }
  return out;
}

function tabOf(nav: ShellNav, pages: readonly PageManifest[], id: string): DrawnTab | null {
  const page = pages.find((x) => x.id === id);
  if (!page) return null;
  const e = nav.groups.flatMap((g) => g.entries).find((x) => x.id === id);
  return { page, label: e?.label ?? 'default', icon: (e && e.icon !== 'default' ? e.icon : (page.nav?.icon ?? 'apps')) as IconName };
}

/** Home for the top bar, with the menu's own word and icon: only where nothing drawn leads there. `side`: the menu stands
 *  beside the page; `bar`: the phone's tab bar is drawn; `drawer`: More opens the menu. Null: the menu or the tabs have it. */
export function homeForBar(nav: ShellNav, pages: readonly PageManifest[], drawn: { side: boolean; bar: boolean; drawer: boolean }): DrawnTab | null {
  const listed = nav.more !== 'none' || nav.groups.some((g) => g.entries.some((e) => e.id === 'home'));
  if (drawn.side && listed) return null;
  if (drawn.bar && ((drawn.drawer && nav.more !== 'none') || drawnTabs(nav, pages).some((t) => t.page.id === 'home'))) return null;
  return tabOf(nav, pages, 'home');
}

/** A label's own words in `lang` (else in English), or null where the destination's (or the group's) own words apply:
 *  "default", a key, or a text with neither. */
export function labelText(label: NavLabel, lang: string): string | null {
  if (label === 'default' || !('text' in label)) return null;
  for (const l of [lang, 'en']) {
    const v = label.text[l];
    if (typeof v === 'string' && v !== '') return v;
  }
  return null;
}
