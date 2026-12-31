// Vitest: what the address of "Get a server" says, which offer leads for which need, and where a purchase returns to.
import { describe, expect, it } from 'vitest';
import { links } from '../links';
import { listings } from '../servers/fixtures';
import { afterBuying, askHref, type Choices, closeTo, leadOf, machinesShown, missingIn, openHref, othersOf, type Pick, pickText, readAsk, readPick, replaced, shownOf, upGone, withRegion } from './offers.pure';

const read = (href: string) => readAsk(Object.fromEntries(new URLSearchParams(href.slice(href.indexOf('?')))));
const choices: Choices = { plan: 'plus', plans: ['plus', 'pro'], ups: ['pro'], upSub: 'sub1', machines: listings };

describe('the address', () => {
  it('opens nothing without ?get, and an unknown need opens it for a server as such', () => {
    expect(readAsk({ view: 'plans' })).toBeNull();
    expect(readAsk({ get: 'what' })?.need).toBe('servers');
  });

  it('keeps every choice there and back', () => {
    const ask = { need: 'ai', from: '/computers?sel=a&tab=b', sub: 's1', step: 'machines', pick: { kind: 'up', sub: 's1', plan: 'plan.v1' }, city: 'fsn1', months: 12, days: 90 } as const;
    expect(read(askHref(ask))).toEqual(ask);
  });

  it('a page opens it on one certain thing: a plan, a larger plan, a machine, or a need alone', () => {
    const base = { need: 'servers', from: '/billing?view=plans&q=nvme', sub: null, step: 'offer', city: null, months: null, days: null };
    const from = base.from;
    // Chosen before: the window shows that one thing alone.
    const one = { ...base, only: true };
    expect(read(openHref({ kind: 'plan', plan: 'p1' }, { from, city: 'sg-sin', months: 12 }))).toEqual({ ...one, pick: { kind: 'plan', plan: 'p1' }, city: 'sg-sin', months: 12 });
    expect(read(openHref({ kind: 'machine', id: 'l07' }, { from, days: 90 }))).toEqual({ ...one, pick: { kind: 'machine', id: 'l07' }, days: 90 });
    expect(read(openHref({ kind: 'up', sub: 's1', plan: 'p2' }, { from }))).toEqual({ ...one, sub: 's1', pick: { kind: 'up', sub: 's1', plan: 'p2' } });
    expect(read(openHref('vm', { from }))).toEqual({ ...base, need: 'vm', pick: null });
  });

  it('takes no way back out of the Hub', () => {
    expect(readAsk({ get: 'room', from: '//elsewhere.example' })?.from).toBeNull();
    expect(readAsk({ get: 'room', from: 'https://elsewhere.example' })?.from).toBeNull();
  });

  it('reads no pick from half a pick', () => {
    for (const v of [undefined, '', 'plan', 'plan.', 'up.s1', 'up..x', 'other.x']) expect(readPick(v)).toBeNull();
  });
});

describe('what leads', () => {
  it('a new server for a computer with no room, the larger plan for more AI, the cheapest machine for virtual machines', () => {
    expect(leadOf('room', choices)).toEqual({ kind: 'plan', plan: 'plus' });
    expect(leadOf('ai', choices)).toEqual({ kind: 'up', sub: 'sub1', plan: 'pro' });
    expect(leadOf('vm', choices)).toEqual({ kind: 'machine', id: 'l06' });
  });

  it('never offers a plan for virtual machines, also when the address asks for one', () => {
    expect(leadOf('vm', { ...choices, machines: [] })).toBeNull();
    expect(shownOf('vm', { kind: 'plan', plan: 'plus' }, choices)).toEqual({ kind: 'machine', id: 'l06' });
    expect(othersOf('vm', { kind: 'machine', id: 'l01' }, choices).map(pickText)).toEqual(['machine.l06']);
  });

  it('an asked machine that is not for sale, or a plan that left the catalogue, gives way to the lead', () => {
    expect(shownOf('servers', { kind: 'machine', id: 'u01' }, choices)).toEqual({ kind: 'plan', plan: 'plus' });
    expect(shownOf('servers', { kind: 'plan', plan: 'gone' }, choices)).toEqual({ kind: 'plan', plan: 'plus' });
  });

  it('an upgrade whose plan is gone leads with the same server\'s next one; without any, or for another server, a new one leads', () => {
    const asked = { kind: 'up', sub: 'sub1', plan: 'gone' } as const;
    expect([shownOf('servers', asked, choices), upGone(asked, choices)]).toEqual([{ kind: 'up', sub: 'sub1', plan: 'pro' }, true]);
    expect([shownOf('servers', asked, { ...choices, ups: [] }), upGone(asked, { ...choices, ups: [] })]).toEqual([{ kind: 'plan', plan: 'plus' }, false]);
    expect(upGone({ ...asked, sub: 'sub2' }, choices)).toBe(false);
    expect(upGone({ ...asked, plan: 'pro' }, choices)).toBe(false);
  });

  it('whatever was picked and is not what stands there counts as replaced, and names the list that may be unread', () => {
    const seen = (asked: Pick | null, c: Choices = choices) => { const shown = shownOf('servers', asked, c); return [replaced(asked, shown), missingIn(asked, shown)]; };
    expect(seen(null)).toEqual([false, null]);
    expect(seen({ kind: 'plan', plan: 'pro' })).toEqual([false, null]);
    expect(seen({ kind: 'plan', plan: 'gone' })).toEqual([true, 'plans']);
    expect(seen({ kind: 'machine', id: 'u01' })).toEqual([true, 'machines']);
    expect(seen({ kind: 'up', sub: 'sub1', plan: 'gone' })).toEqual([true, 'servers']);
    expect(seen({ kind: 'up', sub: 'sub1', plan: 'gone' }, { ...choices, ups: [] })).toEqual([true, 'servers']);
    expect(seen({ kind: 'up', sub: 'sub2', plan: 'pro' })).toEqual([true, 'servers']);
    // Nothing at all to show in its place: there is no other offer to speak of, but the list may be unread.
    expect(seen({ kind: 'machine', id: 'u01' }, { plan: null, plans: [], ups: [], upSub: null, machines: [] })).toEqual([false, 'machines']);
  });

  it('the other ways never repeat the one shown', () => {
    expect(othersOf('room', { kind: 'plan', plan: 'plus' }, choices).map(pickText)).toEqual(['plan.pro', 'up.sub1.pro']);
    expect(othersOf('room', { kind: 'plan', plan: 'pro' }, choices).map(pickText)).toEqual(['plan.plus', 'up.sub1.pro']);
  });
});

