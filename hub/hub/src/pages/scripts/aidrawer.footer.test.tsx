// Vitest on the Ask drawer's frame: one primary per state in the footer (Send until there is a proposal, then Use this
// change with Send beside it to ask again), Close as the kit's Cancel (it asks over unsent words, as × and Esc do), and
// the proposal as a flat section of the drawer, not a card inside it.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import kitOverlay from '@kit/overlays/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const open = async () => {
  await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&ai=1' });
  const d = await screen.findByRole('dialog', { name: strings['ai.title'] }, { timeout: 5000 });
  await within(d).findByRole('textbox', { name: strings['ai.ask'] }, { timeout: 5000 });
  return d;
};
const footOf = (d: HTMLElement) => {
  const f = d.querySelector('footer');
  expect(f).not.toBeNull();
  return f as HTMLElement;
};
const primaryOf = (f: HTMLElement) => [...f.querySelectorAll('[data-variant="primary"]')].map((b) => b.textContent?.trim());
const names = (f: HTMLElement) => within(f).getAllByRole('button').map((b) => b.textContent?.trim());

describe('the Ask drawer frame', () => {
  it('before a proposal: Close and Send in the footer, Send last, off until there are words', async () => {
    const d = await open();
    const f = footOf(d);
    expect(names(f)).toEqual([strings['ai.close'], strings['ai.send']]);
    expect(within(f).getByRole('button', { name: strings['ai.send'] })).toBeDisabled();
    expect(primaryOf(f)).toEqual([strings['ai.send']]);
    // Send is in the footer only: the body has no second one.
    expect(within(d).getAllByRole('button', { name: strings['ai.send'] })).toHaveLength(1);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
    expect(within(f).getByRole('button', { name: strings['ai.send'] })).toBeEnabled();
  }, 30000);

  it('with a proposal: Use this change is the primary (last), Send stays beside it, and the proposal is a flat section', async () => {
    const d = await open();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'return 404 for unknown cities');
    await userEvent.click(within(footOf(d)).getByRole('button', { name: strings['ai.send'] }));
    expect(await within(d).findByText('Adds a 404 for unknown cities.', {}, { timeout: 5000 })).toBeTruthy();
    const f = footOf(d);
    await waitFor(() => expect(names(f)).toEqual([strings['ai.send'], strings['ai.close'], strings['ai.use']]));
    expect(primaryOf(f)).toEqual([strings['ai.use']]);
    const heading = within(d).getByRole('heading', { name: strings['ai.proposal'] });
    expect(heading.tagName).toBe('H3');
    expect(heading.closest('section')).not.toBeNull();
    expect(within(d).getAllByRole('button', { name: strings['ai.send'] })).toHaveLength(1);
  }, 30000);

  it('Close over unsent words asks first, as the header close does', async () => {
    const d = await open();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['ai.ask'] }), 'rename the city field');
    await userEvent.click(within(footOf(d)).getByRole('button', { name: strings['ai.close'] }));
    expect(await within(d).findByText(kitOverlay.discardAsk)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: strings['ai.title'] })).toBeInTheDocument();
  }, 30000);
});
