// Vitest: the line for agents on the Domains list follows the server's purchase switch (limits purchase_enabled), like
// Find and Checkout (buying-off.test.tsx). On: the line, the tip, the first prompt and the Can do list name the purchase.
// Off, or while the limits are not read: the same places say what an agent can still do, and none names a purchase.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import hint from '@kit/widgets/AgentHint.strings.en.json';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const BUYS = /\b(buy|buys|purchase|pay|paid|charged)\b|hoody domains register/i;
const READ = { timeout: 20_000 };

/** What the tip, the first prompt (whole, for your own agent) and the Can do tab say on the page as it is now. */
async function said(): Promise<{ tip: string; prompt: string; can: string }> {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `About ${hint['hint.tip.domains']}` }));
  const card = await screen.findByRole('dialog', { name: hint['hint.tip.title'] });
  const tip = card.textContent ?? '';
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: hint['hint.tip.title'] })).toBeNull());
  await user.click(screen.getByRole('button', { name: hint['hint.label'] }));
  const drawer = await screen.findByRole('dialog', { name: hint['hint.title'] });
  await user.click(within(drawer).getByRole('radio', { name: hint['hint.prompts.remoteLabel'] }));
  await user.click(within(drawer).getAllByRole('button', { name: hint['hint.promptAll'] })[0]!);
  const prompt = within(drawer).getByRole('list', { name: hint['hint.prompts.list'] }).textContent ?? '';
  await user.click(within(drawer).getByRole('tab', { name: hint['hint.tab.can'] }));
  const can = within(drawer).getByRole('group', { name: hint['hint.can.here'] }).textContent ?? '';
  return { tip, prompt, can };
}

describe('the line for agents on Domains', () => {
  it('buying on: the line, the tip, the prompt and the list name the purchase', async () => {
    await renderPage(page, { path: '/domains' });
    await screen.findByText(strings['agents.line'], undefined, READ);
    const { tip, prompt, can } = await said();
    expect(tip).toContain(hint['hint.tip.domains.buy']);
    expect(prompt).toContain('hoody domains register');
    expect(can).toContain(hint['can.domains.2']);
  });

  it('buying off: the same places, without a purchase', async () => {
    await renderPage(page, { state: 'salesOff', path: '/domains' });
    // The list is read, so the limits had their time to answer too.
    await screen.findAllByText('ada.dev', undefined, READ);
    expect(screen.getByText(strings['agents.line.off'])).toBeTruthy();
    expect(screen.queryByText(strings['agents.line'])).toBeNull();
    const { tip, prompt, can } = await said();
    expect(tip).toContain(hint['hint.tip.domains.find']);
    expect(prompt).toContain('hoody domains point');
    expect(can).toContain(hint['can.domains.1']);
    for (const text of [tip, prompt, can]) expect(text).not.toMatch(BUYS);
  });

  it('limits not read: no purchase is named', async () => {
    await renderPage(page, { path: '/domains', rules: [reply(routes.limits, () => ({ status: 503, body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'off' } }))] });
    await screen.findAllByText('ada.dev', undefined, READ);
    expect(screen.getByText(strings['agents.line.off'])).toBeTruthy();
    expect(screen.queryByText(strings['agents.line'])).toBeNull();
  });
});
