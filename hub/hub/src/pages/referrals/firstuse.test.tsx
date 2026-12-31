// Vitest: before joining. Not eligible, Joining paused and Can join use the member page's grid: what happens, in steps,
// beside the two levels without a mark of where you are; the one button stands in the page's head. No People, no Monthly.
// Every program fact is the API's (rate_percent, creator_rate_percent, creator_threshold_active_customers); a missing
// one is left out, never guessed.
import { describe, expect, it } from 'vitest';
import { render, renderPage, screen, within } from '@app/testing';
import { useStrings } from '@kit';
import { MEMBER } from './fixtures';
import { selectMe } from './logic';
import page from './page';
import { programFacts } from './parts/FirstUse';
import strings from './strings.en.json';

const T = 8000;
const open = (state: string) => renderPage(page, { path: '/referrals', state });
const ready = async (state: string, title: string) => {
  await open(state);
  await screen.findByRole('heading', { name: title }, { timeout: T });
};
/** The page's head: its one yellow button stands there. */
const head = () => screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement;

describe('referrals before joining', () => {
  it('can join: the card shows what joining gives and the two FAQ peeks beside Levels, with Join… in the page head', async () => {
    await ready('canJoin', strings['first.steps']);
    const join = document.getElementById('referral-join') as HTMLElement;
    for (const k of ['first.get.link', 'first.spend', 'first.privacy'] as const) {
      expect(within(join).getByText(strings[k])).toBeInTheDocument();
    }
    expect(within(head()).getByRole('button', { name: strings['join.action'] })).toBeInTheDocument();
    expect(within(join).getByText(strings['first.peek.window'])).toBeInTheDocument();
    expect(within(join).getByText(strings['first.peek.hold'])).toBeInTheDocument();
    const levels = document.getElementById('referral-levels') as HTMLElement;
    // One grid: the two cards are cells of the same container.
    expect(join.parentElement).toBe(levels.parentElement);
  });

  it('can join: Levels previews both rates with no current-level mark and no People or Monthly', async () => {
    await ready('canJoin', strings['first.steps']);
    const levels = document.getElementById('referral-levels') as HTMLElement;
    expect(within(levels).getByText('5%')).toBeInTheDocument();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
    expect(within(levels).getByText('From 11 qualifying customers')).toBeInTheDocument();
    expect(within(levels).queryByText(strings['road.now'])).toBeNull();
    expect(within(levels).queryByText(strings['path.n.progress'])).toBeNull();
    expect(document.getElementById('referral-people')).toBeNull();
    expect(document.getElementById('referral-monthly')).toBeNull();
  });

  it('can join without a share from the API: says "a share", never invents a rate', async () => {
    await ready('canJoinNoRate', strings['first.steps']);
    const levels = document.getElementById('referral-levels') as HTMLElement;
    expect(within(levels).getByText(strings['levels.share'])).toBeInTheDocument();
    expect(within(document.getElementById('referral-join') as HTMLElement).getByText(strings['first.fact.rateUnknown'])).toBeInTheDocument();
    expect(within(levels).queryByText('5%')).toBeNull();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
  });

  it('not eligible: See plans in the page head and "Which purchases count" in the card, no Join… button', async () => {
    await ready('notEligible', strings['first.notEligible.title']);
    const join = document.getElementById('referral-join') as HTMLElement;
    expect(within(join).getByText(strings['first.purchase'], { exact: false })).toBeInTheDocument();
    expect(within(join).getByText(strings['first.eligibleLink'])).toBeInTheDocument();
    expect(within(head()).getByRole('button', { name: strings['first.seePlans'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['join.action'] })).toBeNull();
  });

  it('joining paused: keeps the what-you-get rows with the paused note and zero buttons', async () => {
    await ready('paused', strings['first.paused.title']);
    const join = document.getElementById('referral-join') as HTMLElement;
    for (const k of ['first.get.link', 'first.spend', 'first.privacy'] as const) {
      expect(within(join).getByText(strings[k])).toBeInTheDocument();
    }
    expect(within(join).getByText(strings['first.paused.body'])).toBeInTheDocument();
    expect(within(join).queryAllByRole('button')).toHaveLength(0);
  });

  it.each([
    ['canJoin', 'first.steps'],
    ['notEligible', 'first.notEligible.title'],
    ['paused', 'first.paused.title'],
  ] as const)('%s: Levels previews both rates from the API and How levels work', async (state, title) => {
    await ready(state, strings[title]);
    const levels = document.getElementById('referral-levels') as HTMLElement;
    expect(within(levels).getByText('5%')).toBeInTheDocument();
    expect(within(levels).getByText('10%')).toBeInTheDocument();
    expect(within(levels).getByText(strings['levels.fromJoin'])).toBeInTheDocument();
    expect(within(levels).getByText('From 11 qualifying customers')).toBeInTheDocument();
    expect(within(levels).getByRole('button', { name: strings['path.how'] })).toBeInTheDocument();
  });

  it('a Creator share or number the API did not send drops the Creator line; nothing is guessed', () => {
    function Facts({ data }: { data: Record<string, unknown> }) {
      const t = useStrings(strings);
      return <ul>{programFacts(t, selectMe({ data: { ...MEMBER, ...data } })).map((f) => <li key={f}>{f}</li>)}</ul>;
    }
    for (const data of [{ creator_rate_percent: undefined }, { creator_threshold_active_customers: null }]) {
      const { unmount } = render(<Facts data={data} />);
      expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['You earn 5% of what they pay for servers', strings['first.fact.credit']]);
      unmount();
    }
  });
});
