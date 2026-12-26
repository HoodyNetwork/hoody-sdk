// The response schema the designer sends as response_format json_schema. Generated from the
// DesignerContract in a fixed keyword subset; it is a hint only: the reader decides every reply. `strict` is never sent
// (no adapter forwards it). The contract's definitions become `$defs` and each use a local `$ref`.
// forWire reduces the schema for the Anthropic Messages wire, the only wire that takes json_schema: maxItems, very long
// enums and very wide unions are the parts a structured-output schema may refuse or limit, and the reader enforces all
// of them anyway. On that wire the refs are written out in place when the result stays within
// MESSAGES_MAX_SCHEMA_BYTES; otherwise `$defs`/`$ref` are kept. Whether Messages accepts `$ref` has not been checked
// against the live service yet.
import { assertContract, type ContractNode, type DesignerContract } from './contract';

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
  /** A local reference, always "#/$defs/<name>". */
  $ref?: string;
  /** Only on the root. */
  $defs?: Record<string, Schema>;
}
/** The only keywords a generated schema may use. */
export const SUBSET_KEYWORDS: readonly string[] = ['type', 'properties', 'required', 'additionalProperties', 'enum', 'const', 'items', 'maxItems', 'anyOf', '$ref', '$defs'];

/** Messages wire: an enum longer than this is sent as its plain type. */
export const MESSAGES_MAX_ENUM = 64;
/** Messages wire: a union wider than this is sent as the union of its branch types. */
export const MESSAGES_MAX_ANYOF = 8;
/** Messages wire: the refs are written out in place while the schema stays within this many bytes (our own budget,
 *  the prompt's 48 KiB; no published limit is relied on). */
export const MESSAGES_MAX_SCHEMA_BYTES = 48 * 1024;

export type Wire = 'messages' | 'default';

const REF_PREFIX = '#/$defs/';
export const refTo = (name: string): string => `${REF_PREFIX}${name}`;

const typeOfValue = (v: unknown): JsonType =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : typeof v === 'object' ? 'object' : 'string';

const enumSchema = (values: readonly (string | number)[]): Schema => {
  const types = [...new Set(values.map(typeOfValue))].sort();
  return { type: types.length === 1 ? (types[0] as JsonType) : (types as JsonType[]), enum: [...values] };
};

function nodeSchema(n: ContractNode): Schema {
  switch (n.kind) {
    case 'object':
      return { type: 'object', properties: Object.fromEntries(n.fields.map((f) => [f.key, nodeSchema(f.node)])), required: n.fields.map((f) => f.key), additionalProperties: false };
    case 'enum': return enumSchema(n.values);
    case 'colour': return { type: 'string' };
    case 'range': return { type: 'number' };
    case 'text': return { type: 'string' };
    case 'idlist': return { type: 'array', items: enumSchema(n.values), maxItems: n.maxItems };
    case 'const': return { const: n.value };
    case 'list': return { type: 'array', items: nodeSchema(n.items), maxItems: n.maxItems };
    case 'choice': return { anyOf: n.options.map(nodeSchema) };
    case 'map': {
      const value = nodeSchema(n.value);
      return { type: 'object', properties: Object.fromEntries(n.keys.map((k) => [k, value])), required: [...n.keys], additionalProperties: false };
    }
    // The one object left open: its keys are the document's own.
    case 'json': return { type: 'object' };
    case 'ref': return { $ref: refTo(n.name) };
  }
}

/** The full schema of the contract (kept for the corpus test and every wire but Messages); `$defs` when the contract
 *  has definitions. */
export function fullSchema(dc: DesignerContract): Schema {
  assertContract(dc);
  const root = nodeSchema(dc.contract);
  const defs = Object.entries(dc.defs ?? {});
  if (defs.length > 0) root.$defs = Object.fromEntries(defs.map(([name, body]) => [name, nodeSchema(body)]));
  return root;
}

