// Vitest: only Bots paused after a sign-in change need the person. The tab that counts them says why, and opens: they stand there with
// their Resume.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { beforeAll, expect, it, vi } from 'vitest';
import type { BotRow } from './data';
import { needsYou } from './logic';
import page from './page';
import strings from './strings.en.json';

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          if (pageId !== 'bots' || key !== 'bots' || q.data === undefined) return q;
          return { ...q, data: (q.data as unknown as BotRow[]).filter((b) => !needsYou(b)) } as unknown as typeof q;
        },
      };
    },
  };
});

beforeAll(async () => { await import('./view'); }, 180_000);

it('the tab says why, and what it opens has the paused Bots with their Resume', async () => {
  const { router } = await renderPage(page, { state: 'suspendedNotice', path: '/bots?view=all' });
  await screen.findByRole('table', { name: strings.title }, { timeout: 5000 });
  const needs = within(screen.getByRole('tablist', { name: strings['strip.label'] })).getByRole('tab', { name: new RegExp(`^${strings['strip.needs']}`) });
  expect(needs.textContent).toContain('2');
  expect(needs).toHaveAccessibleDescription(strings['strip.suspended_other'].replace('{{count}}', '2'));
  await userEvent.click(needs);
  await waitFor(() => expect((router.state.location.search as Record<string, unknown>).needs).toBe('yes'));
  expect(await screen.findByRole('button', { name: strings['paused.resumeOn'].replace('{{name}}', 'atlas') })).toBeInTheDocument();
  expect(screen.getByText(strings['paused.why'])).toBeInTheDocument();
});
