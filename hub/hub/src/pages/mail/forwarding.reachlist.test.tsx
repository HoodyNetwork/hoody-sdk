// Forwarding on the web, a link to its addresses that asks for a state or for words: the addresses' table answers it.
// drawn: which of the page's two lists takes the state and the words of the address shows only on the drawn page
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';

const NOW = Math.floor(Date.now() / 1000);
const dest = (n: number, address: string, state: string) => ({
  id: `de${String(n).padStart(22, '0')}`, address, state, pause_reason: null, confirm_sends: 1, last_confirm_at: NOW, created_at: NOW, updated_at: NOW,
});
const two = { items: [dest(1, 'one@example.test', 'confirmed'), dest(2, 'two@example.test', 'pending')] };
const said = () => document.getElementById('mail-fwd-dests')?.textContent ?? '';
afterEach(() => cleanup());

describe('a link to the forwarding addresses', () => {
  it.each([['state=pending'], ['q=two']])('with %s shows what it asks for', async (ask) => {
    await renderPage(page, { path: `/mail/forwarding?tab=destinations&${ask}`, rules: [reply(routes.destinations, () => answers.ok(two))] });
    await waitFor(() => { if (!said().includes('two@example.test')) throw new Error(`the list says: ${said() || document.body.textContent}`); }, { timeout: 8000 });
    expect(said()).not.toContain('one@example.test');
  });
});
