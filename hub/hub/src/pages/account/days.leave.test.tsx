// The days an agent stays signed in is the one value typed into the account page itself: leaving the page before it is saved
// asks "Discard changes?", as the page's side panels do.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };

it('typed days not saved: leaving asks; Keep editing keeps them', { timeout: 60000 }, async () => {
  const r = await renderPage(page, { path: '/account?section=agent-sign-in' });
  const days = await screen.findByRole('textbox', { name: strings['ag.days'] }, SLOW);
  await userEvent.clear(days);
  await userEvent.type(days, '12');
  await act(async () => { void r.router.navigate({ href: '/support' } as never); await new Promise((res) => setTimeout(res, 20)); });
  const ask = await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
  await userEvent.click(within(ask).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
  expect(r.router.state.location.pathname).toBe('/account');
  expect(screen.getByRole('textbox', { name: strings['ag.days'] })).toHaveValue('12');
});
