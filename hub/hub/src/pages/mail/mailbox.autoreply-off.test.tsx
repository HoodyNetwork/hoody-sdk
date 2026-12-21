// Turning auto-reply off with edited words saves the words too (one save, off), and when only the plain off call is
// possible the edits stay on screen.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, tierItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const on = { mailbox_id: MB_MAIN, enabled: true, subject: 'Away', body_text: 'Back soon', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null };
const section = async (title: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name: title }, WAIT)).closest('section') as HTMLElement;

async function editAndTurnOff(s: HTMLElement): Promise<void> {
  const subject = within(s).getByRole('textbox', { name: new RegExp(strings['compose.subject']) });
  await userEvent.clear(subject);
  await userEvent.type(subject, 'Out until Monday');
  await userEvent.click(within(s).getByRole('switch', { name: strings['ar.on'] }));
  await userEvent.click(within(s).getByRole('button', { name: strings['box.save'] }));
}

describe('auto-reply turned off with edits', () => {
  it('saves off together with the new words, never the plain off call', T, async () => {
    const puts: Record<string, unknown>[] = [];
    let offs = 0;
    let saved = on;
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [
        reply(routes.autoReply, () => answers.ok(saved)),
        reply(routes.autoReplySet, (r) => { const b = r.body as Record<string, unknown>; puts.push(b); saved = { ...saved, enabled: b.enabled === true, subject: String(b.subject) }; return answers.ok(saved); }),
        reply(routes.autoReplyOff, () => { offs++; saved = { ...saved, enabled: false }; return answers.ok(saved); }),
      ],
    });
    const s = await section(strings['ar.title']);
    await within(s).findByDisplayValue('Away', undefined, WAIT);
    await editAndTurnOff(s);
    await waitFor(() => expect(puts).toHaveLength(1), WAIT);
    expect(puts[0]).toMatchObject({ enabled: false, subject: 'Out until Monday' });
    expect(offs).toBe(0);
    cleanup();
  });

  it('when only the off call is possible, it runs and the edited words stay', T, async () => {
    let offs = 0;
    let saved = on;
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [
        reply(routes.autoReply, () => answers.ok(saved)),
        reply(routes.autoReplyOff, () => { offs++; saved = { ...saved, enabled: false }; return answers.ok(saved); }),
      ],
    });
    const s = await section(strings['ar.title']);
    await within(s).findByDisplayValue('Away', undefined, WAIT);
    // The message emptied: the one-call save (it needs words) is not possible, so the off call runs.
    await userEvent.clear(within(s).getByRole('textbox', { name: new RegExp(strings['ar.message']) }));
    await editAndTurnOff(s);
    await waitFor(() => expect(offs).toBe(1), WAIT);
    await waitFor(() => expect(within(s).getByRole('switch', { name: strings['ar.on'] })).not.toBeChecked(), WAIT);
    expect(within(s).getByDisplayValue('Out until Monday')).toBeInTheDocument();
    cleanup();
  });
});

describe('auto-reply while receive only (sending mode none wins over a plan setting that allows it)', () => {
  const receiveOnly = reply(routes.usage, () => answers.ok({
    tier: 'no_server', resets_at: Math.floor(Date.now() / 1000) + 3600,
    items: tierItems('no_server', { mailboxesUsed: 1 }).map((i) => (i.key === 'auto_reply_allowed' ? { ...i, allowed: true } : i)),
    sending: { mode: 'none', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
  }));

  it('a saved auto-reply can be turned off', T, async () => {
    let offs = 0;
    const puts: unknown[] = [];
    let saved = on;
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [
        receiveOnly,
        reply(routes.autoReply, () => answers.ok(saved)),
        reply(routes.autoReplySet, (r) => { puts.push(r.body); saved = { ...saved, enabled: (r.body as { enabled?: boolean }).enabled === true }; return answers.ok(saved); }),
        reply(routes.autoReplyOff, () => { offs++; saved = { ...saved, enabled: false }; return answers.ok(saved); }),
      ],
    });
    const s = await section(strings['ar.title']);
    await within(s).findByDisplayValue('Away', undefined, WAIT);
    await userEvent.click(within(s).getByRole('switch', { name: strings['ar.on'] }));
    await userEvent.click(within(s).getByRole('button', { name: strings['box.save'] }));
    await waitFor(() => expect(offs + puts.length).toBe(1), WAIT);
    expect(saved.enabled).toBe(false);
    cleanup();
  });

  it('a saved-off auto-reply cannot be turned on: the switch is off and says receive only', T, async () => {
    const saved = { ...on, enabled: false };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [receiveOnly, reply(routes.autoReply, () => answers.ok(saved))],
    });
    const s = await section(strings['ar.title']);
    await within(s).findByDisplayValue('Away', undefined, WAIT);
    const sw = within(s).getByRole('switch', { name: strings['ar.on'] });
    await waitFor(() => expect(sw.matches(':disabled') || sw.getAttribute('aria-disabled') === 'true').toBe(true), WAIT);
    expect(s.textContent).toContain(strings['freeServer.receiveOnly']);
    cleanup();
  });
});
