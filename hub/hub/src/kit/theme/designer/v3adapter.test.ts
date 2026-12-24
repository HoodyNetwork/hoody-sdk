// The designer's binding to theme document v3 (designer/v3adapter.ts over kit/theme/v3/).
import { describe, expect, it } from 'vitest';
import { blockIds, CURRENT, LOCALES } from '../v3/catalogue';
import { contractDefs, DOCUMENT_CONTRACT, nodeKinds, SENTINELS } from '../v3/contract';
import { buildFull, buildSimple } from '../v3/documents';
import { schemaOf } from '../v3/prompt';
import { CONFORM_CODES } from '../v3/read';
import { documentFromV1 } from '../v3/seeds';
import { assertContract, NODE_KINDS, walk, walkAll, type ContractNode } from './contract';
import { byteLength, PROMPT_CAP_BYTES, renderContract } from './contractPrompt';
import { fullSchema, MESSAGES_MAX_SCHEMA_BYTES, schemaFor, type Schema } from './jsonSchema';
import { conformNotes, designerContract, designerTree, isCodeLikeText, preview, read, readyFull, servedAll, TEXT_REFUSAL_CASES, textsOf, toDesignerNode, type Served, type V3Proposal } from './v3adapter';
import { vendorWord } from './words';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const FULL = buildFull() as O;
const SIMPLE = buildSimple() as O;
const ALL: Served = servedAll();
const accepted = (d: unknown): V3Proposal => {
  const r = read(JSON.stringify(d));
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r.doc;
};
const allLocales = (t: string): O => Object.fromEntries(LOCALES.map((l) => [l, l === 'en' ? t : '']));

/** A small JSON Schema checker for the subset jsonSchema.ts emits (type, properties, required, additionalProperties,
 *  enum, const, items, maxItems, anyOf, $ref into the root's $defs). Returns the first failing path or null. */
function check(s: Schema, v: unknown, path = '', defs: Record<string, Schema> = s.$defs ?? {}): string | null {
  if (s.$ref !== undefined) {
    const d = defs[s.$ref.replace('#/$defs/', '')];
    if (!d) throw new Error(`unresolved ${s.$ref}`);
    return check(d, v, path, defs);
  }
  if (s.anyOf) return s.anyOf.some((b) => check(b, v, path, defs) === null) ? null : path || '/';
  if ('const' in s) return JSON.stringify(s.const) === JSON.stringify(v) ? null : path || '/';
  if (s.enum && !s.enum.some((e) => e === v)) return path || '/';
  if (s.type) {
    const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v;
    const types = Array.isArray(s.type) ? s.type : [s.type];
    if (!types.includes(t as never)) return path || '/';
  }
  if (Array.isArray(v)) {
    if (s.maxItems !== undefined && v.length > s.maxItems) return path || '/';
    if (s.items) for (let i = 0; i < v.length; i++) { const p = check(s.items, v[i], `${path}/${i}`, defs); if (p) return p; }
  } else if (v && typeof v === 'object') {
    const o = v as O;
    for (const k of s.required ?? []) if (!(k in o)) return `${path}/${k}`;
    if (s.additionalProperties === false) for (const k of Object.keys(o)) if (!s.properties?.[k]) return `${path}/${k}`;
    for (const [k, sub] of Object.entries(s.properties ?? {})) if (k in o) { const p = check(sub, o[k], `${path}/${k}`, defs); if (p) return p; }
  }
  return null;
}

