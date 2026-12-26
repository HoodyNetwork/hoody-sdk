// The designer's view of the theme document contract. The real contract is the table the v3
// reader walks (kit/theme/v3/), bound through v3adapter.ts; the designer's own tests also run against
// fixtures/contract-v3.ts through this interface.
// Nothing here names a key, page, block or label by hand: the prompt (contractPrompt.ts) and the response schema
// (jsonSchema.ts) are both generated from a DesignerContract.

/** The eleven node kinds of the document contract, plus `ref` (a named definition, so a repeated part is written once). Any other
 *  kind fails loudly (assertContract), never silently dropped. */
export const NODE_KINDS = ['object', 'enum', 'colour', 'range', 'text', 'idlist', 'const', 'list', 'choice', 'map', 'json', 'ref'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

/** A const value: a sentinel ("default", "account", "inherit", "none", []) or a fixed scalar such as the version. */
export type ConstValue = string | number | boolean | null | readonly never[];

/** The catalogue list an id-valued enum or idlist names (an unknown id is refused by the reader). `sources`: what a tile
 *  may read; no one list, each kind of tile has its own, written where it is used. */
export type IdListName = keyof ContractLists | 'blocks' | 'sources';

interface Named { nameKey?: string }
/** One key of an object node. Every key is required: v3 has no optional keys (sentinels instead). */
export interface ContractField { key: string; node: ContractNode }

export type ContractNode =
  | (Named & { kind: 'object'; fields: readonly ContractField[] })
  /** `idList`: the catalogue list the values are ids of. `place`: the placement whose allowed ids `values` already are
   *  (the reader narrows by it; the designer only names it). */
  | (Named & { kind: 'enum'; values: readonly (string | number)[]; idList?: IdListName; place?: string })
  | (Named & { kind: 'colour' })
  | (Named & { kind: 'range'; min: number; max: number; step: number })
  /** `allowEmpty`: whether "" is accepted (absent: not stated). */
  | (Named & { kind: 'text'; maxLen: number; allowEmpty?: boolean })
  | (Named & { kind: 'idlist'; values: readonly string[]; maxItems: number; idList?: IdListName })
  | (Named & { kind: 'const'; value: ConstValue })
  /** `unique`: "=" (no two items alike) or the item key no two items may share. */
  | (Named & { kind: 'list'; items: ContractNode; maxItems: number; unique?: string })
  /** Any number of options: const sentinels and node branches mixed, several object branches allowed ({key} vs {text}). */
  | (Named & { kind: 'choice'; options: readonly ContractNode[] })
  /** An object whose keys are exactly `keys` (every key present), each holding `value`. */
  | (Named & { kind: 'map'; keys: readonly string[]; value: ContractNode })
  /** An object whose keys the document chooses; its reader says what may stand in it (an example answer, v3/example.ts). */
  | (Named & { kind: 'json'; maxBytes: number })
  /** The definition `name` of DesignerContract.defs, in place. */
  | (Named & { kind: 'ref'; name: string });

export type BlockHint = 'none' | 'notice' | 'approval' | 'payment' | 'identity';

/** One vetted block of the catalogue. `hint` is a default-placement hint only, never a rule. */
export interface BlockSpec {
  id: string;
  page: string;
  /** v3: the "<view>/<screen>[/<nest>]" addresses of the page the block may sit in (the reader's `place` check); with
   *  `slots`, the whole place rule (a contract's block enum lists every block of the page). */
  at?: readonly string[];
  /** v3: the address of the block's default placement. */
  defaultAt?: string;
  slots: readonly string[];
  sizes: readonly string[];
  defaultSlot: string;
  defaultSize: string;
  params: ContractNode | null;
  nameKey: string;
  hint: BlockHint;
  /** v3 (BlockSpec.required): may be moved or resized, never left out of a template written at one of its
   *  addresses; the reader refuses an omission with code `required`. */
  required?: boolean;
}

/** The static id lists, in the order the prompt lists them. No account data. */
export interface ContractLists {
  pages: readonly string[];
  shells: readonly string[];
  regions: readonly string[];
  slots: readonly string[];
  sizes: readonly string[];
  navModes: readonly string[];
  destinations: readonly string[];
  labelKeys: readonly string[];
  icons: readonly string[];
}
export const LIST_ORDER: readonly (keyof ContractLists)[] = ['pages', 'shells', 'regions', 'slots', 'sizes', 'navModes', 'destinations', 'labelKeys', 'icons'];

export interface DesignerContract {
  /** PROPOSAL_KIND, when the document carries a kind key (v3 does not). */
  kind?: string;
  /** THEME_VERSION. */
  version: 3;
  /** The catalogue version the lists below are: the one cv a proposal is written at. */
  cv?: { current: number };
  /** DOCUMENT_CONTRACT: the root node, an object. */
  contract: ContractNode;
  /** Named definitions a `ref` stands for: the contract's own names (v3 `def`), or hoistRepeats' for a contract with
   *  none (the fixture). */
  defs?: Readonly<Record<string, ContractNode>>;
  /** Meanings of sentinels beyond the prompt's own ("default", "account", "none", []), e.g. v3's "inherit". */
  sentinels?: Readonly<Record<string, string>>;
  /** The contract's own sentinel words (v3 SENTINELS). When set, ONLY these are sentinels: the legend lists those the
   *  contract uses, and "none" or [] are ordinary values. Absent: the prompt's own list. */
  sentinelWords?: readonly string[];
  blocks: readonly BlockSpec[];
  lists: ContractLists;
  /** What each layout part draws (designer/layoutGuide.ts, generated from the catalogue), then what the tiles are
   *  (designer/tilesGuide.ts): written after the catalogue. */
  guide?: readonly string[];
  /** Worked examples (v3adapter.ts promptExamples): a one-line wish and the whole document that answers it, as compact
   *  JSON text the reader accepts. Written last. */
  examples?: readonly { wish: string; text: string }[];
  /** TEXT_LIMITS.proposal, in UTF-8 bytes. */
  proposalBytes: number;
}

/** Walks a node, calling visit on each with its path; throws on a kind outside NODE_KINDS. A ref is a leaf. */
export function walk(node: ContractNode, visit: (n: ContractNode, path: string) => void, path = ''): void {
  const kind = (node as { kind?: unknown }).kind;
  if (typeof kind !== 'string' || !(NODE_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`designer contract: unknown node kind ${JSON.stringify(kind)} at ${path || '/'}`);
  }
  visit(node, path);
  switch (node.kind) {
    case 'object': for (const f of node.fields) walk(f.node, visit, `${path}/${f.key}`); break;
    case 'list': walk(node.items, visit, `${path}/[]`); break;
    case 'choice': node.options.forEach((o, i) => walk(o, visit, `${path}/|${i}`)); break;
    case 'map': walk(node.value, visit, `${path}/{}`); break;
    default: break;
  }
}

/** A definition name: plain enough for a JSON pointer ($ref, no "/" or "~") and a prompt line. "+" and ":" are in v3's
 *  own names (`Template.programs.list-detail+detail:detail`). */
export const DEF_NAME = /^[A-Za-z][A-Za-z0-9._:+-]*$/;

/** Checks a whole contract (root, definitions, block params) before use: unknown kinds throw, the root must be an
 *  object, every ref names a definition, and no definition refers back to itself. */
export function assertContract(dc: DesignerContract): void {
  if (dc.contract.kind !== 'object') throw new Error('designer contract: the root must be an object node');
  const defs = dc.defs ?? {};
  const uses = new Map<string, Set<string>>();
  const check = (owner: string) => (n: ContractNode, path: string): void => {
    if (n.kind !== 'ref') return;
    if (!Object.prototype.hasOwnProperty.call(defs, n.name)) throw new Error(`designer contract: ref ${JSON.stringify(n.name)} at ${path || '/'} names no definition`);
    uses.get(owner)?.add(n.name);
  };
  for (const name of Object.keys(defs)) {
    if (!DEF_NAME.test(name)) throw new Error(`designer contract: bad definition name ${JSON.stringify(name)}`);
    uses.set(name, new Set());
  }
  walk(dc.contract, check(''));
  for (const [name, body] of Object.entries(defs)) walk(body, check(name), `#${name}`);
  for (const b of dc.blocks) if (b.params) walk(b.params, check(''), `/blocks/${b.id}`);
  // No cycles: a definition may use others, never itself through them.
  const state = new Map<string, 'open' | 'done'>();
  const visit = (name: string): void => {
    if (state.get(name) === 'done') return;
    if (state.get(name) === 'open') throw new Error(`designer contract: definition ${JSON.stringify(name)} refers to itself`);
    state.set(name, 'open');
    for (const u of uses.get(name) ?? []) visit(u);
    state.set(name, 'done');
  };
  for (const name of uses.keys()) visit(name);
}

/** Every node of the contract: the root, then each definition, then block params. */
export function walkAll(dc: DesignerContract, visit: (n: ContractNode, path: string) => void): void {
  walk(dc.contract, visit);
  for (const [name, body] of Object.entries(dc.defs ?? {})) walk(body, visit, `#${name}`);
  for (const b of dc.blocks) if (b.params) walk(b.params, visit, `/blocks/${b.id}`);
}

// ---------------------------------------------------------------- simplify

/** Removes parts no value can satisfy, so the prompt and the schema never describe them: an enum with no values has
 *  none; an object or map holding such a part has none; a list of such items can only be [] (a const); an idlist with
 *  no values likewise; a choice drops such options and a one-option choice is its option. Returns null when the
 *  node itself has no value. */
export function simplify(n: ContractNode): ContractNode | null {
  switch (n.kind) {
    case 'enum': return n.values.length === 0 ? null : n;
    case 'idlist': return n.values.length === 0 ? { kind: 'const', value: [] } : n;
    case 'object': {
      const fields: ContractField[] = [];
      for (const f of n.fields) {
        const s = simplify(f.node);
        if (s === null) return null;
        fields.push(s === f.node ? f : { key: f.key, node: s });
      }
      return fields.every((f, i) => f === n.fields[i]) ? n : { ...n, fields };
    }
    case 'list': {
      const items = simplify(n.items);
      if (items === null) return { kind: 'const', value: [] };
      return items === n.items ? n : { ...n, items };
    }
    case 'map': {
      const value = simplify(n.value);
      if (value === null) return n.keys.length === 0 ? n : null;
      return value === n.value ? n : { ...n, value };
    }
    case 'choice': {
      const options = n.options.map(simplify).filter((o): o is ContractNode => o !== null);
      if (options.length === 0) return null;
      if (options.length === 1) return options[0] as ContractNode;
      return options.length === n.options.length && options.every((o, i) => o === n.options[i]) ? n : { ...n, options };
    }
    default: return n;
  }
}

// ---------------------------------------------------------------- definitions

/** A repeated part is hoisted when its canonical JSON is at least this many bytes. */
export const MIN_DEF_BYTES = 200;

/** Canonical JSON (object keys sorted, undefined dropped), so equal parts built in a different key order match. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/** canonical(n), memoized per node: child signatures are inserted as they are, never re-quoted. */
function signature(n: ContractNode, memo: WeakMap<ContractNode, string>): string {
  const hit = memo.get(n);
  if (hit !== undefined) return hit;
  const o = n as unknown as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of Object.keys(o).filter((x) => o[x] !== undefined).sort()) {
    let s: string;
    if (n.kind === 'object' && k === 'fields') s = `[${n.fields.map((f) => `{"key":${JSON.stringify(f.key)},"node":${signature(f.node, memo)}}`).join(',')}]`;
    else if (n.kind === 'list' && k === 'items') s = signature(n.items, memo);
    else if (n.kind === 'choice' && k === 'options') s = `[${n.options.map((x) => signature(x, memo)).join(',')}]`;
    else if (n.kind === 'map' && k === 'value') s = signature(n.value, memo);
    else s = canonical(o[k]);
    parts.push(`${JSON.stringify(k)}:${s}`);
  }
  const sig = `{${parts.join(',')}}`;
  memo.set(n, sig);
  return sig;
}

