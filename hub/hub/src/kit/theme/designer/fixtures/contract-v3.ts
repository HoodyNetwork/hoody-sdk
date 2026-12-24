// A FIXTURE contract shaped like the v3 document contract, for building and testing the designer apart from the real
// one. It is not the document: the real contract, catalogue and lists come from kit/theme/v3/ through v3adapter.ts. Every
// key is required; parts that may follow something else take a sentinel ("default", "account"; v3's sentinel words
// are default, account and inherit, so "none" is an ordinary value here). Like v3 it has no kind key, states its
// catalogue versions, a ready-made look ({builtin: "hoody"}) and a spacing axis, and arranges each page as a PageArr:
// {view, views: {[view]: "default" | {[screen]: "default" | TemplateArr}}}, a TemplateArr carrying variant, detail
// (default|side|replace), columns, density, slots and nested templates; blocks carry their `at` addresses
// ("<view>/<screen>[/<nest>]"). It is written out in full (no definitions: hoistRepeats is tested on it separately).
import type { BlockSpec, ContractField, ContractLists, ContractNode, DesignerContract, IdListName } from '../contract';

export const LOCALES: readonly string[] = ['en', 'de', 'es', 'fr', 'it', 'pt-BR', 'tr', 'ar', 'id', 'ja', 'ko', 'zh-Hans'];

const f = (key: string, node: ContractNode): ContractField => ({ key, node });
const obj = (...fields: ContractField[]): ContractNode => ({ kind: 'object', fields });
const en = (...values: (string | number)[]): ContractNode => ({ kind: 'enum', values });
const idEnum = (idList: IdListName, values: readonly string[], place?: string): ContractNode => ({ kind: 'enum', values, idList, ...(place !== undefined ? { place } : {}) });
const sentinel = (value: string): ContractNode => ({ kind: 'const', value });
const choice = (...options: ContractNode[]): ContractNode => ({ kind: 'choice', options });

export const FIXTURE_LISTS: ContractLists = {
  pages: ['home', 'programs', 'computers'],
  shells: ['sidebar', 'simple'],
  regions: ['notice', 'side', 'top', 'main'],
  slots: ['main', 'side', 'top'],
  sizes: ['xs', 's', 'm', 'l', 'xl', 'full'],
  navModes: ['list', 'rail', 'strip', 'tabs'],
  destinations: ['home', 'programs', 'computers', 'ai', 'files', 'settings'],
  labelKeys: ['nav.home', 'nav.programs', 'nav.computers', 'nav.ai', 'nav.files', 'nav.settings'],
  icons: ['home', 'grid', 'server', 'sparkle', 'folder', 'gear'],
};

/** A fixture template: its slots, variants, and whether it has a detail mode and columns (v3 TEMPLATES). */
interface FixtureTemplate { slots: readonly string[]; variants: readonly string[]; detail: boolean; columns: boolean }
export const FIXTURE_TEMPLATES: Readonly<Record<string, FixtureTemplate>> = {
  dashboard: { slots: ['top', 'main', 'side'], variants: ['grid', 'ordered'], detail: false, columns: true },
  'list-detail': { slots: ['top', 'main'], variants: ['side', 'fill'], detail: true, columns: false },
  table: { slots: ['top', 'main'], variants: ['plain'], detail: false, columns: false },
  detail: { slots: ['main', 'side'], variants: ['aside', 'plain'], detail: false, columns: false },
};

/** One screen: its template and the templates nested in it (by nest name). */
interface FixtureScreen { template: string; nested: Readonly<Record<string, string>> }
/** Each page's views and screens (v3 PAGE_SPECS, cut down). A page not listed here has no arrangement yet ("default"). */
export const FIXTURE_PAGES: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, FixtureScreen>>>>>> = {
  home: { main: { dashboard: { template: 'dashboard', nested: {} } } },
  programs: { running: { list: { template: 'list-detail', nested: { detail: 'detail' } } }, apps: { list: { template: 'list-detail', nested: {} } } },
  computers: { computers: { table: { template: 'table', nested: {} }, item: { template: 'detail', nested: {} } } },
};

