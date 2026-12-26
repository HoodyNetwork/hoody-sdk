// Vitest: Share a folder, opened again, starts new: it does not show how the last share ended.
import { afterEach, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness for the section, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the form's kit fields read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore, queryClient } from '@core';
import type { ReactElement } from 'react';
import { ATLAS_ID, CEDAR_ID, shareRules, shareStates, type ShareRulesOpts } from './fixtures';
import { SharesSection } from './SharesSection';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const routed = (node: ReactElement): ReactElement => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;
const setup = (opts: ShareRulesOpts): void => {
  bootFixtureCore({ rules: shareRules({ shares: [{ ...shareStates.on, target_computer_id: CEDAR_ID }], sent: [], ...opts }) });
  render(routed(<QueryClientProvider client={queryClient}><SharesSection computer={{ id: ATLAS_ID }} canWrite /></QueryClientProvider>));
};
const open = async (): Promise<HTMLElement> => {
  await userEvent.click(await screen.findByRole('button', { name: strings['act.share'] }, WAIT));
  return screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
};
async function shareData(): Promise<HTMLElement> {
  const d = await open();
  const box = within(d).getByRole('combobox', { name: strings['new.folder'] });
  await userEvent.type(box, 'srv/data');
  if (box.getAttribute('aria-expanded') === 'true') await userEvent.keyboard('{Escape}');
  await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['new.with']) }));
  const list = await screen.findByRole('dialog', { name: strings['new.with'] }, WAIT);
  await userEvent.click(within(list).getByText('cedar'));
  await userEvent.click(within(d).getByRole('button', { name: strings['new.go'] }));
  return d;
}

afterEach(() => { cleanup(); });

it('after a refusal the new form does not show the old one', async () => {
  setup({ create: [400, 'BAD_REQUEST'] });
  const d = await shareData();
  await within(d).findByText(strings['err.path'], undefined, WAIT);
  await userEvent.keyboard('{Escape}');
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }, WAIT));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  const again = await open();
  await waitFor(() => expect(within(again).queryByText(strings['err.path'])).toBeNull(), WAIT);
}, 60_000);

it('after a share that worked the new form does not say it is shared', async () => {
  setup({});
  await shareData();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  const again = await open();
  await waitFor(() => expect(within(again).queryByText(strings['new.done'])).toBeNull(), WAIT);
}, 60_000);
