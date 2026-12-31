// A system (Hoody Kit) program never offers Add a computer address on its addresses. An alias
// would look private while the program's address still shows which computer it runs on. One quiet line says why;
// the person's own programs keep the offer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';

const NOTE = 'No computer address for system programs: their address still shows which computer they run on.';
/** Every Add a computer address offer: in a Ports item's ⋯ menu (opened here, one row at a time). */
async function aliasOffers(): Promise<string[]> {
  const list = await screen.findByRole('list', { name: /^Ports of / });
  const names: string[] = [];
  for (const row of list.querySelectorAll<HTMLElement>('li[data-hub-item]')) {
    names.push(...within(row).queryAllByRole('button', { name: /^Add a computer address/ }).map((b) => b.getAttribute('aria-label') ?? b.textContent ?? ''));
    const more = within(row).queryByRole('button', { name: 'More actions' });
    if (!more) continue;
    await userEvent.click(more);
    const menu = await screen.findByRole('menu');
    // A menu item that opens something ends in its ellipsis ("Add a computer address for port 3000…"); the name is without it.
    names.push(...within(menu).queryAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/…$/, '')).filter((x) => x.startsWith('Add a computer address')));
    await userEvent.keyboard('{Escape}');
  }
  return names;
}

describe('Add a computer address is not offered on system programs', () => {
  it('a single-port system program (hoody-agent, port 15000): the address shows, no Add a computer address, the quiet line', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A100' });
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
    expect(await aliasOffers()).toEqual([]);
    // The address itself stays: its Copy and Open still belong to the program.
    expect(screen.getAllByText(/15000/).length).toBeGreaterThan(0);
  });

  it('a system program with a port range (hoody-pool 16000-16002): no port offers it, the panel says why once', async () => {
    await renderPage(page, { state: 'system-range', path: '/programs?sel=prog%3A130' });
    const panel = (await screen.findByRole('heading', { name: 'Ports' })).closest('section') ?? document.body;
    expect(within(panel as HTMLElement).getByText(NOTE)).toBeInTheDocument();
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
    expect(await aliasOffers()).toEqual([]);
  });

  it('the person\'s own program keeps the offer and shows no such line (web, port 3000)', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    expect(await aliasOffers()).toEqual(['Add a computer address for port 3000']);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
