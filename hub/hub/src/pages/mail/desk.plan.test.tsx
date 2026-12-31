// Email's start page on the web: what the plan lacks (an own domain, forwarding) stays in sight, says so in one sentence and leads to
// its page, which has the way to the plans. Without a server and on the free server; a paid plan has the usual words.
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { answers, reply } from '@core';
import { tierItems, usageItems, world } from './fixtures';
import page from './page';
import pitch from './parts/pitch.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

vi.mock('@core', async (orig) => {
  const core = await orig<{ hostEnv: () => object }>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: true }) };
});

const WAIT = { timeout: 20_000 };
afterEach(cleanup);
const usage = (tier: string, items: unknown[], mode: string) => reply(routes.usage, () => answers.ok({
  tier, resets_at: Math.floor(Date.now() / 1000) + 3600, items,
  sending: { mode, state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));

it.each([
  ['no server', usage('no_server', tierItems('no_server'), 'none')],
  ['the free server', usage('free', tierItems('free'), 'full')],
] as const)('%s: both stay, each with its sentence and its page', async (_name, rule) => {
  await renderPage(page, { rules: [rule, ...world({ empty: true })], path: '/mail' });
  expect((await screen.findByText(pitch['tile.domain'], {}, WAIT)).closest('li')!.querySelector('a')!.getAttribute('href')).toContain('/mail/domains');
  expect(screen.getByText(pitch['tile.forward']).closest('li')!.querySelector('a')!.getAttribute('href')).toContain('/mail/forwarding');
}, 60_000);

it('a paid plan: the usual words', async () => {
  await renderPage(page, { rules: [usage('paid', usageItems(), 'full'), ...world({ empty: true })], path: '/mail' });
  expect(await screen.findByText(strings['desk.noDomain'], {}, WAIT)).toBeInTheDocument();
  expect(screen.getByText(strings['desk.forwardingNote'])).toBeInTheDocument();
  expect(screen.queryByText(pitch['tile.domain'])).toBeNull();
}, 60_000);
