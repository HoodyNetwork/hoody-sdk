// Vitest: an older link (?computer=name.last4) on Bots, whose own list is the first page of the realm's computers. The one match there
// filters the list only once every page is read and holds no second one; before, the first match was taken at once, so the page showed
// another computer's Bots. The realm's list here is the containers answer; the page's own computers are its fixture's.
import { answers, computerSel, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shell from '@shell/strings.en.json';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => { await import('./view'); }, 30000);

const wire = fixtureWorld.computers[0]!;
const ATLAS = { ...wire, id: 'c-atlas', name: 'atlas' };
const TWIN = { ...wire, id: 'd-atlas', name: 'atlas' };
const OTHER = { ...wire, id: 'f'.repeat(24), name: 'other' };
const list = (first: readonly unknown[], second: readonly unknown[], fail = false): FixtureRule =>
  reply(containersRoute, (r) => {
    const n = Number(r.query.page ?? 1);
    if (n === 2 && fail) return answers.refused(500, 'SERVER_ERROR');
    return answers.ok({ data: { computers: n === 2 ? second : first, pagination: { totalPages: 2 } } });
  }, { when: (r) => r.query.include_expired !== 'true' });
const LONG = { timeout: 15000 };
const param = (r: { router: { state: { location: { search: unknown } } } }) => (r.router.state.location.search as Record<string, string | undefined>).computer;
const open = (rule: FixtureRule, computer = 'atlas.tlas') => renderPage(page, { path: `/bots?computer=${computer}`, rules: [rule] });

describe('bots: an older computer link while the realm has more computers', () => {
  it('no second match on any page: that computer\'s Bots, and the address carries its id', async () => {
    const r = await open(list([ATLAS], [OTHER]));
    await waitFor(() => expect(param(r)).toBe('c-atlas'), LONG);
    expect(await within(await screen.findByRole('table', { name: strings.title }, LONG)).findByRole('row', { name: /Chief/ }, LONG)).toBeInTheDocument();
  }, 40000);

  it('a second match on a later page: no Bots are listed, both computers are shown and the person picks', async () => {
    const r = await open(list([ATLAS], [TWIN]));
    expect(await screen.findByText(shell['lc.pick.body'], undefined, LONG)).toBeInTheDocument();
    // The second one is not among the computers whose Bots this page lists: its link opens it on Computers.
    expect(screen.getAllByRole('link', { name: 'atlas' }).map((a) => decodeURIComponent(a.getAttribute('href') ?? ''))).toEqual([`#/bots?computer=${computerSel(ATLAS)}`, `#/computers?sel=${computerSel(TWIN)}`]);
    expect(screen.queryByText('Chief')).toBeNull();
    expect(param(r)).toBe('atlas.tlas');
  }, 40000);

  it('a later page cannot be read: the one match is offered, never taken', async () => {
    const r = await open(list([ATLAS], [OTHER], true));
    expect(await screen.findByText(shell['lc.pick.partial'], undefined, LONG)).toBeInTheDocument();
    expect(param(r)).toBe('atlas.tlas');
  }, 40000);

  it('a link of now names its computer for certain and waits for no page', async () => {
    const r = await open(list([ATLAS], [TWIN], true), computerSel(ATLAS));
    await waitFor(() => expect(param(r)).toBe('c-atlas'), LONG);
  }, 40000);
});
