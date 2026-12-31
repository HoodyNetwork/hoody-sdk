// Vitest: a Bot row's "Copy address", off while the Bot has no address, says why (the kit's disabled-reason line),
// never a plain greyed button. In the table it is an icon in the row itself, so ⋯ does not list it a second time.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

/** Every row's Copy address, once the table stands. */
async function copies(state?: string): Promise<HTMLElement[]> {
  await renderPage(page, { ...(state ? { state } : {}), path: ALL_BOTS });
  const more = await screen.findAllByRole('button', { name: 'Row actions' });
  return more.map((b) => within(b.closest('[role=row], tr') as HTMLElement).getByRole('button', { name: strings['row.copyLink'] }));
}

describe('a row: Copy address while the addresses are not known', () => {
  it.each(['linkReadPending', 'linkReadFailed'])('%s: disabled, and never says the Bot has no address', async (state) => {
    for (const copy of await copies(state)) {
      expect(copy).toHaveAttribute('aria-disabled', 'true');
      expect(copy).toHaveAccessibleDescription(strings['row.addressUnread']);
    }
  }, 60000);

  it('a Bot with an address: Copy address is enabled, with no reason', async () => {
    const on = (await copies()).filter((copy) => copy.getAttribute('aria-disabled') !== 'true');
    expect(on.length).toBeGreaterThan(0);
    // An icon's own name may be its description too; anything else would be a reason.
    for (const copy of on) expect(copy).toHaveAccessibleDescription(new RegExp(`^(?:${strings['row.copyLink']})?$`));
  }, 60000);

  it('stands once: the row’s ⋯ does not list it again', async () => {
    await copies();
    await userEvent.click(screen.getAllByRole('button', { name: 'Row actions' })[0]!);
    expect(within(await screen.findByRole('menu')).queryByRole('menuitem', { name: new RegExp(strings['row.copyLink']) })).toBeNull();
  }, 60000);
});

describe('a row: Copy address with no address', () => {
  it('is disabled with its reason', async () => {
    const off = (await copies('noLink')).filter((copy) => copy.getAttribute('aria-disabled') === 'true');
    expect(off.length).toBeGreaterThan(0);
    for (const copy of off) expect(copy).toHaveAccessibleDescription(strings['row.noAddress']);
  }, 60000);
});
