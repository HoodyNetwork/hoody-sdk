// Vitest: a Bot's computer is one step away from its row and its page: Open computer (this computer on Computers) and
// Logs (the calls to this Bot's address, with the way back) through the shell's page links: a Hub link inside the Hub, and nothing at all when this
// Hub hides that page (there is no classic page to fall back to).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computerSel } from '@core';
import type * as Kit from '@kit';
import type { PageLink } from '@kit';
import { links as computersLinks } from '../computers/links';
import { logsLinkFor } from '../logs/links';
// eslint-disable-next-line hub/page-boundaries -- only the words of the one entry "Logs" (logs/links.ts), not page code
import thing from '../logs/thing.strings.en.json';
import { botLinks } from './links';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const links = vi.hoisted(() => ({ computers: undefined as PageLink | null | undefined, logs: undefined as PageLink | null | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return {
    ...kit,
    usePageLink: (id: string) => {
      const mocked = id === 'computers' ? links.computers : id === 'logs' ? links.logs : undefined;
      return mocked !== undefined ? mocked : kit.usePageLink(id);
    },
  };
});

const HANDLE = computerSel({ id: 'c-atlas', name: 'atlas' });
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
/** What an address asks for, however its characters are escaped. */
const asks = (href: string) => Object.fromEntries(new URL(href, 'http://x').searchParams);
const CHIEF_LOGS = asks(logsLinkFor({ computer: HANDLE, bot: 'bu_636869656600000000000000', host: 'chief-my-app-bot.hoody.bot', window: '24h', from: botLinks.item(CHIEF) }));

async function openRowMenu() {
  const table = await screen.findByRole('table');
  const row = await within(table).findByRole('row', { name: /Chief/ });
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
}

afterEach(() => {
  links.computers = undefined;
  links.logs = undefined;
  vi.restoreAllMocks();
});

describe('bots: row menu Open computer and Logs', () => {
  it('Hub links open this Bot\'s computer on Computers and the calls to this Bot', async () => {
    links.computers = { kind: 'hub', href: '/computers' };
    links.logs = { kind: 'hub', href: '/logs' };
    const { router } = await renderPage(page, { path: ALL_BOTS });
    await openRowMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['row.openComputer'] }));
    const want = new URL(computersLinks.item(HANDLE), 'http://x');
    await waitFor(() => expect(router.state.location.pathname).toBe(want.pathname));
    expect(router.state.location.href).toBe(want.pathname + want.search);
    act(() => router.history.push(ALL_BOTS));
    await openRowMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['row.logs'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/logs'));
    expect(asks(router.state.location.href)).toEqual(CHIEF_LOGS);
  });

  it('a Bot without a web address has Logs off, with the reason', async () => {
    links.logs = { kind: 'hub', href: '/logs' };
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~digest')}` });
    await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    const entry = await screen.findByRole('menuitem', { name: strings['row.logs'] });
    expect(entry).toHaveAttribute('aria-disabled', 'true');
    expect(entry).toHaveAccessibleDescription(thing['none.bot']);
  });

  it('a Hub that hides the pages drops both entries and keeps the rest', async () => {
    links.computers = null;
    links.logs = null;
    await renderPage(page, { path: ALL_BOTS });
    await openRowMenu();
    // Settings is always in ⋯ (Copy link is a hover icon at a fine pointer, so not listed again).
    await screen.findByRole('menuitem', { name: strings['bot.settings'] });
    expect(screen.queryByRole('menuitem', { name: strings['row.openComputer'] })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: strings['row.logs'] })).toBeNull();
  });

  it('a Hub that hides only Logs keeps Open computer', async () => {
    links.computers = { kind: 'hub', href: '/computers' };
    links.logs = null;
    await renderPage(page, { path: ALL_BOTS });
    await openRowMenu();
    await screen.findByRole('menuitem', { name: strings['row.openComputer'] });
    expect(screen.queryByRole('menuitem', { name: strings['row.logs'] })).toBeNull();
  });
});

describe('bots: the Bot pane menu has Logs', () => {
  it('opens the calls to this Bot, and is absent where Logs is hidden', async () => {
    links.logs = { kind: 'hub', href: '/logs' };
    const { router } = await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['row.logs'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/logs'));
    expect(asks(router.state.location.href)).toEqual(CHIEF_LOGS);
  });

  it('is absent where this Hub hides Logs', async () => {
    links.logs = null;
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    await screen.findByRole('menuitem', { name: strings['conv.reset'] });
    expect(screen.queryByRole('menuitem', { name: strings['row.logs'] })).toBeNull();
  });
});
