import { describe, expect, it } from 'vitest';
import { hoistRepeats, type ContractNode, type DesignerContract } from './contract';
import { FIXTURE_LISTS, fixtureContract, LOCALES } from './fixtures/contract-v3';
import { forWire, fullSchema, inlineRefs, MESSAGES_MAX_ANYOF, MESSAGES_MAX_ENUM, MESSAGES_MAX_SCHEMA_BYTES, schemaFor, SUBSET_KEYWORDS, type Schema } from './jsonSchema';

// A small validator for exactly the subset, so the generated schema is checked against real documents. `$ref` is
// resolved against the root's `$defs`.
const typeOk = (t: string, v: unknown): boolean =>
  t === 'null' ? v === null : t === 'array' ? Array.isArray(v) : t === 'object' ? typeof v === 'object' && v !== null && !Array.isArray(v) : typeof v === t;
function valid(s: Schema, v: unknown, defs: Record<string, Schema> = s.$defs ?? {}): boolean {
  if (s.$ref !== undefined) {
    const d = defs[s.$ref.replace('#/$defs/', '')];
    if (!d) throw new Error(`unresolved ${s.$ref}`);
    return valid(d, v, defs);
  }
  if (s.type !== undefined && !(Array.isArray(s.type) ? s.type : [s.type]).some((t) => typeOk(t, v))) return false;
  if ('const' in s && JSON.stringify(s.const) !== JSON.stringify(v)) return false;
  if (s.enum && !s.enum.includes(v as string | number)) return false;
  if (s.anyOf && !s.anyOf.some((b) => valid(b, v, defs))) return false;
  if (Array.isArray(v)) {
    if (s.maxItems !== undefined && v.length > s.maxItems) return false;
    if (s.items && !v.every((x) => valid(s.items as Schema, x, defs))) return false;
  } else if (typeof v === 'object' && v !== null) {
    const r = v as Record<string, unknown>;
    if (s.required && !s.required.every((k) => k in r)) return false;
    if (s.additionalProperties === false && s.properties && !Object.keys(r).every((k) => k in (s.properties as object))) return false;
    if (s.properties && !Object.entries(s.properties).every(([k, ps]) => !(k in r) || valid(ps, r[k], defs))) return false;
  }
  return true;
}
function keywords(s: Schema, into = new Set<string>()): Set<string> {
  for (const [k, v] of Object.entries(s)) {
    into.add(k);
    if (k === 'properties' || k === '$defs') for (const p of Object.values(v as Record<string, Schema>)) keywords(p, into);
    if (k === 'items') keywords(v as Schema, into);
    if (k === 'anyOf') for (const b of v as Schema[]) keywords(b, into);
  }
  return into;
}
/** The fixture with its repeated parts hoisted into definitions. */
const hoisted = (): DesignerContract => {
  const dc = fixtureContract();
  return { ...dc, ...hoistRepeats(dc.contract) };
};

const allLocales = (t: string): Record<string, string> => Object.fromEntries(LOCALES.map((l) => [l, l === 'en' ? t : '']));
const SENTINELS_DOC = { v: 3, name: 'Quiet dusk', reason: 'Calm colours, the default layout.', look: 'account', nav: 'default', layout: 'account' };
const FULL_DOC = {
  v: 3, name: 'Two pane', reason: 'A compact hub.',
  look: { accent: '#3355ff', ground: '#101418', corners: 'round', radius: 6, face: 'geist', spacing: 'roomy' },
  nav: {
    groups: [
      { label: { key: 'nav.home' }, entries: [{ id: 'home', label: 'default', icon: 'default' }, { id: 'ai', label: { text: allLocales('Assistant') }, icon: 'sparkle' }] },
      { label: { text: allLocales('Work') }, entries: [{ id: 'programs', label: { key: 'nav.programs' }, icon: 'grid' }] },
    ],
    more: 'none', tabs: ['home', 'ai'], marks: { bots: 'chip', counts: 'dot' }, mode: 'rail',
  },
  layout: {
    shell: 'simple', tokens: 'default', density: 'compact',
    pages: {
      home: {
        view: 'default',
        views: { main: { dashboard: { variant: 'grid', detail: 'default', columns: 2, density: 'default', slots: { top: [], main: [{ block: 'home.computers', size: 'm', params: 'default' }, { block: 'home.usage', size: 'default', params: { range: 'week' } }], side: [] }, nested: {} } } },
      },
      programs: { view: 'running', views: { running: { list: { variant: 'fill', detail: 'replace', columns: 'default', density: 'default', slots: { top: [], main: [] }, nested: { detail: 'default' } } }, apps: 'default' } },
      computers: {
        view: 'computers',
        views: { computers: { table: { variant: 'default', detail: 'default', columns: 'default', density: 'normal', slots: { top: [], main: [{ block: 'computers.list', size: 'full', params: { view: 'cards' } }] }, nested: {} }, item: 'default' } },
      },
    },
  },
};

