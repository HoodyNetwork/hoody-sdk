// The default computer's guards beyond the first pass: the guided delete judges only an answer read for its own
// opening; Delete on a live default is never the plain delete, also while whose it is is not known; a refused typed
// delete reads the default state again (and, from the guided flow, goes back to it before any further confirmation);
// a lost make-default is proved by reading back, never sent again; a default the caller can't see is repaired with
// copy that names no computer. Fixtures answer the API's own shape (the default row is eligible with no reason).
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { answers, containersRoute, refreshFresh, reply, type FixtureRule } from '@core';
import type * as Core from '@core';
import type * as Kit from '@kit';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { cardOf as rowOf, menuOf } from './cards.testing';
import { computers, defaultRules, defaultSends, ownedBy, projectsLate, removeSends, resetFixtureServer, type DefaultWorld } from './fixtures';
import type { Computer } from './types';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ account: true, toasts: [] as string[] }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return {
    ...core,
    useCan: (right: string) => (right === 'account' ? gate.account : core.useCan(right as never)),
  };
});
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, showToast: (c: { title: string }) => (gate.toasts.push(c.title), 'toast') };
});

const id = (name: string) => computers.find((c) => c.name === name)!.id;
const CEDAR = id('cedar');
const show = (w: Partial<DefaultWorld> = {}, o: { rows?: readonly Computer[]; rules?: FixtureRule[]; realm?: string } = {}) =>
  renderPage(page, { path: '/computers', ...(o.realm === 'none' ? {} : { realm: o.realm ?? 'all' }), rules: [...(o.rules ?? []), ...defaultRules({ defaultId: CEDAR, ...w }, o.rows)] });
const guidedName = (name: string) => interpolate(strings['gdel.title'], { name });
const typedName = (name: string) => interpolate(strings['delete.title'], { name });
const pressDelete = async (name: string) => {
  const menu = await menuOf(name);
  const item = within(menu).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
  await userEvent.click(item);
  return item;
};
const makeDefault = async (name: string) => {
  const item = await within(await menuOf(name)).findByRole('menuitem', { name: strings['menu.makeDefault'] }, { timeout: 8000 });
  await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(item);
  return screen.findByRole('alertdialog', { name: interpolate(strings['mkdef.title'], { name }) }, { timeout: 8000 });
};
const typeAndDelete = async (name: string) => {
  const del = await screen.findByRole('alertdialog', { name: typedName(name) }, { timeout: 8000 });
  await userEvent.type(within(del).getByRole('textbox', { name: `Type ${name} to confirm` }), name);
  await userEvent.click(within(del).getByRole('button', { name: strings['delete.go'] }));
  return del;
};
const badge = async (name: string) => within(await rowOf(name)).queryByText(strings['default.chip']);

beforeEach(() => {
  resetFixtureServer();
  gate.account = true;
  gate.toasts.length = 0;
});

describe('the guided delete judges only an answer of its own opening', () => {
  it('reopened on the same computer after a finished flow: a fresh read, never the typed delete from the old answer', async () => {
    await show();
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    // The flow finished: cedar is free, the typed delete opened. The person cancels it.
    const del = await screen.findByRole('alertdialog', { name: typedName('cedar') }, { timeout: 8000 });
    await userEvent.click(within(del).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    // cedar is made the default again; its Delete is the guided one again.
    await userEvent.click(within(await makeDefault('cedar')).getByRole('button', { name: strings['mkdef.go'] }));
    await waitFor(async () => expect(await badge('cedar')).not.toBeNull(), { timeout: 8000 });
    await pressDelete('cedar');
    const again = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    expect(screen.queryByRole('alertdialog', { name: typedName('cedar') })).toBeNull();
    await within(again).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    expect(screen.queryByRole('alertdialog', { name: typedName('cedar') })).toBeNull();
    expect(removeSends).toEqual([]);
  }, 60000);

  it('opened on another computer that became the default meanwhile: never judged from the earlier computer\'s answer', async () => {
    await show();
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await within(d).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    await userEvent.click(within(d).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: guidedName('cedar') })).toBeNull());
    // atlas becomes the default (here, as another tab would); that earlier answer said atlas was not the default.
    await userEvent.click(within(await makeDefault('atlas')).getByRole('button', { name: strings['mkdef.go'] }));
    await waitFor(async () => expect(await badge('atlas')).not.toBeNull(), { timeout: 8000 });
    await pressDelete('atlas');
    const g = await screen.findByRole('dialog', { name: guidedName('atlas') }, { timeout: 8000 });
    await within(g).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    expect(screen.queryByRole('alertdialog', { name: typedName('atlas') })).toBeNull();
  }, 60000);
});

