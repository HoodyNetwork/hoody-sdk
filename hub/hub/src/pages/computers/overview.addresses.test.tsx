// A computer's free addresses (Domains owns them) in its place Programs & addresses, under its programs: each to open and to
// copy, one that does not open yet is no link, and "No free address yet" is said only when there is really none.
// (Failed short addresses and ports: ports.tab.test.tsx. A blocked free address: ports.blocked.test.tsx.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FixtureRule } from '@core';
import { interpolate } from '@kit';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { addressStates, addressStrings, resetAddressFixtures } from '../domains/fixtures.links';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import own from './parts/inside/programs/strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => { cleanup(); resetAddressFixtures(); });

const SLOW = { timeout: 20_000 };
const HOST = 'release-notes.hoody.link';
const copyOf = (host: string) => interpolate(addressStrings['act.copy'], { host });
/** Programs & addresses of atlas, once its own programs are listed. */
async function open(state: string, rules: readonly FixtureRule[] = []): Promise<HTMLElement> {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports', state, rules: [...rules] });
  const place = await findOpenedPlace({ timeout: 30_000 });
  await within(place).findByRole('heading', { name: new RegExp(`^${own['group.web']}`) }, SLOW);
  return place;
}
const table = (place: HTMLElement) => within(place).findByRole('table', { name: addressStrings.title }, SLOW);
const rowOf = async (place: HTMLElement, host: string) => (await within(await table(place)).findByText(host, undefined, SLOW)).closest<HTMLElement>('[role="row"], tr')!;

describe('Programs & addresses: free addresses', () => {
  it('one that is live opens and can be copied', async () => {
    const row = await rowOf(await open('addresses'), HOST);
    expect(within(row).getByRole('link', { name: HOST })).toHaveAttribute('href', `https://${HOST}/`);
    expect(within(row).getByRole('button', { name: copyOf(HOST) })).toBeInTheDocument();
  });

  it('one that is not ready is no link: its state is said, and it can be copied', async () => {
    const host = 'still-river-falcon-42.hoody.link';
    const row = await rowOf(await open('addresses'), host);
    expect(within(row).queryByRole('link', { name: host })).toBeNull();
    expect(row).toHaveTextContent(addressStrings['state.getting_ready']);
    expect(within(row).getByRole('button', { name: copyOf(host) })).toBeInTheDocument();
  });

  it('says that there is none only when there is none', async () => {
    const place = await open('many', addressStates.none);
    expect(await within(place).findByText(addressStrings['empty.title'], undefined, SLOW)).toBeInTheDocument();
    cleanup();
    const some = await open('addresses');
    await rowOf(some, HOST);
    expect(within(some).queryByText(addressStrings['empty.title'])).toBeNull();
  });

  it('a list that could not be read is said as that, with a way to try again, never as none', async () => {
    const place = await open('many', addressStates.failed);
    const part = (await within(place).findByRole('heading', { name: new RegExp(`^${addressStrings.title}`) }, SLOW)).closest('section')!;
    expect(await within(part).findByRole('button', { name: /try again/i }, SLOW)).toBeInTheDocument();
    expect(within(part).queryByText(addressStrings['empty.title'])).toBeNull();
    expect(within(part).queryByRole('table')).toBeNull();
  });

  it('they stand under the programs of the computer', async () => {
    const place = await open('addresses');
    await table(place);
    const heads = within(place).getAllByRole('heading').map((h) => h.textContent ?? '');
    expect(heads.findIndex((h) => h.startsWith(addressStrings.title))).toBeGreaterThan(heads.findIndex((h) => h.startsWith(own['group.web'])));
  });

  it('nothing of them shows with an API that has none', async () => {
    const place = await open('many', addressStates.old);
    expect(within(place).queryByText(addressStrings.title)).toBeNull();
    expect(within(place).queryByText(addressStrings['empty.title'])).toBeNull();
  });
});
