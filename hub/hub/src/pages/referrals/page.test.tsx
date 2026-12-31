// Vitest: the Referrals page on fixtures, one test per page state. Each reads what a
// person sees: the link as the API sent it, band words, the level from rate_percent, credit, months and the bands.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { openAnswer, openQuestions as pressQuestions } from '@kit/layouts/faq.testkit';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import { answers, reply } from '@core';
import { MEMBER, monthAgo } from './fixtures';
import { CODE_RULES_URL, RULES_URL, monthLabel, releaseDay } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const T = 8000;
const open = (state?: string) => renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
/** The first read of an enrolled account is in: the waiting page has the same area names already. */
const loaded = () => waitFor(() => expect(document.getElementById('referral-link')).not.toBeNull(), { timeout: T });
/** The sample's months count from today: the month `n` months ago as the page writes it. */
const month = (n: number) => monthLabel(monthAgo(n));
/** A code's row in CodeList. */
const codeRow = (code: string) => screen.getByText(code).closest('li') as HTMLElement;
/** The exact amounts by month, one press below the chart. */
const openMonths = () => userEvent.click(screen.getByRole('button', { name: strings['brought.table'] }));
const levels = () => document.getElementById('referral-levels');
/** The next-step words: nowhere for an account that cannot earn, and gone once Creator. */
const LADDER_WORDS = /Next level|customers who count for Creator|of \d+ needed/;
/** People you invited section. */
const counts = () => document.getElementById('referral-people') as HTMLElement;
const copyButtons = () => screen.queryAllByRole('button', { name: /copy/i });
/** The page's questions: the "?" of its head, there where the program's rules are explained. */
const questionsButton = () => screen.queryByRole('button', { name: kitStrings['faq.title'] });
const hasQuestions = () => waitFor(() => expect(questionsButton()).toBeInTheDocument());
/** The panel with all nine. */
const openQuestions = async () => {
  await hasQuestions();
  pressQuestions();
  await waitFor(() => expect(question('rate')).toBeInTheDocument(), { timeout: T });
};
const question = (id: string) => screen.getByRole('button', { name: strings[`faq.${id}.q` as keyof typeof strings] });
const answer = (id: string) => strings[`faq.${id}.a` as keyof typeof strings];
const QUESTIONS = ['rate', 'window', 'notCounted', 'eligible', 'creator', 'privacy', 'hold', 'spend', 'withdraw'];
/** Nowhere on the page: an invitation, an earning promise or the Creator encouragement (accounts that cannot earn). */
const noPromise = () => {
  expect(document.body.textContent).not.toMatch(/Invite people|\byou earn\b|How you earn|Creator level from/i);
  expect(document.body.textContent).not.toMatch(LADDER_WORDS);
  expect(levels()).toBeNull();
  expect(questionsButton()).toBeNull();
  expect(screen.getByText(strings['subtitle.plain'])).toBeInTheDocument();
};