export const FIXTURE_BLOCKS: readonly BlockSpec[] = [
  { id: 'home.welcome', page: 'home', at: ['main/dashboard'], defaultAt: 'main/dashboard', slots: ['main', 'top'], sizes: ['m', 'l', 'full'], defaultSlot: 'top', defaultSize: 'full', params: null, nameKey: 'block.home.welcome', hint: 'none' },
  { id: 'home.computers', page: 'home', at: ['main/dashboard'], defaultAt: 'main/dashboard', slots: ['main', 'side'], sizes: ['s', 'm', 'l'], defaultSlot: 'main', defaultSize: 'm', params: null, nameKey: 'block.home.computers', hint: 'none' },
  { id: 'home.usage', page: 'home', at: ['main/dashboard'], defaultAt: 'main/dashboard', slots: ['main', 'side'], sizes: ['s', 'm'], defaultSlot: 'side', defaultSize: 's', params: obj(f('range', en('day', 'week', 'month'))), nameKey: 'block.home.usage', hint: 'payment' },
  { id: 'programs.list', page: 'programs', at: ['running/list', 'apps/list'], defaultAt: 'running/list', slots: ['main'], sizes: ['l', 'full'], defaultSlot: 'main', defaultSize: 'full', params: null, nameKey: 'block.programs.list', hint: 'none' },
  { id: 'computers.list', page: 'computers', at: ['computers/table'], defaultAt: 'computers/table', slots: ['main'], sizes: ['m', 'l', 'full'], defaultSlot: 'main', defaultSize: 'full', params: obj(f('view', en('rows', 'cards'))), nameKey: 'block.computers.list', hint: 'none' },
  { id: 'computers.notices', page: 'computers', at: ['computers/table', 'computers/item'], defaultAt: 'computers/table', slots: ['top', 'side'], sizes: ['s', 'm'], defaultSlot: 'top', defaultSize: 'm', params: null, nameKey: 'block.computers.notices', hint: 'notice' },
];