describe('the way on', () => {
  it('a finished purchase returns to the page the window was opened from, never to the window', () => {
    const base = { need: 'room', sub: null, step: 'offer', pick: null, city: null, months: null, days: null } as const;
    expect(afterBuying(askHref({ ...base, from: '/computers' }))).toBe('/computers');
    expect(afterBuying(askHref({ ...base, from: null }))).toBe('/plans');
    // A purchase begun before the plans had a page of their own.
    expect(afterBuying('/billing?view=plans&get=room&from=%2Fcomputers')).toBe('/computers');
    expect(afterBuying('/billing?view=plans&get=room')).toBe('/plans');
    expect(afterBuying('/billing?view=wallet')).toBe('/billing?view=wallet');
    expect(afterBuying('/computers')).toBe('/computers');
    expect(afterBuying(null)).toBeNull();
  });

  it('closing without buying leads to Plans at what it was about, whatever page it was opened from', () => {
    expect(closeTo('/computers', { plan: 'p1' })).toBe('/plans#plan-p1');
    expect(closeTo('/billing?view=wallet', { plan: 'p1' })).toBe('/plans#plan-p1');
    expect(closeTo('/computers', { machine: true })).toBe('/plans#machines');
    expect(closeTo(null, {})).toBe('/plans#plans');
    // Plans as it stood, and the terminal's own list of machines.
    expect(closeTo('/plans?sel=l01', { machine: true })).toBe('/plans?sel=l01');
    expect(closeTo('/billing?view=servers&sel=l01', { machine: true })).toBe('/billing?view=servers&sel=l01');
  });

  it('a server asked for in general is Plans without a window; a server to make larger opens it', () => {
    expect(links.getServer('servers', { from: '/computers' })).toBe('/plans#plans');
    expect(links.getServer('ai')).toBe('/plans#plans');
    expect(links.getServer('vm')).toBe('/plans#machines');
    expect(read(links.getServer('servers', { from: '/computers', sub: 's1' }))).toMatchObject({ sub: 's1', from: '/computers' });
  });

  it('the checkout link names the city only when one was chosen', () => {
    expect(withRegion('/billing?checkout=buy', null)).toBe('/billing?checkout=buy');
    expect(withRegion('/billing?checkout=buy', 'fsn1')).toBe('/billing?checkout=buy&region=fsn1');
  });
});

describe('the machines', () => {
  const o = { country: '', now: false, sort: 'price' } as const;
  it('the cheapest first, one that is not for sale last', () => {
    const ids = machinesShown(listings, o).map((l) => l.id);
    expect(ids[0]).toBe('l06');
    expect(ids.at(-1)).toBe('u01');
    expect(ids).toHaveLength(listings.length);
  });
  it('by country, and only what is ready', () => {
    expect(machinesShown(listings, { ...o, country: 'JP' }).every((l) => l.country === 'JP')).toBe(true);
    expect(machinesShown(listings, { ...o, now: true }).every((l) => l.kind === 'stock' && l.terms.length > 0)).toBe(true);
  });
});
