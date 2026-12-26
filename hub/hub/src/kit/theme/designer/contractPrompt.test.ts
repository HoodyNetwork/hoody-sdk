import { describe, expect, it } from 'vitest';
import { hoistRepeats, type ContractNode, type DesignerContract } from './contract';
import { byteLength, PROMPT_CAP_BYTES, renderContract, runsOf } from './contractPrompt';
import { FIXTURE_BLOCKS, FIXTURE_LISTS, fixtureContract, sizedContract } from './fixtures/contract-v3';

// A name about as long as a real English block or label name, for the size tests.
const realisticName = (k: string): string => `The ${k.split('.').slice(1).join(' ')} card of this page`;

describe('renderContract', () => {
  it('matches the golden', async () => {
    await expect(renderContract(fixtureContract())).toMatchFileSnapshot('./fixtures/contract-v3.prompt.golden.txt');
  });

  it('is deterministic', () => {
    expect(renderContract(fixtureContract())).toBe(renderContract(fixtureContract()));
  });

  it('explains the sentinels it uses, and writes each catalogue list once', () => {
    const t = renderContract(fixtureContract());
    const legend = t.slice(t.indexOf('use its sentinel:'), t.indexOf('\n\n'));
    // The fixture names its sentinel words like v3 (default, account, inherit): "none" is an ordinary value there.
    expect(legend.split('\n').slice(1).map((l) => l.trim().split(':')[0])).toEqual(['"default"', '"account"']);
    expect(t).toContain('one of the destinations (catalogue)');
    expect(t).toContain('one of the blocks of page home (catalogue; each only at its own addresses and slots)');
    expect(t.split(FIXTURE_LISTS.destinations.join(', ')).length - 1).toBe(1);
  });

  it('a page arrangement is the v3 PageArr: view, views, screens, templates with detail and nested', () => {
    const t = renderContract(fixtureContract());
    expect(t).toContain('        programs: one of these 2 forms:\n          form 1: exactly "default"\n          form 2: object with exactly these keys:\n            view: one of "default", "running", "apps"\n            views: object with exactly these keys:\n');
    expect(t).toContain('detail: one of "default", "side", "replace"');
    expect(t).toContain('nested: object with exactly these keys:');
  });

  it('blocks list their addresses and default place; params "default" when there are none to set', () => {
    const t = renderContract(fixtureContract());
    expect(t).toContain('  programs.list: page programs; at running/list, apps/list; slots main; sizes l, full; default running/list main/full; params "default"\n');
  });

  it('a block is named only when a name is given (its raw label key says nothing the id does not)', () => {
    expect(renderContract(fixtureContract())).not.toContain('(block.programs.list)');
    expect(renderContract(fixtureContract(), { nameOf: (k) => `Name of ${k}` })).toContain('  programs.list (Name of block.programs.list): page programs;');
  });

  it('a guide and examples, when the contract has them, come last, in order', () => {
    const dc: DesignerContract = { ...fixtureContract(), guide: ['Guide line one', 'Guide line two'], examples: [{ wish: 'A wish', text: '{"v":3}' }] };
    const t = renderContract(dc);
    expect(t.endsWith('\nGuide line one\nGuide line two\n\nExamples (whole documents the reader accepts; each changes one page and keeps the rest):\n- A wish:\n{"v":3}\n')).toBe(true);
    expect(renderContract(fixtureContract())).not.toContain('Examples (');
  });

  it('ids that count up are written as first to last, three or more of them; other values stay as they are', () => {
    expect(runsOf(['tile-1', 'tile-2', 'tile-3', 'own-1', 'own-2', 'x', 'tile-9'])).toEqual([['tile-1', 'tile-3'], ['own-1', 'own-1'], ['own-2', 'own-2'], ['x', 'x'], ['tile-9', 'tile-9']]);
    expect(runsOf(['a-1', 'a-3', 'a-4', 'a-5', 'b-6'])).toEqual([['a-1', 'a-1'], ['a-3', 'a-5'], ['b-6', 'b-6']]);
    expect(runsOf([1, 2, 3])).toEqual([[1, 1], [2, 2], [3, 3]]);
    const like = FIXTURE_BLOCKS[0] as (typeof FIXTURE_BLOCKS)[number];
    const three = [1, 2, 3].map((n) => ({ ...like, id: `home.tile-${n}` }));
    expect(renderContract(fixtureContract(FIXTURE_LISTS, three))).toContain('\n  home.tile-1 to home.tile-3, each: page home;');
    expect(() => renderContract(fixtureContract(FIXTURE_LISTS, [three[0]!, { ...three[1]!, sizes: ['xl'] }, three[2]!]))).toThrow(/home\.tile-1 to home\.tile-3 are not alike/);
  });

  it('keys in a row with the same one-line form share a line', () => {
    const fields = ['a', 'b', 'c', 'd'].map((key) => ({ key, node: (key === 'd' ? { kind: 'colour' } : { kind: 'const', value: 'default' }) as ContractNode }));
    expect(renderContract({ ...fixtureContract(), contract: { kind: 'object', fields } })).toContain('\n  a, b, c (each): exactly "default"\n  d: colour "#rrggbb"\n');
  });

  it('a contract of the first catalogue\'s size fits the 48 KiB cap', () => {
    const bytes = byteLength(renderContract(sizedContract(1), { nameOf: realisticName }));
    expect(bytes).toBeLessThanOrEqual(PROMPT_CAP_BYTES);
    expect(bytes).toBeGreaterThan(4096);
  });

  // The rendering writes each catalogue list once, so three times the first catalogue still fits; about 450
  // blocks is the size that must not, and it is the one the per-page rendering (BLOCKS_BY_PAGE) is for.
  it('the cap bites: a contract ten times that size (about 450 blocks) does not fit', () => {
    const bytes = byteLength(renderContract(sizedContract(10), { nameOf: realisticName }));
    expect(bytes).toBeGreaterThan(PROMPT_CAP_BYTES);
  });

  it('growth: a new node, block, page, shell, region and label key all reach the prompt with no designer change', () => {
    const lists = {
      ...FIXTURE_LISTS,
      pages: [...FIXTURE_LISTS.pages, 'mailx'],
      shells: [...FIXTURE_LISTS.shells, 'topnavx'],
      regions: [...FIXTURE_LISTS.regions, 'railx'],
      labelKeys: [...FIXTURE_LISTS.labelKeys, 'nav.mailx'],
    };
    const blocks = [...FIXTURE_BLOCKS, { ...(FIXTURE_BLOCKS[0] as (typeof FIXTURE_BLOCKS)[number]), id: 'mailx.inbox', page: 'mailx', nameKey: 'block.mailx.inbox' }];
    const base = fixtureContract(lists, blocks);
    const root = base.contract as Extract<ContractNode, { kind: 'object' }>;
    const grown: DesignerContract = { ...base, contract: { ...root, fields: [...root.fields, { key: 'motionx', node: { kind: 'enum', values: ['full', 'calm', 'none'] } }] } };
    const t = renderContract(grown);
    for (const s of ['mailx', 'topnavx', 'railx', 'nav.mailx', 'mailx.inbox', 'motionx: one of "full", "calm", "none"']) expect(t).toContain(s);
  });

  it('a twelfth, unknown node kind throws loudly', () => {
    const base = fixtureContract();
    const root = base.contract as Extract<ContractNode, { kind: 'object' }>;
    const odd = { kind: 'gradient', stops: 3 } as unknown as ContractNode;
    const bad: DesignerContract = { ...base, contract: { ...root, fields: [...root.fields, { key: 'paint', node: odd }] } };
    expect(() => renderContract(bad)).toThrow(/unknown node kind "gradient" at \/paint/);
  });

  it('an unknown kind inside a block parameter throws too', () => {
    const odd = { kind: 'script' } as unknown as ContractNode;
    const blocks = [{ ...(FIXTURE_BLOCKS[0] as (typeof FIXTURE_BLOCKS)[number]), params: odd }];
    expect(() => renderContract(fixtureContract(FIXTURE_LISTS, blocks))).toThrow(/unknown node kind "script"/);
  });
});

