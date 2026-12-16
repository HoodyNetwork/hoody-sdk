// A very long email's formatted view is shortened: the reader says so and where the original is (More actions).
// Its plain text may be shortened too: shown as the email's view, the reader says so the same way, and a reply's folded
// original text says it is shown in part.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN, world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const path = `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001`;
// The email's own view is drawn (with any note above it in the same pass), not just the thread around it.
const emailShown = () => waitFor(() => expect(document.querySelector('[data-mail-frame]')).not.toBeNull(), WAIT);

describe('a shortened view', () => {
  it('says the email is shown in part, with the original to download', async () => {
    await renderPage(page, { rules: world({ clippedView: true }), path });
    await screen.findByText(strings['reader.clipped'], undefined, WAIT);
    // The original is one press away under More actions, where the note says it is.
    await userEvent.click(screen.getAllByRole('button', { name: kitStrings['action.more'] }).at(-1)!);
    expect(await screen.findByRole('menuitem', { name: new RegExp(strings['reader.eml']) }, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('a whole view says nothing of the kind', async () => {
    await renderPage(page, { rules: world(), path });
    await emailShown();
    expect(screen.queryByText(strings['reader.clipped'])).toBeNull();
    cleanup();
  });
});

describe('a shortened plain text', () => {
  it('an email of text only says it is shown in part', async () => {
    await renderPage(page, { rules: world({ firstDetail: { has_html: false, text_clipped: true } }), path });
    await screen.findByText(strings['reader.clipped'], undefined, WAIT);
    cleanup();
  });

  it('under a whole formatted view it says nothing: the formatted view is what is shown', async () => {
    await renderPage(page, { rules: world({ firstDetail: { has_html: true, text_clipped: true } }), path });
    await emailShown();
    expect(screen.queryByText(strings['reader.clipped'])).toBeNull();
    cleanup();
  });

  it('a reply marks the original text it folds under the box as shown in part', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ firstDetail: { text_clipped: true } }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.original']) }, WAIT));
    expect(await within(d).findByRole('textbox', { name: strings['compose.originalText'] }, WAIT)).toHaveAccessibleDescription(strings['compose.originalClipped']);
    cleanup();
  });

  it('a whole original text carries no such note', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world(), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.original']) }, WAIT));
    expect(await within(d).findByRole('textbox', { name: strings['compose.originalText'] }, WAIT)).not.toHaveAccessibleDescription();
    cleanup();
  });
});