describe('schemaFor', () => {
  const s = fullSchema(fixtureContract());

  it('uses only the subset keywords, on both wires', () => {
    for (const w of ['default', 'messages'] as const) for (const k of keywords(schemaFor(fixtureContract(), w))) expect(SUBSET_KEYWORDS, k).toContain(k);
  });

  it('requires every key and closes every object', () => {
    expect(s.required).toEqual(['v', 'name', 'reason', 'look', 'nav', 'layout']);
    expect(s.additionalProperties).toBe(false);
    const pages = (((s.properties?.layout?.anyOf?.[2] as Schema).properties as Record<string, Schema>).pages) as Schema;
    expect(pages.required).toEqual(FIXTURE_LISTS.pages);
    expect(pages.additionalProperties).toBe(false);
  });

  it('accepts a document of sentinels and a full document with both label shapes (no over-restriction)', () => {
    expect(valid(s, SENTINELS_DOC)).toBe(true);
    expect(valid(s, FULL_DOC)).toBe(true);
    const m = schemaFor(fixtureContract(), 'messages');
    expect(valid(m, SENTINELS_DOC)).toBe(true);
    expect(valid(m, FULL_DOC)).toBe(true);
  });

  it('rejects wrong shapes', () => {
    expect(valid(s, { ...SENTINELS_DOC, layout: undefined })).toBe(false);
    expect(valid(s, { ...SENTINELS_DOC, extra: 1 })).toBe(false);
    expect(valid(s, { ...SENTINELS_DOC, nav: 'none' })).toBe(false);
    const both = structuredClone(FULL_DOC);
    (both.nav.groups[0] as { label: unknown }).label = { key: 'nav.home', text: allLocales('x') };
    expect(valid(s, both)).toBe(false);
    const missingLocale = structuredClone(FULL_DOC);
    (missingLocale.nav.groups[1] as { label: unknown }).label = { text: { en: 'Work' } };
    expect(valid(s, missingLocale)).toBe(false);
    const tooManyTabs = structuredClone(FULL_DOC);
    tooManyTabs.nav.tabs = ['home', 'ai', 'files', 'settings', 'programs', 'computers'];
    expect(valid(s, tooManyTabs)).toBe(false);
  });

  it('never sends strict, min/max or patterns', () => {
    const text = JSON.stringify(s);
    for (const k of ['strict', 'minimum', 'maximum', 'pattern', 'maxLength']) expect(text).not.toContain(`"${k}"`);
  });

  it('messages: drops maxItems, collapses enums over the limit and unions over the limit', () => {
    const m = schemaFor(fixtureContract(), 'messages');
    expect(JSON.stringify(m)).not.toContain('"maxItems"');
    expect(JSON.stringify(s)).toContain('"maxItems"');
    const long: Schema = { type: 'string', enum: Array.from({ length: MESSAGES_MAX_ENUM + 1 }, (_, i) => `e${i}`) };
    expect(forWire(long, 'messages')).toEqual({ type: 'string' });
    const ok: Schema = { type: 'string', enum: Array.from({ length: MESSAGES_MAX_ENUM }, (_, i) => `e${i}`) };
    expect(forWire(ok, 'messages')).toEqual(ok);
    const wide: Schema = { anyOf: [{ const: 'default' }, ...Array.from({ length: MESSAGES_MAX_ANYOF }, (): Schema => ({ type: 'object', properties: {}, required: [], additionalProperties: false }))] };
    expect(forWire(wide, 'messages')).toEqual({ type: ['object', 'string'] });
    const narrow: Schema = { anyOf: [{ const: 'default' }, { type: 'number' }] };
    expect(forWire(narrow, 'messages')).toEqual(narrow);
    expect(forWire(s, 'default')).toEqual(s);
  });

  it('growth: a new node and a new page appear in the schema with no designer change', () => {
    const base = fixtureContract({ ...FIXTURE_LISTS, pages: [...FIXTURE_LISTS.pages, 'mailx'] });
    const root = base.contract as Extract<ContractNode, { kind: 'object' }>;
    const grown: DesignerContract = { ...base, contract: { ...root, fields: [...root.fields, { key: 'motionx', node: { kind: 'enum', values: ['full', 'calm'] } }] } };
    const g = fullSchema(grown);
    expect(g.properties?.motionx).toEqual({ type: 'string', enum: ['full', 'calm'] });
    expect(g.required).toContain('motionx');
    expect(JSON.stringify(g)).toContain('"mailx"');
  });

  it('an unknown node kind throws', () => {
    const base = fixtureContract();
    const root = base.contract as Extract<ContractNode, { kind: 'object' }>;
    const bad: DesignerContract = { ...base, contract: { ...root, fields: [{ key: 'x', node: { kind: 'blob' } as unknown as ContractNode }] } };
    expect(() => fullSchema(bad)).toThrow(/unknown node kind "blob"/);
  });
});