describe('first line', () => {
  it('states the version and the one catalogue version to write, and no kind when the document has none', () => {
    const first = renderContract(fixtureContract()).split('\n')[0];
    expect(first).toBe('Theme document: version 3, catalogue version 2 (the catalogue below; write cv 2), at most 32768 bytes.');
  });
  it('states a kind when the contract has one', () => {
    const first = renderContract({ ...fixtureContract(), kind: 'k_x' }).split('\n')[0];
    expect(first?.startsWith('Theme document: kind "k_x", version 3, ')).toBe(true);
  });
});

describe('attributes', () => {
  const one = (node: ContractNode): string => {
    const base = fixtureContract();
    const t = renderContract({ ...base, contract: { kind: 'object', fields: [{ key: 'x', node }] } });
    return (t.split('\n').find((l) => l.startsWith('  x: ')) ?? '').slice('  x: '.length);
  };
  it('text: empty allowed, not allowed, or not stated', () => {
    expect(one({ kind: 'text', maxLen: 40, allowEmpty: true })).toBe('plain text, at most 40 characters (may be empty)');
    expect(one({ kind: 'text', maxLen: 32, allowEmpty: false })).toBe('plain text, 1 to 32 characters');
    expect(one({ kind: 'text', maxLen: 32 })).toBe('plain text, at most 32 characters');
  });
  it('list: unique by key, or by the whole item', () => {
    expect(one({ kind: 'list', maxItems: 24, unique: 'block', items: { kind: 'colour' } })).toBe('list of at most 24, no two with the same block, each:');
    expect(one({ kind: 'list', maxItems: 5, unique: '=', items: { kind: 'colour' } })).toBe('list of at most 5, no two alike, each:');
  });
  it('enum: the id list and the placement of a narrowed id enum', () => {
    expect(one({ kind: 'enum', values: ['home.welcome'], idList: 'blocks', place: 'home' })).toBe('one of "home.welcome" (block ids of home; each only at its own addresses and slots, see blocks)');
    expect(one({ kind: 'enum', values: ['home'], idList: 'destinations' })).toBe('one of "home" (destination ids)');
    expect(one({ kind: 'enum', values: FIXTURE_LISTS.destinations, idList: 'destinations' })).toBe('one of the destinations (catalogue)');
    expect(one({ kind: 'enum', values: [] })).toBe('no value is allowed here');
  });
  it('an empty object', () => {
    expect(one({ kind: 'object', fields: [] })).toBe('{} (an empty object)');
  });
});

