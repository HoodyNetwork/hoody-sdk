// Refresh stands in the page's header whatever the account has earned: with no earnings yet the Monthly table is empty
// and draws no toolbar, so a Refresh kept there was missing for everybody before the first earning. It is there once,
// reads the program again, and is left out where no program shows (a shared-access session, a failed read).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import { MEMBER, monthAgo } from './fixtures';
import { monthLabel } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const T = { timeout: 10000 };
const refreshes = () => screen.queryAllByRole('button', { name: strings.refresh });

describe('Referrals Refresh', () => {
  for (const state of [undefined, 'noMonthly', 'canJoin', 'notEligible', 'earningPaused'] as const) {
    it(`${state ?? 'member'}: one Refresh, in the header`, async () => {
      await renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
      const button = await screen.findByRole('button', { name: strings.refresh }, T);
      const header = screen.getByRole('heading', { level: 1, name: strings.title }).closest('header') as HTMLElement;
      expect(within(header).getByRole('button', { name: strings.refresh })).toBe(button);
      expect(refreshes()).toHaveLength(1);
    });
  }

  it('before the first earning it reads the program again, and the first month shows', async () => {
    let earned = false;
    const rules: FixtureRule[] = [reply(routes.me, () => answers.ok({ data: earned ? MEMBER : { ...MEMBER, monthly: [] } }))];
    await renderPage(page, { path: '/referrals', rules });
    expect(await screen.findByText(strings['monthly.empty'], undefined, T)).toBeInTheDocument();
    earned = true;
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    expect(await screen.findByText(monthLabel(monthAgo(1)), undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(strings['monthly.empty'])).toBeNull();
  });

  for (const state of ['token', 'error'] as const) {
    it(`${state}: none`, async () => {
      await renderPage(page, { path: '/referrals', state });
      await screen.findByText(strings[state === 'token' ? 'token.title' : 'error.title'], undefined, T);
      expect(refreshes()).toHaveLength(0);
    });
  }
});
