// A Reply all whose audience gives the server another From than the plain reply it previewed: naming the shown From is
// refused once, the From field says so and asks for a pick, and the picked address is sent (no second refusal).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN, served, world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
/** compose.fromChanged, naming the address the reply was refused from. */
const changedFrom = new RegExp(`^${strings['compose.fromChangedFrom'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{\\{old\\}\\}', '.+')}$`);
afterEach(() => cleanup());

const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });

describe('a Reply all whose From the server names differently', () => {
  it('is refused once; the From field asks for a pick, and the picked address goes', async () => {
    const user = userEvent.setup();
    served.reply = null;
    served.refusedReplies = 0;
    await renderPage(page, { rules: world({ replyAllFromDiffers: true }), path: `/mail?reply=${MB_MAIN}/m0001/all` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyAllTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks all');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(changedFrom, undefined, WAIT)).toBeInTheDocument();
    // The fresh read names the same From: Send stays off until an address is picked, so the refusal never repeats.
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.pickFrom']), WAIT);
    expect(served.refusedReplies).toBe(1);
    await user.click(within(d).getByRole('button', { name: new RegExp(strings['compose.from']) }));
    const opts = await screen.findAllByRole('option', undefined, WAIT);
    await user.click(opts[0]!);
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect((served.reply as { from_address_id?: string } | null)?.from_address_id).toBeTruthy(), WAIT);
    expect(served.reply).not.toHaveProperty('expect_from');
    expect(served.refusedReplies).toBe(1);
  });
});
