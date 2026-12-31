// The top bar's computer list proves a computer absent only from a whole page of real computer rows:
//  - a remembered computer missing from an incomplete first page is not replaced by one from that page, and is shown
//    again when a later page holds it, and the picker names it while it is shown;
//  - in a named realm, a row of the shown computer whose realm membership cannot be read proves nothing either: the
//    shown computer stays;
//  - a complete page holding a row that is not a computer (no id) proves nothing about the shown computer, which stays
//    too; the valid rows still show.
import '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, computerSel, dropComputer, queryClient, rememberedComputerId, reply, routingAllows } from '@core';
import { noteRoutingRows } from '@core/routing';
import { containersRoute } from '@core/shell';
import { snapshot, target } from '@core/ctx';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import { useLinkedComputer } from './LinkedComputer';

function Home() {
  return (
    <h1 data-hub-title tabIndex={-1}>
      Home
    </h1>
  );
}
/** A page that acts on the shown computer and takes one from its link, as Schedules does: nothing before the link is settled. */
function Linked() {
  const link = useLinkedComputer();
  return link ? null : (
    <h1 data-hub-title tabIndex={-1}>
      Linked
    </h1>
  );
}
const PAGES: PageManifest[] = [
  definePage({ id: 'linked', path: '/linked', title: 'title', layout: 'settings', load: async () => ({ default: Linked }), status: 'ready', sensitive: false, strings: { title: 'Linked' } }),
  definePage({ id: 'home', path: '/home', title: 'title', layout: 'settings', load: async () => ({ default: Home }), status: 'ready', sensitive: false, strings: { title: 'Home' } }),
];
const first = { id: 'c-first', name: 'first', status: 'running', project_id: 'p1', server_name: 'n1' };

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  queryClient.clear();
});

async function mount(path = '/home', heading = 'Home'): Promise<void> {
  const router = buildRouter(PAGES, { queryClient, shell: true, history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: heading });
  await waitFor(() => expect(document.body.textContent).not.toMatch(/Loading computers/), { timeout: 8000 });
}

function remember(id: string): void {
  chooseComputer({ id, project_id: 'p1' }, { auto: true });
  dropComputer();
}

describe('a remembered computer after a reload', () => {
  it('missing from an incomplete first page: nothing replaces it', async () => {
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, answers.ok({ data: { computers: [first], pagination: { totalPages: 3 } } }, 200))] });
    queryClient.clear();
    remember('c-later');
    expect(target()).toBeNull();
    await mount();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(target()).toBeNull();
    expect(rememberedComputerId()).toBe('c-later');
  });
  it('on page two: it is shown again, and nothing else is remembered', async () => {
    const later = { id: 'c-later', name: 'later', status: 'stopped', project_id: 'p1', server_name: 'n2' };
    bootFixtureCore({
      realm: 'all',
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [later], pagination: { totalPages: 3 } } }, 200), { when: (q) => q.query.page === '2' }),
        reply(containersRoute, answers.ok({ data: { computers: [first], pagination: { totalPages: 3 } } }, 200)),
      ],
    });
    queryClient.clear();
    remember('c-later');
    await mount();
    await waitFor(() => expect(target()?.container.id).toBe('c-later'));
    expect(rememberedComputerId()).toBe('c-later');
    // The shell names it: the page walk has stopped and the read page still lacks it, yet the picker's
    // trigger carries its name, never "Computer not listed", and its list holds it as the selected row.
    await waitFor(() => expect(screen.getAllByRole('button', { name: /later.* Computer$/ }).length).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.body.textContent).not.toMatch(/Computer not listed/);
    const trigger = screen.getAllByRole('button', { name: /later.* Computer$/ })[0]!;
    await act(async () => { fireEvent.click(trigger); });
    expect(screen.getByRole('option', { name: /later/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: /first/ })).toHaveAttribute('aria-selected', 'false');
    // Picking the other computer and coming back goes through the same list.
    await act(async () => { fireEvent.click(screen.getByRole('option', { name: /first/ })); });
    await waitFor(() => expect(target()?.container.id).toBe('c-first'));
    expect(document.body.textContent).not.toMatch(/later/);
  });
  it('on page two and shown already (a link chose it): the top bar names it, never "Computer not listed"', async () => {
    const later = { id: 'c-later', name: 'later', status: 'running', project_id: 'p1', server_name: 'n2' };
    bootFixtureCore({
      realm: 'all',
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [later], pagination: { totalPages: 2 } } }, 200), { when: (q) => q.query.page === '2' }),
        reply(containersRoute, answers.ok({ data: { computers: [first], pagination: { totalPages: 2 } } }, 200)),
      ],
    });
    queryClient.clear();
    chooseComputer({ id: 'c-later', project_id: 'p1', server_name: 'n2' });
    await mount();
    await waitFor(() => expect(screen.getAllByRole('button', { name: /later.* Computer$/ }).length).toBeGreaterThan(0));
    expect(document.body.textContent).not.toMatch(/Computer not listed/);
    expect(target()?.container.id).toBe('c-later');
  });
  it('on page two after an older routing node was recorded: its row is the evidence, calls to it are admitted', async () => {
    const later = { id: 'c-later', name: 'later', status: 'running', project_id: 'p1', server_name: 'n2' };
    bootFixtureCore({
      realm: 'all',
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [later], pagination: { totalPages: 3 } } }, 200), { when: (q) => q.query.page === '2' }),
        reply(containersRoute, answers.ok({ data: { computers: [first], pagination: { totalPages: 3 } } }, 200)),
      ],
    });
    queryClient.clear();
    noteRoutingRows(snapshot().account, [{ id: 'c-later', server_name: 'n-old' }]);
    expect(routingAllows('c-later', 'n2')).toBe(false);
    remember('c-later');
    await mount();
    await waitFor(() => expect(target()?.container.id).toBe('c-later'));
    expect(target()?.container.server_name).toBe('n2');
    expect(routingAllows('c-later', 'n2')).toBe(true);
  });
  it('missing from a whole page: the first running computer is chosen, as before', async () => {
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, answers.ok({ data: { computers: [first], pagination: { totalPages: 1 } } }, 200))] });
    queryClient.clear();
    remember('c-later');
    await mount();
    await waitFor(() => expect(target()?.container.id).toBe('c-first'));
    expect(rememberedComputerId()).toBe('c-first');
  });
});

