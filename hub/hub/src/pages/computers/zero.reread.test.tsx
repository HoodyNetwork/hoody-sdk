// Vitest: an account with no server sees one card on Computers, Servers and Projects, and the card stays while the lists
// are read again: a half-typed code is kept, a refused code is said beside its field, and a code that was taken but
// brought no server is said too (its send reads the lists again).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, redeemRoute, reply } from '@core';
import page from './page';
import strings from './strings.en.json';

const PATHS = ['/computers', '/computers/servers', '/computers/projects'] as const;
const WAIT = { timeout: 8000 };
const codeField = () => screen.findByLabelText<HTMLInputElement>(strings['zero.invite.label'], undefined, WAIT);
const sendCode = async () => {
  await userEvent.type(await codeField(), 'AAA111');
  await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
};

describe('computers with no server: the card through a re-read', () => {
  it.each(PATHS)('%s: the lists are read again and the half-typed code stays in its field', async (path) => {
    const r = await renderPage(page, { state: 'emptyNoProject', path });
    const field = await codeField();
    await userEvent.type(field, 'AAA');
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    // Gone for a moment is gone: the card would come back with a new field, or its code lost.
    let gone = 0;
    const seen = new MutationObserver(() => { if (!field.isConnected) gone += 1; });
    seen.observe(document.body, { childList: true, subtree: true });
    await r.queryClient.invalidateQueries();
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    const now = await codeField();
    seen.disconnect();
    expect({ gone, same: now === field, value: now.value }).toEqual({ gone: 0, same: true, value: 'AAA' });
  }, 30000);

  it.each(PATHS)('%s: a code that was taken and brought no server is said', async (path) => {
    const taken = { unlocked: true, required: true, free_server_waiting: false, server: null, project: null, computer: null, claim_blocked_reason: 'pool_empty' };
    const r = await renderPage(page, { state: 'emptyNoProject', path, rules: [reply(redeemRoute, () => answers.ok({ statusCode: 200, message: 'ok', data: taken }))] });
    await sendCode();
    await screen.findByText(strings['zero.redeemed'], undefined, WAIT);
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    expect(screen.getByText(strings['zero.redeemed'])).toBeInTheDocument();
  }, 30000);

  it.each(PATHS)('%s: a refused code is said, and stays in its field', async (path) => {
    const r = await renderPage(page, { state: 'emptyNoProject', path, rules: [reply(redeemRoute, () => answers.refused(404, 'NOT_FOUND'))] });
    await sendCode();
    await screen.findByText(strings['zero.invite.refused'], undefined, WAIT);
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    expect(screen.getByText(strings['zero.invite.refused'])).toBeInTheDocument();
    expect(await codeField()).toHaveValue('AAA111');
  }, 30000);
});
