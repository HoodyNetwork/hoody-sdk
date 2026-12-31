// Vitest: the line for agents on the Domains list follows the server's purchase switch (limits purchase_enabled), like
// Find and Checkout (buying-off.test.tsx). On: the window's line, its first prompt and its Can do list name the purchase.
// Off, or while the limits are not read: the same places say what an agent can still do, and none names a purchase.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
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

/** What the window's line, the first prompt (whole, for your own agent) and the Can do tab say on the page as it is now.
 *  The window opens from the head's own menu. */
async function said(): Promise<{ line: string; prompt: string; can: string }> {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'More actions' }));
  // An entry that opens a window ends in "…".
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${hint['hint.label']}`) }, READ));
  const drawer = await screen.findByRole('dialog', { name: hint['hint.title'] }, READ);
  const line = drawer.textContent ?? '';
  await user.click(within(drawer).getByRole('radio', { name: hint['hint.prompts.remoteLabel'] }));
  await user.click(within(drawer).getAllByRole('button', { name: hint['hint.promptAll'] })[0]!);
  const prompt = within(drawer).getByRole('list', { name: hint['hint.prompts.list'] }).textContent ?? '';
  await user.click(within(drawer).getByRole('tab', { name: hint['hint.tab.can'] }));
  const can = within(drawer).getByRole('group', { name: hint['hint.can.here'] }).textContent ?? '';
  return { line, prompt, can };
}

describe('the line for agents on Domains', () => {
  it('buying on: the line, the prompt and the list name the purchase', async () => {
    await renderPage(page, { path: '/domains' });
    // The list is read, so the limits had their time to answer too.
    await screen.findAllByText('ada.dev', undefined, READ);
    const { line, prompt, can } = await said();
    expect(line).toContain(strings['agents.line']);
    expect(prompt).toContain('hoody domains register');
    expect(can).toContain(hint['can.domains.2']);
  });

  it('buying off: the same places, without a purchase', async () => {
    await renderPage(page, { state: 'salesOff', path: '/domains' });
    // The list is read, so the limits had their time to answer too.
    await screen.findAllByText('ada.dev', undefined, READ);
    const { line, prompt, can } = await said();
    expect(line).toContain(strings['agents.line.off']);
    expect(line).not.toContain(strings['agents.line']);
    expect(prompt).toContain('hoody domains point');
    expect(can).toContain(hint['can.domains.1']);
    for (const text of [strings['agents.line.off'], prompt, can]) expect(text).not.toMatch(BUYS);
  });

  it('limits not read: no purchase is named', async () => {
    await renderPage(page, { path: '/domains', rules: [reply(routes.limits, () => ({ status: 503, body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'off' } }))] });
    await screen.findAllByText('ada.dev', undefined, READ);
    const { line } = await said();
    expect(line).toContain(strings['agents.line.off']);
    expect(line).not.toContain(strings['agents.line']);
  });
});
