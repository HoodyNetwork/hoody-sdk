// Vitest: Home's blocks under a theme's arrangement (parts/arrangement.ts) and the person's Customize on top of it
// (logic.ts arrange / setHidden): the boundary parse, the block ids, the order of the lead slot with
// the always-drawn blocks put back, the theme's card default (left-out cards at their default place), explicit
// visibility, the effective order, the full order stored on a move, Reset, and the pinned blocks among the cards.
import { describe, expect, it } from 'vitest';
import { arrange, arrangementIsDefault, cardVisible, DEFAULT_PREFS, moveKey, parsePrefs, resetArrangement, setHidden, type Prefs } from '../logic';
import { BLOCK_FAMILIES } from '@kit';
import { ALWAYS_DRAWN, blockOfCard, cardsSequence, FULL_LEAD, givenScreen, homeArrangementOf, isCardBlock, leadOrder, pinnedInCards, REQUIRED_BLOCKS, spotOf, stateEntries, themeCards, themeSize, URL_WIDGET_PREFIX, URL_WIDGETS_BLOCK, urlWidgetBlock, type HomeTemplate, type Placement } from './arrangement';

const P = (block: string, size = 'default'): Placement => ({ block, size });
const tpl = (slots: Partial<Record<keyof HomeTemplate, Placement[]>>): HomeTemplate => ({ header: [], notice: [], lead: [], cards: [], faq: [], ...slots });
const page = (dashboard: unknown, setup?: unknown) => ({ view: 'main', views: { main: { dashboard, ...(setup !== undefined ? { setup } : {}) } } });
const slots = (s: Record<string, unknown>) => ({ variant: 'default', detail: 'default', columns: 'default', density: 'default', slots: s, nested: {} });

// Cards in their default (manifest) order, as Dashboard has them.
const cards = [
  { key: 'computers:your-computer', order: 10 },
  { key: 'home:actions', order: 15 },
  { key: 'bots:bots', order: 20 },
  { key: 'mail:mail', order: 45 },
  { key: 'home:keys', order: 70 },
  { key: 'home-web:w1', order: 200 },
  { key: 'home-web:w2', order: 200 },
];
const keys = (list: readonly { key: string }[]) => list.map((c) => c.key);
const DEFAULT_KEYS = keys(arrange(cards, DEFAULT_PREFS).all);

describe('the boundary parse (homeArrangementOf)', () => {
  it("reads both screens of a resolved page arrangement (the v3 shape: {view, views: {main: {dashboard, setup}}})", () => {
    const a = homeArrangementOf(page(slots({ header: [{ block: 'home.header', size: 'default', params: 'default' }], cards: [{ block: 'home.actions', size: 'm', params: 'default' }] }), slots({ lead: [{ block: 'home.setup', size: 'default' }] })));
    expect(a?.dashboard?.cards).toEqual([P('home.actions', 'm')]);
    expect(a?.dashboard?.lead).toEqual([]);
    expect(a?.setup?.lead).toEqual([P('home.setup')]);
  });

  it('a screen whose template is not well formed draws as the default Hub; nothing well formed at all is no arrangement', () => {
    expect(homeArrangementOf(page(slots({ cards: [{ block: 'home.actions', size: 'huge' }] }), slots({})))).toEqual({ setup: tpl({}) });
    expect(homeArrangementOf(page(slots({ cards: [{ block: 'evil.<script>', size: 'm' }] })))).toBeUndefined();
    expect(homeArrangementOf(page(slots({ cards: 'home.actions' })))).toBeUndefined();
    expect(homeArrangementOf(page(slots({ cards: [{ block: 1, size: 'm' }] })))).toBeUndefined();
    expect(homeArrangementOf({ views: { main: 'default' } })).toBeUndefined();
    expect(homeArrangementOf(null)).toBeUndefined();
    expect(homeArrangementOf('{"views":{}}')).toBeUndefined();
  });

  it('a block named twice in one template counts once, at its first place', () => {
    expect(homeArrangementOf(page(slots({ cards: [P('home.actions', 's'), P('home.actions', 'l')] })))?.dashboard?.cards).toEqual([P('home.actions', 's')]);
  });
});

