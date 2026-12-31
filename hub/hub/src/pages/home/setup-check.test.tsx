// Vitest: Home's setup panel for the free-server check (setup kinds checkWaiting … checkRefused). Each state says its
// line and offers the one press that helps: Start the check while invited (the check opens in a new tab, the panel
// shows its code and Open the check again), Try again after a try that did not go through or a check that could not
// start, nothing while it waits or after a pass or in review, Open Support when refused, I don't have a phone on the
// phone step. A framed page shows a line in place of the press.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Every check state: its title and line, at most one accent, no read error | 'says its line …' |
// | 2 | Start: sent once, the check opens, the code shows, Open the check again opens it again | 'Start the check …' |
// | 3 | Start refused: off (no press), unavailable (Try again sends again), limited (its time), | 'a start refused …' |
// |   | and Check again brings Start the check back once off or the wait may be over | '… Check again …' |
// | 4 | Poll: failed (Try again starts a new check), expired (Start the check), phone asked | 'the poll …' |
// | 5 | Phone step: Start and I don't have a phone; the no-phone report is sent once | 'the phone step …' |
// | 6 | Refused: the message as plain text, Open Support; no picture | 'refused …' |
// | 7 | Framed: no Start, the framed line; nothing is sent | 'a framed page …' |
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import { claimNoPhoneRoute, claimPollRoute, claimStartRoute, freeTierRoute, resetClaimCheck, reply, setupFixtures, type FixtureRequest, type FixtureRule } from '@core';
import page from './page';
import startWords from './parts/start.strings.en.json';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const gate = vi.hoisted(() => ({ framed: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  return { ...core, isFramed: () => gate.framed };
});

const sent = { start: 0, poll: 0, noPhone: 0 };
const TOKEN = 'tokTOKENtokenAAAA', BROWSER = 'brwBROWSERsecretB';
const startOk = { status: 200, body: { statusCode: 200, message: 'ok', data: { token: TOKEN, secret: 'calCALLERsecretCC', verification_url: `https://elsewhere.example/auth/challenge#${TOKEN}.${BROWSER}`, match_code: 'K7Q2', expires_in: 900, interval: 2 } } };
// The three sends, counted; `start` and `poll` answer what a test asks (default: a check that runs).
function counting(o: { start?: () => unknown; poll?: () => unknown } = {}): FixtureRule[] {
  return [
    reply(claimStartRoute, () => { sent.start += 1; return (o.start?.() ?? startOk) as never; }),
    reply(claimPollRoute, () => { sent.poll += 1; return (o.poll?.() ?? { status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: 'begun', expires_in: 800, interval: 2 } } }) as never; }),
    reply(claimNoPhoneRoute, () => { sent.noPhone += 1; return { status: 200, body: { statusCode: 200, message: 'ok', data: { claim_check: { state: 'review' } } } } as never; }),
  ];
}
let opened: string[] = [];
afterEach(() => {
  gate.framed = false;
  sent.start = 0; sent.poll = 0; sent.noPhone = 0;
  opened = [];
  resetClaimCheck();
  vi.restoreAllMocks();
});
function spyOpen() { vi.spyOn(window, 'open').mockImplementation(((url: string) => { opened.push(String(url)); return null; }) as typeof window.open); }
// No test opens a real window (happy-dom would fetch the link): every test sees window.open as a spy.
beforeEach(() => { spyOpen(); });

const button = (name: string) => screen.queryByRole('button', { name });
const link = (name: string) => screen.queryByRole('link', { name });
const accents = () => document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]').length;
const panelOf = (kind: string) => document.querySelector(`[data-setup="${kind}"]`) as HTMLElement | null;

