// Vitest: the Referrals layout. Row A holds Your links beside Referral credit with no facts
// rail; the links share one set of columns with Copy link as the one primary button; Levels are three cards with the
// API's shares and the creator_customers band (never a ratio or a "how many to go"); People you invited is a stat strip.
import { describe, expect, it } from 'vitest';
import { render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useStrings } from '@kit';
import { MEMBER } from './fixtures';
import { ROW_A, SECTIONS } from './layout';
import { selectMe } from './logic';
import page from './page';
import { CodesCard } from './parts/CodesCard';
import { LinkCard } from './parts/LinkCard';
import strings from './strings.en.json';

const T = 8000;
const open = (state?: string) => renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
const section = (id: string) => document.getElementById(id) as HTMLElement;
const ready = async (state?: string) => {
  await open(state);
  // The first read is in: the waiting page has the same area names already, so a heading alone does not tell.
  await waitFor(() => expect(section('referral-link')).not.toBeNull(), { timeout: T });
};

describe('referrals layout', () => {
  it('no facts rail: Your referral link sits beside credit, people with their months beside the level, then the own codes', async () => {
    await ready();
    expect(ROW_A).toEqual(['links', 'credit']);
    expect(SECTIONS).toEqual(['levels', 'people', 'monthly']);
    expect(screen.queryByRole('complementary')).toBeNull();
    const credit = section('referral-credit');
    const links = section('referral-link');
    expect(links.compareDocumentPosition(credit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One grid: both cards are cells of the same container, not a page beside an aside; so are people and level.
    expect(credit.parentElement).toBe(links.parentElement);
    expect(section('referral-people').parentElement).toBe(section('referral-levels').parentElement);
    expect(section('referral-people')).toContainElement(section('referral-monthly'));
    const order = ['referral-link', 'referral-credit', 'referral-people', 'referral-levels', 'referral-custom'].map(section);
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the main link shows the full address, Main code InfoTip, and Copy link as the one primary button that copies it', async () => {
    await ready();
    const main = section('referral-link');
    expect(within(main).getByText('https://api.hoody.com/auth/signup?ref=k7m2q9xa')).toBeInTheDocument();
    expect(within(main).getByRole('button', { name: strings['link.main'] })).toBeInTheDocument();
    const copy = screen.getByRole('button', { name: strings['link.copyMain'] });
    expect(copy).toHaveTextContent(strings['link.copyMain']);
    expect(copy.closest('header')).not.toBeNull();
    let written = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => ((written = x), Promise.resolve()) } });
    await userEvent.click(copy);
    expect(written).toBe('https://api.hoody.com/auth/signup?ref=k7m2q9xa');
  });

  it('custom codes: the counter in plain words from the list and what is left, and the lifetime rule inside Choosing a code', async () => {
    await ready();
    const custom = section('referral-custom');
    expect(within(custom).getByText('1 of 3 active, 2 more can be made now')).toBeInTheDocument();
    await userEvent.click(within(custom).getByRole('button', { name: strings['tip.codeShape.subject'] }));
    expect(within(custom).getByText(strings['codes.rule.limits'], { exact: false })).toBeInTheDocument();
    expect(within(custom).getByRole('link', { name: new RegExp(strings['codes.limits']) })).toBeInTheDocument();
    expect(within(custom).getByRole('textbox', { name: strings['create.label'] })).toBeInTheDocument();
    expect(within(custom).getByRole('button', { name: 'Copy the maya-builds link' })).toBeInTheDocument();
  });

  it('no codes yet: the empty line, and the create form still shows while codes are left (or the unavailable line when none are)', () => {
    function Card({ left, noCustom }: { left: number; noCustom: boolean }) {
      const t = useStrings(strings);
      const me = selectMe({ data: { ...MEMBER, codes: [], vanity_codes_left: left } });
      return (
        <>
          <LinkCard t={t} me={me} copy noCustom={noCustom} />
          <CodesCard t={t} me={me} noCustom={noCustom} form={left > 0 ? <input aria-label="the form" /> : undefined} />
        </>
      );
    }
    const { unmount } = render(<Card left={2} noCustom={false} />);
    expect(screen.getByText(strings['code.none'])).toBeInTheDocument();
    expect(within(section('referral-custom')).getByRole('textbox', { name: 'the form' })).toBeInTheDocument();
    expect(within(section('referral-custom')).getByText('0 of 3 active, 2 more can be made now')).toBeInTheDocument();
    unmount();
    render(<Card left={0} noCustom />);
    expect(screen.getByText(strings['code.none'])).toBeInTheDocument();
    expect(within(section('referral-custom')).getByText(strings['codes.unavailable'])).toBeInTheDocument();
  });

  // At the active cap the line keeps "3 of 3 active" before the unavailable words, and never promises
  // that retiring one makes room (the listing can't show the lifetime count)
  it('all 3 custom codes active and none left: "3 of 3 active" stays, then the unavailable words', () => {
    function Card({ n }: { n: number }) {
      const t = useStrings(strings);
      const codes = Array.from({ length: n }, (_, i) => ({ code: `mine-${i}`, kind: 'vanity', state: 'active', link: `https://hoody.com/signup?ref=mine-${i}` }));
      const me = selectMe({ data: { ...MEMBER, codes, vanity_codes_left: 0 } });
      return <CodesCard t={t} me={me} noCustom />;
    }
    const { unmount } = render(<Card n={3} />);
    const line = '3 of 3 active. No more codes of your own can be made now.';
    // No lifetime sentence after the active cap (it would read as the reason); the rule line carries both limits
    expect(strings['codes.unavailableFull']).not.toMatch(/10|never resets/);
    expect(within(section('referral-custom')).getByText(line)).toBeInTheDocument();
    expect(strings['codes.unavailableFull']).not.toMatch(/retire/i);
    unmount();
    render(<Card n={2} />);
    expect(within(section('referral-custom')).getByText(strings['codes.unavailable'])).toBeInTheDocument();
  });

  // An unknown count (a value that is not a whole number from 0) shows only "N of 3 active", never
  // "null" or a made-up count, and neither the unavailable words nor the form
  it('unknown count of codes left: the line is "1 of 3 active" alone', () => {
    function Card({ left }: { left: unknown }) {
      const t = useStrings(strings);
      const codes = [{ code: 'mine-0', kind: 'vanity', state: 'active', link: 'https://hoody.com/signup?ref=mine-0' }];
      const me = selectMe({ data: { ...MEMBER, codes, vanity_codes_left: left } });
      return <CodesCard t={t} me={me} noCustom={false} />;
    }
    for (const left of [null, undefined, -1, 1.5]) {
      const { unmount } = render(<Card left={left} />);
      const custom = section('referral-custom');
      expect(within(custom).getByText('1 of 3 active')).toBeInTheDocument();
      expect(custom.textContent).not.toMatch(/null|undefined|NaN|more can be made/);
      expect(within(custom).queryByText(strings['codes.unavailable'])).toBeNull();
      unmount();
    }
  });

  it('earning paused and removed: all codes sit in one Your codes card, without Your own codes or the lifetime-limit line', async () => {
    for (const state of ['earningPaused', 'removed']) {
      const { unmount } = await open(state);
      await screen.findByText(strings['link.codes'], { selector: 'h2' }, { timeout: T });
      const card = section('referral-link');
      expect(within(card).getByText('k7m2q9xa')).toBeInTheDocument();
      expect(within(card).getByText('maya-builds')).toBeInTheDocument();
      expect(document.getElementById('referral-custom')).toBeNull();
      expect(within(card).queryByText(strings['codes.rule.limits'], { exact: false })).toBeNull();
      unmount();
    }
  });

  it('a blocked main code gets no Copy link even when the API still sends its link (selectMe drops it; LinkCard checks the state too)', () => {
    function Card() {
      const t = useStrings(strings);
      const me = selectMe({ data: { ...MEMBER, codes: [{ code: 'k7m2q9xa', kind: 'random', state: 'blocked', link: 'https://api.hoody.com/auth/signup?ref=k7m2q9xa' }] } });
      return <LinkCard t={t} me={me} copy noCustom={false} />;
    }
    render(<Card />);
    expect(within(section('referral-link')).getByText(strings['code.blocked'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['link.copyMain'] })).toBeNull();
  });

  it('a member: Levels shows Referrer this month with the API share, Creator with its share and threshold, and qualifying customers as band words', async () => {
    await ready();
    const levels = section('referral-levels');
    expect(within(levels).getByText('5%')).toBeInTheDocument();
    expect(within(levels).getByText(strings['levels.referrer'])).toBeInTheDocument();
    expect(within(levels).getByText(strings['road.now'])).toBeInTheDocument();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
    expect(within(levels).getByText(strings['levels.creator'])).toBeInTheDocument();
    expect(within(levels).getByText('From 11 qualifying customers')).toBeInTheDocument();
    expect(within(levels).getByText(strings['band.few'])).toBeInTheDocument();
    await userEvent.click(within(levels).getByRole('button', { name: strings['path.how'] }));
    expect(within(levels).getByText(strings['path.terms'])).toBeInTheDocument();
    expect(within(levels).getByText(strings['path.access'])).toBeInTheDocument();
    expect(within(levels).getByRole('link', { name: strings['stand.how'] })).toBeInTheDocument();
    // A band is never a ratio, a bar or a "how many to go".
    expect(levels.textContent).not.toMatch(/\d+\s*\/\s*11|more to go|need \d+ more|\d+%\s*of the way/i);
    expect(levels.querySelector('[role="progressbar"], progress, meter')).toBeNull();
  });

  it('a Creator: Referrer shows the base rate with no number, Creator is this month with the API share, and the exact qualifying count', async () => {
    await ready('creator');
    const levels = section('referral-levels');
    const [referrer, creator] = within(levels).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(within(referrer).getByText(strings['levels.referrer'])).toBeInTheDocument();
    expect(within(referrer).getByText(strings['path.base'])).toBeInTheDocument();
    expect(referrer.textContent).not.toMatch(/\d/);
    expect(within(creator).getByText('7.5%')).toBeInTheDocument();
    expect(within(creator).getByText(strings['road.now'])).toBeInTheDocument();
    expect(within(levels).getByText('12')).toBeInTheDocument();
    await userEvent.click(within(levels).getByRole('button', { name: strings['path.how'] }));
    expect(within(section('referral-earn')).getByText('From 11 qualifying customers')).toBeInTheDocument();
  });

  it('an older API without the Creator fields: no Creator share is invented and qualifying customers shows a dash', async () => {
    await ready('noCreatorFields');
    const levels = section('referral-levels');
    const [referrer, creator] = within(levels).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(within(referrer).getByText('5%')).toBeInTheDocument();
    expect(within(creator).getByText(strings['levels.share'])).toBeInTheDocument();
    expect(creator.textContent).not.toMatch(/%/);
    expect(within(levels).getByText(strings['band.unknown'])).toBeInTheDocument();
  });

  it('no Creator number: no figure in Levels', async () => {
    await ready('noThreshold');
    const levels = section('referral-levels');
    expect(within(levels).getByText(strings['path.noTarget'])).toBeInTheDocument();
    expect(levels.textContent).not.toMatch(/\b11\b/);
  });

  it('people you invited: three totals in band words, each word with its hint, and the privacy caption', async () => {
    await ready();
    const people = section('referral-people');
    expect(within(people).getByText('7')).toBeInTheDocument();
    expect(within(people).getAllByText(strings['band.few'])).toHaveLength(2);
    for (const [word, hint] of [['counts.n.signedUp', 'counts.signedUpHint'], ['counts.n.paying', 'tip.paying'], ['counts.n.active', 'counts.activeHint']] as const) {
      await userEvent.click(within(people).getByRole('button', { name: strings[word] }));
      expect(await screen.findByText(strings[hint])).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
    expect(within(people).getByText(strings['counts.caption'])).toBeInTheDocument();
  });

  it('earning paused and removed: no Levels section, level folded into Referral credit', async () => {
    for (const state of ['earningPaused', 'removed']) {
      const { unmount } = await open(state);
      await screen.findByText(strings['link.codes'], { selector: 'h2' }, { timeout: T });
      expect(document.getElementById('referral-levels')).toBeNull();
      expect(within(section('referral-credit')).getByText('Referrer · 5%', { exact: false })).toBeInTheDocument();
      unmount();
    }
  });

  it('a level the API did not name is said to be unknown: neither tier is "here" and Referrer names no share', async () => {
    await ready('unknownLevel');
    const levels = section('referral-levels');
    expect(within(levels).getByText(strings['levels.captionUnknown'])).toBeInTheDocument();
    expect(within(levels).queryByText(strings['road.now'])).toBeNull();
    expect(within(levels).getByText(strings['levels.share'])).toBeInTheDocument();
    expect(within(levels).queryByText('7.5%')).toBeNull();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
  });

  it('a known level shows This month without the unknown-level caption', async () => {
    await ready();
    const levels = section('referral-levels');
    expect(within(levels).queryByText(strings['levels.captionUnknown'])).toBeNull();
    expect(within(levels).getByText(strings['road.now'])).toBeInTheDocument();
    expect(within(levels).getByText('5%')).toBeInTheDocument();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
  });

  it('earning paused with a level the API did not name: Referral credit says it is not known, never Referrer', async () => {
    await open('unknownLevelPaused');
    await screen.findByText(strings['link.codes'], { selector: 'h2' }, { timeout: T });
    expect(within(section('referral-credit')).getByText(strings['level.notKnown'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/Referrer · /)).toBeNull();
  });
});