describe('block ids (catalogue BLOCKS_CV2.home)', () => {
  it("a page's card, Home's own card and every web widget", () => {
    expect(blockOfCard('computers:your-computer')).toBe('home.w-computers-your-computer');
    expect(blockOfCard('home:keys')).toBe('home.keys');
    expect(blockOfCard('home-web:w1')).toBe('home.url-widgets');
    expect(blockOfCard('home-web:w2')).toBe('home.url-widgets');
  });

  it('cards and pinned blocks', () => {
    for (const b of ['home.w-mail-mail', 'home.actions', 'home.realms', 'home.keys', 'home.url-widgets']) expect(isCardBlock(b)).toBe(true);
    for (const b of ['home.install', 'home.start', 'home.setup-error', 'home.empty-realm', 'home.fits', 'home.loading']) expect(isCardBlock(b)).toBe(false);
  });
});

describe('the order of the lead slot (leadOrder)', () => {
  it("is the theme's order of the lead blocks it keeps", () => {
    const t = tpl({ lead: [P('home.welcome'), P('home.needs-you'), P('home.chooser'), P('home.loading'), P('home.error'), P('home.held-setup'), P('home.setup-error'), P('home.start'), P('home.empty-realm')] });
    expect(leadOrder(t, 'dashboard')).toEqual(['home.welcome', 'home.needs-you', 'home.chooser', 'home.loading', 'home.error', 'home.held-setup', 'home.setup-error', 'home.start', 'home.empty-realm']);
  });

  it('a required block, the held setup or Start here (a theme saved before it) left out of every slot is back at FULL’s place; one the theme moved into the cards is not', () => {
    const t = tpl({ lead: [P('home.welcome'), P('home.needs-you')], cards: [P('home.empty-realm', 'm')] });
    const order = leadOrder(t, 'dashboard');
    // Each right after its nearest FULL predecessor the theme keeps: the setup error band after Needs you, as in FULL.
    expect(order).toEqual(['home.loading', 'home.error', 'home.held-setup', 'home.welcome', 'home.needs-you', 'home.setup-error', 'home.start']);
    expect(order).not.toContain('home.empty-realm');
    expect(spotOf(t, 'home.empty-realm')).toEqual({ slot: 'cards', size: 'm' });
  });

  it('a block the theme leaves out that is not required stays out (layout is the theme maker’s choice)', () => {
    expect(leadOrder(tpl({ lead: [] }), 'dashboard')).toEqual(['home.loading', 'home.error', 'home.held-setup', 'home.setup-error', 'home.empty-realm', 'home.start']);
    // The setup screen: only the setup panel (it holds the held setup and the setup read error there).
    expect(leadOrder(tpl({ lead: [] }), 'setup')).toEqual(['home.setup']);
    expect(leadOrder(tpl({ lead: [P('home.welcome'), P('home.needs-you')] }), 'setup')).toEqual(['home.setup', 'home.welcome', 'home.needs-you']);
    expect(ALWAYS_DRAWN.has('home.welcome')).toBe(false);
  });

  it('every required block is in FULL’s dashboard lead (so it can be put back)', () => {
    for (const id of REQUIRED_BLOCKS) expect(FULL_LEAD.dashboard).toContain(id);
  });

  it('ignores blocks of the other screen (the setup panel on the dashboard)', () => {
    expect(leadOrder(tpl({ lead: [P('home.setup'), P('home.welcome')] }), 'dashboard')).not.toContain('home.setup');
  });
});

describe("the theme's card default (themeCards)", () => {
  it("its order over the cards that exist; a card it leaves out is off, at its default place; the web widgets go together", () => {
    const t = tpl({ cards: [P('home.url-widgets'), P('home.keys'), P('home.w-bots-bots'), P('home.w-computers-your-computer')] });
    const d = themeCards(t, DEFAULT_KEYS);
    expect([...d.off]).toEqual(['home:actions', 'mail:mail']);
    // Each left-out card right after its nearest default predecessor: Start something after Your computer, Email after Bots.
    expect(d.order).toEqual(['home-web:w1', 'home-web:w2', 'home:keys', 'bots:bots', 'mail:mail', 'computers:your-computer', 'home:actions']);
  });

  it('a card block of a card that does not apply now is skipped', () => {
    expect(themeCards(tpl({ cards: [P('home.realms'), P('home.actions')] }), DEFAULT_KEYS).order[0]).toBe('computers:your-computer');
  });

  it('sizes: the theme’s for a card it sizes; a web widget keeps the size the person gave it', () => {
    const t = tpl({ cards: [P('home.actions', 'xs'), P('home.url-widgets', 'l'), P('home.keys')] });
    expect(themeSize(t, 'home:actions')).toBe('xs');
    expect(themeSize(t, 'home-web:w1')).toBeUndefined();
    expect(themeSize(t, 'home:keys')).toBeUndefined();
    expect(themeSize(t, 'mail:mail')).toBeUndefined();
  });
});

