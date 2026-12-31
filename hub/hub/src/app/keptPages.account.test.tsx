// Bots and Computers stay loaded behind the page shown (useKeepPage('recent')). When another account signs in, nothing of them is left:
// not for one commit, neither loaded nor in sight, and no name of the account before. The real pages and shell, in the sample world.
// drawn: what stands in the document at each commit of an account change shows only where the real shell and its pages are drawn
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { accountContainersRoute, answers, bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply } from '@core';
import { bump } from '@core/ctx';
import { startFixtureMode } from '@core/transport';
import { pageReady } from '@shell/preload';
import bots from '../pages/bots/page';
import computers from '../pages/computers/page';
import referrals from '../pages/referrals/page';
import { loadCoreRules } from './fixtures';
import { buildRouter } from './router';

const WAIT = { timeout: 15_000 };
const PAGES = [bots, computers, referrals];
const slot = (id: string) => document.querySelector(`[data-hub-page="${id}"]`);
const text = (el: Element | null) => el?.textContent ?? '';
afterEach(cleanup);

/** The other account has one computer of its own. The sample Bots are the same for every account, with their computers' names: what the
 *  Bots page says proves nothing here, only that it is a new one. */
const own = { ...fixtureWorld.computers[0]!, id: 'f'.repeat(24), name: 'newcomer', alias: 'newcomer' };

// A sign-out in this tab leaves the document, so the next account starts with no page at all; this is the change without one.
it('another account: no page of the one before is left, and none of its names', { timeout: 120_000 }, async () => {
  const list = answers.ok({ data: { computers: [own], pagination: { totalPages: 1 } } });
  await Promise.all(PAGES.map((p) => pageReady(p)));
  const base = await loadCoreRules(PAGES.map((p) => p.id), null);
  const theirs = [reply(containersRoute, list), reply(accountContainersRoute, list), ...base];
  const first = bootFixtureCore({ rules: base });
  queryClient.clear();
  const router = buildRouter(PAGES, { queryClient, shell: true, history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  const go = async (path: string, id: string) => {
    await act(async () => { await router.navigate({ href: path } as never); });
    await waitFor(() => { expect(slot(id)).not.toBeNull(); expect(slot(id)).not.toHaveAttribute('data-hub-page-hidden'); }, WAIT);
  };
  // What the first account's pages say, so that a name looked for afterwards is one that did stand there.
  const names = fixtureWorld.computers.map((c) => c.name).filter((n) => n !== own.name);
  await waitFor(() => expect(names.filter((n) => text(slot('computers')).includes(n)).length).toBeGreaterThan(1), WAIT);
  const said = names.filter((n) => text(slot('computers')).includes(n));
  await go('/bots', 'bots');
  await waitFor(() => expect(text(slot('bots')).length).toBeGreaterThan(200), WAIT);
  await go('/referrals', 'referrals');
  expect(slot('computers')).toHaveAttribute('data-hub-page-hidden');
  expect(slot('bots')).toHaveAttribute('data-hub-page-hidden');

  // Both pages are asking again when the account changes: these answers come in once the other account is there.
  first.setExtraDelay(400);
  await go('/computers', 'computers');
  await act(async () => { void queryClient.invalidateQueries(); await Promise.resolve(); });
  await go('/referrals', 'referrals');
  const before = new Set(document.querySelectorAll('[data-hub-page]'));
  const wrong: string[] = [];
  let commits = 0;
  // Each commit after the change, before anything is painted.
  const look = () => {
    commits += 1;
    for (const el of before) if (el.isConnected) wrong.push(`${el.getAttribute('data-hub-page')} is still loaded`);
    for (const el of document.querySelectorAll('[data-hub-page]:not([data-hub-page="bots"])')) for (const n of said) if (text(el).includes(n)) wrong.push(`${el.getAttribute('data-hub-page')} says ${n}: ${text(el).slice(Math.max(0, text(el).indexOf(n) - 70), text(el).indexOf(n) + 50)}`);
  };
  const watch = new MutationObserver(look);
  watch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
  await act(async () => {
    bump('account');
    // The stored session and the shown account change together, as at a sign-in.
    startFixtureMode(theirs, { uid: 'e'.repeat(24) });
    queryClient.clear();
  });
  look();
  await go('/computers', 'computers');
  await waitFor(() => expect(text(slot('computers'))).toContain(own.name), WAIT);
  await go('/bots', 'bots');
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  await go('/referrals', 'referrals');
  await go('/computers', 'computers');
  await waitFor(() => expect(text(slot('computers'))).toContain(own.name), WAIT);
  watch.disconnect();
  expect(commits).toBeGreaterThan(3);
  expect([...new Set(wrong)].join('\n')).toBe('');
});