/** Where a part occurs: the object keys down to it, and whether it is a key's value itself (not inside a choice, list
 *  or map under that key). */
export interface Occurrence { keys: readonly string[]; direct: boolean }
interface Seen { node: ContractNode; bytes: number; order: number; at: Occurrence[] }

const enc = new TextEncoder();

/** Hoists every part that occurs twice or more and is at least `minBytes` long into a named definition, largest
 *  saving ((count - 1) x bytes) first, until none is left; each occurrence becomes {kind:'ref'}. Deterministic: the
 *  same contract gives the same definitions, names and order. Names: see defName. */
export function hoistRepeats(root: ContractNode, minBytes = MIN_DEF_BYTES): { contract: ContractNode; defs: Record<string, ContractNode> } {
  let tree = root;
  const defs: Record<string, ContractNode> = {};
  for (;;) {
    const memo = new WeakMap<ContractNode, string>();
    const seen = new Map<string, Seen>();
    let order = 0;
    // keys: the object keys down to the part (inside a definition, "#<name>" first); direct: the part is a key's value.
    const visit = (n: ContractNode, keys: readonly string[], direct: boolean, top: boolean): void => {
      if (n.kind === 'ref') return;
      if (!top) {
        const sig = signature(n, memo);
        let s = seen.get(sig);
        if (!s) {
          s = { node: n, bytes: enc.encode(sig).length, order: order++, at: [] };
          seen.set(sig, s);
        }
        s.at.push({ keys, direct });
      }
      switch (n.kind) {
        case 'object': for (const f of n.fields) visit(f.node, [...keys, f.key], true, false); break;
        case 'list': visit(n.items, keys, false, false); break;
        case 'choice': for (const o of n.options) visit(o, keys, false, false); break;
        case 'map': visit(n.value, keys, false, false); break;
        default: break;
      }
    };
    visit(tree, [], false, true);
    for (const [name, body] of Object.entries(defs)) visit(body, [`#${name}`], false, true);

    let best: [string, Seen] | null = null;
    let bestGain = 0;
    for (const [sig, s] of seen) {
      if (s.at.length < 2 || s.bytes < minBytes) continue;
      const gain = (s.at.length - 1) * s.bytes;
      if (best === null || gain > bestGain || (gain === bestGain && s.order < best[1].order)) {
        best = [sig, s];
        bestGain = gain;
      }
    }
    if (best === null) break;
    const [sig, s] = best;
    const name = defName(s.at, defs);
    const swap = (n: ContractNode, top: boolean): ContractNode => {
      if (!top && n.kind !== 'ref' && signature(n, memo) === sig) return { kind: 'ref', name };
      switch (n.kind) {
        case 'object': return { ...n, fields: n.fields.map((f) => ({ key: f.key, node: swap(f.node, false) })) };
        case 'list': return { ...n, items: swap(n.items, false) };
        case 'choice': return { ...n, options: n.options.map((o) => swap(o, false)) };
        case 'map': return { ...n, value: swap(n.value, false) };
        default: return n;
      }
    };
    tree = swap(tree, true);
    for (const k of Object.keys(defs)) defs[k] = swap(defs[k] as ContractNode, true);
    // The new definition's body keeps itself; nested repeats inside it are hoisted on later rounds.
    defs[name] = swap(s.node, true);
  }
  return { contract: tree, defs };
}