describe("the person's Customize on top of the theme (arrange, cardVisible, setHidden)", () => {
  const theme = themeCards(tpl({ cards: [P('home.keys'), P('home.w-bots-bots'), P('home.actions')] }), DEFAULT_KEYS);

  it('visible = an explicit show, else not a hide, else the theme’s default', () => {
    const prefs: Prefs = { order: [], hidden: ['home:keys'], shown: ['mail:mail'] };
    expect(cardVisible(prefs, 'mail:mail', theme)).toBe(true); // the theme leaves it out; the person showed it
    expect(cardVisible(prefs, 'home:keys', theme)).toBe(false); // the theme shows it; the person hid it
    expect(cardVisible(prefs, 'bots:bots', theme)).toBe(true); // the theme's default
    expect(cardVisible(prefs, 'computers:your-computer', theme)).toBe(false); // left out by the theme
    expect(cardVisible(prefs, 'computers:your-computer')).toBe(true); // the default Hub shows every card
  });

  it('the inventory (all) lists every card, the ones the theme leaves out too; hidden is derived', () => {
    const r = arrange(cards, DEFAULT_PREFS, theme);
    // Left out: Your computer first (no default predecessor), the web widgets after Shortcuts, Email after Bots.
    expect(keys(r.all)).toEqual(['computers:your-computer', 'home:keys', 'home-web:w1', 'home-web:w2', 'bots:bots', 'mail:mail', 'home:actions']);
    expect(keys(r.shown)).toEqual(['home:keys', 'bots:bots', 'home:actions']);
    expect([...r.hidden].sort()).toEqual(['computers:your-computer', 'home-web:w1', 'home-web:w2', 'mail:mail']);
  });

  it("effective order: the person's order for the keys it names, then the theme's for the rest", () => {
    const r = arrange(cards, { order: ['home:actions', 'bots:bots'], hidden: [] }, theme);
    expect(keys(r.shown)).toEqual(['home:actions', 'bots:bots', 'home:keys']);
  });

  it('show of a card the theme leaves out is stored in shown; hiding it again clears that, and stores no hide', () => {
    const shown = setHidden(DEFAULT_PREFS, 'mail:mail', false, cardVisible(DEFAULT_PREFS, 'mail:mail', theme));
    expect(shown).toEqual({ order: [], hidden: [], shown: ['mail:mail'] });
    expect(cardVisible(shown, 'mail:mail', theme)).toBe(true);
    const again = setHidden(shown, 'mail:mail', true, cardVisible(DEFAULT_PREFS, 'mail:mail', theme));
    expect(again).toEqual({ order: [], hidden: [] });
    expect(cardVisible(again, 'mail:mail', theme)).toBe(false);
  });

  it('hide of a card the theme shows goes in hidden; showing it clears the hide and stores no show', () => {
    const hid = setHidden(DEFAULT_PREFS, 'home:keys', true, true);
    expect(hid).toEqual({ order: [], hidden: ['home:keys'] });
    expect(setHidden(hid, 'home:keys', false, true)).toEqual({ order: [], hidden: [] });
  });

  it('setting one override clears the opposite one (a value with both, from an older tab, ends with one)', () => {
    const both: Prefs = { order: [], hidden: ['mail:mail'], shown: ['mail:mail'] };
    expect(setHidden(both, 'mail:mail', false, false)).toEqual({ order: [], hidden: [], shown: ['mail:mail'] });
    expect(setHidden(both, 'mail:mail', true, true)).toEqual({ order: [], hidden: ['mail:mail'] });
  });

  it('the default Hub stores exactly what it stored before themes (no shown, ever)', () => {
    const p1 = setHidden(DEFAULT_PREFS, 'bots:bots', true);
    expect(p1).toEqual({ order: [], hidden: ['bots:bots'] });
    expect(setHidden(p1, 'bots:bots', false)).toEqual({ order: [], hidden: [] });
  });

  it('a move stores the full effective order after it, so a later theme change does not reshuffle it', () => {
    const order = moveKey(keys(arrange(cards, DEFAULT_PREFS, theme).all), 'home:actions', -1);
    expect(order).toEqual(['computers:your-computer', 'home:keys', 'home-web:w1', 'home-web:w2', 'bots:bots', 'home:actions', 'mail:mail']);
    const other = themeCards(tpl({ cards: [P('home.actions'), P('home.w-mail-mail')] }), DEFAULT_KEYS);
    expect(keys(arrange(cards, { order, hidden: [] }, other).all)).toEqual(order);
  });

  it('Reset is offered when order, hidden or shown holds something, and clears all three (the flags stay)', () => {
    expect(arrangementIsDefault(DEFAULT_PREFS)).toBe(true);
    expect(arrangementIsDefault({ order: [], hidden: [], shown: ['mail:mail'] })).toBe(false);
    expect(arrangementIsDefault({ order: ['a'], hidden: [] })).toBe(false);
    expect(resetArrangement({ order: ['a'], hidden: ['b'], shown: ['c'], introHidden: true })).toEqual({ order: [], hidden: [], introHidden: true });
  });

  it('parsePrefs keeps shown (a string list, at most 64), and drops what is not one', () => {
    expect(parsePrefs({ order: [], hidden: [], shown: ['mail:mail', 3] })).toEqual({ order: [], hidden: [], shown: ['mail:mail'] });
    expect(parsePrefs({ order: [], hidden: [], shown: 'mail:mail' })).toEqual({ order: [], hidden: [] });
    expect(parsePrefs({ order: [], hidden: [], shown: Array.from({ length: 70 }, (_, i) => `k${i}`) }).shown).toHaveLength(64);
    expect(parsePrefs({ order: ['a'], hidden: [] })).toEqual({ order: ['a'], hidden: [] });
  });

  it('with no theme, arrange is what it always was', () => {
    const r = arrange(cards, { order: ['mail:mail'], hidden: ['bots:bots'] });
    expect(keys(r.shown)).toEqual(['mail:mail', 'computers:your-computer', 'home:actions', 'home:keys', 'home-web:w1', 'home-web:w2']);
    expect([...r.hidden]).toEqual(['bots:bots']);
  });
});

