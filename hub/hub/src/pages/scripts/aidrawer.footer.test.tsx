// Vitest on the assistant of an opened script. On the web it stands under the code, not in a window: Send until there is a
// proposal, then Use this change as the one primary with Send beside it to ask again; closing over unsent words only folds
// it, so the words are still there when it opens again. (The terminal keeps the drawer.)
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const region = () => screen.findByRole('region', { name: strings['ai.title'] }, { timeout: 5000 });
const open = async () => {
  await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&ai=1' });
  const d = await region();
  await within(d).findByRole('textbox', { name: strings['ai.ask'] }, { timeout: 5000 });
  return d;
};
const send = (d: HTMLElement) => within(d).getByRole('button', { name: strings['ai.send'] });
const primaryOf = (d: HTMLElement) => [...d.querySelectorAll('[data-variant="primary"]')].map((b) => b.textContent?.trim());

describe('the assistant under the code', () => {
  it('before a proposal: one Send, off until there are words', async () => {
    const d = await open();
    expect(send(d)).toBeDisabled();
    expect(within(d).queryByRole('button', { name: strings['ai.use'] })).toBeNull();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
    expect(send(d)).toBeEnabled();
  }, 30000);

  it('with a proposal: Use this change is the one primary, Send stays beside it', async () => {
    const d = await open();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
    await userEvent.click(send(d));
    expect(await within(d).findByText('Adds a 404 for unknown cities.', {}, { timeout: 5000 })).toBeTruthy();
    await waitFor(() => expect(primaryOf(d)).toEqual([strings['ai.use']]));
    expect(send(d)).toBeTruthy();
    expect(within(d).getByRole('heading', { name: strings['ai.proposal'] }).closest('section')).not.toBeNull();
  }, 30000);

  it('closing over unsent words folds it and keeps them', async () => {
    const d = await open();
    const box = within(d).getByRole('textbox', { name: strings['ai.ask'] });
    await userEvent.type(box, 'rename the city field');
    await userEvent.click(within(d).getByRole('button', { name: strings['ai.close'] }));
    await waitFor(() => expect(d).toHaveAttribute('hidden'));
    expect(box).toHaveValue('rename the city field');
    expect(within(d).queryByRole('button', { name: strings['magic.discard'], hidden: true })).toBeNull();
    expect(d).toBeInTheDocument();
  }, 30000);

  it('Discard lets a proposal go: the assistant closes, and opened again it holds nothing', async () => {
    const d = await open();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
    await userEvent.click(send(d));
    await within(d).findByText('Adds a 404 for unknown cities.', {}, { timeout: 5000 });
    await userEvent.click(within(d).getByRole('button', { name: strings['magic.discard'] }));
    await waitFor(() => expect(screen.queryByRole('region', { name: strings['ai.title'] })).toBeNull());
    expect(screen.queryByText('Adds a 404 for unknown cities.')).toBeNull();
  }, 30000);

  it.each(['overview', 'settings'])('a link to the assistant opens it from the %s view too', async (tab) => {
    await renderPage(page, { path: `/scripts?sel=atlas.00a1~weather.ts&tab=${tab}&ai=1` });
    expect(await region()).not.toHaveAttribute('hidden');
  }, 30000);
});