describe('Delete on a live default is never the plain delete', () => {
  it('while the projects are not read yet: Delete is off, saying it is still checking', async () => {
    await show({}, { rules: [projectsLate()] });
    const menu = await menuOf('cedar');
    const del = within(menu).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveAccessibleDescription(strings['default.deleteChecking']);
    await userEvent.click(del);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog', { name: guidedName('cedar') })).toBeNull();
    // A computer that is not the default deletes as before.
    await userEvent.keyboard('{Escape}');
    const plain = within(await menuOf('atlas')).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
    expect(plain).not.toHaveAttribute('aria-disabled', 'true');
  }, 30000);

  it.each([
    ['a key session', false, 'all'],
    ['a realm view', true, 'none'],
  ] as const)('in %s with the projects not read yet: off with where to go (the place is judged first)', async (_n, account, realm) => {
    gate.account = account;
    await show({}, { rules: [projectsLate()], realm });
    const del = within(await menuOf('cedar')).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveAccessibleDescription(strings['default.deleteElsewhere']);
    expect(defaultSends.candidates).toBe(0);
  }, 30000);

  it('another account\'s default (a member\'s view): no badge, Delete off with whose it is', async () => {
    await show({}, { rules: [ownedBy('f'.repeat(24), 0)] });
    expect(await badge('cedar')).toBeNull();
    const del = within(await menuOf('cedar')).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveAccessibleDescription(strings['default.deleteNotYours']);
  }, 30000);
});

