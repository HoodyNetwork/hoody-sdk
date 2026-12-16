// The reader says what the AI filter or a webhook decided in words: the API's own word ("quarantine") is never shown.
// A verified Hoody Email sender is another user's address, never Hoody itself: the badge and its tip say so.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent } from '@app/testing';
import { MB_MAIN, world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('AI filter and webhook verdicts', () => {
  it('quarantine and wake read as words, never as the API value', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'quarantine', hook: 'wake' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    await screen.findByText(strings['verdict.ai'].replace('{{result}}', strings['verdict.action.quarantine']), undefined, WAIT);
    expect(screen.getByText(strings['verdict.hook'].replace('{{result}}', strings['verdict.action.wake']))).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/quarantine|: wake/);
    cleanup();
  });

  it('a strict AI filter that did not answer in time reads as that, never as "timeout" or "another decision"', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'timeout', hook: 'keep' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    await screen.findByText(strings['verdict.ai'].replace('{{result}}', strings['verdict.action.timeout']), undefined, WAIT);
    expect(document.body.textContent ?? '').not.toMatch(/: timeout/);
    expect(document.body.textContent ?? '').not.toContain(strings['verdict.ai'].replace('{{result}}', strings['verdict.action.other']));
    cleanup();
  });

  it('a strict AI filter that could not run reads as that, never as "another decision"', async () => {
    await renderPage(page, { rules: world({ decided: { ai: 'unavailable', hook: 'keep' } }), path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001` });
    await screen.findByText(strings['verdict.ai'].replace('{{result}}', strings['verdict.action.unavailable']), undefined, WAIT);
    expect(document.body.textContent ?? '').not.toContain(strings['verdict.ai'].replace('{{result}}', strings['verdict.action.other']));
    cleanup();
  });

  it("a verified Hoody Email sender: the badge names the address, and its tip says it is not a message from Hoody", async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0002` });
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
