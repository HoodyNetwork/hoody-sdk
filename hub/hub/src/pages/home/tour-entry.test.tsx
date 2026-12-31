// Vitest: a session without the Welcome (an access key: no account capability) still has a way back to the tour,
// "Take the tour" in the menu of the first page's head.
import { fireEvent, renderPage, screen, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import './testWaits';
import page from './page';
import strings from './strings.en.json';

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return { ...real, useCan: (k: Parameters<typeof real.useCan>[0]) => (k === 'account' ? false : real.useCan(k)) };
});

describe('the first page: the way back to the tour without the Welcome', () => {
  it('an access-key session has "Take the tour" in the menu of the head, and it leads to the tour', async () => {
    const r = await renderPage(page);
    const dots = await waitFor(() => { const b = document.querySelector('[data-head-menu] button'); expect(b).not.toBeNull(); return b!; }, { timeout: 8000 });
    fireEvent.click(dots);
    const tour = await screen.findByRole('menuitem', { name: strings['intro.tour'] });
    expect(screen.queryByRole('menuitem', { name: strings['intro.reopen'] })).toBeNull();
    fireEvent.click(tour);
    await waitFor(() => expect(r.router.state.location.pathname).toMatch(/onboarding/));
  }, 30000);
});
