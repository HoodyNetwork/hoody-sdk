// Vitest: the Referrals page on fixtures, one test per page state. Each reads what a
// person sees: the link as the API sent it, band words, the level from rate_percent, credit, months and the bands.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import { MEMBER } from './fixtures';
import { CODE_RULES_URL, RULES_URL } from './logic';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const open = (state?: string) => renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
/** A code's row in CodeList. */
const codeRow = (code: string) => document.querySelector(`[data-code="${code}"]`) as HTMLElement;
const levels = () => document.getElementById('referral-levels');
/** The next-step words: nowhere for an account that cannot earn, and gone once Creator. */
const LADDER_WORDS = /Next level|customers who count for Creator|of \d+ needed/;
/** People you invited section. */
const counts = () => document.getElementById('referral-people') as HTMLElement;
const copyButtons = () => screen.queryAllByRole('button', { name: /copy/i });
/** The page's "Questions" section: shown where the program's rules are explained. */
const faqHeading = () => screen.queryByRole('heading', { name: kitStrings['faq.title'] });
const question = (id: string) => screen.getByRole('button', { name: strings[`faq.${id}.q` as keyof typeof strings] });
const answer = (id: string) => strings[`faq.${id}.a` as keyof typeof strings];
const QUESTIONS = ['rate', 'window', 'notCounted', 'eligible', 'creator', 'privacy', 'hold', 'spend', 'withdraw'];
/** Nowhere on the page: an invitation, an earning promise or the Creator encouragement (accounts that cannot earn). */
const noPromise = () => {
  expect(document.body.textContent).not.toMatch(/Invite people|\byou earn\b|How you earn|Creator level from/i);
  expect(document.body.textContent).not.toMatch(LADDER_WORDS);
  expect(levels()).toBeNull();
  expect(faqHeading()).toBeNull();
  expect(screen.getByText(strings['subtitle.plain'])).toBeInTheDocument();
};

