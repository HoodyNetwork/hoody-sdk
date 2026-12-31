// The mail page at phone width (no rail: the mail list's own header carries Compose): Compose stays in the header,
// never a floating button over the last rows, and under reply-only sending it says the rail's words, "reply
// to email you received"; the Sent list's rows say who each email went to.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

// The page region is narrow (no rail), and every measured box is phone-wide.
vi.mock('@kit/media', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useContainerNarrow: () => true }));
class PhoneObserver {
  constructor(private readonly cb: ResizeObserverCallback) {}
  observe(el: Element): void {
    this.cb([{ target: el, contentRect: { width: 360, height: 700 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', PhoneObserver);

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const NOW = Math.floor(Date.now() / 1000);
const usageRule = (mode: string) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode }), sending: { mode, state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));

describe('the mail list on a phone', () => {
  it('Compose is a header button, never a floating one over the rows', async () => {
    await renderPage(page, { path: '/mail' });
    await screen.findAllByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(document.querySelector('[data-hub-fab]')).toBeNull(), WAIT);
  });

  it('reply-only sending: Compose says "reply to email you received"', async () => {
    await renderPage(page, { path: '/mail', rules: [usageRule('reply_only')] });
    const compose = (await screen.findAllByRole('button', { name: strings['compose'] }, WAIT))[0]!;
    await waitFor(() => expect(compose).toHaveAccessibleDescription(strings['compose.replyOnly']), WAIT);
  });

  /** A Sent row's second line starts with who it went to, then (after a colon) how it starts. */
  const to = (who: string) => (text: string) => text === said(who) || text.startsWith(`${said(who)}:`);
  const said = (who: string) => strings['reader.sentTo'].replace('{{who}}', who);

  it('Sent list rows say "To" and the first recipient under the subject, +N kept and Bcc: said', async () => {
    // A list row has no To header: the row says "To …", so the address is never read as a sender.
    await renderPage(page, { path: '/mail?box=sent' });
    await screen.findAllByText(to('billing@acme.example.test'), undefined, WAIT);
    const team = screen.getAllByText(to('team@acme.example.test'))[0]!;
    expect(team.nextElementSibling).toHaveTextContent('+4');
    // Bcc only: "Bcc: …" alone, not "To Bcc: …".
    const bcc = strings['list.bccFirst'].replace('{{first}}', 'board@lab.example.test');
    expect(screen.getAllByText((text) => text === bcc || text.startsWith(`${bcc}:`)).length).toBeGreaterThan(0);
    expect(screen.queryAllByText('billing@acme.example.test')).toEqual([]);
  });

  it('Sent says how many emails there are: as many as its lines', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await screen.findAllByText(to('billing@acme.example.test'), undefined, WAIT);
    const n = String(document.querySelectorAll('li[data-row-id]').length);
    expect(await screen.findByText(strings['inbox.rangeOf'].replace('{{from}}', '1').replace('{{to}}', n).replace('{{total}}', n), undefined, WAIT)).toBeInTheDocument();
  });
});
