// The contract block of the designer's system prompt. Generated from a DesignerContract, deterministic,
// in exported order: no line here names a key, value, page, block or label key by hand, so a new part of the
// document reaches the model with no designer change. An enum whose values are exactly one catalogue list is written as
// a reference to that list, so each list is spelled out once; a part the contract defines once (defs) is written once,
// under Definitions, and named where it is used.
import { assertContract, LIST_ORDER, walkAll, type BlockSpec, type ContractNode, type DesignerContract, type IdListName } from './contract';

/** The prompt size cap (UTF-8 bytes of the contract block). Growth past it is a decision, not an accident. */
export const PROMPT_CAP_BYTES = 48 * 1024;

export interface RenderOptions {
  /** English name for a nameKey; the key itself when absent. */
  nameOf?: (nameKey: string) => string;
}

const LIST_TITLES: Readonly<Record<IdListName, string>> = {
  pages: 'pages', shells: 'shells', regions: 'regions', slots: 'slots', sizes: 'sizes', navModes: 'nav modes',
  destinations: 'destinations', labelKeys: 'label keys', icons: 'icons', blocks: 'blocks', sources: 'sources',
};
const ID_TITLES: Readonly<Record<IdListName, string>> = {
  pages: 'page', shells: 'shell', regions: 'region', slots: 'slot', sizes: 'size', navModes: 'nav mode',
  destinations: 'destination', labelKeys: 'label key', icons: 'icon', blocks: 'block', sources: 'source',
};

/** The values in order, with three or more that count up ("own-1", "own-2", "own-3") as one [first, last] pair: the
 *  prompt then writes "first to last". Every other value is a pair of itself. */
export function runsOf<T extends string | number>(values: readonly T[]): (readonly [T, T])[] {
  const part = (v: T | undefined): [string, number] | null => {
    const m = typeof v === 'string' ? /^(.*-)([1-9]\d*)$/.exec(v) : null;
    return m ? [m[1]!, Number(m[2])] : null;
  };
  const out: (readonly [T, T])[] = [];
  for (let i = 0; i < values.length;) {
    const start = part(values[i]);
    let end = i;
    for (let next = part(values[end + 1]); start && next && next[0] === start[0] && next[1] === start[1] + end + 1 - i; next = part(values[end + 1])) end++;
    if (end - i >= 2) {
      out.push([values[i]!, values[end]!]);
      i = end + 1;
    } else {
      out.push([values[i]!, values[i]!]);
      i++;
    }
  }
  return out;
}

/** The prompt's own sentinel meanings; a contract adds its own (DesignerContract.sentinels). Only those the contract
 *  uses are written. */
export const SENTINEL_MEANINGS: Readonly<Record<string, string>> = {
  default: "the Full Hub's value for this part",
  account: "follow the account's ready-made theme",
  none: 'nothing here',
};
const EMPTY_LIST_MEANING = 'an empty list';

const json = (v: unknown): string => JSON.stringify(v);
/** The node kinds written on one line. */
const ONE_LINE: ReadonlySet<string> = new Set(['enum', 'colour', 'range', 'text', 'idlist', 'const', 'ref']);

/** The sentinels a contract uses, in a fixed order (known ones first, then the contract's own), with their meanings. */
export function sentinelsUsed(dc: DesignerContract): { word: string; meaning: string }[] {
  const all: Record<string, string> = { ...SENTINEL_MEANINGS, ...(dc.sentinels ?? {}) };
  // A contract that names its sentinels (v3 SENTINELS) decides alone: "none" and [] are then ordinary values.
  const own = dc.sentinelWords;
  const words: readonly string[] = own ?? Object.keys(all);
  const used = new Set<string>();
  let emptyList = false;
  walkAll(dc, (n) => {
    if (n.kind === 'const') {
      if (Array.isArray(n.value) && n.value.length === 0) emptyList = !own;
      else if (typeof n.value === 'string' && words.includes(n.value)) used.add(n.value);
    } else if (n.kind === 'enum') {
      for (const v of n.values) if (typeof v === 'string' && words.includes(v)) used.add(v);
    }
  });
  // A sentinel the contract uses must be explained (an unused one of its words needs no meaning).
  for (const w of used) if (!(w in all)) throw new Error(`designer contract: sentinel ${JSON.stringify(w)} has no meaning`);
  const order = own ? [...own] : Object.keys(all);
  const out = order.filter((w) => used.has(w)).map((w) => ({ word: json(w), meaning: all[w] as string }));
  if (emptyList) out.push({ word: '[]', meaning: EMPTY_LIST_MEANING });
  return out;
}

