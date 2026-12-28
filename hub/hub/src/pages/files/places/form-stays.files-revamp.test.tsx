// The invitation to connect a service already shows while the home folder is still being looked for. A form opened from it keeps
// what was typed when that folder is found: the person went nowhere.
// drawn: the form and what is typed in it only show on the drawn page
import { agentHomeRoute, answers, computerHandle, fixtureWorld, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const WORDS = 'ada.of.the.north@example.com';

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it.each(['~', '~/'])('a form opened while the home folder is looked for (%s) stays, with what was typed', async (home) => {
  const slow = reply(agentHomeRoute, answers.slow({ home: '/home/ada' }, 2_800));
  const r = await renderPage(page, { state: 'placesNone', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(home)}`, rules: [slow] });
  const ap = () => (r.router.state.location.search as Record<string, string>).ap;
  await userEvent.click(await screen.findByRole('button', { name: 'MEGA' }));
  const form = await screen.findByRole('dialog');
  await userEvent.click(await within(form).findByLabelText(/^User name/));
  await userEvent.paste(WORDS);
  // The folder is still unknown while the form is typed in: without this the case proves nothing.
  expect(ap()).toBe(home);
  await waitFor(() => expect(ap()).toBe('/home/ada'), { timeout: 10_000 });
  await act(async () => { await Promise.resolve(); });
  expect(within(screen.getByRole('dialog')).getByLabelText(/^User name/)).toHaveValue(WORDS);
}, 30_000);