const defOf = (ref: string, defs: Readonly<Record<string, Schema>>): Schema => {
  const name = ref.startsWith(REF_PREFIX) ? ref.slice(REF_PREFIX.length) : null;
  const d = name === null ? undefined : defs[name];
  if (d === undefined) throw new Error(`designer schema: unresolved $ref ${JSON.stringify(ref)}`);
  return d;
};

/** The schema with every `$ref` written out in place and no `$defs` (definitions are acyclic: assertContract). */
export function inlineRefs(s: Schema, defs: Readonly<Record<string, Schema>> = s.$defs ?? {}): Schema {
  if (s.$ref !== undefined) return inlineRefs(defOf(s.$ref, defs), defs);
  const out: Schema = {};
  for (const [k, v] of Object.entries(s) as [keyof Schema, unknown][]) {
    if (k === '$defs') continue;
    if (k === 'properties') out.properties = Object.fromEntries(Object.entries(v as Record<string, Schema>).map(([p, x]) => [p, inlineRefs(x, defs)]));
    else if (k === 'items') out.items = inlineRefs(v as Schema, defs);
    else if (k === 'anyOf') out.anyOf = (v as Schema[]).map((b) => inlineRefs(b, defs));
    else (out as Record<string, unknown>)[k] = structuredClone(v);
  }
  return out;
}

/** The JSON types a schema can produce (for collapsing a wide union). */
function typesOf(s: Schema, defs: Readonly<Record<string, Schema>>): JsonType[] {
  if (s.$ref !== undefined) return typesOf(defOf(s.$ref, defs), defs);
  if (s.type) return Array.isArray(s.type) ? s.type : [s.type];
  if ('const' in s) return [typeOfValue(s.const)];
  if (s.anyOf) return s.anyOf.flatMap((b) => typesOf(b, defs));
  return [];
}

/** The Messages reduction of one schema (no `$defs` handling; refs resolved through `defs` for union types). */
function trim(s: Schema, defs: Readonly<Record<string, Schema>>): Schema {
  if (s.anyOf && s.anyOf.length > MESSAGES_MAX_ANYOF) {
    const types = [...new Set(s.anyOf.flatMap((b) => typesOf(b, defs)))].sort();
    return types.length === 0 ? {} : { type: types.length === 1 ? (types[0] as JsonType) : types };
  }
  if (s.enum && s.enum.length > MESSAGES_MAX_ENUM) return { type: s.type ?? 'string' };
  const out: Schema = {};
  if (s.$ref !== undefined) out.$ref = s.$ref;
  if (s.type !== undefined) out.type = Array.isArray(s.type) ? [...s.type] : s.type;
  if (s.properties) out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, trim(v, defs)]));
  if (s.required) out.required = [...s.required];
  if (s.additionalProperties === false) out.additionalProperties = false;
  if (s.enum) out.enum = [...s.enum];
  if ('const' in s) out.const = structuredClone(s.const);
  if (s.items) out.items = trim(s.items, defs);
  if (s.anyOf) out.anyOf = s.anyOf.map((b) => trim(b, defs));
  return out;
}

const bytes = (s: Schema): number => new TextEncoder().encode(JSON.stringify(s)).length;

/** The schema as SENT on a wire. 'default' is the full schema; 'messages' drops maxItems and collapses long enums and
 *  wide unions, with the refs written out in place when that fits MESSAGES_MAX_SCHEMA_BYTES, else kept. */
export function forWire(s: Schema, wire: Wire): Schema {
  if (wire === 'default') return structuredClone(s);
  const defs = s.$defs ?? {};
  const inlined = trim(inlineRefs(s, defs), {});
  if (Object.keys(defs).length === 0 || bytes(inlined) <= MESSAGES_MAX_SCHEMA_BYTES) return inlined;
  const kept = trim(s, defs);
  kept.$defs = Object.fromEntries(Object.entries(defs).map(([k, v]) => [k, trim(v, defs)]));
  return kept;
}

export const schemaFor = (dc: DesignerContract, wire: Wire = 'default'): Schema => forWire(fullSchema(dc), wire);
