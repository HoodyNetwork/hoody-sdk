// Vitest: in the browser ?tab=ports leads to the computer's Programs & addresses, in place of the old step in the history,
// and draws nothing of the old tab on the way.
import { renderPage, screen, waitFor } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

it('?tab=ports leads to the computer in use, tab Programs & addresses', async () => {
  const { router } = await renderPage(page, { path: '/programs?tab=ports' });
  await waitFor(() => expect(router.state.location.pathname).toBe('/computers'), { timeout: 10000 });
  expect(router.state.location.search).toMatchObject({ tab: 'programs' });
  expect((router.state.location.search as { sel?: string }).sel).toBeTruthy();
  expect(screen.queryByRole('heading', { name: strings['pa.aliases.title'] })).toBeNull();
}, 30000);
