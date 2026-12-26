// The contract as the designer's prompt carries it, and the prompt sizes. Renderings, all
// from DOCUMENT_CONTRACT and its named subtrees (contract.ts `def`):
//   schemaOf(root, "defs")    JSON Schema in the designer's keyword subset (type, properties, required,
//                             additionalProperties, enum, const, items, maxItems, anyOf, $ref, $defs; the mapping of
//                             the designer's designer/jsonSchema.ts nodeSchema), every named subtree ONE `$defs` entry,
//                             recursively (a definition refers to other definitions). Every id list is written out in
//                             its enums.
//   schemaOf(root, "inline")  the same schema with every `$ref` written in place (no `$defs`).
//   compactOf(root, cat)      a node notation of its own (kind-tagged), the same named definitions, every id enum written
//                             as its list name (`{"kind":"enum","id":"destination"}`) plus ONE table per id list
//                             (destinations, label keys, icons) and the block table [id, at, slots, sizes(, "required")] per page.
// Pure: nothing runs at load.
import { blockIds, type Catalogue } from './catalogue';
import { children, contractDefs, type ContractNode } from './contract';

export type JsonType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
export interface Schema {
  type?: JsonType | JsonType[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: false;
  enum?: (string | number)[];
  const?: unknown;
  items?: Schema;
  maxItems?: number;
  anyOf?: Schema[];
  $ref?: string;
  $defs?: Record<string, Schema>;
}

const typeOf = (v: unknown): JsonType => (typeof v === 'number' ? 'number' : 'string');
const enumSchema = (values: readonly (string | number)[]): Schema => {
  const types = [...new Set(values.map(typeOf))].sort();
  return { type: types.length === 1 ? types[0]! : types, enum: [...values] };
};

/** The JSON Schema of a contract: "defs" hoists every named subtree to `$defs`; "inline" writes it in place. */
export function schemaOf(root: ContractNode, mode: 'defs' | 'inline'): Schema {
  const defs: Record<string, Schema> = {};
  const render = (n: ContractNode, top = false): Schema => {
    if (mode === 'defs' && n.def && !top) {
      if (!(n.def in defs)) {
        defs[n.def] = {}; // reserve: a name is rendered once
        defs[n.def] = render(n, true);
      }
      return { $ref: `#/$defs/${n.def}` };
    }
    switch (n.kind) {
      case 'object':
        return { type: 'object', properties: Object.fromEntries(Object.entries(n.keys).map(([key, c]) => [key, render(c)])), required: Object.keys(n.keys), additionalProperties: false };
      case 'enum':
        return enumSchema(n.values);
      case 'colour':
      case 'text':
        return { type: 'string' };
      case 'range':
        return { type: 'number' };
      case 'idlist':
        return { type: 'array', items: enumSchema(n.values), maxItems: n.maxItems };
      case 'const':
        return { const: n.value };
      case 'list':
        return { type: 'array', items: render(n.items), maxItems: n.maxItems };
      case 'choice':
        return { anyOf: n.options.map((o) => render(o)) };
      case 'map': {
        const value = render(n.value);
        return { type: 'object', properties: Object.fromEntries(n.keys.map((key) => [key, value])), required: [...n.keys], additionalProperties: false };
      }
      // Its keys are the document's own: the one object left open.
      case 'json':
        return { type: 'object' };
    }
  };
  const out = render(root, true);
  if (Object.keys(defs).length) out.$defs = defs;
  return out;
}

type Compact = Record<string, unknown>;
/** The compact rendering (see the file head). */
export function compactOf(root: ContractNode, cat: Catalogue): Compact {
  const defs: Record<string, unknown> = {};
  const render = (n: ContractNode, top = false): unknown => {
    if (n.def && !top) {
      if (!(n.def in defs)) {
        defs[n.def] = null;
        defs[n.def] = render(n, true);
      }
      return { ref: n.def };
    }
    const { def: _def, ...rest } = n;
    void _def;
    switch (rest.kind) {
      case 'object':
        return { kind: 'object', keys: Object.fromEntries(Object.entries(rest.keys).map(([key, c]) => [key, render(c)])) };
      case 'enum':
        // The sources a tile may read differ from kind to kind, so each list is written where it is used.
        return rest.id && rest.id !== 'source' ? { kind: 'enum', id: rest.id, ...(rest.place ? { place: rest.place } : {}) } : rest;
      case 'idlist':
        return { kind: 'idlist', id: rest.id, maxItems: rest.maxItems };
      case 'list':
        return { ...rest, items: render(rest.items) };
      case 'choice':
        return { kind: 'choice', options: rest.options.map((o) => render(o)) };
      case 'map':
        return { kind: 'map', keys: rest.keys, value: render(rest.value) };
      default:
        return rest;
    }
  };
  const contract = render(root, true);
  return {
    contract,
    defs,
    lists: { destination: cat.destinationIds, labelKey: cat.labelKeys, icon: cat.iconIds },
    // [id, at, slots, sizes] plus "required" for a block that may be moved or resized but never left out.
    blocks: Object.fromEntries(Object.entries(cat.blocksByPage).map(([p, l]) => [p, l.map((b) => (b.required ? [b.id, b.at, b.slots, b.sizes, 'required'] : [b.id, b.at, b.slots, b.sizes]))])),
  };
}

export const utf8 = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length;

/** The sizes the designer's prompt budget (48 KiB) is checked against. */
export function promptSizes(root: ContractNode, cat: Catalogue) {
  const withDefs = schemaOf(root, 'defs');
  const inline = schemaOf(root, 'inline');
  const compact = compactOf(root, cat);
  return {
    schemaDefs: { bytes: utf8(withDefs), defs: Object.keys(withDefs.$defs ?? {}).length },
    schemaInline: { bytes: utf8(inline) },
    compact: { bytes: utf8(compact), defs: Object.keys(compact.defs as object).length },
    namedDefs: contractDefs(root).size,
    blocks: blockIds(cat).size,
  };
}

/** Every node of a contract, depth first (for tests and the agreement walk). */
export function everyNode(n: ContractNode, out: ContractNode[] = []): ContractNode[] {
  out.push(n);
  children(n).forEach((c) => everyNode(c, out));
  return out;
}
