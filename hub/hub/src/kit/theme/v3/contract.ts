// DOCUMENT_CONTRACT: the one table the v3 reader walks and the designer renders. Ten node kinds
// (object, enum, colour, range, text, idlist, const, list, choice, map); no optional kind, no null. Every key is
// required; the three sentinels ("default", "account", "inherit") replace optional keys. "none" and [] are ordinary
// values where a node allows them, never sentinels; the sentinel set is closed.
//
// Node attributes (exported in the node type):
//   enum/idlist `id`: the catalogue list the ids come from (an unknown id is refused in proposal mode, skipped in stored
//     mode); enum `place`: the page whose BlockSpec.at/slots narrow the values per address (the reader's `place` check;
//     the tree lists every block of the page); text `allowEmpty`: whether "" is accepted; list `unique`: the
//     key that must not repeat ("=" for the whole item); any node `def`: the stable name of a shared subtree,
//     which a renderer may hoist to `$defs` (prompt.ts). Two nodes with one `def` are the same node.
import { CORNERS, DEPTHS, FACES, HEADER_GROUNDS, LINE_WEIGHTS, MOTIONS, NAME_MAX, NAV_PICKS, RADIUS, REASON_MAX, ROLES, SCALES } from '../schema';
import { TEXT_LIMITS } from '../json';
import {
  ASK_MODES, CURRENT, DENSITIES, EDGES, LOCALES, NAV_MODES, SHELL_IDS, SIZE_CLASSES, SPACINGS, STATE_IDS, TABBAR_MODES, TEMPLATES, TIER_IDS,
  TOKENS, ZONE_IDS, type Catalogue, type NestSpec, type TemplateId,
} from './catalogue';

export type IdList = 'destination' | 'labelKey' | 'icon' | 'block';
interface Attrs {
  /** The stable name of a shared subtree (CONTRACT_DEF_NAMES). */
  def?: string;
}
export type ContractNode = Attrs &
  (
    | { kind: 'object'; keys: Readonly<Record<string, ContractNode>> }
    | { kind: 'enum'; values: readonly (string | number)[]; id?: IdList; place?: string }
    | { kind: 'colour' }
    | { kind: 'range'; min: number; max: number; step: number }
    | { kind: 'text'; max: number; allowEmpty: boolean }
    | { kind: 'idlist'; values: readonly string[]; id: IdList; maxItems: number }
    | { kind: 'const'; value: string | number }
    | { kind: 'list'; items: ContractNode; maxItems: number; unique?: string }
    | { kind: 'choice'; options: readonly ContractNode[] }
    | { kind: 'map'; keys: readonly string[]; value: ContractNode }
  );
type ObjectNode = Extract<ContractNode, { kind: 'object' }>;

/** The sentinels, a closed set: "default" (FULL's subtree, or a template's own leaf value), "account" (the account's
 *  own look, nav or layout, expanded at resolve only), "inherit" (shell tiers, states and state patches). */
export const SENTINELS = ['default', 'account', 'inherit'] as const;

export const THEME_VERSION = 3;
/** Byte and depth caps, fixed in json.ts (the one reader of theme text). `document` also caps the canonical save of a
 *  proposal (read.ts canonicalSize), so whatever readProposal accepts, readStored reads back. */
export const TEXT_LIMITS_V3 = { document: TEXT_LIMITS['v3-document'].bytes, proposal: TEXT_LIMITS['v3-proposal'].bytes, depth: TEXT_LIMITS['v3-document'].depth } as const;
export const LABEL_TEXT_MAX = 40;
export const CAPS = { groups: 8, entries: 16, tabs: 5, slot: 24, areas: 5 } as const;

const obj = (keys: Record<string, ContractNode>): ObjectNode => ({ kind: 'object', keys });
const en = (values: readonly (string | number)[], id?: IdList): ContractNode => (id ? { kind: 'enum', values, id } : { kind: 'enum', values });
const k = (value: string | number): ContractNode => ({ kind: 'const', value });
const list = (items: ContractNode, maxItems: number, unique?: string): ContractNode => (unique ? { kind: 'list', items, maxItems, unique } : { kind: 'list', items, maxItems });
/** Name a shared subtree (the same object is used at every place it appears). */
const named = <T extends ContractNode>(def: string, n: T): T => ({ ...n, def });

/** A choice: sentinels first, then any number of node branches. Two object branches must differ in at least one
 *  required key (every key is required, so: their key sets differ), so a value's keys pick at most one branch. */
export function or(...options: ContractNode[]): ContractNode {
  const objs = options.filter((o): o is ObjectNode => o.kind === 'object');
  for (let i = 0; i < objs.length; i++)
    for (let j = i + 1; j < objs.length; j++) {
      const a = Object.keys(objs[i]!.keys);
      const b = Object.keys(objs[j]!.keys);
      if (a.length === b.length && a.every((x) => b.includes(x))) throw new Error(`contract: two object branches of one choice have the same keys (${a.join(',')})`);
    }
  return { kind: 'choice', options };
}

