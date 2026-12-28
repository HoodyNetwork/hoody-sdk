// A mailbox's setting or a domain's catch-all that is not part of the plan: beside the sentence stands the way to a bigger plan.
import { answers, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 15_000 };

/** The plan's answer with this feature left out of it. */
const without = (key: string) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: 1_900_000_000,
  items: usageItems().map((it) => (it.key === key ? { ...it, allowed: false } : it)),
  sending: { mode: 'full', state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true }, mailboxes: [],
}));

/** Presses the way to a bigger plan that stands nearest to the sentence. */
async function pressBeside(sentence: string): Promise<void> {
  let part: HTMLElement | null = (await screen.findAllByText(sentence, undefined, WAIT))[0] ?? null;
  while (part && within(part).queryAllByRole('button', { name: strings['usage.upgrade'] }).length === 0) part = part.parentElement;
  if (!part) throw new Error(`no way to a bigger plan by "${sentence}"`);
  await userEvent.click(within(part).getByRole('button', { name: strings['usage.upgrade'] }));
}

describe('what the plan does not hold says where a bigger one is', () => {
  it.each([
    ['ai_filter_allowed', strings['ent.ai_filter_allowed.off'], `/mail/addresses/${MB_MAIN}?section=filter`],
    ['auto_reply_allowed', strings['ent.auto_reply_allowed.off'], `/mail/addresses/${MB_MAIN}?section=autoreply`],
    ['sharing_allowed', strings['ent.sharing_allowed.off'], `/mail/addresses/${MB_MAIN}?section=sharing`],
    ['catch_all_allowed', strings['ent.catch_all_allowed.off'], '/mail/domains/d00000000000000000000001'],
  ])('%s', async (key, sentence, path) => {
    const r = await renderPage(page, { path, rules: [without(key)] });
    await pressBeside(sentence);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'), WAIT);
  }, 60_000);
});
