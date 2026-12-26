// The ONLY place the designer touches theme document v3 (kit/theme/v3/; designer/v3.snapshot.txt records the files it
// was first built against). Everything the designer needs from v3 passes through here: the contract (translated to
// designer/contract.ts's shape, with v3's own named definitions), the reader in proposal mode, the shared text matcher
// and its vectors, v3's single preview gate (readProposal + resolve with six arguments; the designer never sequences the
// steps), and v3's conform notes.
import { lookNotes } from '../look/contrast';
import { blockIds, CURRENT, LOCALES, NAV_MODES, SHELL_IDS, SIZE_CLASSES, TEMPLATES, type Catalogue } from '../v3/catalogue';
import { DOCUMENT_CONTRACT, SENTINELS, TEXT_LIMITS_V3, THEME_VERSION, type ContractNode as V3Node, type IdList } from '../v3/contract';
import { buildFull } from '../v3/documents';
import type { Place } from '../v3/draft';
import { dashboardExamples } from '../v3/examples';
import { conform, normalize, preview as v3preview, readProposal, type Normalized, type Personal, type Served, type Tier } from '../v3/read';
import { foldForMatch, isCodeLikeText, TEXT_REFUSAL_CASES } from '../v3/text';
import type { Json, Skipped } from '../v3/walk';
import { simplify, type BlockSpec, type ContractLists, type ContractNode, type DesignerContract, type IdListName } from './contract';
import { layoutExamples } from './layoutExamples';
import { layoutGuide } from './layoutGuide';
import type { Reading } from './loop';
import { NO_NEEDS_YOU, type ConformNote } from './session';
import { tilesGuide } from './tilesGuide';

export { foldForMatch, isCodeLikeText, TEXT_REFUSAL_CASES };
export type { Json, Normalized, Personal, Served, Tier };

// ---------------------------------------------------------------- contract

/** v3's id list names, as the designer's catalogue list names. */
const ID_LISTS: Readonly<Record<IdList, IdListName>> = { destination: 'destinations', labelKey: 'labelKeys', icon: 'icons', block: 'blocks', source: 'sources' };
const idListOf = (id: IdList): IdListName => {
  const l = ID_LISTS[id];
  if (!l) throw new Error(`v3adapter: unknown v3 id list ${JSON.stringify(id)}`);
  return l;
};

/** One v3 node in designer/contract.ts's shape, every attribute carried (enum/idlist `id` as `idList`, enum `place`,
 *  text `allowEmpty`, list `unique`). `child` translates the children (literal, or a ref for a named subtree). */
function translate(n: V3Node, child: (c: V3Node) => ContractNode): ContractNode {
  switch (n.kind) {
    case 'object': return { kind: 'object', fields: Object.entries(n.keys).map(([key, node]) => ({ key, node: child(node) })) };
    case 'enum': return { kind: 'enum', values: n.values, ...(n.id ? { idList: idListOf(n.id) } : {}), ...(n.place !== undefined ? { place: n.place } : {}) };
    case 'colour': return { kind: 'colour' };
    case 'range': return { kind: 'range', min: n.min, max: n.max, step: n.step };
    case 'text': return { kind: 'text', maxLen: n.max, allowEmpty: n.allowEmpty };
    case 'idlist': return { kind: 'idlist', values: n.values, maxItems: n.maxItems, idList: idListOf(n.id) };
    case 'const': return { kind: 'const', value: n.value };
    case 'list': return { kind: 'list', items: child(n.items), maxItems: n.maxItems, ...(n.unique !== undefined ? { unique: n.unique } : {}) };
    case 'choice': return { kind: 'choice', options: n.options.map(child) };
    case 'map': return { kind: 'map', keys: n.keys, value: child(n.value) };
    case 'json': return { kind: 'json', maxBytes: n.maxBytes };
    default: throw new Error(`v3adapter: unknown v3 node kind ${JSON.stringify((n as { kind?: unknown }).kind)}`);
  }
}

/** The literal translation: every named subtree written out where it is used (for tests and comparisons). */
export function toDesignerNode(n: V3Node): ContractNode {
  return translate(n, toDesignerNode);
}

/** The translation the designer sends: each of v3's named subtrees (`def`, contract.ts contractDefs) becomes ONE
 *  definition under v3's own name and a `ref` at every use; the designer invents no names on this path (hoistRepeats
 *  is only for a contract without names, the fixture). Definitions come in first-use order. Parts no value can satisfy
 *  are then removed (simplify). */