function lookNode(): ContractNode {
  const colours = named('Colours', obj(Object.fromEntries(ROLES.map((r) => [r, { kind: 'colour' } as ContractNode]))));
  return obj({
    colours: obj({ light: colours, dark: colours }),
    shape: obj({ corner: en(CORNERS), radius: { kind: 'range', min: RADIUS.least, max: RADIUS.most, step: 1 }, lineWeight: en(LINE_WEIGHTS) }),
    type: obj({ scale: en(SCALES), head: en(FACES), text: en(FACES) }),
    // v1 `density` regular|roomy is SPACING (padding scale), not table density; its own look axis.
    spacing: en(SPACINGS),
    motion: en(MOTIONS),
    depth: en(DEPTHS),
    chrome: obj({ navPick: en(NAV_PICKS), headerGround: en(HEADER_GROUNDS) }),
  });
}

/** Label = {key} | {text: map(locale -> text)}: one choice, two object branches. */
export function labelNode(cat: Catalogue): ContractNode {
  return named('Label', or(obj({ key: en(cat.labelKeys, 'labelKey') }), obj({ text: { kind: 'map', keys: LOCALES, value: { kind: 'text', max: LABEL_TEXT_MAX, allowEmpty: true } } })));
}

function navNode(cat: Catalogue): ContractNode {
  const label = named('LabelOrDefault', or(k('default'), labelNode(cat)));
  return obj({
    groups: list(
      obj({
        // "default" = the generic group: NO heading (the nav's aria label stays "Main navigation"). A stored group
        // whose label key is unknown keeps its entries and falls back to it.
        label,
        entries: list(obj({ id: en(cat.destinationIds, 'destination'), label, icon: or(k('default'), en(cat.iconIds, 'icon')) }), CAPS.entries, 'id'),
      }),
      CAPS.groups,
    ),
    more: en(['drawer', 'menu', 'none']),
    drawerCols: en([1, 2, 'auto']),
    tabs: { kind: 'idlist', values: cat.destinationIds, id: 'destination', maxItems: CAPS.tabs },
    marks: obj({ bots: en(['chip', 'row', 'none']), counts: en(['number', 'dot', 'none']) }),
  });
}

const range = (r: { min: number; max: number; step: number }): ContractNode => ({ kind: 'range', min: r.min, max: r.max, step: r.step });
/** The shell grid. `edges` are const at FULL's 768/1280/1560 (catalogue.ts EDGES says why); the drawer
 *  (`navAt: drawer`), the sheet (`ask: sheet`) and the tab bar (`tabbar: tabs`) exist on the phone tier only, so the
 *  other tiers' nodes leave them out. The reader adds: rectangles, `main` on every tier, account reachability. */
function shellGridNode(cat: Catalogue): ContractNode {
  const track = named('Track', or(k('fr'), k('0'), k('auto'), obj({ token: en(Object.keys(TOKENS)) }), obj({ runtime: en(['sidebar', 'dock']) })));
  const areas = named('Areas', list(list(en([...cat.regionIds, '.']), CAPS.areas), CAPS.areas));
  const tracks = named('Tracks', list(track, CAPS.areas));
  const tier = (phone: boolean) =>
    obj({
      areas,
      cols: tracks,
      rows: tracks,
      ask: en(phone ? ASK_MODES : ASK_MODES.filter((m) => m !== 'sheet')),
      navAt: phone ? en(['inline', 'drawer']) : k('inline'),
      railDefault: en(['default', 'expanded', 'collapsed']),
      nav: en(NAV_MODES),
      tabbar: phone ? en(TABBAR_MODES) : k('none'),
      topbar: list(en(ZONE_IDS), ZONE_IDS.length, '='),
      sticky: list(en(cat.regionIds), cat.regionIds.length, '='),
    });
  const phone = or(k('inherit'), tier(true));
  const wider = named('Tier', or(k('inherit'), tier(false)));
  const patch = named('StatePatch', or(k('inherit'), obj({ areas: or(k('inherit'), areas), cols: or(k('inherit'), tracks), rows: or(k('inherit'), tracks) })));
  return obj({
    edges: obj(Object.fromEntries(Object.entries(EDGES).map(([n, r]) => [n, k(r.def)]))),
    tiers: obj(Object.fromEntries(TIER_IDS.map((t) => [t, t === 'phone' ? phone : wider]))),
    states: obj(Object.fromEntries(STATE_IDS.map((s) => [s, patch]))),
  });
}

/** The page's templates, one node per (template, nested shape), so a template used by two screens is one shared node
 *  (`Template.<page>.<template>[+<nest>…]`). The block enum is every block of the page (unknown -> `id`, attribute
 *  `place` = the page); which block may sit at which address and slot is the reader's `place` check. */
