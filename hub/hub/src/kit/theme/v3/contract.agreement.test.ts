// The agreement test. The contract and the reader agree at every leaf of FULL: an out-of-contract
// value is refused with that node's code AT THAT PATH; every unknown id is refused (proposal) or skipped (stored); both
// object branches of the label choice are accepted and a mix of them is refused; every TEXT_REFUSAL_CASES vector is
// refused in every supplied text site, bare and in a sentence, and every accepted vector passes; a choice with two
// object branches of the same keys cannot be built.
import { describe, expect, it } from 'vitest';
import { themeText } from '../schema';
import { LOCALES } from './catalogue';
import { CV1, WITH_CV1 } from './cv1.fixture';
import { DOCUMENT_CONTRACT, or, type ContractNode } from './contract';
import { buildFull } from './documents';
import { dashboardExamples } from './examples';
import { readProposal, readReadyMade, readStored } from './read';
import { TEXT_REFUSAL_CASES, isCodeLikeText } from './text';
import { V3_CODES, type Json } from './walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FULL = buildFull() as O;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T; // no shared subtrees (FULL shares its ROWS array)
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Leaf {
  path: string[];
  node: ContractNode;
}
/** Walk the contract and a valid value together; collect every leaf (enum, const, range, colour, idlist, text). */
function leaves(n: ContractNode, v: Json, path: string[], out: Leaf[]): void {
  switch (n.kind) {
    case 'object':
      for (const [key, c] of Object.entries(n.keys)) leaves(c, (v as O)[key], [...path, key], out);
      return;
    case 'map':
      for (const key of n.keys) leaves(n.value, (v as O)[key], [...path, key], out);
      return;
    case 'list':
      (v as Json[]).forEach((x, i) => leaves(n.items, x, [...path, String(i)], out));
      return;
    case 'choice': {
      const matches = (o: ContractNode): boolean =>
        (o.kind === 'const' && o.value === v) ||
        (o.kind === 'object' && isObj(v) && Object.keys(o.keys).length === Object.keys(v).length && Object.keys(v).every((x) => x in o.keys)) ||
        (o.kind === 'enum' && o.values.includes(v as string)) ||
        (o.kind === 'range' && typeof v === 'number') ||
        (o.kind === 'text' && typeof v === 'string') ||
        (o.kind === 'list' && Array.isArray(v)) ||
        (o.kind === 'json' && isObj(v)) ||
        (o.kind === 'choice' && o.options.some(matches));
      const pick = n.options.find((o) => o.kind === 'const' && o.value === v) ?? n.options.find(matches);
      if (!pick) throw new Error(`no branch for ${path.join('/')}`);
      leaves(pick, v, path, out);
      return;
    }
    default:
      out.push({ path, node: n });
  }
}
const set = (doc: O, path: string[], value: unknown) => {
  let o = doc;
  for (const p of path.slice(0, -1)) o = o[p];
  o[path[path.length - 1]!] = value;
};
const ptr = (path: string[]) => `/${path.join('/')}`;
const ALL = (() => {
  const out: Leaf[] = [];
  leaves(DOCUMENT_CONTRACT, FULL as Json, [], out);
  return out;
})();