describe('definitions', () => {
  const colours: ContractNode = { kind: 'object', fields: ['ground', 'ink', 'accent', 'line', 'card', 'muted'].map((key) => ({ key, node: { kind: 'colour' } as ContractNode })) };
  const doc: ContractNode = { kind: 'object', fields: [{ key: 'light', node: colours }, { key: 'dark', node: colours }, { key: 'v', node: { kind: 'const', value: 3 } }] };
  it('hoistRepeats writes a repeated part once, named from its keys, and the prompt names it where used', () => {
    const { contract, defs } = hoistRepeats({ kind: 'object', fields: [{ key: 'colours', node: doc }] });
    expect(Object.keys(defs)).toEqual(['colours']);
    const t = renderContract({ ...fixtureContract(), contract, defs });
    expect(t).toContain('Definitions (a part that says "see definition <name>" has exactly that form):\ncolours: object with exactly these keys:\n  ground, ink, accent, line, card, muted (each): colour "#rrggbb"');
    expect(t).toContain('    light: see definition colours\n    dark: see definition colours\n');
    expect(t.split('ground, ink, accent').length - 1).toBe(1);
  });
  it('a part under fewer than MIN_DEF_BYTES, or used once, stays in place', () => {
    const small: ContractNode = { kind: 'enum', values: ['a', 'b'] };
    const r = hoistRepeats({ kind: 'object', fields: [{ key: 'p', node: small }, { key: 'q', node: small }, { key: 'once', node: colours }] });
    expect(r.defs).toEqual({});
  });
  it('is deterministic, and the fixture hoisted renders smaller than written out', () => {
    const dc = fixtureContract();
    const a = hoistRepeats(dc.contract);
    expect(hoistRepeats(dc.contract)).toEqual(a);
    expect(Object.keys(a.defs).length).toBeGreaterThan(0);
    expect(byteLength(renderContract({ ...dc, ...a }))).toBeLessThan(byteLength(renderContract(dc)));
  });
  it('a ref to a missing definition throws', () => {
    const base = fixtureContract();
    const root = base.contract as Extract<ContractNode, { kind: 'object' }>;
    const bad: DesignerContract = { ...base, contract: { ...root, fields: [...root.fields, { key: 'paint', node: { kind: 'ref', name: 'palette' } }] } };
    expect(() => renderContract(bad)).toThrow(/ref "palette" at \/paint names no definition/);
  });
  it('a definition that refers to itself throws', () => {
    const base = fixtureContract();
    const loop: DesignerContract = { ...base, defs: { a: { kind: 'list', maxItems: 2, items: { kind: 'ref', name: 'b' } }, b: { kind: 'ref', name: 'a' } } };
    expect(() => renderContract(loop)).toThrow(/refers to itself/);
  });
});

