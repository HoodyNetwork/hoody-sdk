// Vitest: Try again of an email file that could not be saved asks for an email of the realm it was read in. After a switch of realm
// it is gone and nothing is asked again.
import { afterEach, expect, it, vi } from 'vitest';
import { render, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { clearToasts, expectNoWayBack, standing, switchAway, toastButton } from '@app/testing.left';
import { Toaster } from '@kit';
import { WAIT, lines, listed, mailMenu, open } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const asked = vi.hoisted(() => vi.fn(() => Promise.reject(new Error('no answer'))));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), downloadApi: asked }));

afterEach(() => { clearToasts(); asked.mockClear(); });

it('the words stay, the button is gone, and no second download is asked', async () => {
  await renderPage(page);
  render(<Toaster />);
  await listed(1);
  await open(lines()[0]!);
  await mailMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT));
  const toast = await standing(strings['reader.downloadFailed']);
  expect(asked).toHaveBeenCalledTimes(1);
  expect(toastButton(strings['list.moreAgain'])).not.toBeNull();
  switchAway();
  await expectNoWayBack(toast, strings['list.moreAgain']);
  expect(asked).toHaveBeenCalledTimes(1);
}, 40_000);

it('a switch before the answer: the words come without the button', async () => {
  let refuse!: (e: Error) => void;
  asked.mockImplementationOnce(() => new Promise<never>((_, rej) => { refuse = rej; }));
  await renderPage(page);
  render(<Toaster />);
  await listed(1);
  await open(lines()[0]!);
  await mailMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT));
  await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
  switchAway();
  refuse(new Error('no answer'));
  await expectNoWayBack(await standing(strings['reader.downloadFailed']), strings['list.moreAgain']);
}, 40_000);