describe('referrals page', () => {
  it('a member sees the link as given with Copy, the level, the band words, credit and the months', async () => {
    await open();
    await loaded();
    expect(screen.getByText(strings['link.title'])).toBeInTheDocument();
    for (const c of MEMBER.codes) expect(screen.getByText(c.link as string)).toBeInTheDocument();
    expect(copyButtons().length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('1 of 3 active, 2 more can be made now')).toBeInTheDocument();
    expect(within(document.getElementById('referral-link') as HTMLElement).getByText('k7m2q9xa')).toBeInTheDocument();
    expect(within(codeRow('maya-builds')).getByText('maya-builds')).toBeInTheDocument();
    // The levels: Referrer this month with the API share, Creator with its threshold (levels.test reads the path).
    expect(within(levels() as HTMLElement).getByText('5%')).toBeInTheDocument();
    expect(within(levels() as HTMLElement).getByText('From 11 qualifying customers')).toBeInTheDocument();
    expect(within(counts()).queryByText('Referrer · 5%')).toBeNull();
    expect(within(counts()).getByText('7')).toBeInTheDocument();
    // One way of saying it, in sight and in the note under it: never "< 3".
    expect(within(counts()).getAllByText(strings['band.few'])).toHaveLength(2);
    expect(strings['counts.caption']).toContain(strings['band.few']);
    expect(within(counts()).queryByText(strings['band.fewShort'])).toBeNull();
    expect(screen.getByText('$12.40')).toBeInTheDocument();
    expect(screen.getByText('$8.00')).toBeInTheDocument();
    expect(screen.getByText(`Next credit due ${releaseDay(MEMBER.next_release_at)}`)).toBeInTheDocument();
    expect(Date.parse(MEMBER.next_release_at)).toBeGreaterThan(Date.now());
    expect(screen.queryByText(strings['credit.owed'])).toBeNull();
    // Twelve months as a chart, each with its amount for a screen reader, and the total above it.
    expect(within(counts()).getByText('$20.40')).toBeInTheDocument();
    expect(within(counts()).getByRole('listitem', { name: `${month(1)}: $6.40 earned` })).toBeInTheDocument();
    expect(within(counts()).getByRole('listitem', { name: `${month(3)}: $0.00 earned` })).toBeInTheDocument();
    await openMonths();
    expect(screen.getByText(month(1))).toBeInTheDocument();
    expect(screen.getByText(month(4))).toBeInTheDocument();
    expect(screen.queryByText(month(3))).toBeNull();
    expect(screen.getByText(strings['monthly.caption'], { exact: false })).toBeInTheDocument();
    expect(screen.getByText(strings.subtitle)).toBeInTheDocument();
    await openQuestions();
    for (const id of QUESTIONS) expect(question(id)).toBeInTheDocument();
    expect(openAnswer()).toBe(strings['faq.rate.q']);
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
    await openMonths();
    expect(screen.getByText(month(1))).toBeInTheDocument();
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

  it('nobody signed up yet: one sentence instead of three zeros and an empty table, and no release line', async () => {
    await open('noMonthly');
    expect(await screen.findByText(strings['brought.none'], undefined, { timeout: T })).toBeInTheDocument();
    expect(within(counts()).getByText(strings['brought.noneWhy'])).toBeInTheDocument();
    expect(screen.queryByText(/Next credit due/)).toBeNull();
    expect(within(counts()).queryByText(strings['counts.caption'])).toBeNull();
  });

  it('people signed up but no earnings yet: the totals, the empty months line, and no privacy caption when no band shows', async () => {
    const data = { ...MEMBER, monthly: [], next_release_at: null, counts: { signed_up: '7', paying: '0', active: '0' } };
    await renderPage(page, { path: '/referrals', rules: [reply(routes.me, answers.ok({ data }))] });
    expect(await screen.findByText(strings['monthly.empty'], undefined, { timeout: T })).toBeInTheDocument();
    expect(within(counts()).getByText('7')).toBeInTheDocument();
    expect(within(counts()).getAllByText(strings['band.none'])).toHaveLength(2);
    expect(within(counts()).queryByText(strings['counts.caption'])).toBeNull();
  });

  it('a Creator shows the API share (7.5), base rate for Referrer, and no next step', async () => {
    await open('creator');
    expect(await screen.findByText('7.5%', undefined, { timeout: T })).toBeInTheDocument();
    expect(within(levels() as HTMLElement).getByText(strings['path.base'])).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(LADDER_WORDS);
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('no Creator number in the answer: the levels name no figure', async () => {
    await open('noThreshold');
    expect(await screen.findByText(strings['path.noTarget'], undefined, { timeout: T })).toBeInTheDocument();
    expect(levels()?.textContent).not.toMatch(/\b11\b/);
  });

  it('a member with a share the API did not send: the levels still show, with "A share" for Referrer', async () => {
    await open('noRate');
    await screen.findByRole('heading', { name: strings['road.title'] }, { timeout: T });
    const lv = levels() as HTMLElement;
    expect(within(lv).getByText(strings['levels.share'])).toBeInTheDocument();
    expect(within(lv).queryByText('5%')).toBeNull();
    expect(within(lv).getByText('10%')).toBeInTheDocument();
  });

  it('money in no known shape shows dashes, never a guessed amount', async () => {
    await open('oddMoney');
    expect(await screen.findByText(strings['credit.n.ready'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText('$8.00')).toBeNull();
    expect(screen.queryByText('$12.00')).toBeNull();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('not eligible: join after a paid server purchase, See plans, and "Which purchases count" opens the rule', async () => {
    await open('notEligible');
    expect(await screen.findByText(strings['first.purchase'], { exact: false }, { timeout: T })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['first.seePlans'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['credit.title'])).toBeNull();
    await hasQuestions();
    expect(document.getElementById('faq-eligible')).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: strings['first.eligibleLink'] }));
    await waitFor(() => expect(openAnswer()).toBe(strings['faq.eligible.q']), { timeout: T });
    for (const line of answerLines(answer('eligible'))) expect(document.getElementById('faq-eligible')).toHaveTextContent(line);
  });

  it('joining paused: the paused line and no button', async () => {
    await open('paused');
    expect(await screen.findByText(strings['first.paused.body'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['first.seePlans'] })).toBeNull();
    await hasQuestions();
  });

  it('can join: the invitation and every program rule as a question, whose answers open', async () => {
    await open('canJoin');
    expect(await screen.findByRole('heading', { name: strings['first.steps'] }, { timeout: T })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['join.action'] })).toBeInTheDocument();
    await openQuestions();
    for (const [id, words] of [['notCounted', 'Setup fees'], ['hold', 'What you owe is taken from it first']] as const) {
      await userEvent.click(question(id));
      // The answer opens under its question, and a second press closes it.
      await waitFor(() => expect(question(id)).toHaveAttribute('aria-expanded', 'true'), { timeout: T });
      expect(document.getElementById(`faq-${id}`)).toHaveTextContent(words);
      await userEvent.click(question(id));
      await waitFor(() => expect(question(id)).toHaveAttribute('aria-expanded', 'false'), { timeout: T });
    }
  });

  it('loading: card skeletons with consistent subtitle and no questions before the program read answers', async () => {
    await open('loading');
    expect(await screen.findByRole('heading', { name: strings.title, level: 1 }, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText(strings.subtitle)).toBeInTheDocument();
    // One placeholder in each of the two first areas, under their names.
    expect(document.querySelectorAll('[data-skeleton]').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('heading', { name: strings['link.title'] })).toBeInTheDocument();
    expect(questionsButton()).toBeNull();
    expect(screen.queryByText(strings['first.steps'])).toBeNull();
  });

  it('a failed read: the page error with Try again', async () => {
    await open('error');
    expect(await screen.findByText(strings['error.title'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(questionsButton()).toBeNull();
  });

  it('a token session: no access and its words, and nothing of the program shown', async () => {
    await open('token');
    expect(await screen.findByText(strings['token.title'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.getByText(strings['token.body'])).toBeInTheDocument();
    expect(screen.queryByText(/signup\?ref=/)).toBeNull();
    expect(screen.queryByText(strings['credit.title'])).toBeNull();
    expect(questionsButton()).toBeNull();
  });
});

// The page's parts are areas named by their h2, Retire… is a row's group of actions, each link is the
// kit's clickable address, and the tips open their own words. Create sits beside the field, not inside it.
describe('referrals sections', () => {
  const section = (id: string) => document.getElementById(id) as HTMLElement;
  const createField = () => screen.queryByRole('textbox', { name: strings['create.label'] });

  it('Your referral link, Your own codes and What your invites brought are named areas; the form follows the custom code rows', async () => {
    await open();
    await loaded();
    const link = section('referral-link');
    const custom = section('referral-custom');
    const people = section('referral-people');
    for (const [el, title] of [[link, strings['link.title']], [custom, strings['link.custom']], [people, strings['brought.title']]] as const) {
      expect(el.tagName).toBe('SECTION');
      expect(within(el).getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: title })).toBe(el);
    }
    expect(people.contains(section('referral-monthly'))).toBe(true);
    // The counter in plain words, from the code list and vanity_codes_left; the lifetime rule lives in Choosing a code.
    expect(within(custom).getByText('1 of 3 active, 2 more can be made now')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(within(custom).getByRole('button', { name: strings['tip.codeShape.subject'] }));
    await waitFor(() => expect(within(custom).getByRole('button', { name: strings['tip.codeShape.subject'] })).toHaveAttribute('aria-expanded', 'true'));
    expect(within(custom).getByText(strings['codes.rule.limits'], { exact: false })).toBeInTheDocument();
    expect((await within(custom).findByRole('link', { name: new RegExp(strings['codes.limits']) }, { timeout: T })).getAttribute('href')).toBe(CODE_RULES_URL);
    expect(CODE_RULES_URL).toBe('https://docs.hoody.com/foundation/wallet/referral-program/reference/#code-rules');
    // The form follows the custom rows, inside Your own codes.
    const field = within(custom).getByRole('textbox', { name: strings['create.label'] });
    const customRow = codeRow('maya-builds');
    expect(customRow.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(custom) &Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('each listed link is a real link to the address exactly as the API sent it; the main one has the one Copy link button', async () => {
    await open();
    await loaded();
    const mainLink = within(section('referral-link')).getByRole('link', { name: (n) => n.includes('ref=k7m2q9xa') });
    expect(mainLink.getAttribute('href')).toBe('https://api.hoody.com/auth/signup?ref=k7m2q9xa');
    const customLink = within(codeRow('maya-builds')).getByRole('link', { name: (n) => n.includes('ref=maya-builds') });
    expect(customLink.getAttribute('href')).toBe('https://api.hoody.com/auth/signup?ref=maya-builds');
    const main = screen.getAllByRole('button', { name: strings['link.copyMain'] });
    expect(main.map((b) => b.textContent)).toEqual([strings['link.copyMain']]);
    expect(main[0]).toHaveAccessibleName(strings['link.copyMain']);
    expect(within(codeRow('maya-builds')).getByRole('button', { name: 'Copy the maya-builds link' })).toBeInTheDocument();
  });

  it('every Copy in the code lists has its own name, so a screen reader can tell them apart', async () => {
    await open();
    await loaded();
    const names = [screen.getByRole('heading', { level: 1 }).closest('header')!, section('referral-custom')].flatMap((el) =>
      within(el)
        .getAllByRole('button', { name: /^Copy/ })
        .map((b) => b.getAttribute('aria-label') || b.textContent || ''),
    );
    expect(names.length).toBe(MEMBER.codes.filter((c) => c.link && c.state !== 'blocked').length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('Retire… lives in the custom code row menu, is absent from the main code, and opens its confirm', async () => {
    await open();
    await loaded();
    expect(within(section('referral-link')).queryByRole('button', { name: /actions for/i })).toBeNull();
    const trigger = within(codeRow('maya-builds')).getByRole('button', { name: strings['code.actions'].replace('{{code}}', 'maya-builds') });
    await userEvent.click(trigger);
    const retire = await screen.findByRole('menuitem', { name: new RegExp(strings['release.action']) });
    await userEvent.click(retire);
    expect(await screen.findByRole('alertdialog', { name: 'Retire maya-builds?' })).toBeInTheDocument();
  });

  it('every InfoTip of the page opens its own words: Main code and the counts', async () => {
    await open();
    await loaded();
    const people = section('referral-people');
    const tips: [HTMLElement, string, string][] = [
      [section('referral-link'), strings['link.main'], strings['link.mainNote']],
      [people, strings['counts.n.signedUp'], strings['counts.signedUpHint']],
      [people, strings['counts.n.paying'], strings['tip.paying']],
      [people, strings['counts.n.active'], strings['counts.activeHint']],
    ];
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
    await loaded();
    await openMonths();
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    expect(within(sec).getByText(new RegExp(`^${months().length} months`))).toBeInTheDocument();
    expect(months().slice(0, 3)).toEqual([month(1), month(2), month(4)]);
  });
  it('?monthsort=-earned lists the biggest month first', async () => {
    await renderPage(page, { path: '/referrals?monthsort=-earned' });
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    const earned = within(sec).getAllByRole('row').slice(1).map((r) => Number((r.querySelectorAll('td')[1]?.textContent ?? '').replace(/[^\d.]/g, '')));
    expect(earned).toEqual([...earned].sort((a, b) => b - a));
    expect(months()[0]).toBe(month(2));
  });
  it('pressing Earned sorts by it and keeps the sort in the URL', async () => {
    const { router } = await renderPage(page, { path: '/referrals' });
    await loaded();
    await openMonths();
    await waitFor(() => expect(months().length).toBeGreaterThanOrEqual(3), { timeout: T });
    const sec = document.getElementById('referral-monthly') as HTMLElement;
    const header = within(sec).getByRole('columnheader', { name: new RegExp(`^${strings['monthly.earned']}`) });
    await userEvent.click(within(header).getByRole('button'));
    await waitFor(() => expect(String((router.state.location.search as Record<string, unknown>).monthsort ?? '')).toMatch(/earned/));
  });
});
