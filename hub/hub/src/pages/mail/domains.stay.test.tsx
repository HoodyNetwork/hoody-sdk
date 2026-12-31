// Domains: "New mailbox" at a domain Hoody provides opens over the page and closing it stays there; on a phone a domain's page has
// the arrow back (to the list when nothing was open before) in place of the trail, and "Check now" with its words.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import type { ShellData } from '@kit';
import { PD_MAIN } from './fixtures';
import page from './page';
import local from './parts/domains/Domains.strings.en.json';
import strings from './strings.en.json';

vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: fixtureWorld.realms[0]!.id, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 8000 };
const real = window.matchMedia;
afterEach(() => { cleanup(); window.matchMedia = real; });

describe('Domains', () => {
  it('New mailbox opens over the page, and Escape leaves the person on Domains', async () => {
    const r = await renderPage(page, { path: '/mail/domains' });
    await userEvent.click(await screen.findByRole('button', { name: local['provided.newAddressName'].replace('{{domain}}', PD_MAIN.name) }, WAIT));
    const d = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(d).getByRole('heading', { name: strings['addr.newMailbox'] })).toBeInTheDocument();
    expect(r.router.state.location.pathname).toBe('/mail/domains');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    expect(r.router.state.location.pathname).toBe('/mail/domains');
  });

  it('on a phone the arrow of a domain opened from a link leads to the list, and there is no trail', async () => {
    window.matchMedia = ((q: string) => ({ ...real.call(window, q), media: q, matches: /width < 768px/.test(q), addEventListener: () => undefined, removeEventListener: () => undefined })) as typeof window.matchMedia;
    const r = await renderPage(page, { path: '/mail/domains/d00000000000000000000002' });
    expect(await screen.findByRole('heading', { level: 1, name: 'my-app.example.test' }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: strings['tab.domains'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['tab.domains']) }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/mail/domains'), WAIT);
  });
});