describe('contract translation', () => {
  it('the v3 contract translates to a valid designer contract, kind for kind (plus ref)', () => {
    const dc = designerContract();
    expect(() => assertContract(dc)).not.toThrow();
    const kinds = new Set<string>();
    walkAll(dc, (n) => kinds.add(n.kind));
    expect([...kinds].filter((k) => k !== 'ref').sort()).toEqual([...nodeKinds(DOCUMENT_CONTRACT)].sort());
    expect(kinds.has('ref')).toBe(true);
    for (const k of kinds) expect(NODE_KINDS).toContain(k);
    const literal = new Set<string>();
    walk(toDesignerNode(DOCUMENT_CONTRACT), (n) => literal.add(n.kind));
    expect([...literal].sort()).toEqual([...nodeKinds(DOCUMENT_CONTRACT)].sort());
  });
  it('the definitions are v3’s own named subtrees, under v3’s names, each used; the designer invents none', () => {
    const dc = designerContract();
    expect(Object.keys(dc.defs ?? {}).sort()).toEqual([...contractDefs(DOCUMENT_CONTRACT).keys()].sort());
    const used = new Set<string>();
    walkAll(dc, (n) => { if (n.kind === 'ref') used.add(n.name); });
    expect([...used].sort()).toEqual(Object.keys(dc.defs ?? {}).sort());
    expect(designerTree()).toEqual(designerTree());
  });
  it('agreement with v3: our full schema IS v3’s schemaOf(DOCUMENT_CONTRACT, "defs"), but for cv (the current one only)', () => {
    type Props = { properties: Record<string, { enum?: unknown[] } & Record<string, unknown>> };
    const ours = fullSchema(designerContract()) as unknown as Props;
    const u0 = structuredClone(schemaOf(DOCUMENT_CONTRACT, 'defs')) as unknown as Props;
    // v3 may offer one catalogue version or every one. Either way ours is the current only.
    expect(u0.properties.cv?.enum).toContain(CURRENT.cv);
    expect(ours.properties.cv).toEqual({ ...u0.properties.cv, enum: [CURRENT.cv] });
    u0.properties.cv = ours.properties.cv!;
    expect(ours).toEqual(u0);
  });
  it('carries every v3 attribute: id lists, the page of a block enum, empty text, uniqueness', () => {
    const seen = { idList: new Set<string>(), unique: new Set<string>(), allowEmpty: new Set<boolean>(), place: new Set<string>() };
    walk(toDesignerNode(DOCUMENT_CONTRACT), (n) => {
      if ((n.kind === 'enum' || n.kind === 'idlist') && n.idList) seen.idList.add(n.idList);
      if (n.kind === 'enum' && n.place !== undefined) seen.place.add(n.place);
      if (n.kind === 'list' && n.unique !== undefined) seen.unique.add(n.unique);
      if (n.kind === 'text' && n.allowEmpty !== undefined) seen.allowEmpty.add(n.allowEmpty);
    });
    expect([...seen.idList].sort()).toEqual(['blocks', 'destinations', 'icons', 'labelKeys']);
    expect([...seen.unique].sort()).toEqual(['=', 'block', 'id']);
    expect([...seen.allowEmpty].sort()).toEqual([false, true]);
    expect([...seen.place].sort()).toEqual(Object.keys(CURRENT.pages).sort());
  });
  it('keeps every key in order, as required keys', () => {
    const root = toDesignerNode(DOCUMENT_CONTRACT) as Extract<ContractNode, { kind: 'object' }>;
    expect(root.fields.map((f) => f.key)).toEqual(['v', 'cv', 'name', 'reason', 'look', 'nav', 'layout']);
  });
  it('an unknown v3 kind throws, never dropped', () => {
    expect(() => toDesignerNode({ kind: 'optional' } as never)).toThrow(/unknown v3 node kind/);
  });
  it('the lists, sentinels and blocks (with their addresses) come from v3', () => {
    const dc = designerContract();
    expect(dc.lists.destinations).toEqual(CURRENT.destinationIds);
    expect(dc.lists.labelKeys).toEqual(CURRENT.labelKeys);
    expect(dc.lists.icons).toEqual(CURRENT.iconIds);
    expect(dc.lists.regions).toEqual(CURRENT.regionIds);
    expect(dc.sentinelWords).toEqual(SENTINELS);
    expect(dc.blocks.map((b) => b.id).sort()).toEqual([...blockIds(CURRENT)].sort());
    for (const b of dc.blocks) {
      expect(b.at?.length, b.id).toBeGreaterThan(0);
      expect(b.at).toContain(b.defaultAt);
    }
    expect(dc.proposalBytes).toBe(32768);
  });
  it('v3 documents pass the generated response schema on both wires (the schema is no stricter than the reader)', () => {
    const dc = designerContract();
    const wires = [fullSchema(dc), schemaFor(dc, 'messages')];
    for (const [name, doc] of Object.entries(documents())) {
      expect(read(JSON.stringify(doc)).ok, name).toBe(true);
      for (const s of wires) expect(check(s, doc), name).toBeNull();
    }
  });
  it('the schema refuses what the reader refuses by shape: an unknown key, a phone tier of "default"', () => {
    const s = fullSchema(designerContract());
    const extra = clone(FULL);
    extra.layout.density2 = 'normal';
    expect(read(JSON.stringify(extra)).ok).toBe(false);
    expect(check(s, extra)).toBe('/layout');
    const wrongTier = clone(FULL);
    wrongTier.layout.shell.tiers.phone = 'default';
    expect(read(JSON.stringify(wrongTier)).ok).toBe(false);
    expect(check(s, wrongTier)).not.toBeNull();
  });
});

/** Reader-accepted v3 documents of every top-level form: FULL, SIMPLE, a v1 look with "account" nav and layout, a
 *  designed look, a nav with typed labels, the builtin shells, default tokens and pages, a ready-made look. */
