// The compose drawer says why Send is off in its footer whatever the reason, marks a reply's From that changed under
// it, counts a day whose limit the last press found used up as full, and greys the signature with the rest of a
// locked draft.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
/** compose.fromChanged, naming the address the reply was refused from. */
const changedFrom = new RegExp(`^${strings['compose.fromChangedFrom'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{\\{old\\}\\}', '.+')}$`);
afterEach(() => cleanup());

const footReason = (d: HTMLElement): string | null => d.querySelector('[data-drawer-reason]')?.textContent ?? null;

describe('compose footer and fields', () => {
  it("a reply whose From is not known: the footer says why Send is off", async () => {
    await renderPage(page, { state: 'replyFromUnknown', path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(footReason(d)).toBe(strings['compose.pickFrom']), WAIT);
  });

  it('a reply whose From changed at send: a notice under From says so, and the good address never looks invalid', async () => {
    await renderPage(page, { state: 'replyFromChanged', path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await userEvent.type(await within(d).findByRole('textbox', { name: strings['compose.body'] }, WAIT), 'Thanks');
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.send'] }));
    await within(d).findByText(changedFrom, undefined, WAIT);
    // A warn notice, not the field's error look: the address it now names is a good one.
    expect(d.querySelector('[data-invalid]')).toBeNull();
  });

  it('a send that may have gone: the held notice at the top says so, and the footer does not say it again', async () => {
    await renderPage(page, { state: 'sendUnknown', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await userEvent.type(await within(d).findByRole('textbox', { name: strings['compose.to'] }, WAIT), 'billing@acme.example.test{Enter}');
    await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.send'] }));
    await within(d).findByText(strings['held.send'], { exact: false }, WAIT);
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['compose.send'] })).toHaveAccessibleDescription(strings['compose.heldOff']), WAIT);
    expect(footReason(d)).toBeNull();
  });

  it("a send refused for today's limit: the summary counts the day as full", async () => {
    await renderPage(page, { state: 'sendFailed', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const to = await within(d).findByRole('textbox', { name: strings['compose.to'] }, WAIT);
    await userEvent.type(to, 'billing@acme.example.test{Enter}');
    await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.send'] }));
    await waitFor(() => expect(within(d).getAllByText(strings['compose.capFull'], { exact: false }).length).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(within(d).getByText('100 of 100')).toBeInTheDocument(), WAIT);
  });

  it('with no sending in the plan: the signature switch is off and its preview is not drawn', async () => {
    await renderPage(page, { state: 'notEntitled', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const sw = await within(d).findByRole('switch', { name: strings['compose.signature'] }, WAIT);
    await waitFor(() => expect(sw).toBeDisabled(), WAIT);
    expect(within(d).queryByRole('textbox', { name: strings['compose.signatureText'] })).toBeNull();
  });

  it('a draft that may still send: the signature preview shows, read-only', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    const sig = await within(d).findByRole('textbox', { name: strings['compose.signatureText'] }, WAIT);
    expect(sig).toHaveAttribute('readonly');
  });
});
