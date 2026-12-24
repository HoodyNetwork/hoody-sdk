// Vitest: free addresses' answers (what does not fit is a failed read), the one state shown, names and paths as the API takes
// them, the target a form makes, and what proves a change whose answer was lost.
import { describe, expect, it } from 'vitest';
import { proves, REPEAT_OVER, table } from './data';
import { appsOf, draftOf, EMPTY_DRAFT, opensReading, pickedOf, pickIn, targetOfDraft } from './draft';
import { RESERVED_PORTS } from './fixtures';
import { addressOf, busy, labelOk, limitsOf, nameCheckOf, pageOf, pathOk, portReserved, shownOf, targetKey, waitUntil } from './logic';
import { addressRoutes } from './routes';

const ID = `ad_${'1'.repeat(24)}`;
const HERE = 'a'.repeat(24);
const THERE = 'b'.repeat(24);
const raw = (o: Record<string, unknown> = {}) => ({
  id: ID, url: 'https://my-shop.link.example/', domain: 'link.example', label: 'my-shop', state: 'live', state_reason: null, frozen_reason: null, enabled: true, dns: 'ready',
  target: { protocol: 'http', port: 3000 }, computer_id: HERE, project_id: null, move: null, created_at: '2026-12-22T18:00:00.000Z', changed_at: '2026-12-22T18:00:00.000Z', ...o,
});
const move = (phase: string, o: Record<string, unknown> = {}) => ({ phase, from_computer_id: THERE, to_computer_id: HERE, started_at: '2026-12-22T18:00:00.000Z', grace_until: null, can_cancel: true, reason: null, ...o });
const limits = (o: Record<string, unknown> = {}) => ({ data: {
  enabled: true, domains: [{ name: 'link.example', usable: true, min_plan: 'free' }], plan: 'plus', total: 5, used: 2, changes_per_day: 25, changes_left: 21, next_change_at: null,
  new_names_per_month: 10, new_names_left: 8, next_new_name_at: null, ...o,
} });

describe('an address of an answer', () => {
  it('reads its host, its target and its switch', () => {
    expect(addressOf(raw())).toMatchObject({ host: 'my-shop.link.example', state: 'live', enabled: true, target: { protocol: 'http', port: 3000 }, computerId: HERE });
    expect(addressOf(raw({ target: { protocol: 'exec', path: '/hello' } })).target).toEqual({ protocol: 'exec', path: '/hello' });
  });
  it.each([
    ['a link to another name', { url: 'https://other-shop.link.example/' }],
    ['a link that is not https', { url: 'http://my-shop.link.example/' }],
    ['an id of another shape', { id: 'nope' }],
    ['no switch', { enabled: 'yes' }],
    ['a target it does not know', { target: { protocol: 'tcp', port: 1 } }],
    ['a port out of range', { target: { protocol: 'http', port: 70000 } }],
    ['live on no computer', { computer_id: null }],
  ])('refuses %s', (_, o) => {
    expect(() => addressOf(raw(o))).toThrow();
  });
  it('keeps a state it does not know apart, and never calls it live', () => {
    expect(shownOf(addressOf(raw({ state: 'resting' })))).toBe('other');
  });
  it('shows a move as moving, but a stop before it', () => {
    expect(shownOf(addressOf(raw({ move: move('preparing') })))).toBe('moving');
    expect(shownOf(addressOf(raw({ state: 'frozen', move: move('preparing') })))).toBe('frozen');
    expect(shownOf(addressOf(raw({ move: move('cancelled', { reason: 'timed_out' }) })))).toBe('live');
  });
  it('lets a move be taken back only while it is being prepared, whatever the flag says', () => {
    expect(addressOf(raw({ move: move('preparing') })).move?.canCancel).toBe(true);
    expect(addressOf(raw({ move: move('switching') })).move?.canCancel).toBe(false);
  });
  it('a move may leave out a computer outside the open realm', () => {
    expect(addressOf(raw({ move: move('preparing', { from_computer_id: null, to_computer_id: null }) })).move).toMatchObject({ phase: 'preparing', from: null, to: null });
  });
  it('is read again soon only while something is on its way', () => {
    expect(busy(addressOf(raw({ state: 'getting_ready' })))).toBe(true);
    expect(busy(addressOf(raw({ move: move('grace') })))).toBe(true);
    expect(busy(addressOf(raw({ move: move('cancelled') })))).toBe(false);
    expect(busy(addressOf(raw()))).toBe(false);
  });
  it('tells the owner\'s off from a whole domain switched off', () => {
    expect(addressOf(raw({ state: 'off', state_reason: 'domain_off' })).domainOff).toBe(true);
    expect(addressOf(raw({ state: 'off', state_reason: 'owner', enabled: false })).domainOff).toBe(false);
  });
});

