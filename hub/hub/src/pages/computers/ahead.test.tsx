// While a link to Computers is pointed at, the page's first reads are sent (ahead.tsx): once, not again by the page that opens on their
// answer, and not at all for the next link once the list is known. Counted are the reads sent, by the page's own keys.
import { CoreQueryProvider, queryClient } from '@core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, render, renderPage, waitFor } from '@app/testing';
import type { ComponentType } from 'react';
import { useComputers, useProjects } from './data';
import page from './page';

const sent: string[] = [];
let deaf = () => { /* not listening yet */ };
beforeEach(() => {
  sent.length = 0;
  deaf = queryClient.getQueryCache().subscribe((e) => {
    // core/source.ts keyOf: the page's id, then the name of the read.
    const k = e.query.queryKey;
    if (e.type === 'updated' && e.action.type === 'fetch' && k[5] === 'computers') sent.push(String(k[6]));
  });
});
afterEach(() => { deaf(); });

const FOUR = ['computers', 'projects', 'servers', 'subscriptions'] as const;
const times = (name: string) => sent.filter((k) => k === name).length;
const counts = () => FOUR.map(times);
const partOf = async () => {
  const { Ahead } = (await page.load()).default as { Ahead?: ComponentType<{ hash: string }> };
  if (!Ahead) throw new Error('the view carries no part');
  return Ahead;
};
/** The page's own first readers, as they mount with it. */
function Page() {
  useComputers();
  useProjects();
  return null;
}
/** A Hub that is running, with nothing of Computers read yet. */
async function fresh() {
  const r = await renderPage(page, { state: 'pendingOps' });
  await waitFor(() => expect(times('computers')).toBeGreaterThan(0), { timeout: 20_000 });
  r.unmount();
  await act(async () => { await queryClient.cancelQueries(); });
  queryClient.removeQueries();
  sent.length = 0;
}
const answered = () => waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 20_000 });
const listKnown = () => queryClient.getQueryCache().getAll().some((q) => q.queryKey[5] === 'computers' && q.queryKey[6] === 'computers' && q.state.data !== undefined);

it('asks for the four reads once; the page that opens on their answer asks for neither list again', async () => {
  const Ahead = await partOf();
  await fresh();
  const { container } = render(<CoreQueryProvider><Ahead hash="#/computers" /></CoreQueryProvider>);
  expect(container).toBeEmptyDOMElement();
  await answered();
  expect(counts()).toEqual([1, 1, 1, 1]);
  render(<CoreQueryProvider><Page /></CoreQueryProvider>);
  await answered();
  expect(counts()).toEqual([1, 1, 1, 1]);
}, 90_000);

it('once the list is known the next links ask for nothing', async () => {
  const Ahead = await partOf();
  await fresh();
  const first = render(<CoreQueryProvider><Ahead hash="#/computers?sel=a" /></CoreQueryProvider>);
  await answered();
  expect(listKnown()).toBe(true);
  first.unmount();
  // An old answer: every reader that mounts and asks would ask again.
  await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
  expect(listKnown()).toBe(true);
  render(<CoreQueryProvider><Ahead hash="#/computers?sel=b" /></CoreQueryProvider>);
  await answered();
  expect(counts()).toEqual([1, 1, 1, 1]);
  // An old list is still read again by the page itself.
  render(<CoreQueryProvider><Page /></CoreQueryProvider>);
  await answered();
  expect(times('computers')).toBe(2);
}, 90_000);

it('with more computers than one page of the list holds it asks for nothing, with all of them on it for the four', async () => {
  const Ahead = await partOf();
  await fresh();
  // The part alone in the place of the page, with what the shell knows of the list.
  const only = { ...page, load: () => Promise.resolve({ default: () => <main><h1>Alone</h1><Ahead hash="#/computers" /></main> }) } as typeof page;
  const shell = (computersMore: boolean) => renderPage(only, { shell: { realms: [], realmId: 'all', computers: [], computersMore } });
  const many = await shell(true);
  await many.findByRole('heading', { name: 'Alone' });
  await answered();
  expect(counts()).toEqual([0, 0, 0, 0]);
  many.unmount();
  const few = await shell(false);
  await few.findByRole('heading', { name: 'Alone' });
  await answered();
  expect(counts()).toEqual([1, 1, 1, 1]);
}, 90_000);
