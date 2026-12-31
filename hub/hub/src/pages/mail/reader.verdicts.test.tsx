// The reader says what the AI filter or a webhook decided in words: the API's own word ("quarantine") is never shown.
// A verified Hoody Email sender is another user's address, never Hoody itself: the badge and its tip say so.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, world } from './fixtures';
import { arrived } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('AI filter and webhook verdicts', () => {
  it('quarantine and wake read as words, never as the API value', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'quarantine', hook: 'wake' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    const path = within(await arrived());
    expect(await path.findByText(strings['verdict.action.quarantine'], undefined, WAIT)).toBeInTheDocument();
    // Said on the webhook that made it, by its own name, or as "Webhook" when it can't be told which one did.
    // Looked for again each time: the name takes the word's place once the webhooks are read.
    await waitFor(() => expect(path.getByText(strings['verdict.action.wake'])).toBeInTheDocument(), WAIT);
    expect(document.body.textContent ?? '').not.toMatch(/quarantine|: wake/);
    cleanup();
  });

  it('a webhook\'s decision is still said once that webhook is gone', async () => {
    const none = reply(routes.hooks, () => answers.ok({ items: [] }));
    await renderPage(page, { rules: [none, ...world({ decided: { ai: 'not_run', hook: 'wake' } })], path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    const path = within(await arrived());
    // Its row is a way to the webhooks, named "Webhook": no webhook is named that may not have made it.
    const said = await path.findByText(strings['verdict.action.wake'], undefined, WAIT);
    expect(said.closest('li')?.textContent).toContain(strings['hook.one']);
    cleanup();
  });

  it('a strict AI filter that did not answer in time reads as that, never as "timeout" or "another decision"', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'timeout', hook: 'keep' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    const path = await arrived();
    expect(await within(path).findByText(strings['verdict.action.timeout'], undefined, WAIT)).toBeInTheDocument();
    expect(path.textContent ?? '').not.toMatch(/timeout/);
    expect(path.textContent ?? '').not.toContain(strings['verdict.action.other']);
    cleanup();
  });

  it('a strict AI filter that could not run reads as that, never as "another decision"', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'unavailable', hook: 'keep' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    const path = await arrived();
    expect(await within(path).findByText(strings['verdict.action.unavailable'], undefined, WAIT)).toBeInTheDocument();
    expect(path.textContent ?? '').not.toContain(strings['verdict.action.other']);
    cleanup();
  });

  it("a verified Hoody Email sender: the badge names the address, and its tip says it is not a message from Hoody", async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0002` });
    await arrived();
    const badge = await screen.findByText(strings['verdict.hoody'], undefined, WAIT);
    await userEvent.click(badge);
    expect(await screen.findByText(strings['verdict.hoodyTip'], undefined, WAIT)).toBeInTheDocument();
    expect(strings['verdict.hoody']).not.toMatch(/^Verified Hoody sender$/);
    cleanup();
  });

  it('wake reads as what the product does: kept in the Inbox, with no promise of a notice, a flag or an agent', () => {
    for (const k of ['verdict.action.wake', 'aifilter.verdict.wake'] as const) {
      expect(strings[k]).toMatch(/keep|kept/i);
      expect(strings[k]).not.toMatch(/agent|notif|alert|flag|point/i);
    }
  });

  it("each verdict word is that filter's decision, never where the email ended up", () => {
    for (const k of ['keep', 'spam', 'quarantine', 'delete', 'wake', 'other'] as const) {
      expect(strings[`verdict.action.${k}`]).not.toMatch(/kept|moved|deleted|passed|marked/i);
    }
  });
});