describe('the limits', () => {
  it('read as they are said', () => {
    expect(limitsOf(limits())).toMatchObject({ enabled: true, total: 5, used: 2, changesLeft: 21, nextChangeAt: null, newNamesLeft: 8 });
  });
  it('closed to new addresses: the ones there are still counted', () => {
    expect(limitsOf(limits({ enabled: false, domains: [], used: 3 }))).toMatchObject({ enabled: false, domains: [], used: 3, total: 5, changesLeft: 21 });
  });
  it('leave out what an access key is not told, never as zero', () => {
    expect(limitsOf(limits({ used: null, changes_left: null, new_names_left: null }))).toMatchObject({ used: null, changesLeft: null, newNamesLeft: null });
  });
  it('say why a domain takes no new address, also for a reason not known here', () => {
    const domain = (o: Record<string, unknown>) => limitsOf(limits({ domains: [{ name: 'link.example', min_plan: 'free', ...o }] })).domains[0]!;
    expect(domain({ usable: true, reason: null }).reason).toBeNull();
    for (const reason of ['plan', 'full', 'unavailable']) expect(domain({ usable: false, reason })).toMatchObject({ usable: false, reason });
    expect(domain({ usable: false, reason: 'resting' }).reason).toBe('other');
  });
  it('refuse numbers and times that are none', () => {
    expect(() => limitsOf(limits({ total: -1 }))).toThrow();
    expect(() => limitsOf(limits({ next_change_at: 'soon' }))).toThrow();
    expect(() => limitsOf({})).toThrow();
  });
  it('a wait counts only while it is ahead', () => {
    expect(waitUntil('2026-12-22T18:00:00.000Z', Date.parse('2026-12-22T17:59:59.000Z'))).toBe('2026-12-22T18:00:00.000Z');
    expect(waitUntil('2026-12-22T18:00:00.000Z', Date.parse('2026-12-22T18:00:00.000Z'))).toBeNull();
    expect(waitUntil(null, 0)).toBeNull();
  });
});

describe('a name', () => {
  it.each(['my-shop', 'abcdef', 'amber-falcon-river-42', `a${'b'.repeat(47)}`])('takes %s', (v) => expect(labelOk(v)).toBe(true));
  it.each(['short', 'My-Shop', '1st-shop', 'my--shop', 'my-shop-', '-my-shop', 'my_shop', 'my shop', `a${'b'.repeat(48)}`])('refuses %s', (v) => expect(labelOk(v)).toBe(false));
  it('the check: free, taken back, refused, and an answer that contradicts itself', () => {
    const got = (available: boolean, reason: string | null) => nameCheckOf({ data: { domain: 'link.example', label: 'my-shop', available, reason } });
    expect(got(true, null).available).toBe(true);
    expect(got(true, 'yours_deleted').reason).toBe('yours_deleted');
    expect(got(false, 'taken').reason).toBe('taken');
    expect(got(false, 'something_new').reason).toBe('other');
    expect(() => got(true, 'taken')).toThrow();
    expect(() => got(false, null)).toThrow();
  });
});