function templatesOf(page: string, cat: Catalogue) {
  const ids = (cat.blocksByPage[page] ?? []).map((b) => b.id);
  const placement = named(`Placement.${page}`, obj({ block: { kind: 'enum', values: ids, id: 'block', place: page }, size: en(['default', ...SIZE_CLASSES]), params: k('default') }));
  const slotList = named(`Slot.${page}`, list(placement, CAPS.slot, 'block'));
  const memo = new Map<string, ContractNode>();
  const template = (id: TemplateId, nested: Readonly<Record<string, NestSpec>>): ContractNode => {
    const name = `Template.${page}.${id}${Object.entries(nested).map(([n, s]) => `+${n}:${s.template}`).join('')}`;
    const hit = memo.get(name);
    if (hit) return hit;
    const t = TEMPLATES[id];
    const node = named(
      name,
      obj({
        variant: en(['default', ...t.variants]),
        detail: t.detail ? en(['default', 'side', 'replace']) : k('default'),
        columns: t.columns ? en(['default', 1, 2, 3, 4]) : k('default'),
        density: en(['default', ...DENSITIES]),
        slots: obj(Object.fromEntries(t.slots.map((s) => [s, slotList]))),
        nested: obj(Object.fromEntries(Object.entries(nested).map(([n, s]) => [n, s.template === 'hand' ? k('default') : or(k('default'), template(s.template, {}))]))),
      }),
    );
    memo.set(name, node);
    return node;
  };
  return template;
}

function pagesNode(cat: Catalogue): ContractNode {
  const keys: Record<string, ContractNode> = {};
  for (const id of cat.pageIds) {
    const spec = cat.pages[id];
    if (!spec) {
      keys[id] = k('default'); // a page with no PAGE_SPECS entry has no arrangement: only FULL's
      continue;
    }
    const template = templatesOf(id, cat);
    const views: Record<string, ContractNode> = {};
    for (const [v, screens] of Object.entries(spec.views))
      views[v] = or(k('default'), obj(Object.fromEntries(Object.entries(screens).map(([sc, s]) => [sc, s.template === 'hand' ? k('default') : or(k('default'), template(s.template, s.nested))]))));
    keys[id] = or(k('default'), obj({ view: en(['default', ...Object.keys(spec.views)]), views: obj(views) }));
  }
  return obj(keys);
}

/** The contract of one catalogue version. `ready`: a ready-made document (FULL, SIMPLE), which never says "account". */
export function documentContract(cat: Catalogue, opts: { ready?: boolean } = {}): ContractNode {
  const acc = opts.ready ? [] : [k('account')];
  return obj({
    v: k(THEME_VERSION),
    // Each contract is its own catalogue's: an older document is walked against its own cv's contract, then migrated.
    cv: en([cat.cv]),
    name: { kind: 'text', max: NAME_MAX, allowEmpty: false },
    reason: { kind: 'text', max: REASON_MAX, allowEmpty: false },
    look: or(...acc, obj({ builtin: en(['hoody']) }), lookNode()),
    nav: or(...acc, k('default'), navNode(cat)),
    layout: or(
      ...acc,
      k('default'),
      obj({
        shell: or(k('default'), en(SHELL_IDS), shellGridNode(cat)),
        tokens: or(k('default'), obj(Object.fromEntries(Object.entries(TOKENS).map(([n, r]) => [n, range(r)])))),
        density: en(['default', ...DENSITIES]),
        pages: pagesNode(cat),
      }),
    ),
  });
}

/** The current contract (what E renders). */
// Marked pure: a build where nothing reads it (the designer off) leaves it out, so opening the Hub does not build it.
export const DOCUMENT_CONTRACT: ContractNode = /* @__PURE__ */ documentContract(CURRENT);

/** Every named subtree of a contract, by name (each name is one node). */
export function contractDefs(root: ContractNode): Map<string, ContractNode> {
  const out = new Map<string, ContractNode>();
  const visit = (n: ContractNode) => {
    if (n.def) {
      const had = out.get(n.def);
      if (had && had !== n) throw new Error(`contract: two different nodes are named ${n.def}`);
      if (had) return;
      out.set(n.def, n);
    }
    children(n).forEach(visit);
  };
  visit(root);
  return out;
}

export function children(n: ContractNode): readonly ContractNode[] {
  switch (n.kind) {
    case 'object':
      return Object.values(n.keys);
    case 'list':
      return [n.items];
    case 'choice':
      return n.options;
    case 'map':
      return [n.value];
    default:
      return [];
  }
}

export function nodeKinds(n: ContractNode, out = new Set<string>()): Set<string> {
  out.add(n.kind);
  children(n).forEach((c) => nodeKinds(c, out));
  return out;
}
