// The two readers of a computer reference agree: the Hub's computerIdOf (index.ts, used by the Apps page's recent list)
// and the shared engine's (run-open-core.js, which copies a handle's computer block and compares computers). Both read
// the newest spelling present (computer_id, then computer, then container) and never rescue an unusable newest one.
import { describe, expect, it } from 'vitest';
import served from '../../../../public/auth/hub-run-open-core.js?raw';
import { FakeKits } from './fakeKits';
import { computerIdOf, createRunOpen, parseRunTarget } from './index';

const COMPUTER = { project: 'p1', computer_id: 'c0ffee' };

const HANDLE = { terminal_id: 8001, incarnation: 'a'.repeat(32), command_id: 1 };

/** The id the engine binds a handle to after parsing it (undefined: the handle is refused). */
function engineId(ref: Record<string, unknown>): string | undefined | 'refused' {
  const t = parseRunTarget({ ...HANDLE, computer: { project: 'p1', ...ref } }) as { handle?: { computer?: { computer_id?: string } } } | null;
  if (!t || !t.handle) return 'refused';
  return t.handle.computer?.computer_id;
}

const TABLE: ReadonlyArray<readonly [string, Record<string, unknown>, string | undefined]> = [
  ['computer_id only', { computer_id: 'A' }, 'A'],
  ['legacy computer only', { computer: 'B' }, 'B'],
  ['retired container only', { container: 'C' }, 'C'],
  ['computer_id beats computer', { computer_id: 'A', computer: 'B' }, 'A'],
  ['computer_id beats container', { computer_id: 'A', container: 'C' }, 'A'],
  ['computer beats container', { computer: 'B', container: 'C' }, 'B'],
  ['malformed computer_id is not rescued by computer', { computer_id: 5, computer: 'B' }, undefined],
  ['null computer_id is not rescued by container', { computer_id: null, container: 'C' }, undefined],
  ['malformed computer is not rescued by container', { computer: {}, container: 'C' }, undefined],
  ['nothing', {}, undefined],
];

describe('computer reference: one rule in the Hub and in the engine', () => {
  it.each(TABLE)('%s', (_name, ref, want) => {
    expect(computerIdOf(ref)).toBe(want);
    // The engine refuses a handle whose computer block is present but unusable, rather than leaving it unbound.
    expect(engineId(ref)).toBe(want === undefined ? 'refused' : want);
  });
});

// A handle or leftover whose computer block is present but not a usable reference (not an object, or no project or id)
// is refused unsent: it never runs as an unbound handle. Only an omitted block is the unbound (older) form.
const MALFORMED: ReadonlyArray<readonly [string, unknown]> = [
  ['a string', 'c0ffee'],
  ['an array', ['p1', 'c0ffee']],
  ['null', null],
  ['a number', 7],
  ['an object without a project', { computer_id: 'c0ffee' }],
  ['an object without an id', { project: 'p1' }],
  ['an empty project', { project: '', computer_id: 'c0ffee' }],
  ['an empty id', { project: 'p1', computer_id: '' }],
  ['an empty legacy id', { project: 'p1', computer: '' }],
  ['both empty', { project: '', computer_id: '' }],
];

/** A configured machine computer that names none: createRunOpen refuses it rather than make an unbound machine. */
const BAD_CONFIG: ReadonlyArray<readonly [string, unknown]> = [
  ['an empty project', { project: '', computer_id: 'c0ffee' }],
  ['an empty id', { project: 'p1', computer_id: '' }],
  ['both empty', { project: '', computer_id: '' }],
  ['no id', { project: 'p1' }],
  ['a string', 'c0ffee'],
  ['an array', ['p1', 'c0ffee']],
];

describe('a present computer block must parse', () => {
  it.each(MALFORMED)('%s: the handle is refused', (_n, computer) => {
    expect(parseRunTarget({ ...HANDLE, computer })).toBeNull();
    expect(parseRunTarget(JSON.stringify({ ...HANDLE, computer }))).toBeNull();
  });
  it('an omitted block is the unbound form and still parses', () => {
    expect(parseRunTarget({ ...HANDLE })).not.toBeNull();
  });
  it.each(MALFORMED.flatMap(([n, c]) => [[n, c, true], [n, c, false]] as const))('%s (configured computer: %s): status, close and discard send nothing', async (_n, computer, configured) => {
    const k = new FakeKits();
    const m = createRunOpen({ send: (t, me, p, q, b) => k.send(t, me, p, q as Record<string, string>, b) as never, now: k.now, sleep: k.sleep, random: k.random, ...(configured ? { computer: COMPUTER } : {}) });
    const r = await m.open({ app: 'htop' });
    expect(r.ok).toBe(true);
    const h = { ...r.handle!, computer } as never;
    const before = k.sent.length;
    const s = await m.status(h);
    const c = await m.close(h);
    const d = await m.discard({ terminal_id: r.handle!.terminal_id, incarnation: r.handle!.incarnation, computer } as never);
    expect([s.ok, s.notSent, c.ok, c.notSent, d.ok, d.notSent]).toEqual([false, true, false, true, false, true]);
    expect([d.code]).toEqual(['wrong_computer']);
    expect(k.sent.length).toBe(before);
    expect(k.sessions.has(r.handle!.terminal_id)).toBe(true);
  });
  it.each(BAD_CONFIG)('a configured computer that is %s: no machine is made', (_n, computer) => {
    const k = new FakeKits();
    expect(() => createRunOpen({ send: k.send.bind(k) as never, computer: computer as never })).toThrow(TypeError);
  });
  it('no configured computer (omitted or null) is the unbound machine', () => {
    const k = new FakeKits();
    expect(createRunOpen({ send: k.send.bind(k) as never })).toBeTruthy();
    expect(createRunOpen({ send: k.send.bind(k) as never, computer: null as never })).toBeTruthy();
  });
});

/** The served copy's HoodyRunOpenCore, evaluated on a root of its own (the global is defined once, frozen). */
function servedCore(): { computerIdOf(c: unknown): string | undefined; parseTarget(i: unknown): { handle?: { computer?: { computer_id?: string } } } | null; createRunOpen(d: unknown): unknown } {
  const root: Record<string, unknown> = {};
  new Function('globalThis', served)(root);
  return (root as { HoodyRunOpenCore: ReturnType<typeof servedCore> }).HoodyRunOpenCore;
}

describe('the served copy reads the same rule (its bytes, run)', () => {
  const core = servedCore();
  it.each(TABLE)('%s', (_name, ref, want) => {
    expect(core.computerIdOf(ref)).toBe(want);
    const t = core.parseTarget({ ...HANDLE, computer: { project: 'p1', ...ref } });
    expect(t && t.handle ? t.handle.computer?.computer_id : 'refused').toBe(want === undefined ? 'refused' : want);
  });
  it.each(MALFORMED)('%s: the handle is refused', (_n, computer) => {
    expect(core.parseTarget({ ...HANDLE, computer })).toBeNull();
  });
  it.each(BAD_CONFIG)('a configured computer that is %s: no machine is made', (_n, computer) => {
    expect(() => core.createRunOpen({ send: () => Promise.reject(new Error('unsent')), computer })).toThrow(TypeError);
  });
  it('the facade reads the engine rule itself', () => {
    expect(computerIdOf({ computer_id: 5, computer: 'B' })).toBeUndefined();
    expect((globalThis as { HoodyRunOpenCore?: { computerIdOf?: unknown } }).HoodyRunOpenCore?.computerIdOf).toBeTypeOf('function');
  });
});
