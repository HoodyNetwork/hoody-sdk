// The nav a theme draws (navDoc.ts): FULL's document against today's placement, a theme's groups, entries, More tools
// and tabs over the served pages, and the label words.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CURRENT, NAV_ENTRIES } from '@kit/theme/v3/catalogue';
import { buildSimple, fullNav } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade, type Normalized } from '@kit/theme/v3/read';
import { BOTTOM_TABS } from './BottomNav';
import { fullDocument } from './grid/shellGrid';
import {
  destinationOf,
  drawnGroups,
  drawnTabs,
  FULL_NAV_OWED,
  fullShellNav,
  groupKind,
  labelText,
  moreTools,
  navDocOf,
  shellNavOf,
  TODAY_BOTS_MARK,
  TODAY_TABS,
  type ShellNav,
} from './navDoc';

const pg = (id: string, group: string, order: number, extra: Partial<PageManifest> = {}) =>
  ({ id, path: `/${id}`, title: id, strings: { nav: id }, status: 'ready', nav: { group, order, icon: 'apps', label: 'nav' }, ...extra }) as unknown as PageManifest;
// Every catalogue nav page, placed as its manifest says (the catalogue's group and order), plus the marketplace page.
const CATALOGUE_PAGES: PageManifest[] = [
  ...(NAV_ENTRIES as readonly (typeof NAV_ENTRIES[number] & { order: number })[]).map((e) =>
    pg(e.id, e.group, e.order, e.id === 'billing' ? { commands: [{ id: 'funds', label: 'nav', to: '/billing?sheet=funds', icon: 'plus' }] } as Partial<PageManifest> : {}),
  ),
  pg('market', 'account', 10),
];
const ids = (groups: ReturnType<typeof drawnGroups>) => groups.map((g) => [g.kind, g.entries.map((e) => e.id)]);
const read = (doc: unknown): Normalized => {
  const r = readReadyMade(canonicalText(doc as never));
  if (!r.ok) throw new Error(`${r.code} at ${r.path}`);
  return r.value;
};
const SIMPLE = read(buildSimple(CURRENT));
const nav = (over: Partial<ShellNav>): ShellNav => ({ ...navDocOf(SIMPLE), ...over });

describe('FULL', () => {
  it('the shell draws its groups in nav.ts\'s order, and every place its document lists is in them or in More tools, once', () => {
    const drawn = drawnGroups(fullShellNav(), CATALOGUE_PAGES);
    expect(ids(drawn)).toEqual([
      ['generic', ['home', 'board']],
      ['generic', ['ai', 'bots', 'feed', 'schedules']],
      ['generic', ['files', 'notes', 'mail', 'vault']],
      ['generic', ['computers', 'programs', 'domains']],
      ['account', ['account', 'keys', 'api', 'notifications', 'referrals']],
      ['help', ['billing', 'guide', 'support']],
    ]);
    const places = (groups: typeof drawn) => groups.flatMap((g) => g.entries.map((e) => e.id));
    const tools = moreTools(fullShellNav(), CATALOGUE_PAGES).map((e) => e.id);
    expect([...places(drawn), ...tools].sort()).toEqual(places(drawnGroups(navDocOf(fullDocument()), CATALOGUE_PAGES)).sort());
  });
  it('its document still differs from today in the owed values only, and the shell draws today\'s', () => {
    const doc = fullNav() as unknown as ShellNav;
    const owed = [doc.tabs.join() !== TODAY_TABS.join() && 'tabs', doc.marks.bots !== TODAY_BOTS_MARK && 'marks.bots'].filter(Boolean);
    // Only the order of the tabs is owed: a design inherits the document's, the Hub's own phone bar has another, of the same places.
    // A document that differs in more fails here: add the override in navDoc.ts with the owed name.
    expect(owed).toEqual(FULL_NAV_OWED);
    expect(FULL_NAV_OWED).toEqual(['tabs']);
    expect([...doc.tabs].sort()).toEqual([...TODAY_TABS].sort());
    expect(fullShellNav().tabs).toEqual(TODAY_TABS);
    expect(fullShellNav().marks).toEqual({ bots: 'row', counts: 'number' });
  });
  it('the nav drawn without the reader is what the reader gives for FULL\'s document, but for the shell\'s own groups, tabs and one column', () => {
    const doc = navDocOf(fullDocument());
    expect(fullNav()).toEqual(doc);
    const { groups, ...rest } = fullShellNav();
    const { groups: listed, ...kept } = doc;
    expect(rest).toEqual({ ...kept, tabs: ['home', 'bots', 'ai', 'computers'], drawerCols: 1 });
    // The entries are the document's, with their labels and icons; Browsers is the one it does not list.
    const said = new Map(listed.flatMap((g) => g.entries.map((e) => [e.id, e] as const)));
    const drawn = groups.flatMap((g) => g.entries);
    expect(drawn.filter((e) => !said.has(e.id))).toEqual([{ id: 'browsers', label: 'default', icon: 'default' }]);
    for (const e of drawn.filter((x) => said.has(x.id))) expect(e).toEqual(said.get(e.id));
  });
  it('today\'s tabs are the tab bar\'s', () => {
    expect(TODAY_TABS).toEqual(BOTTOM_TABS.map((t) => t.id));
  });
  it('a document whose nav is FULL\'s draws FULL\'s nav, the same object; Simple\'s its own', () => {
    expect(shellNavOf(fullDocument())).toBe(fullShellNav());
    expect(shellNavOf(SIMPLE)).not.toBe(fullShellNav());
    expect(shellNavOf(SIMPLE).marks).toEqual({ bots: 'row', counts: 'dot' });
  });
  it('FULL draws a served page its document does not list in a group of its own at the end, and has only the four tools in More tools', () => {
    const pages = [...CATALOGUE_PAGES, pg('demo', 'main', 90)];
    expect(ids(drawnGroups(fullShellNav(), pages))).toEqual([...ids(drawnGroups(fullShellNav(), CATALOGUE_PAGES)), ['generic', ['demo']]]);
    expect(moreTools(fullShellNav(), pages).map((e) => e.id)).toEqual(['scripts', 'logs', 'tunnels', 'vms']);
  });
});