export function designerTree(root: V3Node = DOCUMENT_CONTRACT): { contract: ContractNode; defs: Record<string, ContractNode> } {
  const defs: Record<string, ContractNode> = {};
  const seen = new Map<string, V3Node>();
  const named = (n: V3Node): ContractNode => {
    if (n.def === undefined) return translate(n, named);
    const had = seen.get(n.def);
    if (had !== undefined && had !== n) throw new Error(`v3adapter: two different v3 nodes are named ${n.def}`);
    if (had === undefined) {
      seen.set(n.def, n);
      defs[n.def] = { kind: 'const', value: n.def }; // keeps first-use order; replaced below
      defs[n.def] = translate(n, named);
    }
    return { kind: 'ref', name: n.def };
  };
  const top = translate(root, named);
  const contract = simplify(top);
  if (contract === null) throw new Error('v3adapter: the v3 contract admits no document');
  for (const [name, body] of Object.entries(defs)) {
    const s = simplify(body);
    if (s === null) throw new Error(`v3adapter: definition ${name} admits no value`);
    defs[name] = s;
  }
  return { contract, defs };
}

/** What v3's "inherit" means (read.ts normalize and shellFor): a tier follows desktop (tablet, wide) or the Full Hub
 *  (desktop, phone); a state follows the Full Hub's; inside a state, a part keeps the tier's own. */
export const V3_SENTINELS: Readonly<Record<string, string>> = {
  inherit: "take it from what it follows: tablet and wide follow desktop; desktop, phone and each state follow the Full Hub's; inside a state, a part keeps the tier's own",
};

/** Signs of the Hub's own buttons, tables and messages. The prompt does not offer them for a place in the menu; the contract
 *  takes every icon, so a design that has one can still be changed. */
export const BUTTON_SIGNS: ReadonlySet<string> = new Set([
  'plus', 'minus', 'maximize', 'minimize', 'check', 'x', 'external', 'chevron-right', 'chevron-left', 'chevron-down', 'chevron-up', 'chevrons-up-down',
  'arrow-up', 'arrow-down', 'arrow-left', 'arrow-right', 'dots', 'dots-vertical', 'reply', 'reply-all', 'forward', 'reload', 'logout', 'copy', 'filter', 'sliders', 'columns', 'menu', 'warn', 'info', 'error',
  'check-circle', 'eye-off', 'sidebar-left', 'panel-right', 'pane-single', 'pane-split', 'split-right', 'split-down', 'pause', 'stop', 'grip', 'not-found', 'hourglass',
  'star',
]);

function listsOf(cat: Catalogue): ContractLists {
  const slots = [...new Set(Object.values(TEMPLATES).flatMap((t) => t.slots as readonly string[]))];
  return {
    pages: cat.pageIds,
    shells: SHELL_IDS,
    regions: cat.regionIds,
    slots,
    sizes: SIZE_CLASSES,
    navModes: NAV_MODES,
    destinations: cat.destinationIds,
    labelKeys: cat.labelKeys,
    icons: cat.iconIds.filter((id) => !BUTTON_SIGNS.has(id)),
  };
}

function blocksOf(cat: Catalogue): BlockSpec[] {
  return Object.values(cat.blocksByPage).flat().map((b) => ({
    id: b.id, page: b.page, at: b.at, defaultAt: b.defaultAt, slots: b.slots, sizes: b.sizes, defaultSlot: b.defaultSlot, defaultSize: b.defaultSize,
    // v3 placements carry params: "default" only (no block takes parameters yet).
    params: null, nameKey: b.nameKey, hint: b.hint, ...(b.required ? { required: true } : {}),
  }));
}

/** The worked documents the prompt has room for (PROMPT_CAP_BYTES): a dashboard, which arranges Home around its tiles,
 *  and a layout with a nested screen. */
export function promptExamples(): { wish: string; doc: Json }[] {
  return [dashboardExamples()[0]!, layoutExamples()[1]!];
}

/** The current v3 contract as the designer renders it. */
export function designerContract(): DesignerContract {
  const tree = designerTree();
  const { defs } = tree;
  // A proposal is written at the current cv only, so the prompt and the response schema offer that one alone, whatever
  // the contract lists (the reader still migrates a stored document of an older one).
  const contract: ContractNode = tree.contract.kind === 'object'
    ? { ...tree.contract, fields: tree.contract.fields.map((f) => (f.key === 'cv' ? { key: 'cv', node: { kind: 'enum', values: [CURRENT.cv] } } : f)) }
    : tree.contract;
  return {
    // v3 documents carry no kind key (root keys v, cv, name, reason, look, nav, layout).
    version: THEME_VERSION as 3,
    // Only the current cv: an older one is read for stored documents, never one a proposal should be written at.
    cv: { current: CURRENT.cv },
    contract,
    defs,
    sentinels: V3_SENTINELS,
    sentinelWords: SENTINELS,
    blocks: blocksOf(CURRENT),
    lists: listsOf(CURRENT),
    guide: [...layoutGuide(CURRENT), ...tilesGuide()],
    examples: promptExamples().map((e) => ({ wish: e.wish, text: JSON.stringify(e.doc) })),
    proposalBytes: TEXT_LIMITS_V3.proposal,
  };
}

