// Two computers with one name and the same last four characters of their ids. Before, both rows had one id (name.last4): a press on
// the second opened the first, and ticking one ticked both, so a bulk Stop went to both. The full id decides now; a link from
// before that fits both shows both and the person picks.
import { answers, containersRoute, reply, type FixtureRule } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shell from '@shell/strings.en.json';
import { startPicking } from './cards.testing';
import { computers } from './fixtures';
import { findByHandle, handleOf, pickByHandle, selOf } from './logic';
import page from './page';
import type * as OpsModule from './parts/ops';
import strings from './strings.en.json';
import type { Computer } from './types';

const runs = vi.hoisted(() => [] as [string, string][]);
vi.mock('./parts/ops', async (orig) => {
  const m = await orig<typeof OpsModule>();
  return {
    ...m,
    useLifecycleOps: (reload: () => Promise<unknown>) => {
      const o = m.useLifecycleOps(reload);
      return { ...o, run: (c: Computer, op: Parameters<typeof o.run>[1]) => { runs.push([c.id, op]); return o.run(c, op); } };
    },
  };
});

const A = computers.find((c) => c.name === 'borealis')!;
const B: Computer = { ...A, id: `${'d'.repeat(20)}${A.id.slice(-4)}` };
const both: FixtureRule = reply(containersRoute, answers.ok({ data: { computers: [A, B, computers.find((c) => c.name === 'atlas')!], pagination: { totalPages: 1 } } }), { when: (r) => r.query.include_expired !== 'true' });
const LONG = { timeout: 20000 };
const rowOf = (c: Computer) => [...document.querySelectorAll<HTMLElement>('[data-row-id]')].find((r) => r.dataset.rowId === selOf(c) && r.tagName !== 'ARTICLE' && !r.querySelector('article'));

async function openList() {
  const r = await renderPage(page, { path: '/computers', rules: [both] });
  await screen.findAllByText(A.name, {}, LONG);
  await userEvent.click(screen.getByRole('radio', { name: /^List$/i }));
  await waitFor(() => { expect(rowOf(A)).toBeTruthy(); expect(rowOf(B)).toBeTruthy(); }, LONG);
  return r;
}

beforeEach(() => { runs.length = 0; });

describe('computers: two with one name and the same last four characters', () => {
  it.each([['the first', A], ['the second', B]])('a press on %s opens that one', async (_which, c) => {
    const r = await openList();
    await userEvent.click(within(rowOf(c)!).getAllByText(c.name)[0]!);
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ sel: selOf(c) }));
  }, 60000);

  it('ticking the second ticks it alone, and a bulk Stop goes to it alone', async () => {
    await openList();
    await startPicking();
    await userEvent.click(within(rowOf(B)!).getByRole('checkbox'));
    expect(within(rowOf(B)!).getByRole('checkbox')).toBeChecked();
    expect(within(rowOf(A)!).getByRole('checkbox')).not.toBeChecked();
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.stop'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['menu.stop'] }));
    expect(runs).toEqual([[B.id, 'stop']]);
  }, 60000);

  it('a link from before that fits both: both are shown, and the one picked opens on the link\'s tab', async () => {
    const r = await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(B))}&tab=ports`, rules: [both] });
    expect(await screen.findByRole('heading', { name: shell['lc.pick.title'] }, LONG)).toBeInTheDocument();
    const link = screen.getAllByRole('link').find((l) => decodeURIComponent(l.getAttribute('href') ?? '').includes(selOf(B)) && (l.getAttribute('href') ?? '').includes('tab=ports'));
    expect(link).toBeTruthy();
    await act(async () => { await userEvent.click(link!); });
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ sel: selOf(B), tab: 'programs' })); // where the ports stand now
    expect(await screen.findByRole('heading', { name: B.name }, LONG)).toBeInTheDocument();
  }, 60000);
});

describe('computers: a link from before in a list of several pages', () => {
  const pages = (second: () => ReturnType<typeof answers.ok>): FixtureRule =>
    reply(containersRoute, (r) => (Number(r.query.page ?? 1) === 2 ? second() : answers.ok({ data: { computers: [A], pagination: { totalPages: 2 } } })), { when: (r) => r.query.include_expired !== 'true' });
  const path = `/computers?sel=${encodeURIComponent(handleOf(A))}`;

  it('every page read, one match: it opens, nothing is asked', async () => {
    const r = await renderPage(page, { path, rules: [pages(() => answers.ok({ data: { computers: [computers.find((c) => c.name === 'atlas')!], pagination: { totalPages: 2 } } }))] });
    expect(await screen.findByRole('heading', { name: A.name }, LONG)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: shell['lc.pick.title'] })).toBeNull();
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ sel: selOf(A) }));
  }, 60000);

  it('a page that cannot be read: the one match is offered, and said why', async () => {
    await renderPage(page, { path, rules: [pages(() => answers.refused(500, 'SERVER_ERROR'))] });
    expect(await screen.findByText(shell['lc.pick.partial'], {}, LONG)).toBeInTheDocument();
  }, 60000);
});

describe('the address of one computer', () => {
  it('names one for certain, whatever its name is now; the older handle names neither of two', () => {
    expect(findByHandle([A, B], selOf(B))).toBe(B);
    expect(findByHandle([A, { ...B, name: 'renamed' }], selOf(B))?.id).toBe(B.id);
    expect(findByHandle([A], selOf(B))).toBeUndefined();
    expect(findByHandle([A, B], handleOf(B))).toBeUndefined();
    expect(pickByHandle([A, B], handleOf(B), 'whole')).toEqual([A, B]);
    expect(pickByHandle([A], handleOf(A), 'whole')).toEqual([]);
    expect(pickByHandle([A], handleOf(A), 'partial')).toEqual([A]);
    expect(pickByHandle([A, B], selOf(B), 'partial')).toEqual([]);
  });
  it('a name from before a rename: the four characters open a computer only when exactly one listed computer ends with them', () => {
    const kept = `old-name.${A.id.slice(-4)}`;
    expect(findByHandle([A], kept)).toBe(A);
    expect(findByHandle([A], kept, { byTail: false }), 'the list is not all read').toBeUndefined();
    expect(findByHandle([A, B], kept)).toBeUndefined();
    expect(pickByHandle([A, B], kept, 'whole')).toEqual([A, B]);
    expect(pickByHandle([A, B], kept, 'partial')).toEqual([A, B]);
    expect(pickByHandle([A, B], kept, 'reading')).toEqual([]);
  });
});