describe('agreement at every leaf of FULL', () => {
  it('collects the leaves', () => {
    expect(ALL.length).toBeGreaterThan(300);
  });
  it('an out-of-contract value is refused with the node code at that path', () => {
    let n = 0;
    for (const { path, node } of ALL) {
      const d = clone(FULL);
      let bad: unknown;
      let codes: string[];
      if (node.kind === 'range') [bad, codes] = [node.max + node.step * 1000, ['range']];
      else if (node.kind === 'colour') [bad, codes] = ['red', ['colour']];
      else if (node.kind === 'text') [bad, codes] = [node.allowEmpty ? 5 : '', ['text']];
      else if (node.kind === 'idlist') [bad, codes] = ['not-a-list', ['shape']];
      // A number no enum or const of the contract holds (an object would nest past the 12-deep cap at the deepest
      // leaves, which the bounded parse refuses first: text:too-deep, tested in v3.test.ts).
      else [bad, codes] = [12345, ['enum', 'shape', 'version']];
      set(d, path, bad);
      const r = readProposal(JSON.stringify(d));
      expect(r.ok, ptr(path)).toBe(false);
      if (!r.ok) {
        expect(V3_CODES).toContain(r.code);
        expect(codes, `${ptr(path)} -> ${r.code} at ${r.path}`).toContain(r.code);
        expect(r.path.startsWith(ptr(path)), `${ptr(path)} -> ${r.path}`).toBe(true);
      }
      n++;
    }
    expect(n).toBe(ALL.length);
  });
  it('every id leaf: an unknown id is refused in proposal mode, skipped in stored mode', () => {
    const ids = ALL.filter((l) => l.node.kind === 'enum' && l.node.id);
    expect(ids.length).toBeGreaterThan(50);
    for (const { path } of ids) {
      const d = clone(FULL);
      set(d, path, 'zz-unknown-id');
      expect(readProposal(JSON.stringify(d)), ptr(path)).toMatchObject({ ok: false, code: 'id', path: ptr(path) });
      const s = readStored(JSON.stringify(d));
      expect(s.ok, ptr(path)).toBe(true);
      if (s.ok) expect(s.skipped.map((x) => x.path)).toContain(ptr(path));
    }
  });
});

describe('agreement at every leaf of the tiles and own data of the worked dashboards', () => {
  it.each(dashboardExamples().map((e) => [e.id, e.doc as O] as const))('%s: a wrong value is refused at its place, in both modes', (_id, doc) => {
    const all: Leaf[] = [];
    leaves(DOCUMENT_CONTRACT, doc as Json, [], all);
    const mine = all.filter((l) => l.path[0] === 'tiles' || l.path[0] === 'own');
    expect(mine.length).toBeGreaterThan(7); // the smallest example, one tile of three links, has 8
    for (const { path } of mine) {
      const d = clone(doc);
      set(d, path, false); // no node of the contract holds one
      if (path[0] === 'own' && path[2] === 'example') {
        // The one part of a saved theme that is never worth refusing it for (example.test.ts).
        expect(readProposal(JSON.stringify(d)), ptr(path)).toEqual({ ok: false, code: 'shape', path: ptr(path) });
        expect(readStored(JSON.stringify(d)), ptr(path)).toMatchObject({ ok: true, skipped: [{ path: ptr(path), why: 'example' }] });
        continue;
      }
      for (const r of [readProposal(JSON.stringify(d)), readStored(JSON.stringify(d))]) {
        expect(r.ok, ptr(path)).toBe(false);
        if (!r.ok) expect([r.path, V3_CODES.includes(r.code)], ptr(path)).toEqual([ptr(path), true]);
      }
    }
  });
});

describe('the label choice: two object branches', () => {
  const text = Object.fromEntries(LOCALES.map((l) => [l, '']));
  it('both branches accepted at a group label and an entry label', () => {
    for (const label of [{ key: 'shell:nav.group.account' }, { text: { ...text, en: 'Mine' } }]) {
      const d = clone(FULL);
      d.nav.groups[0].label = label;
      d.nav.groups[0].entries[0].label = label;
      expect(readProposal(JSON.stringify(d)).ok).toBe(true);
    }
  });
  it('a mix of the branches is refused (shape); a missing locale is refused (shape)', () => {
    const d = clone(FULL);
    d.nav.groups[0].label = { key: 'shell:nav.group.account', text };
    expect(readProposal(JSON.stringify(d))).toMatchObject({ ok: false, code: 'shape' });
    const t2: O = { ...text };
    delete t2.ko;
    d.nav.groups[0].label = { text: t2 };
    expect(readProposal(JSON.stringify(d))).toEqual({ ok: false, code: 'shape', path: '/nav/groups/0/label/text/ko' });
    // A saved label from before a locale was added reads, that locale empty.
    const s = readStored(JSON.stringify(d));
    expect(s.ok && (s.canonical as O).nav.groups[0].label.text.ko).toBe('');
  });
  it('two object branches with the same keys cannot be built', () => {
    const a: ContractNode = { kind: 'object', keys: { key: { kind: 'const', value: 'x' } } };
    const b: ContractNode = { kind: 'object', keys: { key: { kind: 'const', value: 'y' } } };
    expect(() => or(a, b)).toThrow('same keys');
    expect(() => or(a, { kind: 'object', keys: { text: { kind: 'const', value: 'y' } } })).not.toThrow();
  });
});