/** A definition's name, from where the part occurs (stable for a given contract):
 *  - every occurrence the value of a key of ONE object (light/dark of colours, the four tiers) -> that object's key;
 *  - otherwise the keys holding it, distinct, in first-seen order, joined by "-" (at most three; "cols-rows"), or
 *    the first key when there are more;
 *  - on a clash, the keys above the first occurrence are prefixed ("shell.tiers"), then a number is added.
 *  Inside a definition, the definition's own name stands for the keys above it. */
export function defName(at: readonly Occurrence[], taken: Readonly<Record<string, ContractNode>>): string {
  const clean = (k: string): string => (k.startsWith('#') ? k.slice(1) : k);
  const first = at[0]?.keys ?? [];
  const parentOf = (o: Occurrence): string => o.keys.slice(0, -1).join('/');
  const parentKey = first[first.length - 2];
  let base: string | undefined;
  if (parentKey !== undefined && !parentKey.startsWith('#') && at.every((o) => o.direct && o.keys.length === first.length && parentOf(o) === parentOf(at[0] as Occurrence))) {
    base = parentKey;
  } else {
    const own = [...new Set(at.map((o) => o.keys[o.keys.length - 1]).filter((k): k is string => k !== undefined).map(clean))];
    base = own.length > 0 && own.length <= 3 ? own.join('-') : own[0];
  }
  const above = (base === parentKey ? first.slice(0, -2) : first.slice(0, -1)).map(clean);
  const words = [...above, base ?? 'part'].filter((k) => DEF_NAME.test(k));
  const tail = words.length > 0 ? words : ['part'];
  for (let take = 1; take <= tail.length; take++) {
    const name = tail.slice(-take).join('.');
    if (!(name in taken)) return name;
  }
  const whole = tail.join('.');
  for (let k = 2; ; k++) if (!(`${whole}-${k}` in taken)) return `${whole}-${k}`;
}
