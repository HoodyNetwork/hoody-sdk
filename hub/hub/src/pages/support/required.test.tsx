// Vitest: the New ticket form's Send ticket waits for the required fields and its foot names the first one missing; the
// reply box keeps Send live, focuses its empty field on press and names it. Neither sends a request.
import { act, renderPage, screen, userEvent } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { beforeEach, describe, expect, it } from 'vitest';
import { T_OPEN, requestLog } from './fixtures';
import { putPrefill, resetPrefillForTests, type Prefill } from './links';
import { CATEGORIES } from './logic';
import page from './page';
import pickStrings from '@kit/pick/strings.en.json';
import strings from './strings.en.json';

const SLOW = { timeout: 15000 };

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  requestLog.length = 0;
});

async function openWith(prefill: Prefill | null) {
  const r = await renderPage(page, { path: '/support' });
  if (prefill) putPrefill(prefill);
  await act(async () => {
    await r.router.navigate({ href: '/support?new=1' } as never);
  });
  await screen.findByRole('textbox', { name: strings['new.subject'] }, SLOW);
  const send = screen.getByRole('button', { name: strings['action.sendTicket'] });
  return { send };
}
const off = (el: HTMLElement) => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';

describe('New ticket: Send ticket waits for the required fields', () => {
  it('an empty form: Send ticket waits, the foot asks for the category, a press sends nothing', { timeout: 60000 }, async () => {
    const { send } = await openWith(null);
    expect(off(send)).toBe(true);
    await userEvent.click(send);
    // In the foot, and as the button's own reason.
    expect((await screen.findAllByText(strings['new.need.category'])).length).toBeGreaterThan(0);
    expect(requestLog.filter((r) => r.route === 'create')).toHaveLength(0);
  });

  it('the category list keeps an icon on every choice when it opens, and typing narrows it', { timeout: 60000 }, async () => {
    await openWith(null);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['new.category']) }));
    const all = await screen.findAllByRole('option');
    expect(all).toHaveLength(CATEGORIES.length);
    for (const o of all) expect(o.querySelector('svg'), o.textContent ?? '').not.toBeNull();
    await userEvent.type(screen.getByLabelText(pickStrings.searchIn.replace('{{label}}', strings['new.category'])), strings['category.billing']);
    const left = screen.getAllByRole('option');
    expect(left.length).toBeLessThan(all.length);
    await userEvent.click(screen.getByRole('option', { name: new RegExp(`^${strings['category.billing']}`) }));
    expect(screen.getByRole('button', { name: new RegExp(strings['new.category']) })).toHaveTextContent(strings['category.billing']);
  });

  it('a category only: the foot asks for the subject', { timeout: 60000 }, async () => {
    const { send } = await openWith({ category: 'billing' });
    expect(off(send)).toBe(true);
    await userEvent.click(send);
    expect((await screen.findAllByText(strings['new.need.subject'])).length).toBeGreaterThan(0);
    expect(requestLog.filter((r) => r.route === 'create')).toHaveLength(0);
  });

  it('category and subject: the foot asks for the message; spaces alone are not a message, a first word frees the button', { timeout: 60000 }, async () => {
    const { send } = await openWith({ category: 'billing', subject: 'Invoice shows the wrong country', body: '   ' });
    expect(off(send)).toBe(true);
    await userEvent.click(send);
    expect((await screen.findAllByText(strings['new.need.message'])).length).toBeGreaterThan(0);
    expect(requestLog.filter((r) => r.route === 'create')).toHaveLength(0);
    await userEvent.type(screen.getByRole('textbox', { name: strings['new.message'] }), 'Wrong country.');
    expect(off(send)).toBe(false);
    expect(screen.getByText(strings['new.hint'])).toBeInTheDocument();
  });

  it('all three filled: Send ticket is live with no missing-field errors', { timeout: 60000 }, async () => {
    const { send } = await openWith({ category: 'billing', subject: 'Invoice shows the wrong country', body: 'The country on my invoice is wrong.' });
    expect(off(send)).toBe(false);
    expect(screen.queryByText(strings['new.need.category'])).toBeNull();
    expect(screen.queryByText(strings['new.need.subject'])).toBeNull();
    expect(screen.queryByText(strings['new.need.message'])).toBeNull();
  });

  it('subject and message carry the required mark', { timeout: 60000 }, async () => {
    await openWith(null);
    expect(screen.getByRole('textbox', { name: strings['new.subject'] })).toBeRequired();
    expect(screen.getByRole('textbox', { name: strings['new.message'] })).toBeRequired();
  });
});

describe('Reply: Send stays live and validates an empty message on press', () => {
  it('an empty reply: pressing Send asks for the message, focuses the field, and sends nothing', { timeout: 60000 }, async () => {
    await renderPage(page, { path: `/support?sel=${String(T_OPEN.id)}` });
    const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
    const send = () => screen.getByRole('button', { name: strings['action.send'] });
    expect(off(send())).toBe(false);
    await userEvent.click(send());
    expect(await screen.findByText(strings['new.need.message'])).toBeInTheDocument();
    expect(box).toHaveFocus();
    expect(requestLog.filter((r) => r.route === 'reply')).toHaveLength(0);
    await userEvent.type(box, 'Any news on the invoice?');
    expect(screen.queryByText(strings['new.need.message'])).toBeNull();
  });
});