describe('a theme\'s nav', () => {
  // Pinned to the SIMPLE document as it ships: AI is in its first group.
  it('Simple: three groups, the account kind and the help foot', () => {
    expect(ids(drawnGroups(navDocOf(SIMPLE), CATALOGUE_PAGES))).toEqual([
      ['main', ['home', 'ai', 'computers', 'files', 'bots', 'mail']],
      ['account', ['billing', 'account']],
      ['help', ['guide', 'support']],
    ]);
  });
  it('leaves out the unserved, the marketplace page, a second entry for one destination and an emptied group', () => {
    const n = nav({
      groups: [
        { label: { text: { en: 'Mine' } }, entries: [{ id: 'home', label: 'default', icon: 'default' }, { id: 'market', label: 'default', icon: 'default' }, { id: 'home', label: 'default', icon: 'default' }] },
        { label: 'default', entries: [{ id: 'vault', label: 'default', icon: 'default' }] },
      ],
    });
    const pages = CATALOGUE_PAGES.filter((p) => p.id !== 'vault');
    expect(ids(drawnGroups(n, pages))).toEqual([['generic', ['home']]]);
  });
  it('an entry "Plans" a person once put into their menu leads to the page Plans, with the sign it had', () => {
    const n = nav({ groups: [{ label: 'default', entries: [{ id: 'billing.plans', label: 'default', icon: 'default' }] }] });
    const billing = pg('billing', 'account', 1, { nav: { group: 'account', order: 1, icon: 'server', label: 'nav' } });
    const plans = pg('plans', 'account', 2, { nav: undefined, commands: [{ id: 'open', label: 'title' }] } as Partial<PageManifest>);
    const [g] = drawnGroups(n, [billing, plans]);
    expect(g!.entries.map((e) => [e.id, e.page.id, e.href, e.command?.label, e.icon])).toEqual([['billing.plans', 'plans', '/plans', 'title', 'server']]);
    // Where Plans is not served, the entry is left out, as any other.
    expect(drawnGroups(n, [billing])).toEqual([]);
  });
  it('a command entry opens its command, with the command\'s icon unless the nav picks one', () => {
    const byId = new Map(CATALOGUE_PAGES.map((p) => [p.id, p]));
    expect(destinationOf('billing.funds', byId)?.href).toBe('/billing?sheet=funds');
    expect(destinationOf('billing.nope', byId)).toBeNull();
    const n = nav({ groups: [{ label: 'default', entries: [{ id: 'billing.funds', label: 'default', icon: 'default' }, { id: 'home', label: 'default', icon: 'hoody-bots' }] }] });
    const [g] = drawnGroups(n, CATALOGUE_PAGES);
    expect(g!.entries.map((e) => [e.id, e.href, e.icon])).toEqual([['billing.funds', '/billing?sheet=funds', 'plus'], ['home', '/home', 'hoody-bots']]);
  });
  it('in the drawer the tab bar\'s destinations are left out', () => {
    expect(drawnGroups(navDocOf(SIMPLE), CATALOGUE_PAGES, ['home', 'bots'])[0]!.entries.map((e) => e.id)).toEqual(['ai', 'computers', 'files', 'mail']);
  });
  it('More tools: the served nav pages it lists nowhere, in today\'s order; none with more "none"', () => {
    const rest = moreTools(navDocOf(SIMPLE), CATALOGUE_PAGES).map((e) => e.id);
    expect(rest).toContain('programs');
    expect(rest).not.toContain('market');
    expect(rest).not.toContain('home');
    expect(rest.indexOf('domains')).toBeLessThan(rest.indexOf('programs'));
    expect(moreTools(nav({ more: 'none' }), CATALOGUE_PAGES)).toEqual([]);
    expect(moreTools(navDocOf(SIMPLE), CATALOGUE_PAGES, ['programs']).map((e) => e.id)).not.toContain('programs');
  });
  it('tabs: in order, served pages only, once each, with the label and icon their entry gives', () => {
    const n = nav({
      tabs: ['mail', 'vault', 'mail', 'home'],
      groups: [{ label: 'default', entries: [{ id: 'mail', label: { text: { en: 'Post' } }, icon: 'inbox' }] }],
    });
    const pages = CATALOGUE_PAGES.filter((p) => p.id !== 'vault');
    expect(drawnTabs(n, pages).map((t) => [t.page.id, t.label, t.icon])).toEqual([
      ['mail', { text: { en: 'Post' } }, 'inbox'],
      ['home', 'default', 'apps'],
    ]);
  });
  it('tabs: a design with its own menu and no tabs shows the first places of that menu, with their names', () => {
    const entries = ['home', 'billing.funds', 'mail', 'files', 'ai', 'domains'].map((id) => ({ id, label: id === 'mail' ? { text: { en: 'Post' } } : ('default' as const), icon: 'default' }));
    const of = (n: ShellNav) => drawnTabs(n, CATALOGUE_PAGES).map((t) => t.page.id);
    const own = nav({ groups: [{ label: 'default', entries }] });
    // Inherited from FULL's document, whose order is not that of the Hub's own phone bar.
    expect(own.tabs).toEqual(['home', 'ai', 'computers', 'bots']);
    expect(own.tabs).toEqual(navDocOf(fullDocument()).tabs);
    expect(of(own)).toEqual(['home', 'mail', 'files', 'ai']);
    expect(drawnTabs(own, CATALOGUE_PAGES)[1]!.label).toEqual({ text: { en: 'Post' } });
    // The menu lists all four of the inherited ones: they stay. Tabs the design names itself always stay.
    expect(of(navDocOf(SIMPLE))).toEqual([...navDocOf(SIMPLE).tabs]);
    expect(of(nav({ groups: own.groups, tabs: ['computers', 'home'] }))).toEqual(['computers', 'home']);
    expect(of(fullShellNav())).toEqual(TODAY_TABS);
  });
});

describe('labels', () => {
  it('a text label reads in the language in use, else in English; "default", a key or an empty text give null', () => {
    expect(labelText({ text: { en: 'Mine', fr: 'Les miens' } }, 'fr')).toBe('Les miens');
    expect(labelText({ text: { en: 'Mine', fr: '' } }, 'fr')).toBe('Mine');
    expect(labelText({ text: { en: '' } }, 'de')).toBeNull();
    expect(labelText('default', 'en')).toBeNull();
    expect(labelText({ key: 'home:nav' }, 'en')).toBeNull();
  });
  it('a group\'s kind is its label key\'s; a text, a default or another key is a plain group', () => {
    expect(groupKind({ key: 'shell:nav.group.build' })).toBe('build');
    expect(groupKind({ key: 'shell-navigation:help' })).toBe('help');
    expect(groupKind({ key: 'home:nav' })).toBe('generic');
    expect(groupKind({ text: { en: 'Account' } })).toBe('generic');
    expect(groupKind('default')).toBe('generic');
  });
});
