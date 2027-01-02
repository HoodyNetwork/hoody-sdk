// Vitest: somebody on the list opens Plans first and then the first page, in one page load. Both keep the star's memory in one preference,
// and core reads it for good with the parser of the first that asked (core/prefs.ts hookPref): Plans' star line must bring the first
// page's own. One render for both pages: a second one would start the preferences anew.
import { expect, it } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply, setupFixtures } from '@core';
import kit from '@kit/strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- the case is the way from that page to this one
import plans from '../plans/page';
import page from './page';
import star from './parts/star.strings.en.json';
import { socialStatsRoute } from './stars';
import './testWaits';

const WAIT = { timeout: 15_000 };

it('Plans with the star line, then the first page: it draws', async () => {
  const waits = setupFixtures('waiting', { full: true });
  const { router } = await renderPage(plans, { path: '/plans', state: 'waiting', realm: 'all', beside: [page], rules: [...waits, reply(socialStatsRoute, answers.ok({ data: { github: 1000 } }))] });
  expect(await screen.findByText(star.wait, undefined, WAIT)).toBeInTheDocument();
  await act(async () => { await router.navigate({ href: '/overview' }); });
  await waitFor(() => expect(screen.queryByText(star.wait)).toBeNull(), WAIT);
  expect(router.state.location.pathname).toBe('/overview');
  // The page's own title, or what the router says when a page throws.
  await waitFor(() => expect(document.querySelector('h1[data-hub-title]') ?? screen.queryByText(kit['state.errorTitle'])).not.toBeNull(), WAIT);
  expect(screen.queryByText(kit['state.errorTitle'])).toBeNull();
  expect(document.querySelector('h1[data-hub-title]')).not.toBeNull();
}, 60_000);