describe('definitions: $defs and $ref', () => {
  it('a hoisted contract emits $defs on the root and a local $ref at each use, and only subset keywords', () => {
    const dc = hoisted();
    const s = fullSchema(dc);
    expect(Object.keys(s.$defs ?? {})).toEqual(Object.keys(dc.defs ?? {}));
    expect(JSON.stringify(s)).toMatch(/"\$ref":"#\/\$defs\/[A-Za-z]/);
    for (const k of keywords(s)) expect(SUBSET_KEYWORDS, k).toContain(k);
  });
  it('the hoisted schema accepts and refuses exactly what the written-out one does', () => {
    const plain = fullSchema(fixtureContract());
    const s = fullSchema(hoisted());
    expect(inlineRefs(s)).toEqual(plain);
    for (const doc of [SENTINELS_DOC, FULL_DOC, { ...SENTINELS_DOC, nav: 'none' }, { ...SENTINELS_DOC, extra: 1 }]) expect(valid(s, doc)).toBe(valid(plain, doc));
    expect(valid(s, FULL_DOC)).toBe(true);
  });
  it('messages: refs are written out in place when that fits, with no $defs left', () => {
    const m = schemaFor(hoisted(), 'messages');
    expect(JSON.stringify(m)).not.toContain('$ref');
    expect(m.$defs).toBeUndefined();
    expect(m).toEqual(schemaFor(fixtureContract(), 'messages'));
    expect(valid(m, FULL_DOC)).toBe(true);
  });
  it('messages: over the budget, $defs and $ref are kept (each def reduced too)', () => {
    const big: Schema = { type: 'object', properties: {}, required: [], additionalProperties: false, $defs: { wide: { type: 'string', enum: Array.from({ length: 60 }, (_, i) => `value-${i}-${'x'.repeat(30)}`) } } };
    for (let i = 0; i < 40; i++) {
      big.properties![`k${i}`] = { $ref: '#/$defs/wide' };
      big.required!.push(`k${i}`);
    }
    expect(new TextEncoder().encode(JSON.stringify(inlineRefs(big))).length).toBeGreaterThan(MESSAGES_MAX_SCHEMA_BYTES);
    const m = forWire(big, 'messages');
    expect(m.$defs?.wide?.enum).toHaveLength(60);
    expect(m.properties?.k0).toEqual({ $ref: '#/$defs/wide' });
    expect(valid(m, Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, `value-3-${'x'.repeat(30)}`])))).toBe(true);
  });
  it('a wide union of refs collapses to the types the refs resolve to', () => {
    const s: Schema = { anyOf: [{ const: 'default' }, ...Array.from({ length: MESSAGES_MAX_ANYOF }, (): Schema => ({ $ref: '#/$defs/o' }))], $defs: { o: { type: 'object', properties: {}, required: [], additionalProperties: false } } };
    expect(forWire(s, 'messages')).toEqual({ type: ['object', 'string'] });
  });
  it('an unresolved $ref throws', () => {
    expect(() => inlineRefs({ $ref: '#/$defs/nope' })).toThrow(/unresolved \$ref/);
  });
});
