// The Add from another realm picker when the account's list answered and holds no computer this realm can take: the
// body says so, and Next is plainly off (native, no description, no reason line), never "Pick a computer first".
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useAccountComputers: (enabled: boolean) => {
      const q = real.useAccountComputers(enabled);
      return q.data ? { ...q, data: { ...q.data, rows: [] } } : q;
    },
  };
});

describe('computers: the import picker with nothing to import', () => {
  it('a successful empty list: the body says so; Next is natively off with no description and no reason line', async () => {
    const lab = (await import('@core')).fixtureWorld.realm('Lab').id;
    await renderPage(page, { path: '/computers', state: 'emptyElsewhere', realm: lab });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.empty.import'] }, { timeout: 8000 }));
    const d = await screen.findByRole('dialog', { name: strings['importd.title'] });
    expect(await within(d).findByText(strings['importd.none'], undefined, { timeout: 8000 })).toBeInTheDocument();
    const next = within(d).getByRole('button', { name: strings['importd.next'] });
    expect(next).toBeDisabled();
    expect(next.getAttribute('aria-describedby') ?? '').toBe('');
    expect(next).not.toHaveAccessibleDescription();
    expect(d.querySelector('[data-drawer-reason]')).toBeNull();
  }, 40000);
});