describe('referrals page', () => {
  it('a member sees the link as given with Copy, the level, the band words, credit and the months', async () => {
    await open();
    expect(await screen.findByText(strings['link.title'], undefined, { timeout: T })).toBeInTheDocument();
    for (const c of MEMBER.codes) expect(screen.getByText(c.link as string)).toBeInTheDocument();
    expect(copyButtons().length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('1 of 3 active · 2 more can be made now')).toBeInTheDocument();
    expect(within(document.getElementById('referral-main') as HTMLElement).getByText('k7m2q9xa')).toBeInTheDocument();
    expect(within(codeRow('maya-builds')).getByText('maya-builds')).toBeInTheDocument();
    // The levels: Referrer this month with the API share, Creator with its threshold (levels.test reads the path).
    expect(within(levels() as HTMLElement).getByText('5%')).toBeInTheDocument();
    expect(within(levels() as HTMLElement).getByText('From 11 qualifying customers')).toBeInTheDocument();
    expect(within(counts()).queryByText('Referrer · 5%')).toBeNull();
    expect(within(counts()).getByText('7')).toBeInTheDocument();
    expect(within(counts()).getAllByText(strings['band.few'])).toHaveLength(2);
    expect(screen.getByText('$12.40')).toBeInTheDocument();
    expect(screen.getByText('$8.00')).toBeInTheDocument();
    expect(screen.getByText('Next credit due Dec 3')).toBeInTheDocument();
    expect(screen.queryByText(strings['credit.owed'])).toBeNull();
    expect(screen.getByText('Oct 2026')).toBeInTheDocument();
    expect(screen.getByText('Jul 2026')).toBeInTheDocument();
    expect(screen.queryByText('Aug 2026')).toBeNull();
    expect(screen.getByText(strings['monthly.caption'], { exact: false })).toBeInTheDocument();
    expect(screen.getByText(strings.subtitle)).toBeInTheDocument();
    expect(faqHeading()).toBeInTheDocument();
    openQuestions();
    for (const id of QUESTIONS) expect(question(id)).toHaveAttribute('aria-expanded', 'false');
  });

  it('docs_link_exact: Program rules opens the public rules page in a new tab', async () => {
    await open();
    const a = await screen.findByRole('link', { name: new RegExp(strings.rules) }, { timeout: T });
    expect(a).toHaveAttribute('href', RULES_URL);
    expect(RULES_URL).toBe('https://docs.hoody.com/foundation/wallet/referral-program/');
    expect(a).toHaveAttribute('target', '_blank');
  });

  it('a blocked code shows Blocked and its note, with no link and no Copy for it', async () => {
    await open('blocked');
    expect(await screen.findByText(strings['code.blocked'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText(strings['code.blockedNote'])).toBeInTheDocument();
    const row = codeRow('maya-builds');
    expect(within(row).getByText(strings['code.blocked'])).toBeInTheDocument();
    expect(within(row).getByText(strings['code.blockedNote'])).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /copy/i })).toBeNull();
    expect(screen.queryByText('https://api.hoody.com/auth/signup?ref=maya-builds')).toBeNull();
    expect(screen.getByText('https://api.hoody.com/auth/signup?ref=k7m2q9xa')).toBeInTheDocument();
  });

  it('earning paused: the warning band, one merged Your codes card without links or Copy, credit and months still shown', async () => {
    await open('earningPaused');
    expect(await screen.findByText(strings['band.earningPaused'], undefined, { timeout: T })).toBeInTheDocument();
    // A warning (an alert), not a neutral status, with the way to Support.
    expect(screen.getByText(strings['band.earningPaused']).closest('[role="alert"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: strings['support.open'] })).toBeInTheDocument();
    expect(screen.getByText(strings['link.codes'], { selector: 'h2' })).toBeInTheDocument();
    expect(screen.queryByText(strings['link.title'])).toBeNull();
    expect(screen.queryByText(strings['link.share'], { exact: false })).toBeNull();
    expect(within(codeRow('k7m2q9xa')).getByText(strings['code.main'])).toBeInTheDocument();
    expect(within(codeRow('maya-builds')).getByText(strings['code.custom'])).toBeInTheDocument();
    expect(document.getElementById('referral-custom')).toBeNull();
    expect(screen.queryByText(/signup\?ref=/)).toBeNull();
    expect(copyButtons()).toHaveLength(0);
    expect(screen.queryByText(strings['codes.unavailable'])).toBeNull();
    // No Levels section: the level sits in Referral credit.
    expect(within(document.getElementById('referral-credit') as HTMLElement).getByText('Referrer · 5%', { exact: false })).toBeInTheDocument();
    noPromise();
    expect(screen.getByText('$12.40')).toBeInTheDocument();
    expect(screen.getByText('Oct 2026')).toBeInTheDocument();
  });

  it('removed: the warning band, no link, no Copy, no Creator encouragement, credit and history as returned', async () => {
    await open('removed');
    expect(await screen.findByText(strings['band.removed'], undefined, { timeout: T })).toBeInTheDocument();
    // A warning (an alert), not a neutral status, with the way to Support.
    expect(screen.getByText(strings['band.removed']).closest('[role="alert"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: strings['support.open'] })).toBeInTheDocument();
    expect(within(document.getElementById('referral-credit') as HTMLElement).getByText('Referrer · 5%', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/signup\?ref=/)).toBeNull();
    expect(copyButtons()).toHaveLength(0);
    noPromise();
    expect(screen.getByText('$12.40')).toBeInTheDocument();
  });

  it('no custom codes left: one neutral line, no count of what is left', async () => {
    await open('noCustomCodes');
    expect(await screen.findByText(strings['codes.unavailable'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(/custom codes? left/)).toBeNull();
  });

  it('owed above 0: the Owed line and its note', async () => {
    await open('owed');
    expect(await screen.findByText(strings['credit.owed'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getAllByText('$3.00').length).toBe(2); // owed and reversed
    expect(screen.getByText(strings['credit.owedNote'])).toBeInTheDocument();
  });

  it('no earnings yet: the empty months line, no release line, and no privacy caption when no band shows', async () => {
    await open('noMonthly');
    expect(await screen.findByText(strings['monthly.empty'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(/Next credit due/)).toBeNull();
    expect(within(counts()).getAllByText(strings['band.none']).length).toBe(3);
    expect(within(counts()).queryByText(strings['counts.caption'])).toBeNull();
  });

  it('a Creator shows the API share (7.5), base rate for Referrer, and no next step', async () => {
    await open('creator');
    expect(await screen.findByText('7.5%', undefined, { timeout: T })).toBeInTheDocument();
    expect(within(levels() as HTMLElement).getByText(`${strings['levels.referrer']} · ${strings['path.base']}`)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(LADDER_WORDS);
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('no Creator number in the answer: the levels name no figure', async () => {
    await open('noThreshold');
    expect(await screen.findByText(strings['path.noTarget'], undefined, { timeout: T })).toBeInTheDocument();
    expect(levels()?.textContent).not.toMatch(/\b11\b/);
  });

  it('a member with a share the API did not send: the levels still show, with Not known for Referrer', async () => {
    await open('noRate');
    await screen.findByRole('heading', { name: strings['ladder.label'] }, { timeout: T });
    const lv = levels() as HTMLElement;
    expect(within(lv).getByText(strings['level.notKnown'])).toBeInTheDocument();
    expect(within(lv).queryByText('5%')).toBeNull();
    expect(within(lv).getByText('10%')).toBeInTheDocument();
  });

  it('money in no known shape shows dashes, never a guessed amount', async () => {
    await open('oddMoney');
    expect(await screen.findByText(strings['credit.available'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText('$8.00')).toBeNull();
    expect(screen.queryByText('$12.00')).toBeNull();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('not eligible: join after a paid server purchase, See plans, and "Which purchases count" opens the rule in the questions', async () => {
    await open('notEligible');
    expect(await screen.findByText(strings['first.purchase'], { exact: false }, { timeout: T })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['first.seePlans'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['credit.title'])).toBeNull();
    expect(faqHeading()).toBeInTheDocument();
    expect(screen.getByText(answer('eligible'))).not.toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: strings['first.eligibleLink'] }));
    await waitFor(() => expect(question('eligible')).toHaveAttribute('aria-expanded', 'true'), { timeout: T });
    expect(screen.getByText(answer('eligible'))).toBeVisible();
  });

  it('joining paused: the paused line and no button', async () => {
    await open('paused');
    expect(await screen.findByText(strings['first.paused.body'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['first.seePlans'] })).toBeNull();
    expect(faqHeading()).toBeInTheDocument();
  });

  it('can join: the invitation and every program rule as a question, whose answers open', async () => {
    await open('canJoin');
    expect(await screen.findByRole('heading', { name: strings['first.invite'] }, { timeout: T })).toBeInTheDocument();
    expect(faqHeading()).toBeInTheDocument();
    openQuestions();
    for (const [id, words] of [['notCounted', 'Setup fees'], ['hold', /What you owe is taken from it first\./]] as const) {
      await userEvent.click(question(id));
      await waitFor(() => expect(question(id)).toHaveAttribute('aria-expanded', 'true'));
      expect(within(document.getElementById(`faq-${id}`)!).getByText(words)).toBeInTheDocument();
    }
  });

  it('loading: card skeletons with consistent subtitle and no questions before the program read answers', async () => {
    await open('loading');
    expect(await screen.findByRole('heading', { name: strings.title, level: 1 }, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText(strings.subtitle)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-skeleton]').length).toBeGreaterThanOrEqual(4);
    expect(faqHeading()).toBeNull();
    expect(screen.queryByText(strings['first.invite'])).toBeNull();
  });

  it('a failed read: the page error with Try again', async () => {
    await open('error');
    expect(await screen.findByText(strings['error.title'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(faqHeading()).toBeNull();
  });

  it('a token session: no access and its words, and nothing of the program shown', async () => {
    await open('token');
    expect(await screen.findByText(strings['token.title'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText(strings['token.body'])).toBeInTheDocument();
    expect(screen.queryByText(/signup\?ref=/)).toBeNull();
    expect(screen.queryByText(strings['credit.title'])).toBeNull();
    expect(faqHeading()).toBeNull();
  });
});

// The page's parts are kit Sections, Release… is a row's group of actions, each link is the
// kit's clickable address, and the InfoTips open their own words. Create sits beside the field, not inside it.
describe('referrals sections', () => {
  const section = (id: string) => document.getElementById(id) as HTMLElement;
  const createField = () => screen.queryByRole('textbox', { name: strings['create.label'] });

  it('Your referral link, Your own codes and Monthly are kit Sections; the form sits under the custom code rows', async () => {
    await open();
    expect(await screen.findByText(strings['link.title'], undefined, { timeout: T })).toBeInTheDocument();
    const link = section('referral-link');
    const custom = section('referral-custom');
    const monthly = section('referral-monthly');
    for (const [el, title] of [[link, strings['link.title']], [custom, strings['link.custom']], [monthly, strings['monthly.title']]] as const) {
      expect(el.tagName).toBe('SECTION');
      expect(el.getAttribute('data-hub-section')).toBe('');
      expect(within(el).getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    const main = section('referral-main');
    expect(link.contains(main)).toBe(true);
    // The counter in plain words, from the code list and vanity_codes_left; the lifetime rule lives in Choosing a code.
    expect(within(custom).getByText('1 of 3 active · 2 more can be made now')).toBeInTheDocument();
    await userEvent.click(within(custom).getByRole('button', { name: strings['tip.codeShape.subject'] }));
    expect(within(custom).getByText(strings['codes.rule.limits'], { exact: false })).toBeInTheDocument();
    expect(within(custom).getByRole('link', { name: new RegExp(strings['codes.limits']) }).getAttribute('href')).toBe(CODE_RULES_URL);
    expect(CODE_RULES_URL).toBe('https://docs.hoody.com/foundation/wallet/referral-program/reference/#code-rules');
    // The form follows the custom rows, inside Your own codes.
    const field = within(custom).getByRole('textbox', { name: strings['create.label'] });
    const customRow = codeRow('maya-builds');
    expect(customRow.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(main.compareDocumentPosition(custom) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('each listed link is a real link to the address exactly as the API sent it; the main one has the one Copy link button', async () => {
    await open();
    await screen.findByText(strings['link.title'], undefined, { timeout: T });
    const mainLink = within(section('referral-main')).getByRole('link', { name: (n) => n.includes('ref=k7m2q9xa') });
    expect(mainLink.getAttribute('href')).toBe('https://api.hoody.com/auth/signup?ref=k7m2q9xa');
    const customLink = within(codeRow('maya-builds')).getByRole('link', { name: (n) => n.includes('ref=maya-builds') });
    expect(customLink.getAttribute('href')).toBe('https://api.hoody.com/auth/signup?ref=maya-builds');
    const main = within(section('referral-main')).getAllByRole('button', { name: /^Copy/ });
    expect(main.map((b) => b.textContent)).toEqual([strings['link.copyMain']]);
    expect(main[0]).toHaveAccessibleName(strings['link.copyMain']);
    expect(within(codeRow('maya-builds')).getByRole('button', { name: 'Copy the maya-builds link' })).toBeInTheDocument();
  });

  it('every Copy in the code lists has its own name, so a screen reader can tell them apart', async () => {
    await open();
    await screen.findByText(strings['link.title'], undefined, { timeout: T });
    const names = [section('referral-main'), section('referral-custom')].flatMap((el) =>
      within(el)
        .getAllByRole('button', { name: /^Copy/ })
        .map((b) => b.getAttribute('aria-label') || b.textContent || ''),
    );
    expect(names.length).toBe(MEMBER.codes.filter((c) => c.link && c.state !== 'blocked').length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('Retire… lives in the custom code row menu, is absent from the main code, and opens its confirm', async () => {
    await open();
    await screen.findByText(strings['link.title'], undefined, { timeout: T });
    expect(within(section('referral-main')).queryByRole('button', { name: /actions for/i })).toBeNull();
    const trigger = within(codeRow('maya-builds')).getByRole('button', { name: strings['code.actions'].replace('{{code}}', 'maya-builds') });
    await userEvent.click(trigger);
    const retire = await screen.findByRole('menuitem', { name: new RegExp(strings['release.action']) });
    await userEvent.click(retire);
    expect(await screen.findByRole('alertdialog', { name: 'Retire maya-builds?' })).toBeInTheDocument();
  });

  it('every InfoTip of the page opens its own words: Main code and the counts', async () => {
    await open();
    await screen.findByText(strings['link.title'], undefined, { timeout: T });
    const people = section('referral-people');
    const tips: [HTMLElement, string, string][] = [
      [section('referral-main'), `About ${strings['link.main']}`, strings['link.mainNote']],
      [people, `About ${strings['counts.paying']}`, strings['tip.paying']],
    ];
    // Signed up and Active say all of it in their line, so Paying is the only count with a tip.
    expect(within(people).getAllByRole('button', { name: /^About / })).toHaveLength(1);
    expect(within(people).getByText('earned you credit this month or last month')).toBeInTheDocument();
    for (const [where, name, text] of tips) {
      expect(screen.queryByText(text)).toBeNull();
      await userEvent.click(within(where).getByRole('button', { name }));
      expect(await screen.findByText(text)).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByText(text)).toBeNull());
    }
  });

  it('no form: earning paused shows no new-code field', async () => {
    await open('earningPaused');
    await screen.findByText(strings['band.earningPaused'], undefined, { timeout: T });
    expect(createField()).toBeNull();
    expect(section('referral-link')).not.toBeNull();
  });

  it('no custom codes left: the unavailable line sits in Custom codes, with no new-code field', async () => {
    await open('noCustomCodes');
    const line = await screen.findByText(strings['codes.unavailable'], undefined, { timeout: T });
    expect(section('referral-custom').contains(line)).toBe(true);
    expect(createField()).toBeNull();
  });
});

// Monthly is a kit table under the `month` prefix: newest first by default, sorted by Earned or Reversed from the URL
// (`?monthsort=`) or its header, with its count.
describe('Monthly sorting', () => {
  const months = () => {
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    return within(sec).getAllByRole('row').slice(1).map((r) => r.querySelector('td, th')?.textContent ?? '');
  };
  it('lists the months newest first, with its count', async () => {
    await renderPage(page, { path: '/referrals' });
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    expect(within(sec).getByText(new RegExp(`^${months().length} months`))).toBeInTheDocument();
    expect(months().slice(0, 3)).toEqual(['Oct 2026', 'Sep 2026', 'Jul 2026']);
  });
  it('?monthsort=-earned lists the biggest month first', async () => {
    await renderPage(page, { path: '/referrals?monthsort=-earned' });
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    const earned = within(sec).getAllByRole('row').slice(1).map((r) => Number((r.querySelectorAll('td')[1]?.textContent ?? '').replace(/[^\d.]/g, '')));
    expect(earned).toEqual([...earned].sort((a, b) => b - a));
    expect(months()[0]).toBe('Sep 2026');
  });
  it('pressing Earned sorts by it and keeps the sort in the URL', async () => {
    const { router } = await renderPage(page, { path: '/referrals' });
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    await userEvent.click(within(sec).getByRole('button', { name: new RegExp(`^${strings['monthly.earned']}`) }));
    await waitFor(() => expect(String((router.state.location.search as Record<string, unknown>).monthsort ?? '')).toMatch(/earned/));
  });
});