/** Builds the fixture contract from lists and blocks, so a test can grow either and see it reach the prompt and schema. */
export function fixtureContract(lists: ContractLists = FIXTURE_LISTS, blocks: readonly BlockSpec[] = FIXTURE_BLOCKS): DesignerContract {
  const text = (maxLen: number, allowEmpty: boolean): ContractNode => ({ kind: 'text', maxLen, allowEmpty });
  const label = choice(
    obj(f('key', idEnum('labelKeys', lists.labelKeys))),
    obj(f('text', { kind: 'map', keys: LOCALES, value: text(40, true) })),
  );
  const params = choice(sentinel('default'), ...blocks.flatMap((b) => (b.params ? [b.params] : [])));
  // The block enum of a page lists every block of the page; `place` names the page whose blocks' `at` and slots
  // narrow it (the reader's place check), as in v3.
  const placement = (page: string): ContractNode => obj(
    f('block', idEnum('blocks', blocks.filter((b) => b.page === page).map((b) => b.id), page)),
    f('size', en('default', ...lists.sizes)),
    f('params', params),
  );
  const template = (page: string, id: string, nested: Readonly<Record<string, string>>): ContractNode => {
    const t = FIXTURE_TEMPLATES[id];
    if (!t) throw new Error(`fixture: unknown template ${id}`);
    const slotList: ContractNode = { kind: 'list', maxItems: 24, unique: 'block', items: placement(page) };
    return obj(
      f('variant', en('default', ...t.variants)),
      f('detail', t.detail ? en('default', 'side', 'replace') : sentinel('default')),
      f('columns', t.columns ? en('default', 1, 2, 3, 4) : sentinel('default')),
      f('density', en('default', 'normal', 'compact')),
      f('slots', { kind: 'map', keys: t.slots, value: slotList }),
      f('nested', obj(...Object.entries(nested).map(([n, tid]) => f(n, choice(sentinel('default'), template(page, tid, {})))))),
    );
  };
  const pageArr = (page: string): ContractNode => {
    const views = FIXTURE_PAGES[page];
    if (!views) return sentinel('default');
    return choice(sentinel('default'), obj(
      f('view', en('default', ...Object.keys(views))),
      f('views', obj(...Object.entries(views).map(([v, screens]) => f(v, choice(sentinel('default'), obj(
        ...Object.entries(screens).map(([sc, s]) => f(sc, choice(sentinel('default'), template(page, s.template, s.nested)))),
      )))))),
    ));
  };
  const nav = obj(
    f('groups', {
      kind: 'list', maxItems: 8,
      items: obj(
        f('label', choice(sentinel('default'), label)),
        f('entries', {
          kind: 'list', maxItems: 16, unique: 'id',
          items: obj(f('id', idEnum('destinations', lists.destinations)), f('label', choice(sentinel('default'), label)), f('icon', choice(sentinel('default'), idEnum('icons', lists.icons)))),
        }),
      ),
    }),
    f('more', en('drawer', 'menu', 'none')),
    f('tabs', { kind: 'idlist', values: lists.destinations, maxItems: 5, idList: 'destinations' }),
    f('marks', obj(f('bots', en('chip', 'row', 'none')), f('counts', en('number', 'dot', 'none')))),
    f('mode', en(...lists.navModes)),
  );
  const look = obj(
    f('accent', { kind: 'colour' }),
    f('ground', { kind: 'colour' }),
    f('corners', en('cut', 'square', 'round')),
    f('radius', { kind: 'range', min: 2, max: 12, step: 1 }),
    f('face', en('geist', 'geist-mono', 'oxanium')),
    f('spacing', en('regular', 'roomy')),
  );
  const layout = obj(
    f('shell', choice(sentinel('default'), en(...lists.shells))),
    f('tokens', choice(sentinel('default'), obj(
      f('sidebarWidth', { kind: 'range', min: 200, max: 360, step: 4 }),
      f('topbarHeight', { kind: 'range', min: 40, max: 96, step: 4 }),
      f('contentMax', { kind: 'range', min: 720, max: 2400, step: 40 }),
    ))),
    f('density', en('default', 'normal', 'compact')),
    f('pages', obj(...lists.pages.map((p) => f(p, pageArr(p))))),
  );
  return {
    version: 3,
    cv: { current: 2 },
    contract: obj(
      f('v', { kind: 'const', value: 3 }),
      f('name', { ...text(32, false), nameKey: 'theme.name' }),
      f('reason', { ...text(200, false), nameKey: 'theme.reason' }),
      f('look', choice(sentinel('account'), obj(f('builtin', en('hoody'))), look)),
      f('nav', choice(sentinel('account'), sentinel('default'), nav)),
      f('layout', choice(sentinel('account'), sentinel('default'), layout)),
    ),
    sentinelWords: ['default', 'account', 'inherit'],
    blocks,
    lists,
    proposalBytes: 32768,
  };
}

/** Lists and blocks sized like the first v3 catalogue (52 blocks, 65 destinations, 70 label keys,
 *  139 icons), times `scale`, for the prompt size test. Pages beyond the three arranged ones take "default". */
export function sizedContract(scale = 1): DesignerContract {
  const n = (k: number): number => Math.round(k * scale);
  const ids = (prefix: string, k: number): string[] => Array.from({ length: k }, (_, i) => `${prefix}${i + 1}`);
  const arranged = ['home', 'programs', 'computers'];
  const pages = n(3) === 3 ? arranged : [...arranged, ...ids('page', n(3) - 3)];
  const lists: ContractLists = {
    ...FIXTURE_LISTS,
    pages,
    destinations: ids('destination', n(65)),
    labelKeys: ids('nav.label', n(70)),
    icons: ids('icon', n(139)),
  };
  const blocks: BlockSpec[] = Array.from({ length: n(52) }, (_, i) => {
    const page = arranged[i % arranged.length] as string;
    const at = Object.entries(FIXTURE_PAGES[page] ?? {}).flatMap(([v, screens]) => Object.keys(screens).map((s) => `${v}/${s}`));
    return {
      id: `${page}.block${i + 1}`, page, at, defaultAt: at[0] as string, slots: ['main', 'side'], sizes: ['s', 'm', 'l'], defaultSlot: 'main', defaultSize: 'm',
      params: i % 5 === 0 ? obj(f('view', en('rows', 'cards', 'compact'))) : null, nameKey: `block.${page}.block${i + 1}`,
      hint: i % 9 === 0 ? 'notice' : 'none',
    };
  });
  return fixtureContract(lists, blocks);
}