describe('TEXT_REFUSAL_CASES in every supplied text site', () => {
  const text = Object.fromEntries(LOCALES.map((l) => [l, '']));
  const sites: { path: string[]; max: number; prep: (d: O) => void }[] = [
    { path: ['name'], max: 32, prep: () => undefined },
    { path: ['reason'], max: 200, prep: () => undefined },
    ...LOCALES.map((l) => ({ path: ['nav', 'groups', '0', 'label', 'text', l], max: 40, prep: (d: O) => void (d.nav.groups[0].label = { text: { ...text } }) })),
    ...LOCALES.map((l) => ({ path: ['nav', 'groups', '1', 'entries', '0', 'label', 'text', l], max: 40, prep: (d: O) => void (d.nav.groups[1].entries[0].label = { text: { ...text } }) })),
  ];
  it('refused: bare and in a sentence, both modes, the matcher code where the text is otherwise valid', () => {
    let n = 0;
    for (const site of sites)
      for (const vec of TEXT_REFUSAL_CASES.refused)
        for (const s of [vec, `Label ${vec} end`]) {
          const d = clone(FULL);
          site.prep(d);
          set(d, site.path, s);
          for (const r of [readProposal(JSON.stringify(d)), readStored(JSON.stringify(d))]) {
            expect(r.ok, `${ptr(site.path)} ${JSON.stringify(s)}`).toBe(false);
            if (!r.ok && themeText(s, site.max) !== null) expect(r).toEqual({ ok: false, code: `code:${isCodeLikeText(s)!.code}`, path: ptr(site.path) });
          }
          n++;
        }
    expect(n).toBe(sites.length * TEXT_REFUSAL_CASES.refused.length * 2);
  });
  it('accepted: bare and in a sentence, where the length fits', () => {
    for (const site of sites)
      for (const vec of TEXT_REFUSAL_CASES.accepted)
        for (const s of [vec, `My ${vec} here`]) {
          if ([...s].length > site.max) continue;
          const d = clone(FULL);
          site.prep(d);
          set(d, site.path, s);
          expect(readProposal(JSON.stringify(d)).ok, `${ptr(site.path)} ${JSON.stringify(s)}`).toBe(true);
        }
  });
});

describe('the two account codes are apart', () => {
  it('account-word: "account" in a ready-made document, at the key; account-reach: a tier with no way to the account, at the tier', () => {
    for (const key of ['look', 'nav', 'layout']) expect(readReadyMade(JSON.stringify({ ...FULL, [key]: 'account' }))).toEqual({ ok: false, code: 'account-word', path: `/${key}` });
    const d = clone(FULL);
    d.layout.shell.tiers.desktop.topbar = ['brand'];
    d.layout.shell.tiers.desktop.nav = 'none';
    // The checks of a shell are for documents a person or a model wrote; the ready-made ones pass them in v3.test.ts.
    expect(readProposal(JSON.stringify(d))).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/desktop' });
  });
});

describe('a cv1 -> cv2 rename survives both modes', () => {
  it('programs.list -> programs.running-list', () => {
    const d = clone(buildFull(CV1)) as O;
    d.layout.pages.home.views.main.dashboard.slots.cards = d.layout.pages.home.views.main.dashboard.slots.cards.filter((x: O) => x.block !== 'home.legacy-tip');
    for (const r of [readProposal(JSON.stringify(d), WITH_CV1), readStored(JSON.stringify(d), WITH_CV1)]) {
      expect(r.ok).toBe(true);
      if (r.ok) expect((r.value as O).layout.pages.programs.views.running.main.slots.list[0].block).toBe('programs.running-list');
    }
  });
});
