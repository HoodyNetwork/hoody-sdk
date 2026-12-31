// A reply to all names the audience it showed (expect_to / expect_cc). When the API works out another one, it refuses
// with the real To and Cc: the reply shows them, says why, and the next Send names them.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });

describe('reply to all: the audience the API works out', () => {
  it('a refused audience is shown with its sentence, and the next Send names it', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rule = reply(routes.reply, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return { status: 409, body: { statusCode: 409, error: 'MAIL_REPLY_RECIPIENTS_CHANGED', message: 'changed', data: { to: ['carol@example.test'], cc: ['dan@example.test'] } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [rule], path: `/mail?reply=${MB_MAIN}/m0001/all` });
    const d = await screen.findByRole('region', { name:strings['compose.replyAllTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks all');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await within(d).findByText(strings['compose.rcptChanged'], undefined, WAIT);
    expect(bodies[0]).toHaveProperty('expect_to');
    expect(within(d).getByText('carol@example.test')).toBeInTheDocument();
    expect(within(d).getByText('dan@example.test')).toBeInTheDocument();
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(2), WAIT);
    expect(bodies[1]).toMatchObject({ expect_to: ['carol@example.test'], expect_cc: ['dan@example.test'] });
    cleanup();
  });

  it('a plain reply names its audience too (empty Cc included), so the API can refuse a different one', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rule = reply(routes.reply, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return { status: 409, body: { statusCode: 409, error: 'MAIL_REPLY_RECIPIENTS_CHANGED', message: 'changed', data: { to: ['replyto@example.test'], cc: [] } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [rule], path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name:strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await within(d).findByText(strings['compose.rcptChanged'], undefined, WAIT);
    expect(bodies[0]).toHaveProperty('expect_to');
    expect(bodies[0]).toMatchObject({ expect_cc: [] });
    expect(within(d).getByText('replyto@example.test')).toBeInTheDocument();
    cleanup();
  });

  /** An account that may write to 25 people at once: neither the sample's own limit nor what Compose counts with before it is read. */
  const upTo25 = reply(routes.usage, () => answers.ok({
    tier: 'paid', resets_at: Math.floor(Date.now() / 1000) + 3600,
    items: usageItems().map((i) => (i.key === 'recipients_per_message' ? { ...i, max: 25 } : i)),
    sending: { mode: 'full', state: 'ok', external_available: true },
    forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
  }));
  async function refusedOnce(data: unknown, path: string, title: string, more: readonly FixtureRule[] = []) {
    const bodies: Record<string, unknown>[] = [];
    const rule = reply(routes.reply, (r) => {
      bodies.push((r.body ?? {}) as Record<string, unknown>);
      return bodies.length === 1
        ? { status: 409, body: { statusCode: 409, error: 'MAIL_REPLY_RECIPIENTS_CHANGED', message: 'changed', ...(data === undefined ? {} : { data }) } }
        : { status: 409, body: { statusCode: 409, error: 'MAIL_REPLY_RECIPIENTS_CHANGED', message: 'changed', data: { to: ['replyto@example.test'], cc: [] } } };
    });
    const user = userEvent.setup();
    await renderPage(page, { rules: [rule, ...more], path });
    const d = await screen.findByRole('region', { name:title }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks all');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    return { d, user, bodies };
  }

  it('a Cc with a quoted local part is still shown, and an address in both lists counts once', async () => {
    const { d } = await refusedOnce({ to: ['carol@example.test'], cc: ['"carol x"@example.test', 'carol@example.test'] }, `/mail?reply=${MB_MAIN}/m0001/all`, strings['compose.replyAllTitle'], [upTo25]);
    await within(d).findByText(strings['compose.rcptChanged'], undefined, WAIT);
    expect(within(d).getByText('"carol x"@example.test')).toBeInTheDocument();
    const counted = within(d).getByText(strings['compose.sumRcpt']).parentElement!;
    await waitFor(() => expect(counted).toHaveTextContent(strings['usage.of'].replace('{{used}}', '2').replace('{{max}}', '25')), WAIT);
    cleanup();
  });

  it('a refusal without both lists offers a reply to the sender alone, keeping the text', async () => {
    const { d, user, bodies } = await refusedOnce({ to: ['carol@example.test'] }, `/mail?reply=${MB_MAIN}/m0001/all`, strings['compose.replyAllTitle']);
    await within(d).findByText(strings['compose.rcptUnshownAll'], undefined, WAIT);
    expect(within(d).queryByText('carol@example.test')).toBeNull();
    await user.click(within(d).getByRole('button', { name: strings['compose.replySenderOnly'] }));
    expect(within(d).queryByText(strings['compose.rcptUnshownAll'])).toBeNull();
    expect((within(d).getByRole('textbox', { name: strings['compose.body'] }) as HTMLTextAreaElement).value).toBe('Thanks all');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(bodies.length).toBe(2), WAIT);
    expect(bodies[1]).toMatchObject({ reply_all: false });
    cleanup();
  });

  it('a plain reply refused without the lists says it was not sent', async () => {
    const { d } = await refusedOnce(undefined, `/mail?reply=${MB_MAIN}/m0001`, strings['compose.replyTitle']);
    await within(d).findByText(strings['compose.rcptChangedReopen'], undefined, WAIT);
    cleanup();
  });
});