describe('blocks pinned among the cards (pinnedInCards, cardsSequence)', () => {
  const t = tpl({ cards: [P('home.install'), P('home.keys'), P('home.empty-realm', 'm'), P('home.w-bots-bots'), P('home.actions')] });
  const pins = pinnedInCards(t, isCardBlock);

  const seqOf = (prefs: Prefs) => {
    const r = arrange(cards, prefs, themeCards(t, DEFAULT_KEYS));
    return cardsSequence(r.all, (k) => !r.hidden.has(k), pins).map((x) => ('after' in x ? x.block : x.key));
  };

  it('each knows the card blocks the theme puts before it, nearest first', () => {
    expect(pins).toEqual([
      { block: 'home.install', size: 'default', after: [] },
      { block: 'home.empty-realm', size: 'm', after: ['home.keys'] },
    ]);
  });

  it("drawn right after its anchor card in the effective order, the shown cards only; none before it: first", () => {
    expect(seqOf(DEFAULT_PREFS)).toEqual(['home.install', 'home:keys', 'home.empty-realm', 'bots:bots', 'home:actions']);
  });

  it('a hidden anchor still anchors (hiding a card does not move the block); a moved anchor takes it along', () => {
    expect(seqOf({ order: [], hidden: ['home:keys'] })).toEqual(['home.install', 'home.empty-realm', 'bots:bots', 'home:actions']);
    expect(seqOf({ order: ['bots:bots', 'home:actions', 'home:keys'], hidden: [] })).toEqual(['home.install', 'bots:bots', 'home:actions', 'home:keys', 'home.empty-realm']);
  });

  it('an anchor with no card now falls back to the next one before it, else first', () => {
    const p = pinnedInCards(tpl({ cards: [P('home.actions'), P('home.realms'), P('home.setup-error')] }), isCardBlock);
    expect(p[0]!.after).toEqual(['home.realms', 'home.actions']);
    expect(cardsSequence([{ key: 'home:actions' }, { key: 'mail:mail' }], () => true, p).map((x) => ('after' in x ? x.block : x.key))).toEqual(['home:actions', 'home.setup-error', 'mail:mail']);
    expect(cardsSequence([{ key: 'mail:mail' }], () => true, p).map((x) => ('after' in x ? x.block : x.key))).toEqual(['home.setup-error', 'mail:mail']);
  });
});