export function renderContract(dc: DesignerContract, o: RenderOptions = {}): string {
  assertContract(dc);
  const nameOf = o.nameOf ?? ((k: string) => k);
  // Values that equal a whole catalogue list are written as "one of the <list>".
  const refs = new Map<string, string>();
  for (const k of LIST_ORDER) refs.set(json(dc.lists[k]), LIST_TITLES[k]);
  refs.set(json(dc.blocks.map((b) => b.id)), LIST_TITLES.blocks);
  // Every block of one page (v3: each placement's enum), likewise: the list below has a line for each.
  for (const page of new Set(dc.blocks.map((b) => b.page))) refs.set(json(dc.blocks.filter((b) => b.page === page).map((b) => b.id)), `${LIST_TITLES.blocks} of page ${page}`);

  const out: string[] = [];
  const named = (n: ContractNode): string => ('nameKey' in n && n.nameKey ? ` (${nameOf(n.nameKey)})` : '');
  const values = (vs: readonly (string | number)[], idList?: IdListName, place?: string): string => {
    if (vs.length === 0) return 'no value is allowed here';
    // The icon list may offer fewer than the contract takes (v3adapter.ts BUTTON_SIGNS).
    const ref = refs.get(json(vs)) ?? (idList === 'icons' ? LIST_TITLES.icons : undefined);
    if (ref) return `one of the ${ref} (catalogue${place !== undefined ? '; each only at its own addresses and slots' : ''})`;
    const listed = `one of ${runsOf(vs).map(([first, last]) => (first === last ? json(first) : `${json(first)} to ${json(last)}`)).join(', ')}`;
    if (idList === undefined) return listed;
    // `place` (v3): the page whose catalogue entries narrow the ids per address and slot (the reader's place check).
    return `${listed} (${ID_TITLES[idList]} ids${place !== undefined ? ` of ${place}; each only at its own addresses and slots, see blocks` : ''})`;
  };
  const unique = (u: string | undefined): string => (u === undefined ? '' : u === '=' ? ', no two alike' : `, no two with the same ${u}`);
  const text = (maxLen: number, allowEmpty: boolean | undefined): string =>
    allowEmpty === false ? `plain text, 1 to ${maxLen} characters` : `plain text, at most ${maxLen} characters${allowEmpty ? ' (may be empty)' : ''}`;

  // One line per node; nested parts indented two spaces deeper.
  const node = (n: ContractNode, label: string, depth: number): void => {
    const pad = '  '.repeat(depth);
    const head = `${pad}${label}${named(n)}: `;
    switch (n.kind) {
      case 'object':
        if (n.fields.length === 0) { out.push(`${head}{} (an empty object)`); return; }
        out.push(`${head}object with exactly these keys:`);
        for (let i = 0; i < n.fields.length;) {
          const fl = n.fields[i]!;
          // Three or more keys in a row of the same one-line form share the line (the colours, the pages without an
          // arrangement of their own).
          let end = i + 1;
          if (ONE_LINE.has(fl.node.kind)) while (end < n.fields.length && json(n.fields[end]!.node) === json(fl.node)) end++;
          if (end - i < 3) end = i + 1;
          node(fl.node, end - i > 1 ? `${n.fields.slice(i, end).map((x) => x.key).join(', ')} (each)` : fl.key, depth + 1);
          i = end;
        }
        return;
      case 'enum': out.push(`${head}${values(n.values, n.idList, n.place)}`); return;
      case 'colour': out.push(`${head}colour "#rrggbb"`); return;
      case 'range': out.push(`${head}number from ${n.min} to ${n.max} in steps of ${n.step}`); return;
      case 'text': out.push(`${head}${text(n.maxLen, n.allowEmpty)}`); return;
      case 'idlist': out.push(`${head}list of at most ${n.maxItems} ids, each ${values(n.values, n.idList)}`); return;
      case 'const': out.push(`${head}exactly ${json(n.value)}`); return;
      case 'list':
        out.push(`${head}list of at most ${n.maxItems}${unique(n.unique)}, each:`);
        node(n.items, '-', depth + 1);
        return;
      case 'choice':
        out.push(`${head}one of these ${n.options.length} forms:`);
        n.options.forEach((opt, i) => node(opt, `form ${i + 1}`, depth + 1));
        return;
      case 'map': {
        const ref = refs.get(json(n.keys));
        out.push(`${head}object with every key of ${ref ? `the ${ref} (catalogue)` : n.keys.map(json).join(', ')}, each:`);
        node(n.value, '*', depth + 1);
        return;
      }
      case 'json': out.push(`${head}an object with keys of your own, at most ${n.maxBytes} bytes`); return;
      case 'ref': out.push(`${head}see definition ${n.name}`); return;
    }
  };

  const first = [`Theme document: ${dc.kind !== undefined ? `kind ${json(dc.kind)}, ` : ''}version ${dc.version}`];
  if (dc.cv) first.push(`catalogue version ${dc.cv.current} (the catalogue below; write cv ${dc.cv.current})`);
  first.push(`at most ${dc.proposalBytes} bytes.`);
  out.push(first.join(', '));
  const sentinels = sentinelsUsed(dc);
  if (sentinels.length > 0) {
    out.push('Every key below is required. Where a part can follow something else, use its sentinel:');
    for (const s of sentinels) out.push(`  ${s.word}: ${s.meaning}`);
  } else {
    out.push('Every key below is required.');
  }
  const defs = Object.entries(dc.defs ?? {});
  if (defs.length > 0) {
    out.push('');
    out.push('Definitions (a part that says "see definition <name>" has exactly that form):');
    for (const [name, body] of defs) node(body, name, 0);
  }
  out.push('');
  out.push('Document:');
  node(dc.contract, 'root', 0);
  out.push('');
  out.push('Catalogue (static; every id you use must come from here):');
  for (const k of LIST_ORDER) out.push(`${LIST_TITLES[k]}: ${dc.lists[k].join(', ')}`);
  const addressed = dc.blocks.some((b) => b.at !== undefined);
  out.push(addressed
    ? 'blocks (a block sits only at one of its addresses "<view>/<screen>[/<nested>]", i.e. layout.pages.<page>.views.<view>.<screen>[.nested.<nested>], in one of its slots, at most once per arrangement):'
    : 'blocks:');
  const rulesOf = (b: BlockSpec): string => {
    const at = b.at !== undefined ? `; at ${b.at.join(', ')}` : '';
    const def = `${b.defaultAt !== undefined ? `${b.defaultAt} ` : ''}${b.defaultSlot}/${b.defaultSize}`;
    const req = b.required === true ? '; REQUIRED: never leave it out of a template written at one of its addresses (move or resize only)' : '';
    // No parameters: a placement still writes the key, as "default" (v3 placements: params const "default").
    const params = b.params ? 'below' : '"default"';
    return `page ${b.page}${at}; slots ${b.slots.join(', ')}; sizes ${b.sizes.join(', ')}; default ${def}; params ${params}${req}`;
  };
  const byId = new Map(dc.blocks.map((b) => [b.id, b]));
  for (const [first, last] of runsOf(dc.blocks.map((b) => b.id))) {
    const b = byId.get(first) as BlockSpec;
    if (first !== last) {
      // Blocks that count up are alike in all but their number (the places of a page's tiles): one line for all.
      const all = dc.blocks.slice(dc.blocks.indexOf(b), dc.blocks.indexOf(byId.get(last) as BlockSpec) + 1);
      if (all.every((x) => x.params === null && rulesOf(x) === rulesOf(b))) {
        out.push(`  ${first} to ${last}, each: ${rulesOf(b)}`);
        continue;
      }
      throw new Error(`designer contract: ${first} to ${last} are not alike`);
    }
    // A block's name only when there is one to give (o.nameOf): its raw label key says nothing the id does not.
    out.push(`  ${b.id}${o.nameOf ? ` (${nameOf(b.nameKey)})` : ''}: ${rulesOf(b)}`);
    if (b.params) node(b.params, 'params', 2);
  }
  if (dc.guide && dc.guide.length > 0) {
    out.push('');
    out.push(...dc.guide);
  }
  if (dc.examples && dc.examples.length > 0) {
    out.push('');
    out.push('Examples (whole documents the reader accepts; each changes one page and keeps the rest):');
    for (const e of dc.examples) out.push(`- ${e.wish}:`, e.text);
  }
  return out.join('\n') + '\n';
}

export const byteLength = (s: string): number => new TextEncoder().encode(s).length;