describe('home: the free-server check', () => {
  it.each([
    ['checkWaiting', 'checkWaiting', null],
    ['checkRequired', 'checkRequired', 'setup.check.start'],
    ['checkAhead', 'checkAhead', 'setup.check.start'],
    ['checkPhone', 'checkPhone', 'setup.check.start'],
    ['checkPassed', 'checkPassed', null],
    ['checkReady', 'checkPassed', null],
    ['checkReview', 'checkReview', null],
    ['checkRefused', 'checkRefused', null],
  ] as const)('%s says its line, offers its one press, at most one accent', async (state, kind, press) => {
    await renderPage(page, { state, realm: 'all', rules: counting() });
    expect(await screen.findByText(strings[`setup.${kind}.title`])).toBeInTheDocument();
    const panel = panelOf(kind)!;
    expect(panel).not.toBeNull();
    expect(within(panel).getByText(strings[`setup.${kind}.body`])).toBeInTheDocument();
    expect(screen.queryByText(strings['setupFailed.title'])).toBeNull();
    for (const k of ['setup.check.start', 'setup.check.openAgain', 'setup.check.tryAgain'] as const) {
      if (k === press) expect(within(panel).getByRole('button', { name: strings[k] }).getAttribute('data-variant')).toBe('primary');
      else expect(within(panel).queryByRole('button', { name: strings[k] })).toBeNull();
    }
    expect(within(panel).queryByRole('button', { name: strings['setup.check.noPhone'] }) !== null).toBe(kind === 'checkPhone');
    expect(accents()).toBeLessThanOrEqual(1);
    // The first steps stand above with their pictures; where they do not, the panel has a picture or the numbered steps; refused marks its step as stopped.
    expect(screen.queryByRole('list', { name: startWords.title }) ?? panel.querySelector('[data-art]')).not.toBeNull();
    if (kind === 'checkRefused') expect(panel.querySelector('[data-step]')).toBeNull();
    // The page's one card: all of it shows, nothing scrolls inside it.
    expect(panel.closest('section')!.querySelector(':scope > div:last-child')?.className).toMatch(/widgetTall|areaBody/);
    // Reading the state sends nothing.
    expect(sent).toEqual({ start: 0, poll: 0, noPhone: 0 });
  });

  it('ahead of stock has its own line; with stock the other', async () => {
    await renderPage(page, { state: 'checkAhead', realm: 'all', rules: counting() });
    expect(await screen.findByText(strings['setup.checkAhead.body'])).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.checkRequired.body'])).toBeNull();
  });

  it('Start the check: sent once, the check opens, its code shows; Open the check again opens it again', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting() });
    const start = await screen.findByRole('button', { name: strings['setup.check.start'] });
    start.click();
    expect(await screen.findByText(strings['setup.check.runningPlain'])).toBeInTheDocument();
    expect(screen.getByText('K7Q2')).toBeInTheDocument();
    expect(sent.start).toBe(1);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(new RegExp(`/auth/challenge#${TOKEN}\\.${BROWSER}$`));
    // The link and its secrets are nowhere in the page.
    expect(document.body.innerHTML).not.toContain(TOKEN);
    const again = screen.getByRole('button', { name: strings['setup.check.openAgain'] });
    expect(button(strings['setup.check.start'])).toBeNull();
    again.click();
    expect(opened).toEqual([opened[0], opened[0]]);
    expect(sent.start).toBe(1);
    expect(accents()).toBe(1);
  });

  it.each([
    ['switched off: its line, no press', { status: 409, body: { error: 'CLAIM_CHECK_OFF' } }, 'setup.check.off', null],
    ['cannot start now: its line and Try again', { status: 503, body: { error: 'CLAIM_CHECK_UNAVAILABLE' } }, 'setup.check.unavailable', 'setup.check.tryAgain'],
    ['settings unreadable: the same line', { status: 503, body: { error: 'CLAIM_SETTINGS_UNAVAILABLE' } }, 'setup.check.unavailable', 'setup.check.tryAgain'],
    ['a limit without its time: the first sentence, no press', { status: 429, body: { error: 'RATE_LIMITED' } }, 'setup.check.limitedNoTime', null],
  ] as const)('a start refused, %s', async (_n, answer, line, press) => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ start: () => answer }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings[line])).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.checkRequired.body'])).toBeNull();
    expect(opened).toEqual([]);
    if (press) {
      const b = screen.getByRole('button', { name: strings[press] });
      b.click();
      await waitFor(() => expect(sent.start).toBe(2));
    } else {
      expect(button(strings['setup.check.start'])).toBeNull();
      expect(button(strings['setup.check.tryAgain'])).toBeNull();
    }
  });

  it.each([
    ['switched off', { status: 409, body: { error: 'CLAIM_CHECK_OFF' } }, 'setup.check.off'],
    ['a limit without its time', { status: 429, body: { error: 'RATE_LIMITED' } }, 'setup.check.limitedNoTime'],
  ] as const)('%s: Check again brings Start the check back, and nothing is sent until it is pressed', async (_n, answer, line) => {
    let no = true;
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ start: () => (no ? answer : startOk) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    await screen.findByText(strings[line]);
    no = false;
    screen.getByRole('button', { name: strings['setup.capacity.again'] }).click();
    const again = await screen.findByRole('button', { name: strings['setup.check.start'] });
    expect(screen.queryByText(strings[line])).toBeNull();
    expect(sent.start).toBe(1);
    await waitFor(() => expect(again).toBeEnabled());
    again.click();
    expect(await screen.findByText('K7Q2')).toBeInTheDocument();
    expect(sent.start).toBe(2);
  });

  it('while Check again reads, Start the check is off: the answer says first whether it can start', async () => {
    let gone = () => {};
    let gate: Promise<void> | null = null;
    const slow = setupFixtures('checkRequired').filter((r) => r.route === (freeTierRoute as unknown)).map((r): FixtureRule => ({
      ...r, answer: async (req: FixtureRequest) => { await gate; return typeof r.answer === 'function' ? r.answer(req) : r.answer; },
    }));
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: [...slow, ...counting({ start: () => ({ status: 409, body: { error: 'CLAIM_CHECK_OFF' } }) })] });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    await screen.findByText(strings['setup.check.off']);
    gate = new Promise<void>((res) => { gone = res; });
    screen.getByRole('button', { name: strings['setup.capacity.again'] }).click();
    const start = await screen.findByRole('button', { name: strings['setup.check.start'] });
    expect(start).toBeDisabled();
    gone();
    await waitFor(() => expect(screen.getByRole('button', { name: strings['setup.check.start'] })).toBeEnabled());
    expect(sent.start).toBe(1);
  });

  it('a limit with its time: Check again keeps the time until it has passed, then brings Start the check back', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ start: () => ({ status: 429, body: { error: 'RATE_LIMITED' }, headers: { 'retry-after': '1800' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    const lead = strings['setup.check.limited'].split('{{time}}')[0]!;
    await screen.findByText((t) => t.startsWith(lead));
    const again = () => screen.getByRole('button', { name: strings['setup.capacity.again'] });
    await userEvent.click(again());
    // A busy button keeps no `disabled` attribute (it says aria-disabled) and takes no press: the next one waits for the read.
    await waitFor(() => expect(again()).not.toHaveAttribute('aria-disabled', 'true'));
    expect(button(strings['setup.check.start'])).toBeNull();
    expect(screen.getByText((t) => t.startsWith(lead))).toBeInTheDocument();
    const now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now + 1801 * 1000);
    await userEvent.click(again());
    expect(await screen.findByRole('button', { name: strings['setup.check.start'] })).toBeInTheDocument();
    expect(sent.start).toBe(1);
  });

  it('a limit with its time says when to try again', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ start: () => ({ status: 429, body: { error: 'RATE_LIMITED' }, headers: { 'retry-after': '1800' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    const lead = strings['setup.check.limited'].split('{{time}}')[0]!;
    const line = await screen.findByText((t) => t.startsWith(lead));
    expect(line.textContent).not.toContain('{{');
    expect(line.textContent).toMatch(/\d/);
  });

  it('the poll: a try that did not go through offers Try again, which starts a new check', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ poll: () => ({ status: 409, body: { error: 'CLAIM_CHECK_FAILED' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings['setup.check.failed'])).toBeInTheDocument();
    screen.getByRole('button', { name: strings['setup.check.tryAgain'] }).click();
    await waitFor(() => expect(sent.start).toBe(2));
    expect(await screen.findByText(strings['setup.check.runningPlain'])).toBeInTheDocument();
    expect(screen.getByText('K7Q2')).toBeInTheDocument();
  });

  it('the poll: an expired check says so and offers Start the check', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ poll: () => ({ status: 410, body: { error: 'CLAIM_CHECK_EXPIRED' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings['setup.check.expired'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.start'] })).toBeInTheDocument();
  });

  it('the poll: the phone step asked shows the phone line at once, the code, and I don\'t have a phone', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ poll: () => ({ status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: 'issued', expires_in: 800, interval: 2, phone_required: true } } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings['setup.checkPhone.body'])).toBeInTheDocument();
    expect(screen.getByText(strings['setup.check.runningPlain'])).toBeInTheDocument();
    expect(screen.getByText('K7Q2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.openAgain'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.noPhone'] })).toBeInTheDocument();
  });

  it('the phone step says why, folded: the short answer, and the whole one as the page\'s question', async () => {
    await renderPage(page, { state: 'checkPhone', realm: 'all', rules: counting() });
    const why = await screen.findByRole('button', { name: strings['setup.check.whyAsk'] });
    expect(why.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(why);
    await waitFor(() => expect(why.getAttribute('aria-expanded')).toBe('true'));
    const panel = panelOf('checkPhone')!.closest('section') as HTMLElement;
    expect(within(panel).getByText(strings['setup.check.whyPhone.short'])).toBeInTheDocument();
    // The panel shows all of itself, the open answer too: nothing scrolls inside it.
    expect(panel.querySelector(':scope > div:last-child')?.className).toMatch(/widgetTall/);
    // The whole answer is the page's question "Why a phone?", opened from the short one; both paragraphs.
    const [first, second] = answerLines(strings['faq.whyPhone.a']);
    const drawn = (line: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === line;
    expect(screen.queryByText(drawn(first!))).toBeNull();
    await userEvent.click(within(panel).getByRole('link', { name: strings['setup.check.learnMore'] }));
    expect(await screen.findByText(drawn(first!))).toBeInTheDocument();
    expect(screen.getByText(drawn(second!))).toBeInTheDocument();
    expect(sent).toEqual({ start: 0, poll: 0, noPhone: 0 });
  });

  it('the page has its questions without the phone step too, behind the "?"', async () => {
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting() });
    await screen.findByText(strings['setup.checkRequired.title']);
    expect(screen.queryByText(strings['faq.whyPhone.q'])).toBeNull();
    const all = document.querySelectorAll<HTMLElement>('[data-faq-folded]');
    expect(all).toHaveLength(1);
    expect(all[0]!.dataset.faqFolded!.split(' ')).toEqual(expect.arrayContaining(['first', 'cost', 'whyPhone']));
    expect(sent).toEqual({ start: 0, poll: 0, noPhone: 0 });
  });

  it.each(['checkRequired', 'checkWaiting', 'checkPassed', 'checkReview', 'checkRefused'] as const)('%s has no phone explanation', async (state) => {
    await renderPage(page, { state, realm: 'all', rules: counting() });
    await screen.findByText(strings[`setup.${state}.title`]);
    expect(button(strings['setup.check.whyAsk'])).toBeNull();
  });

  it('the phone step: I don\'t have a phone is sent once', async () => {
    await renderPage(page, { state: 'checkPhone', realm: 'all', rules: counting() });
    const none = await screen.findByRole('button', { name: strings['setup.check.noPhone'] });
    expect(none.getAttribute('data-variant')).not.toBe('primary');
    none.click();
    none.click();
    await waitFor(() => expect(sent.noPhone).toBe(1));
    expect(sent.start).toBe(0);
  });

  it('refused: the message written for the person as plain text, Open Support, no steps', async () => {
    await renderPage(page, { state: 'checkRefusedMessage', realm: 'all', rules: counting() });
    expect(await screen.findByText(strings['setup.checkRefused.body'])).toBeInTheDocument();
    const msg = screen.getByText('Only one free server per person. Your other account already has one.');
    expect(msg.querySelector('*:not(span)')).toBeNull();
    const support = link(strings['setup.review.openSupport']);
    expect(support).not.toBeNull();
    expect(support!.getAttribute('href')).toContain('/support');
    // The reason is read before the button that follows from it.
    expect(msg.compareDocumentPosition(support!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = panelOf('checkRefused')!.closest('section') as HTMLElement;
    // No list of steps: after a refusal there is no way ahead that they could show.
    expect(card.querySelector('[data-step]')).toBeNull();
    expect(card.querySelector('[class*="artWait"], [data-world-art]')).toBeNull();
  });

  it.each(['checkPassed', 'checkReview'] as const)('%s offers no press and says no time', async (kind) => {
    await renderPage(page, { state: kind, realm: 'all', rules: counting() });
    await screen.findByText(strings[`setup.${kind}.title`]);
    const panel = panelOf(kind)!;
    // The paid servers' own cards aside, and Pause of the moving line under them: it stops the motion and nothing else.
    expect(within(panel).queryAllByRole('button').filter((b) => !b.closest('[data-included], [data-offers]'))).toHaveLength(0);
    // The paid servers aside: their prices and sizes are figures, never a time or a place in line.
    const said = panel.cloneNode(true) as HTMLElement;
    said.querySelector('[data-offers]')?.remove();
    expect(said.textContent).not.toMatch(/\d/);
  });

  it('a claim refused because the check is now needed: one send, then the check card, no failure line', async () => {
    const { sent: home } = await import('./fixtures');
    const before = home.retry;
    await renderPage(page, { state: 'heldClaimToCheck', realm: 'all', rules: counting() });
    (await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] })).click();
    expect(await screen.findByText(strings['setup.checkRequired.title'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.start'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.heldClaim.failed'])).toBeNull();
    expect(home.retry - before).toBe(1);
    expect(sent.start).toBe(0);
  });

  it('a good invite code with the check on: taken, then the waiting card, never the code error', async () => {
    const { sent: home } = await import('./fixtures');
    const before = home.redeem;
    await renderPage(page, { state: 'inviteToCheck', realm: 'all', rules: counting() });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field']), 'abc123');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    expect(await screen.findByText(strings['setup.checkWaiting.title'])).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.blocked.code'])).toBeNull();
    expect(screen.queryByLabelText(strings['setup.invite.field'])).toBeNull();
    expect(home.redeem - before).toBe(1);
  });

  it('a try that did not go through after the phone step keeps I don\'t have a phone, and sends no more polls', async () => {
    let n = 0;
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ poll: () => (++n === 1
      ? { status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: 'issued', expires_in: 800, interval: 2, phone_required: true } } }
      : { status: 409, body: { statusCode: 409, error: 'CLAIM_CHECK_FAILED' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings['setup.check.failed'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.noPhone'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.tryAgain'] })).toBeInTheDocument();
    expect(screen.getByText(strings['setup.checkPhone.title'])).toBeInTheDocument();
    const polls = sent.poll;
    await new Promise((r) => setTimeout(r, 4500));
    expect(sent.poll).toBe(polls);
  });

  it('an expired check after the phone step keeps I don\'t have a phone and offers Start the check', async () => {
    let n = 0;
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting({ poll: () => (++n === 1
      ? { status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: 'issued', expires_in: 800, interval: 2, phone_required: true } } }
      : { status: 410, body: { statusCode: 410, error: 'CLAIM_CHECK_EXPIRED' } }) }) });
    (await screen.findByRole('button', { name: strings['setup.check.start'] })).click();
    expect(await screen.findByText(strings['setup.check.expired'])).toBeInTheDocument();
    expect(screen.getByText(strings['setup.checkPhone.title'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.noPhone'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['setup.check.start'] })).toBeInTheDocument();
  });

  it('a framed page: the framed line in place of Start the check; nothing is sent', async () => {
    gate.framed = true;
    await renderPage(page, { state: 'checkRequired', realm: 'all', rules: counting() });
    expect(await screen.findByText(strings['setup.check.framed'])).toBeInTheDocument();
    expect(button(strings['setup.check.start'])).toBeNull();
    expect(screen.getByText(strings['setup.checkRequired.body'])).toBeInTheDocument();
    expect(sent.start).toBe(0);
  });
});