describe('the screen handed to the kit (givenScreen, stateEntries)', () => {
  it("is the theme's screen with its lead and cards replaced by what Home draws; the rest as the theme has it", () => {
    const raw = page(
      { ...slots({ header: [{ block: 'home.header', size: 'default', params: 'default' }], lead: [{ block: 'home.welcome', size: 'default', params: 'default' }], cards: [{ block: 'home.keys', size: 'm', params: 'default' }] }), variant: 'grid', columns: 3, density: 'compact' },
      slots({ lead: [{ block: 'home.setup', size: 'default', params: 'default' }] }),
    );
    const before = JSON.stringify(raw);
    const dash = givenScreen(raw, 'dashboard', [{ block: 'home.needs-you', size: 'default' }], [{ block: urlWidgetBlock('abcd1234'), size: 'default' }, { block: 'home.keys', size: 'm' }]);
    expect(dash).toEqual({
      variant: 'grid',
      detail: 'default',
      columns: 3,
      density: 'compact',
      slots: {
        header: [{ block: 'home.header', size: 'default', params: 'default' }],
        lead: [{ block: 'home.needs-you', size: 'default', params: 'default' }],
        cards: [{ block: 'home.url-widget:abcd1234', size: 'default', params: 'default' }, { block: 'home.keys', size: 'm', params: 'default' }],
      },
      nested: {},
    });
    // The other screen is its own; the value given is not changed.
    expect(givenScreen(raw, 'setup', [{ block: 'home.setup', size: 'default' }], []).slots.lead).toEqual([{ block: 'home.setup', size: 'default', params: 'default' }]);
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('reads leniently: a value the kit would not take reads "default", a malformed entry is left out', () => {
    const raw = page({ variant: 7, detail: 'sideways', columns: 9, density: 'tiny', slots: { notice: [{ block: 'home.bands', size: 'huge' }, 'x', { block: 'home.bands', size: 'default' }], faq: 'none' } });
    const out = givenScreen(raw, 'dashboard', [], []);
    expect([out.variant, out.detail, out.columns, out.density]).toEqual(['default', 'default', 'default', 'default']);
    expect(out.slots).toEqual({ notice: [{ block: 'home.bands', size: 'default', params: 'default' }], lead: [], cards: [] });
    // No screen at all: the lead and cards alone.
    expect(givenScreen({}, 'dashboard', [], []).slots).toEqual({ lead: [], cards: [] });
  });

  it("a web widget's block is an instance of the kit's family (its prefix, its anchor, its id pattern)", () => {
    const fam = BLOCK_FAMILIES.find((f) => f.anchor === URL_WIDGETS_BLOCK);
    expect(fam?.prefix).toBe(URL_WIDGET_PREFIX);
    expect(fam!.item.test('abcd1234')).toBe(true);
    expect(urlWidgetBlock('abcd1234')).toBe(`${fam!.prefix}abcd1234`);
  });

  it('a state screen: the block where the theme put it, a required one it left out in the lead, any other left out not at all', () => {
    expect(stateEntries(tpl({ cards: [P('home.keys'), P('home.error', 'l')] }), 'dashboard', ['home.error'])).toEqual({ lead: [], cards: [P('home.error', 'l')] });
    expect(stateEntries(tpl({ lead: [P('home.welcome')] }), 'dashboard', ['home.loading'])).toEqual({ lead: [P('home.loading')], cards: [] });
    expect(stateEntries(tpl({ lead: [P('home.welcome')] }), 'dashboard', ['home.shared-empty'])).toEqual({ lead: [], cards: [] });
    expect(stateEntries(tpl({ lead: [P('home.shared-empty')] }), 'dashboard', ['home.shared-empty'])).toEqual({ lead: [P('home.shared-empty')], cards: [] });
  });

  it("the Ask strip is the dashboard lead's last block, after the Welcome (catalogue order)", () => {
    expect(FULL_LEAD.dashboard.slice(-2)).toEqual(['home.welcome', 'home.ask']);
    expect(leadOrder(tpl({ lead: [P('home.ask'), P('home.welcome')] }), 'dashboard').slice(-2)).toEqual(['home.ask', 'home.welcome']);
  });
});