describe('what an address opens', () => {
  const app = (port: number, o: Record<string, unknown> = {}) => ({ port, program: 'node', kind: 'web', kit: null, ...o }) as never;
  it('offers the web apps of the person, never Hoody\'s own programs', () => {
    expect(appsOf([app(3000), app(5432, { kind: 'other' }), app(4100, { kit: { name: 'Notes' } })]).map((l) => l.port)).toEqual([3000]);
  });
  it('starts with the first running app, or a typed port when none runs', () => {
    expect(pickedOf(EMPTY_DRAFT, [app(3000)])).toBe('3000');
    expect(pickedOf(EMPTY_DRAFT, [])).toBe('port');
    expect(targetOfDraft(EMPTY_DRAFT, [app(3000)])).toEqual({ protocol: 'http', port: 3000 });
    expect(targetOfDraft(EMPTY_DRAFT, [])).toBeNull();
  });
  it('an address reads back as it is, also when its app does not run', () => {
    const x = { protocol: 'https', port: 8443 } as const;
    expect(pickedOf(draftOf(x), [app(3000)])).toBe('port');
    expect(targetOfDraft(draftOf(x), [app(3000)])).toEqual(x);
    expect(targetOfDraft(draftOf({ protocol: 'exec', path: '/hello' }), [])).toEqual({ protocol: 'exec', path: '/hello' });
  });
  it.each(['', '0', '65536', '80a', '-1'])('a typed port "%s" is none', (port) => {
    expect(targetOfDraft({ ...EMPTY_DRAFT, pick: 'port', port }, [])).toBeNull();
  });
  it('a script needs a path from the root, with no query', () => {
    expect(pathOk('/hooks/signup')).toBe(true);
    for (const v of ['hello', '/a b', '/a?x=1', '/a#b', '']) expect(pathOk(v)).toBe(false);
  });
  it('a script\'s path has no %, no empty and no dot part', () => {
    for (const v of ['/', '/api/hello', '/reports/daily.ts', '/a..b']) expect(pathOk(v)).toBe(true);
    for (const v of ['/my%20script', '//a', '/a//b', '/a/../b', '/./a', '/a/..;v=1/b', '/é', `/${'a'.repeat(512)}`]) expect(pathOk(v)).toBe(false);
  });
  it('knows the ports of built-in programs, 8501 and 5601 among them, and no other', () => {
    for (const p of [77, 500, 3998, 4000, 4099, 4501, 4550, 5601, 5650, 8501, 8550, 12001, 13999, 23333, 30000, 39999, 60001, 65535]) expect(portReserved(p)).toBe(true);
    for (const p of [80, 443, 3000, 4100, 4500, 4551, 5173, 5600, 5651, 8000, 8080, 8443, 8500, 8551, 12000, 14000, 29999, 40000, 60000]) expect(portReserved(p)).toBe(false);
    const fake = (p: number) => RESERVED_PORTS.some(([from, to]) => p >= from && p <= to);
    expect(Array.from({ length: 65535 }, (_, i) => i + 1).filter((p) => fake(p) !== portReserved(p))).toEqual([]);
  });
  it('a picked app keeps its port on a computer where nothing listens on it', () => {
    const picked = pickIn(draftOf({ protocol: 'http', port: 3000 }), '8080');
    expect(targetOfDraft(picked, [app(3000), app(8080)])).toEqual({ protocol: 'http', port: 8080 });
    expect(targetOfDraft(picked, [])).toEqual({ protocol: 'http', port: 8080 });
    expect(pickIn(picked, 'script').port).toBe('8080');
    expect([opensReading(picked, true), opensReading(picked, false), opensReading(pickIn(picked, 'port'), true)]).toEqual([true, false, false]);
  });
  it('never starts with an app on such a port, but keeps one an address already has', () => {
    expect(pickedOf(EMPTY_DRAFT, [app(8501), app(3000)])).toBe('3000');
    expect(pickedOf(EMPTY_DRAFT, [app(8501)])).toBe('port');
    expect(pickedOf(draftOf({ protocol: 'http', port: 8501 }), [app(8501)])).toBe('8501');
  });
  it('names one target one way', () => {
    expect(targetKey({ protocol: 'http', port: 3000 })).not.toBe(targetKey({ protocol: 'https', port: 3000 }));
  });
});

describe('what is sent', () => {
  it('a change sends only what changed, and taking it off its computer sends null', () => {
    expect(table.changes.update.input({ id: ID, host: 'h', set: { computerId: null } }).body).toEqual({ computer_id: null });
    expect(table.changes.update.input({ id: ID, host: 'h', set: { enabled: false } }).body).toEqual({ enabled: false });
  });
  it('a create always carries its key and its name', () => {
    const sent = table.changes.create.input({ computerId: HERE, target: { protocol: 'exec', path: '/hello' }, domain: 'link.example', label: 'my-shop', key: 'k-1', press: 'p-1' });
    expect(sent).toEqual({ idem: 'k-1', body: { computer_id: HERE, target: { protocol: 'exec', path: '/hello' }, domain: 'link.example', label: 'my-shop' } });
  });
});