describe('a refused typed delete reads the default state again', () => {
  it('from the guided flow, a 409 LAST_COMPUTER_ON_FREE_SERVER goes back to a fresh guided read that stops: no switch, no delete', async () => {
    // The DELETE's refusal is what the next read shows too (delete_blocked), as the API's own state would.
    await show({ remove: answers.refused(409, 'LAST_COMPUTER_ON_FREE_SERVER'), onRemove: { blocks: 'LAST_COMPUTER_ON_FREE_SERVER' } });
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    const before = defaultSends.candidates;
    await typeAndDelete('cedar');
    const back = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    // The fresh read's own step (stop, read for this opening), not only the refusal's words carried over.
    const stop = `${interpolate(strings['gdel.noDelete'], { name: 'cedar' })} ${strings['delblock.LAST_COMPUTER_ON_FREE_SERVER']}`;
    await waitFor(() => expect(back).toHaveTextContent(stop), { timeout: 8000 });
    expect(defaultSends.candidates).toBeGreaterThan(before);
    // Said once, in the read's own words: the refusal's copy of the same sentence is not put in front of it.
    expect(back.textContent?.split(strings['delblock.LAST_COMPUTER_ON_FREE_SERVER']).length).toBe(2);
    expect(within(back).queryByRole('button', { name: strings['gdel.continue'] })).toBeNull();
    expect(within(back).queryByRole('button', { name: strings['gdel.go'] })).toBeNull();
    expect(within(back).queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('alertdialog', { name: typedName('cedar') })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Type cedar to confirm' })).toBeNull();
    expect(removeSends.map((x) => x.id)).toEqual([CEDAR]);
  }, 60000);

  it('from the guided flow, a 403 COMPUTER_IS_DEFAULT: the refusal leads until the next switch answers, then only the read speaks', async () => {
    // Another tab made cedar the default again before its typed delete was sent.
    await show({ remove: answers.refused(403, 'COMPUTER_IS_DEFAULT'), onRemove: { defaultTo: true } });
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    await typeAndDelete('cedar');
    const back = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await within(back).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    expect(back).toHaveTextContent(`${strings['delete.isDefault']} ${strings['gdel.lede']}`);
    await userEvent.click(within(back).getByRole('button', { name: strings['gdel.go'] }));
    await waitFor(() => expect(back).toHaveTextContent(interpolate(strings['gdel.free'], { name: 'cedar' })), { timeout: 8000 });
    expect(back).not.toHaveTextContent(strings['delete.isDefault']);
    expect(within(back).getByRole('button', { name: strings['gdel.continue'] })).toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
  }, 60000);

  it('from the guided flow, any other 409: the fresh read asks before opening the typed delete again', async () => {
    await show({ remove: answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS') });
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    await typeAndDelete('cedar');
    const back = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await waitFor(() => expect(back).toHaveTextContent(`${strings['delete.changed']} ${interpolate(strings['gdel.free'], { name: 'cedar' })}`), { timeout: 8000 });
    expect(screen.queryByRole('alertdialog', { name: typedName('cedar') })).toBeNull();
    await userEvent.click(within(back).getByRole('button', { name: strings['gdel.continue'] }));
    expect(await screen.findByRole('alertdialog', { name: typedName('cedar') }, { timeout: 8000 })).toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
  }, 60000);

  it('a plain typed delete refused with COMPUTER_IS_DEFAULT is disarmed; a second press sends nothing; Delete is gated again', async () => {
    // Another tab made atlas the default after its plain typed delete opened.
    await show({ remove: answers.refused(403, 'COMPUTER_IS_DEFAULT'), onRemove: { defaultTo: true } });
    await rowOf('atlas');
    await waitFor(() => expect(defaultSends.candidates).toBeGreaterThan(0));
    await pressDelete('atlas');
    const before = defaultSends.candidates;
    const del = await typeAndDelete('atlas');
    expect(await screen.findByText(strings['delete.isDefault'], {}, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(defaultSends.candidates).toBeGreaterThan(before), { timeout: 8000 });
    // Disarmed: no typed name, no armed Delete; pressing what is left sends nothing more.
    const go = within(del).queryByRole('button', { name: strings['delete.go'] });
    if (go) await userEvent.click(go);
    expect(screen.queryByRole('textbox', { name: 'Type atlas to confirm' })).toBeNull();
    expect(removeSends.map((x) => x.id)).toEqual([id('atlas')]);
    const refused = await screen.findByRole('dialog', { name: typedName('atlas') });
    await userEvent.click(within(refused).getAllByRole('button', { name: strings['gdel.close'] })[0]!);
    // The list now shows atlas as the default: Delete is the guided one, never the plain confirm again.
    await waitFor(async () => expect(await badge('atlas')).not.toBeNull(), { timeout: 8000 });
    await pressDelete('atlas');
    expect(await screen.findByRole('dialog', { name: guidedName('atlas') }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: typedName('atlas') })).toBeNull();
    expect(removeSends).toHaveLength(1);
  }, 60000);

  it('a refusal re-reads every page of the list, not only the first', async () => {
    // Of many computers a card gets its menu once it is in sight, and here nothing is ever in sight by itself: all of them are.
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private readonly told: IntersectionObserverCallback) {}
      observe(el: Element) { this.told([{ isIntersecting: true, target: el } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
      unobserve() {}
      disconnect() {}
      takeRecords() { return []; }
    });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    // Two pages: the sample computers first, then more until the first page is full, and one on the second page.
    const more = Array.from({ length: 101 - computers.length }, (_, i) => ({ ...computers[0]!, id: `ab${String(i).padStart(22, '0')}`, name: `more-${i}` }));
    const rows = [...computers, ...more].map((c) => ({ ...c, is_default: c.id === CEDAR }));
    const reads = { 1: 0, 2: 0 };
    const paged = reply(containersRoute, (r) => {
      const n = String(r.query.page ?? 1) === '2' ? 2 : 1;
      reads[n] += 1;
      return answers.ok({ data: { computers: n === 1 ? rows.slice(0, 100) : rows.slice(100), pagination: { page: n, limit: 100, total: rows.length, totalPages: 2 } } });
    }, { when: (r) => r.query.include_expired !== 'true' });
    await show({ remove: answers.refused(409, 'LAST_COMPUTER_ON_FREE_SERVER') }, { rules: [paged] });
    await pressDelete('atlas');
    await waitFor(() => expect(reads[2]).toBeGreaterThan(0), { timeout: 8000 });
    const before = { ...reads };
    await typeAndDelete('atlas');
    for (const n of [1, 2] as const) await waitFor(() => expect(reads[n]).toBeGreaterThan(before[n]), { timeout: 8000 });
  }, 30000);
});

describe('the guided read is this opening\'s own', () => {
  it('a closed opening leaves no read behind: a make-default read-back re-reads no closed opening\'s key', async () => {
    await show();
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await within(d).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    await userEvent.click(within(d).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: guidedName('cedar') })).toBeNull());
    // What a held make-default's Check again runs: core re-reads every cached entry of its reads (refreshFresh).
    const back = await refreshFresh((k) => k.includes('defaultCandidates'));
    expect(back.answers.length).toBeGreaterThan(0);
    expect(back.answers.filter((a) => JSON.stringify(a.key).includes('"opening"'))).toEqual([]);
  }, 30000);

  it('a menu read still out, sent before cedar became the default and saying it is free, never opens the typed delete', async () => {
    // The page's first candidates read answers late, as if atlas were still the default (cedar free).
    await show({ staleFirst: { defaultId: id('atlas'), delayMs: 1500 } });
    await rowOf('cedar');
    await waitFor(() => expect(defaultSends.candidates).toBe(1));
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await within(d).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    // Past the stale answer's arrival: still the pick, never the typed delete.
    await new Promise((r) => setTimeout(r, 2000));
    expect(screen.queryByRole('alertdialog', { name: typedName('cedar') })).toBeNull();
    expect(within(d).getByRole('radiogroup', { name: strings['gdel.pick'] })).toBeInTheDocument();
  }, 30000);

});