function documents(): Record<string, O> {
  const look: O = {
    colours: { light: {}, dark: {} },
    shape: { corner: 'round', radius: 6, lineWeight: 1.5 },
    type: { scale: 1.1, head: 'oxanium', text: 'geist' },
    spacing: 'roomy', motion: 'calm', depth: 'soft', chrome: { navPick: 'solid', headerGround: 'ground' },
  };
  for (const r of ['ground', 'sidebar', 'card', 'raised', 'fill', 'ink', 'muted', 'line', 'accent', 'onAccent', 'link', 'ok']) {
    look.colours.light[r] = '#f0f0f0';
    look.colours.dark[r] = '#101418';
  }
  const designed = clone(FULL);
  designed.look = look;
  designed.nav.groups[0].label = { text: allLocales('Work') };
  designed.nav.groups[0].entries[0].label = { text: allLocales('Work') };
  designed.layout.shell.states.focus = 'inherit';
  designed.layout.shell.tiers.tablet = 'inherit';
  const builtin = clone(SIMPLE);
  builtin.layout = { shell: 'simple', tokens: 'default', density: 'default', pages: Object.fromEntries(CURRENT.pageIds.map((p) => [p, 'default'])) };
  return {
    FULL,
    SIMPLE,
    v1: documentFromV1('Kept', { colours: look.colours, shape: look.shape, type: look.type, density: 'regular', motion: 'full', depth: 'flat', layout: { navPick: 'plate', headerGround: 'card' } } as never) as O,
    designed,
    builtin,
    followers: { ...clone(SIMPLE), look: 'account', nav: 'default', layout: 'account' },
    readyLook: { ...clone(SIMPLE), look: { builtin: 'hoody' } },
  };
}

describe('sizes of the real contract (the prompt cap)', () => {
  const dc = designerContract();
  const prompt = renderContract(dc);
  const schema = JSON.stringify(fullSchema(dc));
  const wire = JSON.stringify(schemaFor(dc, 'messages'));
  it('records the rendered prompt and the schemas', () => {
    // The v3 contract (21 named definitions): the full schema equals v3's own schemaOf "defs"
    // rendering (24,165 bytes, sizes.out.json). Written out in place the Messages schema would be about 69 KB, over
    // MESSAGES_MAX_SCHEMA_BYTES, so it keeps $defs/$ref: whether Messages takes $ref has not been checked live
    // (until then a Messages model gets plain text: client.ts MESSAGES_SCHEMA_LIVE_CHECKED). Exact, so a contract change
    // shows up here (then update the numbers).
    expect({ prompt: byteLength(prompt), schema: byteLength(schema), messages: byteLength(wire) }).toEqual({ prompt: 32516, schema: 24278, messages: 19718 });
  });
  it('the rendered prompt fits the 48 KiB cap', () => {
    expect(byteLength(prompt)).toBeLessThanOrEqual(PROMPT_CAP_BYTES);
  });
  it('the Messages schema keeps its refs (the inlined one is over budget) and every ref resolves', () => {
    expect(wire).toContain('$ref');
    expect(byteLength(JSON.stringify(schemaOf(DOCUMENT_CONTRACT, 'inline')))).toBeGreaterThan(MESSAGES_MAX_SCHEMA_BYTES);
    const m = schemaFor(dc, 'messages');
    expect(check(m, FULL)).toBeNull();
  });
  it('the definitions are written once, under v3’s names', () => {
    expect(prompt).toContain('\nColours: object with exactly these keys:\n');
    expect(prompt).toContain('        light: see definition Colours\n        dark: see definition Colours\n');
    expect(prompt).toContain('see definition Template.programs.list-detail+detail:detail');
    expect(prompt.split('\nTier: ').length - 1).toBe(1);
  });
  it('the first line and the sentinel legend: v3’s three sentinel words, "none" is no sentinel', () => {
    const lines = prompt.split('\n');
    // Only the current cv: cv 1 is the reader's test catalogue, never one to write a proposal at.
    expect(lines[0]).toBe('Theme document: version 3, catalogue version 2 (the catalogue below; write cv 2), at most 32768 bytes.');
    expect(designerContract().cv).toEqual({ current: CURRENT.cv });
    // The document's cv key offers the current one alone, in the prompt and in the response schema.
    const root = designerContract().contract;
    const cvNode = root.kind === 'object' ? root.fields.find((f) => f.key === 'cv')?.node : undefined;
    expect(cvNode).toEqual({ kind: 'enum', values: [CURRENT.cv] });
    expect(JSON.stringify(fullSchema(designerContract()))).not.toMatch(/"cv":\{[^}]*\b1\b/);
    expect(prompt).not.toContain('kind "');
    const legend = lines.slice(2, lines.indexOf('')).map((l) => l.trim().split(':')[0]);
    expect(legend).toEqual(['"default"', '"account"', '"inherit"']);
  });
  it('every block line carries its addresses', () => {
    for (const b of dc.blocks) expect(prompt).toContain(`  ${b.id} (`);
    expect(prompt).toContain('blocks (a block sits only at one of its addresses');
    expect(prompt.match(/; at [^;]+; slots /g)?.length).toBe(dc.blocks.length);
  });
});

