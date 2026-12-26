// A typed reply not sent yet lives in the ticket's reply box only: opening another ticket, or another page, asks "Discard
// changes?" first. A reply that is out asks nothing (its answer waits for the next box of the ticket: remount.test).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { expect, it } from 'vitest';
import { T_LONG, T_OPEN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const TEXT = 'Any news on the invoice?';
const box = () => screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);

it('another ticket opened over a typed reply: asks; Keep editing keeps it, Discard opens the other ticket', { timeout: 60000 }, async () => {
  const r = await renderPage(page, { path: `/support?sel=${T_OPEN.id}` });
  const go = (href: string) => act(async () => { void r.router.navigate({ href } as never); await new Promise((res) => setTimeout(res, 20)); });
  const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
  await userEvent.type(await box(), TEXT);
  await go(`/support?sel=${T_LONG.id}`);
  await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
  expect(await box()).toHaveValue(TEXT);
  await go(`/support?sel=${T_LONG.id}`);
  await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
  await waitFor(async () => expect(await box()).toHaveValue(''), SLOW);
  expect(r.router.state.location.search).toMatchObject({ sel: String(T_LONG.id) });
});
