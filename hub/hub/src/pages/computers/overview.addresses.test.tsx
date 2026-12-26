// A computer's free addresses (Domains owns them) on its own page: Overview's Addresses row names the newest, to open and
// to copy, and "None of your own yet" is said only when it has neither kind; Ports & addresses lists them all.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FixtureRule } from '@core';
import { interpolate } from '@kit';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { addressStates, addressStrings, resetAddressFixtures } from '../domains/fixtures.links';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => { cleanup(); resetAddressFixtures(); });

const SLOW = { timeout: 20_000 };
const HOST = 'corner-bakery.link.example';
const ATLAS = '/computers?sel=atlas.00a1';
/** The Addresses fact of "On <computer>": its term and what stands beside it. */
const row = async () => (await screen.findByText(strings['on.addresses'], { selector: 'dt' }, SLOW)).parentElement as HTMLElement;
const open = (path: string, state: string, rules: readonly FixtureRule[] = []) => renderPage(page, { path, state, rules: [...rules] });

describe('Overview: Addresses', () => {
  it('names the free addresses, each to open and to copy, and never says there is none', async () => {
    await open(ATLAS, 'addresses');
    const r = await row();
    expect(await within(r).findByRole('link', { name: HOST }, SLOW)).toHaveAttribute('href', `https://${HOST}/`);
    expect(within(r).getByRole('button', { name: interpolate(addressStrings['act.copy'], { host: HOST }) })).toBeInTheDocument();
    expect(r).not.toHaveTextContent(strings['on.addresses.none']);
    // The rest, and every change, are on the tab.
    expect(within(r).getByRole('link', { name: strings['on.seeList'] }).getAttribute('href')).toContain('tab=ports');
  });

  it('an address that does not open yet is no link: its state is said, and it can be copied', async () => {
    await open(ATLAS, 'addresses');
    const r = await row();
    const host = 'still-river-falcon-42.link.example';
    expect(await within(r).findByText(host, undefined, SLOW)).toBeInTheDocument();
    expect(within(r).queryByRole('link', { name: host })).toBeNull();
    expect(r).toHaveTextContent(addressStrings['line.getting_ready']);
    expect(within(r).getByRole('button', { name: interpolate(addressStrings['act.copy'], { host }) })).toBeInTheDocument();
  });

  it('with names of the person\'s own too, both show', async () => {
    await open(ATLAS, 'many', addressStates.over);
    const r = await row();
    expect(await within(r).findByRole('link', { name: HOST }, SLOW)).toBeInTheDocument();
    expect(within(r).getByRole('link', { name: interpolate(strings['on.addresses.count_one'], { count: 1 }) })).toBeInTheDocument();
  });

  it('more free ones than the row names: three by name, and the link is to the whole list', async () => {
    await open(ATLAS, 'many', addressStates.every);
    const r = await row();
    expect(await within(r).findByRole('link', { name: HOST }, SLOW)).toBeInTheDocument();
    expect(within(r).getAllByRole('button')).toHaveLength(3);
    expect(within(r).getByRole('link', { name: strings['on.seeList'] })).toBeInTheDocument();
  });

  it('neither kind: none of your own, with free addresses on and with an API that has none', async () => {
    for (const rules of [addressStates.none, addressStates.old, addressStates.off]) {
      await open('/computers?sel=cedar', 'many', rules);
      expect(await within(await row()).findByText(strings['on.addresses.none'], { exact: false }, SLOW)).toBeInTheDocument();
      cleanup();
    }
  });

  it('a list that can\'t be read is not "none"', async () => {
    await open('/computers?sel=cedar', 'many', addressStates.failed);
    const r = await row();
    expect(await within(r).findByText(strings['on.seeList'], { exact: false }, SLOW)).toBeInTheDocument();
    expect(r).not.toHaveTextContent(strings['on.addresses.none']);
  });
});

describe('Ports & addresses: free addresses', () => {
  it('lists them between the ports and the aliases, and offers one for an open web app', async () => {
    await open(`${ATLAS}&tab=ports`, 'addresses');
    const table = await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    expect(await within(table).findByText(HOST, undefined, SLOW)).toBeInTheDocument();
    const heads = screen.getAllByRole('heading').map((h) => h.textContent);
    const at = heads.findIndex((h) => h?.startsWith(addressStrings.title));
    expect(at).toBeGreaterThan(heads.findIndex((h) => h?.startsWith(strings['ports.title'])));
    expect(at).toBeLessThan(heads.findIndex((h) => h?.startsWith(strings['alias.title'])));
  });

  it('an API without them leaves the tab as it was', async () => {
    await open(`${ATLAS}&tab=ports`, 'many', addressStates.old);
    expect(await screen.findByRole('table', { name: strings['alias.title'] }, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(addressStrings.title)).toBeNull();
  });
});