describe('a lost make-default is proved by reading back, never sent again', () => {
  it('the confirm: held, Check again proves it, the badge moves; one send', async () => {
    await show({ make: [{ answer: answers.lost(), applies: true }] });
    const ask = await makeDefault('fjord');
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    expect(await within(ask).findByText(interpolate(strings['held.makeDefault'], { name: 'fjord' }), {}, { timeout: 8000 })).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: strings['held.check'] }));
    await waitFor(async () => expect(await badge('fjord')).not.toBeNull(), { timeout: 8000 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 8000 });
    expect(defaultSends.make).toEqual([id('fjord')]);
  }, 30000);

  it('the guided delete: held, Check again proves it, then the typed delete; one send', async () => {
    await show({ make: [{ answer: answers.lost(), applies: true }] });
    await pressDelete('cedar');
    const d = await screen.findByRole('dialog', { name: guidedName('cedar') }, { timeout: 8000 });
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    await userEvent.click(await within(d).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 }));
    expect(await screen.findByRole('alertdialog', { name: typedName('cedar') }, { timeout: 8000 })).toBeInTheDocument();
    expect(defaultSends.make).toEqual([id('atlas')]);
    expect(removeSends).toEqual([]);
  }, 30000);
});

describe('a default the caller can\'t see (current_default null)', () => {
  it('Make default repairs it: the copy names no other computer, the badge lands', async () => {
    await show({}, { rows: computers.filter((c) => c.id !== CEDAR) });
    const ask = await makeDefault('atlas');
    expect(ask).toHaveTextContent(interpolate(strings['mkdef.bodyNone'], { name: 'atlas' }));
    expect(ask).not.toHaveTextContent('stops being the default');
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    await waitFor(async () => expect(await badge('atlas')).not.toBeNull(), { timeout: 8000 });
    expect(defaultSends.make).toEqual([id('atlas')]);
    expect(gate.toasts).toEqual([interpolate(strings['mkdef.done'], { name: 'atlas' })]);
  }, 30000);
});
