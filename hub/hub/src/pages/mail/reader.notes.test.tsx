// The reader shows what the sender wrote as the sender's, never as the Hub's own words: a masked link in Quick copy
// shows its host, an attachment name reads without direction controls (its saved name is still compared with the name
// as sent), the AI filter's own words sit under a label that says where they come from (Held and Spam only), and each
// SPF, DKIM and DMARC result has its own words. An email or conversation that is open is marked read once: a Mark
// unread from the list afterwards stays unread.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, api, reply } from '@core';
import { MB_MAIN, world } from './fixtures';
import { dataOf, parseMessage } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const ID = '0123456789abcdef01234567';
const LINK = `https://shop.example.test/track/${ID}`;
const RLO = '‮';
const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const msg = async (mid: string) => parseMessage(dataOf(await api(routes.message, { params: { id: MB_MAIN, mid } })));
afterEach(() => cleanup());

const spamDetail = (folder: string) => ({
  folder,
  links: [LINK],
  attachments: [{ attachment_id: 'a1', filename: `invoice${RLO}fdp.exe`, content_type: 'application/pdf', size: 84_211, risk: 'none', inline: false }],
  verdicts: { spf: 'softfail', dkim: 'permerror', dmarc: 'none', spam: folder === 'spam' ? 'spam' : 'clean', ai: 'spam', hook: 'none' },
  verdict_reasons: [`ai: "Your bank${RLO} asks you to sign in"`],
});
const open = (folder: string) => renderPage(page, { rules: world({ firstDetail: spamDetail(folder) }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });

describe('what the sender wrote reads as theirs', () => {
  it('a masked link in Quick copy shows its host, never the id', async () => {
    await open('spam');
    const b = await screen.findByRole('button', { name: /shop\.example\.test/ }, WAIT);
    expect(b.textContent).toContain('https://shop.example.test/••••');
    expect(document.body.innerHTML).not.toContain(ID);
  });

  it('an attachment name reads without direction controls, and its saved name is still shown', async () => {
    await open('spam');
    await screen.findByText('invoicefdp.exe', undefined, WAIT);
    expect(document.body.textContent ?? '').not.toContain(RLO);
    expect(document.body.textContent ?? '').toMatch(/Saved as/);
  });

  it("the AI filter's words sit under their own label in Spam, without direction controls", async () => {
    await open('spam');
    await screen.findByText(strings['reader.aiNote'], undefined, WAIT);
    expect(screen.getByText('“Your bank asks you to sign in”')).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toContain(RLO);
  });

  it("in the Inbox the AI filter's words are not shown", async () => {
    await open('inbox');
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    expect(screen.queryByText(strings['reader.aiNote'])).toBeNull();
    expect(document.body.textContent ?? '').not.toContain('Your bank');
  });

  it('softfail, permerror and none each read in their own words, the first two as a warning', async () => {
    const user = userEvent.setup();
    await open('spam');
    await user.click(await screen.findByRole('button', { name: new RegExp(strings['reader.details']) }, WAIT));
    const spf = await screen.findByText(strings['verdict.spf'].replace('{{result}}', strings['verdict.result.softfail']), undefined, WAIT);
    const dkim = screen.getByText(strings['verdict.dkim'].replace('{{result}}', strings['verdict.result.permerror']));
    const dmarc = screen.getByText(strings['verdict.dmarc'].replace('{{result}}', strings['verdict.result.none']));
    // The pill's class names its tone.
    const tone = (el: HTMLElement): string => String(el.closest('[class*="pill"]')?.className ?? '');
    expect(tone(spf)).toMatch(/warn/);
    expect(tone(dkim)).toMatch(/warn/);
    expect(tone(dmarc)).toMatch(/neutral/);
    expect(screen.queryByText(strings['verdict.spf'].replace('{{result}}', strings['verdict.result.other']))).toBeNull();
  });

  it('a failed check is danger with the email, as under Details, right after a brand claim and before softer flags', async () => {
    const detail = { ...spamDetail('inbox'), verdicts: { spf: 'fail', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'none', hook: 'none' }, sender_flags: ['first_contact', 'display_name_mismatch', 'brand_non_hoody'] };
    await renderPage(page, { rules: world({ firstDetail: detail }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    const failText = strings['verdict.spf'].replace('{{result}}', strings['verdict.result.fail']);
    // The first is the pill with the email; Details (closed) holds the same check again.
    const fail = (await screen.findAllByText(failText, undefined, WAIT))[0]!;
    const tone = (el: Element): string => String(el.closest('[class*="pill"]')?.className ?? '');
    expect(tone(fail)).toMatch(/danger/);
    // One row, most serious first: brand claim, the failed check, then the name mismatch and first contact.
    const row = fail.closest('[class*="pill"]')!.parentElement!;
    const order = [strings['flag.brand_non_hoody'], failText, strings['flag.display_name_mismatch'], strings['flag.first_contact']]
      .map((s) => [...row.children].findIndex((c) => (c.textContent ?? '').includes(s)));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('read once while open', () => {
  it('an open read email marked unread from the list stays unread', async () => {
    const sets: unknown[] = [];
    const r = await renderPage(page, {
      path: `/mail?group=0&sel=${MB_MAIN}/m0002`,
      rules: [reply(routes.messageSet, answers.ok({}), { when: (q) => { sets.push(q.body); return false; } })],
    });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await pause(300);
    await api(routes.batch, { body: { items: [{ mailbox_id: MB_MAIN, message_id: 'm0002' }], action: 'unread' } as never });
    await act(async () => { await r.queryClient.invalidateQueries(); });
    await pause(800);
    expect(sets).toEqual([]);
    expect((await msg('m0002'))?.unread).toBe(true);
  });

  it('a conversation with nothing else to mark: another email marked unread from the list stays unread', async () => {
    const marks: unknown[] = [];
    const r = await renderPage(page, {
      path: `/mail?sel=${MB_MAIN}%2Ft0001&m=m0001`,
      rules: [reply(routes.batch, answers.ok({}), { when: (q) => { marks.push(q.body); return false; } })],
    });
    await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    await waitFor(async () => expect((await msg('m0001'))?.unread).toBe(false), WAIT);
    await pause(300);
    marks.length = 0;
    await api(routes.batch, { body: { items: [{ mailbox_id: MB_MAIN, message_id: 'm0002' }], action: 'unread' } as never });
    marks.length = 0;
    await act(async () => { await r.queryClient.invalidateQueries(); });
    await pause(800);
    expect(marks).toEqual([]);
    expect((await msg('m0002'))?.unread).toBe(true);
  });
});
