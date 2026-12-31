// A change the agent refuses after the person went on to another realm: the message still says it, but offers no way back. Its button
// would open Settings of the Feed that was left.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { render, renderPage, screen, userEvent } from '@app/testing';
import { clearToasts, expectNoWayBack, standing, switchAway, toastButton } from '@app/testing.left';
import { answers, reply } from '@core';
import { Toaster } from '@kit';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';

const TITLE = 'Folder may not be saved. Look at Settings again.';
const start = () => { dropDecks(); resetFixtureServer(); };
beforeEach(start);
afterEach(() => { clearToasts(); start(); });

/** Presses a folder in Settings and closes Settings before the answer, which `release` lets come. */
async function refusedLate() {
  let release = (): void => undefined;
  const closed = new Promise<void>((r) => { release = r; });
  const late = reply(routes.update, async () => { await closed; return answers.refused(400, 'bad_request'); });
  const { router } = await renderPage(page, { state: 'running', path: '/feed?sheet=settings', rules: [late] });
  render(<Toaster />);
  await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
  await userEvent.click(screen.getByRole('button', { name: /Folder/ }));
  await userEvent.type(await screen.findByRole('combobox', { name: /^Folder/ }, { timeout: 5000 }), '/home/user');
  await userEvent.click(await screen.findByRole('button', { name: 'Choose /home/user' }, { timeout: 5000 }));
  await userEvent.click(await screen.findByRole('button', { name: 'Use it anyway' }, { timeout: 5000 }));
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => screen.queryByRole('dialog', { name: 'Settings' }), { timeout: 5000 }).toBeNull();
  return { release, router };
}

it('a switch while the message stands takes its button away', async () => {
  const { release, router } = await refusedLate();
  release();
  const toast = await standing(TITLE);
  expect(toastButton('Settings')).not.toBeNull();
  switchAway();
  const at = router.state.location.href;
  await expectNoWayBack(toast, 'Settings');
  expect(router.state.location.href).toBe(at);
});

it('a switch before the answer: the message comes without the button', async () => {
  const { release, router } = await refusedLate();
  switchAway();
  release();
  const toast = await standing(TITLE);
  const at = router.state.location.href;
  await expectNoWayBack(toast, 'Settings');
  expect(router.state.location.href).toBe(at);
});