describe('reading (proposal mode)', () => {
  it('FULL and SIMPLE are accepted; the read carries the strict document, the normalized one and the text', () => {
    const p = accepted(FULL);
    expect(p.sourceCv).toBe(2);
    expect(p.text).toBe(JSON.stringify(FULL));
    expect(p.skipped).toEqual([]);
    expect(read(JSON.stringify(SIMPLE)).ok).toBe(true);
  });
  it('an unknown id is refused with code id and its path', () => {
    const d = clone(FULL);
    d.nav.groups[0].entries[1].id = 'nope';
    expect(read(JSON.stringify(d))).toEqual({ ok: false, code: 'id', path: '/nav/groups/0/entries/1/id' });
  });
  it('code-like label text is refused by the reader', () => {
    const d = clone(SIMPLE);
    d.nav.groups[0].label = { text: allLocales('<b>Mine</b>') };
    const r = read(JSON.stringify(d));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('code:markup');
  });
  it('not JSON is refused, not thrown', () => {
    expect(read('{').ok).toBe(false);
  });
});

describe('the shared text matcher', () => {
  it('refuses every refused vector and accepts every accepted one', () => {
    for (const s of TEXT_REFUSAL_CASES.refused) expect(isCodeLikeText(s), s).not.toBeNull();
    for (const s of TEXT_REFUSAL_CASES.accepted) expect(isCodeLikeText(s), s).toBeNull();
  });
});

describe('texts for the word rule', () => {
  it('lists name, reason and every non-empty label text with its path', () => {
    const d = clone(SIMPLE);
    d.nav.groups[0].label = { text: allLocales('My OpenRouter tools') };
    const p = accepted(d);
    const t = textsOf(p.doc);
    expect(t.slice(0, 2).map((x) => x.path)).toEqual(['/name', '/reason']);
    const hit = t.find((x) => vendorWord(x.text));
    expect(hit?.path).toBe('/nav/groups/0/label/text/en');
  });
});

describe('preview (v3’s single gate) and conform notes (v3’s conform)', () => {
  it('preview with no ready-made document uses FULL', () => {
    const p = accepted(SIMPLE);
    const a = preview(p, { ready: null, served: ALL, tier: 'desktop', personal: {} });
    const b = preview(p, { ready: readyFull(), served: ALL, tier: 'desktop', personal: {} });
    expect(a.ok).toBe(true);
    expect(a).toEqual(b);
  });
  it('preview of an account-following document takes the ready document; personal settings apply', () => {
    const d = clone(SIMPLE);
    d.nav = 'account';
    const r = preview(accepted(d), { ready: readyFull(), served: ALL, tier: 'phone', personal: { sidebarW: 280 } });
    expect(r.ok).toBe(true);
    if (r.ok && 'resolved' in r) expect(r.resolved.tokens['sidebar-w']).toBe(280);
  });
  it('all served: no notes', () => {
    expect(conformNotes(accepted(FULL), { served: ALL })).toEqual([]);
  });
  it('each code at its path (an unserved page, entry, tab and block; an empty page and menu), never a refusal', () => {
    const d = clone(FULL);
    const g = d.nav.groups[0];
    const served: Served = {
      pages: new Set(CURRENT.pageIds.filter((p) => p !== 'programs')),
      destinations: new Set(CURRENT.destinationIds.filter((x) => x !== g.entries[0].id && x !== 'home')),
      blocks: new Set([...blockIds(CURRENT)].filter((b) => !b.startsWith('computers.') && b !== 'home.faq')),
    };
    d.nav.tabs = ['home'];
    const notes = conformNotes(accepted(d), { served });
    expect(notes).toContainEqual({ code: 'unserved-page', path: '/layout/pages/programs' });
    expect(notes).toContainEqual({ code: 'unserved-entry', path: '/nav/groups/0/entries/0' });
    expect(notes).toContainEqual({ code: 'unserved-entry', path: '/nav/tabs/0' });
    expect(notes).toContainEqual({ code: 'unserved-block', path: '/layout/pages/home/views/main/dashboard/slots/faq/0' });
    expect(notes).toContainEqual({ code: 'empty-page', path: '/layout/pages/computers' });
    expect(notes.every((n) => (CONFORM_CODES as readonly string[]).includes(n.code))).toBe(true);
    expect(conformNotes(accepted(d), { served: { ...ALL, destinations: new Set() } })).toContainEqual({ code: 'empty-nav', path: '/nav' });
  });
  it('the served stand-in serves everything the catalogue lists', () => {
    expect([...ALL.pages]).toEqual(CURRENT.pageIds);
    expect([...ALL.destinations]).toEqual(CURRENT.destinationIds);
    expect(ALL.blocks).toEqual(blockIds(CURRENT));
  });
});