describe('a link that names a computer, in a fresh tab that remembers another one', () => {
  const A = { id: `${'a'.repeat(23)}1`, name: 'remembered', status: 'running', project_id: 'p1', server_name: 'n1' };
  const B = { id: `${'b'.repeat(23)}2`, name: 'linked', status: 'running', project_id: 'p1', server_name: 'n2' };
  const open = async (page1: readonly unknown[], page2?: readonly unknown[]) => {
    bootFixtureCore({
      realm: 'all',
      rules: [reply(containersRoute, (q) => answers.ok({ data: { computers: [...(q.query.page === '2' ? page2 ?? [] : page1)], pagination: { totalPages: page2 ? 2 : 1 } } }, 200))],
    });
    queryClient.clear();
    remember(A.id);
    expect(target()).toBeNull();
    await mount(`/linked?computer=${encodeURIComponent(computerSel(B))}`, 'Linked');
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(target()?.container.id).toBe(B.id);
    expect(rememberedComputerId()).toBe(B.id);
  };
  it('both on page two: the link\'s computer is shown, the remembered one never replaces it', () => open([first], [A, B]));
  it('both on the one page: the same', () => open([A, B]));
});

describe('a complete page holding a row without an id', () => {
  it('the shown computer stays, and the page still draws', async () => {
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, answers.ok({ data: { computers: [first, { name: 'shown', status: 'running' }], pagination: { totalPages: 1 } } }, 200))] });
    queryClient.clear();
    chooseComputer({ id: 'c-shown', project_id: 'p1' });
    await mount();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByText(/Something went wrong/)).toBeNull();
    expect(target()?.container.id).toBe('c-shown');
  });
});

describe('a named realm whose row of the shown computer has unreadable membership', () => {
  it('the shown computer stays', async () => {
    const R = 'a'.repeat(24);
    const mine = { id: 'c-shown', name: 'shown', status: 'running', project_id: 'p1', server_name: 'n1', realm_ids: [null] };
    const other = { ...first, realm_ids: [R] };
    bootFixtureCore({ realm: R, rules: [reply(containersRoute, answers.ok({ data: { computers: [other, mine], pagination: { totalPages: 1 } } }, 200))] });
    queryClient.clear();
    chooseComputer({ id: 'c-shown', project_id: 'p1' });
    await mount();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(target()?.container.id).toBe('c-shown');
  });
  it('a row of the shown computer whose fallback realm is not a realm scope: the shown computer stays', async () => {
    const R = 'a'.repeat(24);
    const mine = { id: 'c-shown', name: 'shown', status: 'running', project_id: 'p1', server_name: 'n1', realm: 'not a realm' };
    const other = { ...first, realm_ids: [R] };
    bootFixtureCore({ realm: R, rules: [reply(containersRoute, answers.ok({ data: { computers: [other, mine], pagination: { totalPages: 1 } } }, 200))] });
    queryClient.clear();
    chooseComputer({ id: 'c-shown', project_id: 'p1' });
    await mount();
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(target()?.container.id).toBe('c-shown');
  });
});

describe('a named realm whose whole page lacks the shown computer, beside an unrelated row with unreadable membership', () => {
  it('the absence is proved: another computer of the realm replaces it', async () => {
    const R = 'a'.repeat(24);
    const odd = { id: 'c-odd', name: 'odd', status: 'running', project_id: 'p1', server_name: 'n1', realm_ids: [null] };
    const other = { ...first, realm_ids: [R] };
    bootFixtureCore({ realm: R, rules: [reply(containersRoute, answers.ok({ data: { computers: [other, odd], pagination: { totalPages: 1 } } }, 200))] });
    queryClient.clear();
    chooseComputer({ id: 'c-gone', project_id: 'p1' });
    await mount();
    await waitFor(() => expect(target()?.container.id).toBe('c-first'));
  });
});