describe('sentinels', () => {
  it('lists only the sentinels used, a contract\'s own included', () => {
    const base = fixtureContract();
    const contract: ContractNode = { kind: 'object', fields: [{ key: 'a', node: { kind: 'choice', options: [{ kind: 'const', value: 'inherit' }, { kind: 'colour' }] } }, { key: 'b', node: { kind: 'const', value: [] } }] };
    // No sentinel words of its own: the prompt's list ("default", "account", "none", []) plus the contract's meanings.
    const t = renderContract({ ...base, contract, sentinels: { inherit: 'take it from what it follows' }, sentinelWords: undefined });
    expect(t).toContain('use its sentinel:\n  "inherit": take it from what it follows\n  []: an empty list\n\n');
    expect(t).not.toContain('"account": follow');
  });
  it('a contract that names its sentinel words decides alone: "none" and [] are then ordinary values', () => {
    const base = fixtureContract();
    const contract: ContractNode = { kind: 'object', fields: [
      { key: 'a', node: { kind: 'choice', options: [{ kind: 'const', value: 'inherit' }, { kind: 'enum', values: ['none', 'dot'] }] } },
      { key: 'b', node: { kind: 'const', value: [] } },
    ] };
    const t = renderContract({ ...base, contract, sentinels: { inherit: 'take it from what it follows' }, sentinelWords: ['default', 'account', 'inherit'] });
    expect(t).toContain('use its sentinel:\n  "inherit": take it from what it follows\n\n');
    expect(t).not.toContain('"none": nothing here');
    expect(t).not.toContain('[]: an empty list');
    const odd: ContractNode = { kind: 'object', fields: [{ key: 'a', node: { kind: 'choice', options: [{ kind: 'const', value: 'whatever' }, { kind: 'colour' }] } }] };
    expect(() => renderContract({ ...base, contract: odd, sentinelWords: ['default', 'whatever'] })).toThrow(/sentinel "whatever" has no meaning/);
    expect(() => renderContract({ ...base, sentinelWords: ['default', 'account', 'whatever'] })).not.toThrow();
  });
  it('with no sentinel used, no legend', () => {
    const t = renderContract({ ...fixtureContract(), contract: { kind: 'object', fields: [{ key: 'c', node: { kind: 'colour' } }] } });
    expect(t.split('\n')[1]).toBe('Every key below is required.');
  });
});