describe('a change whose answer was lost', () => {
  const page = (rows: unknown[], o: { computer?: string | null; cursor?: string | null; next?: string | null } = {}) =>
    ({ ...pageOf({ data: { addresses: rows, next_cursor: o.next ?? null } }), computer: o.computer ?? null, cursor: o.cursor ?? null });
  const add = { op: 'add', p: 'p-1', d:'link.example', l: 'my-shop', c: HERE, pr: 'http', at: 3000 };
  it('a create: the list has its name', () => {
    expect(proves(add, [[page([raw()])]])).toBe('applied');
    expect(proves(add, [[page([])]])).toBeUndefined();
  });
  it('one computer\'s list proves what it shows, never that an address is gone', () => {
    const here = { computer: HERE };
    expect(proves(add, [[page([raw()], here)]])).toBe('applied');
    expect(proves({ op: 'set', a: ID, h: 'h', on: false }, [[page([raw({ state: 'off', state_reason: 'owner', enabled: false })], here)]])).toBe('applied');
    expect(proves({ op: 'remove', a: ID, h: 'h' }, [[page([], here)]])).toBeUndefined();
  });
  it('the address read by itself proves its own change, on no page of the list too', () => {
    const off = { op: 'set', a: ID, h: 'h', on: false };
    const now = addressOf(raw({ state: 'off', state_reason: 'owner', enabled: false }));
    expect(proves(off, [[page([], { next: 'c2' })], [now]])).toBe('applied');
    expect(proves({ ...off, a: `ad_${'2'.repeat(24)}` }, [[page([], { next: 'c2' })], [now]])).toBeUndefined();
    // Gone, but which one is not said; and one that still reads is not deleted, whatever the list says.
    expect(proves({ op: 'remove', a: ID, h: 'h' }, [[page([], { next: 'c2' })], [null]])).toBeUndefined();
    expect(proves({ op: 'remove', a: ID, h: 'h' }, [[page([])], [now]])).toBeUndefined();
  });
  it('a delete: only the whole list without it', () => {
    const gone = { op: 'remove', a: ID, h: 'h' };
    expect(proves(gone, [[page([])]])).toBe('applied');
    expect(proves(gone, [[page([], { next: 'c2' })]])).toBeUndefined();
    expect(proves(gone, [[page([], { next: 'c2' }), page([raw()], { cursor: 'c2' })]])).toBeUndefined();
    expect(proves(gone, [[page([], { next: 'c2' }), page([], { cursor: 'c2' })]])).toBe('applied');
  });
  it('a change: everything that was sent shows', () => {
    const set = { op: 'set', a: ID, h: 'h', t: 'http:3000', c: HERE };
    expect(proves(set, [[page([raw()])]])).toBe('applied');
    expect(proves(set, [[page([raw({ computer_id: THERE })])]])).toBeUndefined();
    expect(proves({ op: 'set', a: ID, h: 'h', on: false }, [[page([raw()])]])).toBeUndefined();
    expect(proves({ op: 'set', a: ID, h: 'h', c: null }, [[page([raw({ state: 'detached', computer_id: null })])]])).toBe('applied');
  });
  it('a move taken back: no move, on the computer it came from', () => {
    const back = { op: 'cancel', a: ID, h: 'h', from: THERE };
    expect(proves(back, [[page([raw({ computer_id: THERE })])]])).toBe('applied');
    expect(proves(back, [[page([raw({ move: move('preparing') })])]])).toBeUndefined();
    expect(proves({ ...back, from: null }, [[page([raw()])]])).toBeUndefined();
  });
  it('every refusal of a repeated create either ends it or can go away by itself', () => {
    // A wait, room that comes back, or a computer that gets ready: the same create can go through then.
    const later = [
      'RATE_LIMIT_EXCEEDED', 'WRITE_SLOWDOWN', 'ADDRESS_CHANGE_LIMIT', 'ADDRESS_LIMIT_REACHED', 'ADDRESSES_DISABLED', 'ADDRESS_DOMAIN_FULL',
      'ADDRESS_NAME_GENERATION_FAILED', 'ADDRESS_COMPUTER_NOT_READY', 'SUBSERVER_DORMANT',
    ];
    expect([...REPEAT_OVER, ...later].sort()).toEqual([...new Set(addressRoutes.create.codes)].sort());
  });
});