// ---------------------------------------------------------------- reading

/** An accepted proposal. `doc`: the strict document at the current cv, sentinels kept (what Keep saves, what conform
 *  and the word rule read). `text`: the reply it was read from; the preview reads that same text again through v3's
 *  one gate, so no step is left out. */
export interface V3Proposal { doc: Json; normalized: Normalized; sourceCv: number; skipped: readonly Skipped[]; text: string }

/** The reader in proposal mode (unknown ids refused with `id`). The word rule is the caller's next step. */
export function read(text: string): Reading<V3Proposal> {
  const r = readProposal(text);
  return r.ok ? { ok: true, doc: { doc: r.canonical, normalized: r.value, sourceCv: r.sourceCv, skipped: r.skipped, text } } : { ok: false, code: r.code, path: r.path };
}

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The texts of a read document the word rule (words.ts) runs over, with their paths: name, reason and each locale of
 *  every {text: {...}} label. Not the tiles' and own data's: those are the person's own words about their own things
 *  ("Claude spend this month" is a fair title), and no part of how the Hub speaks. */
export function textsOf(doc: Json): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  const d = isObj(doc) ? doc : {};
  if (typeof d.name === 'string') out.push({ path: '/name', text: d.name });
  if (typeof d.reason === 'string') out.push({ path: '/reason', text: d.reason });
  const locales = new Set<string>(LOCALES);
  const visit = (v: Json, path: string): void => {
    if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${path}/${i}`));
    else if (isObj(v)) {
      const t = v.text;
      if (isObj(t) && Object.keys(t).every((k) => locales.has(k))) {
        for (const [loc, s] of Object.entries(t)) if (typeof s === 'string' && s !== '') out.push({ path: `${path}/text/${loc}`, text: s });
      }
      for (const [k, x] of Object.entries(v)) if (k !== 'text') visit(x, `${path}/${k}`);
    }
  };
  visit(d.nav ?? null, '/nav');
  visit(d.layout ?? null, '/layout');
  return out;
}

// ---------------------------------------------------------------- preview and notes

export interface PreviewCtx {
  /** The account's ready-made document, normalized; null when unknown (FULL is used). */
  ready: Normalized | null;
  served: Served;
  tier: Tier;
  personal: Personal;
}

let fullNormalized: Normalized | null = null;
/** FULL, normalized: the `ready` when the account's ready-made document is unknown. */
export function readyFull(): Normalized {
  if (fullNormalized === null) fullNormalized = normalize(buildFull(CURRENT), CURRENT.cv);
  return fullNormalized;
}

/** Everything the current catalogue lists, served: the Hub has no served set per account, so conform notes only an
 *  empty menu or page. */
export function servedAll(): Served {
  return { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
}

/** v3's single gate: readProposal + resolve(normalized, ready, served, catalogue, tier, personal). */
export function preview(p: V3Proposal, ctx: PreviewCtx) {
  return v3preview(p.text, ctx.ready ?? readyFull(), ctx.served, ctx.tier, ctx.personal);
}

/** Whether the Home this document draws has the "Needs you" strip. Read from the normalized document, where a Home left at
 *  "default" is spelled out. The setup screen is not asked: it stands only until there is a computer. */
function hasNeedsYou(p: V3Proposal): boolean {
  const among = (v: Json | undefined): boolean =>
    Array.isArray(v) ? v.some(among) : typeof v === 'object' && v !== null && (v.block === 'home.needs-you' || Object.values(v).some(among));
  const { layout } = p.normalized as { layout?: { pages?: { home?: { views?: { main?: { dashboard?: Json } } } } } };
  return among(layout?.pages?.home?.views?.main?.dashboard);
}

/** What the card says of a strict document, never a refusal: that a design in place of Home (`place`) leaves out "Needs you",
 *  v3's conform(doc, served) (codes CONFORM_CODES), then what is hard to read in its own colours (look/contrast.ts, codes
 *  LOOK_NOTE_CODES). */
export function conformNotes(p: V3Proposal, ctx: Pick<PreviewCtx, 'served'> & { place?: Place }): ConformNote[] {
  return [
    ...(ctx.place === 'home' && !hasNeedsYou(p) ? [{ code: NO_NEEDS_YOU, path: '/layout/pages/home' }] : []),
    ...conform(p.doc, ctx.served), ...lookNotes((p.doc as { look?: Json }).look),
  ];
}
