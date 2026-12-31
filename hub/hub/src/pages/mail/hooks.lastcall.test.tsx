// The Webhooks list on the web says of each webhook what became of its newest call: sent and when; not arrived and why, in place of
// "Active"; nothing at all when that read failed. One read for each webhook drawn, never a second one by itself.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import lanes from './parts/Lanes.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const call = (outcome: string) => ({ delivery_id: 'd70000000000000000000001', at: NOW - 300, outcome, http_status: outcome === 'ok' ? 200 : null, latency_ms: 80, decision: null, message_ref: null, attempt: 1, test: false });
const lane = async () => (await screen.findByRole('link', { name: lanes['hook.lane'].replace('{{name}}', 'hooks.example.test') }, WAIT)).closest('li') as HTMLElement;

describe('the newest call in the Webhooks list', () => {
  it('sent: how long ago; one read for each webhook', async () => {
    const asked: string[] = [];
    await renderPage(page, { path: '/mail/hooks', rules: [reply(routes.hookDeliveries, (r) => { asked.push(r.path); return answers.ok({ items: [call('ok')], next_cursor: null }); })] });
    const row = await lane();
    expect(await within(row).findByText(lanes['hook.lastSent'].replace('{{when}}', '5 minutes ago'), undefined, WAIT)).toBeInTheDocument();
    expect(within(row).getByText(strings['hook.state.active'])).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 500));
    expect(asked.length).toBe(new Set(asked).size);
    expect(asked.length).toBe(screen.getAllByRole('link', { name: /^Open / }).length);
    cleanup();
  });

  it('not arrived: that, in place of Active, and why', async () => {
    await renderPage(page, { path: '/mail/hooks', rules: [reply(routes.hookDeliveries, () => answers.ok({ items: [call('timeout')], next_cursor: null }))] });
    const row = await lane();
    expect(await within(row).findByText(lanes['hook.missed'], undefined, WAIT)).toBeInTheDocument();
    expect(row).toHaveTextContent(`${strings['hook.result.timeout']} · 5 minutes ago`);
    expect(within(row).queryByText(strings['hook.state.active'])).toBeNull();
    cleanup();
  });

  it('a read that failed says nothing of the webhook', async () => {
    let asked = 0;
    await renderPage(page, { path: '/mail/hooks', rules: [reply(routes.hookDeliveries, () => { asked += 1; return answers.refused(500, 'SERVER_ERROR'); })] });
    const row = await lane();
    await waitFor(() => expect(asked).toBeGreaterThan(0), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(within(row).getByText(strings['hook.state.active'])).toBeInTheDocument();
    expect(within(row).queryByText(lanes['hook.missed'])).toBeNull();
    expect(within(row).queryByText(strings['hook.noDeliveries'])).toBeNull();
    cleanup();
  });
});
