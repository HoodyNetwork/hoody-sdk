// The Addresses table's "Delivers to" column: an alias or a throwaway names the mailbox its mail reaches, a mailbox says
// that it is its own storage and how full that is. Sorting by it puts each mailbox before the addresses that deliver to it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import type { ShellData } from '@kit';
import page from './page';
import strings from './strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '' }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 5000 };
beforeEach(() => { shell.realmId = fixtureWorld.realms[0]!.id; });

const head = () => screen.getByRole('columnheader', { name: new RegExp(`^${strings['col.lands']}`) });
/** Every address row: its address and what stands under "Delivers to". */
const rows = () => {
  const at = [...head().parentElement!.children].indexOf(head());
  return screen.getAllByRole('row').filter((r) => (r.children[0]?.textContent ?? '').includes('@'))
    .map((r) => ({ address: r.children[0]!.textContent!, lands: r.children[at]!.textContent! }));
};

describe('addresses: where the mail ends up', () => {
  it('a mailbox shows its own storage and how full it is; an alias shows its mailbox', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    await screen.findByRole('link', { name: 'ada@hoody.email' }, WAIT);
    const own = rows().find((r) => r.address === 'ada@hoody.email')!.lands;
    expect(own.startsWith(strings['col.ownStorage'])).toBe(true);
    // Each amount is one piece: no plain space between its number and its unit, so no line break there.
    expect(own).toMatch(/[\d.,]+\u00a0[KMG]?B of [\d.,]+\u00a0[KMG]?B$/);
    expect(rows().find((r) => r.address === 'invoices@ada.hoody.email')!.lands).toBe('work@ada.hoody.email');
    cleanup();
  });

  it('sorted by it, a mailbox stands first and the addresses that deliver to it follow', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    await screen.findByRole('link', { name: 'ada@hoody.email' }, WAIT);
    await userEvent.click(head().querySelector('button') ?? head());
    await waitFor(() => expect(rows()[1]!.lands).toBe('ada@hoody.email'), WAIT);
    const [first, ...rest] = rows();
    expect(first!.address).toBe('ada@hoody.email');
    expect(rest.every((r) => r.lands === 'ada@hoody.email')).toBe(true);
    cleanup();
  });
});
