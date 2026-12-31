// Vitest: Free on Plans. Every state of the account's free server says what comes next and has its press; the countries are the
// API's own list and no country is ever called the person's; closed to someone who has servers, nothing is said.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { renderHook } from '@testing-library/react';
import { CoreQueryProvider, FREE_COUNTRIES, answers, bootFixtureCore, claimCheckFixtures, countriesOf, freeCountriesFixture, freeCountriesRoute, freeTierRoute, parseFreePlan, redeemRoute, reply, retrySetupRoute, setupFixtures, type FixtureRule } from '@core';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import plansPage from '../../plans/page';
import page from '../page';
import lineup from '../lineup/strings.en.json';
import { useInviteCode } from './claim';
import doWords from './do.strings.en.json';
import { countryGroups, freeView, moreThanBig } from './free.pure';
import words from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 40_000;
const PATH = '/billing?view=plans';
type Kind = Parameters<typeof setupFixtures>[0];
type Opts = NonNullable<Parameters<typeof setupFixtures>[1]>;
const free = (kind: Kind, o: Opts = {}) => setupFixtures(kind, { full: true, ...o }).filter((r) => r.route === (freeTierRoute as unknown));
const open = (rules: FixtureRule[], state = 'eligible') => renderPage(page, { path: PATH, state, rules });
const card = (title: string) => screen.findByRole('region', { name: title }, WAIT);
const press = async (el: HTMLElement) => { await act(async () => { el.click(); }); };

describe('what the card says', () => {
  it.each([
    ['waiting', {}, 'list'], ['checkPassed', {}, 'list'], ['held', { claim: true }, 'ready'], ['empty', {}, 'ready'], ['invite', {}, 'invite'], ['review', { denied: true }, 'invite'],
    ['checkRequired', {}, 'check'], ['checkPhone', {}, 'check'], ['unavailable', {}, 'not'], ['owned', {}, 'have'], ['replacing', {}, 'replacing'], ['capacity', {}, 'capacity'],
    ['mailbox', {}, 'mailbox'], ['review', {}, 'review'], ['held', {}, 'held'], ['held', { releaseAt: null }, 'held'], ['held', { releaseAt: '2026-01-01T00:00:00.000Z' }, 'heldEnded'], ['emailChange', {}, 'emailChange'],
    ['checkWaiting', {}, 'checkWaiting'], ['checkReview', {}, 'checkReview'], ['checkRefused', {}, 'checkRefused'],
  ] as [Kind, Opts, string][])('%s %o: %s', async (kind, o, view) => {
    const rule = free(kind, o)[0]!;
    const body = (rule as unknown as { answer?: { body?: unknown }; body?: unknown }).answer?.body ?? (rule as unknown as { body?: unknown }).body;
    if (body !== undefined) expect(freeView(parseFreePlan(body as Parameters<typeof parseFreePlan>[0]))).toBe(view);
  });

  it('the country is a reason only where the answer names it', () => {
    const answer = (extra: Record<string, unknown>) => ({ statusCode: 200, message: 'ok', data: { free_eligible: false, free_ineligibility_reason: 'not_available', gate_enabled: false, unlocked: false, has_free_server: false,
      can_claim: false, claim_blocked_reason: 'not_available', signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null, ...extra } });
    expect(parseFreePlan(answer({ free_ineligibility_detail: 'country' })).closedBy).toBe('country');
    expect(parseFreePlan(answer({ free_ineligibility_detail: null })).closedBy).toBeUndefined();
    expect(parseFreePlan(answer({})).closedBy).toBeUndefined();
  });
});

describe('the countries', () => {
  it('stand in their groups, every one once', () => {
    const groups = countryGroups(FREE_COUNTRIES, (c) => c);
    expect(groups.map((g) => [g.id, g.codes.length])).toEqual([['northAmerica', 2], ['eu', 27], ['europe', 4], ['asiaPacific', 5]]);
    expect(groups.flatMap((g) => g.codes).sort()).toEqual([...FREE_COUNTRIES].sort());
    expect(countryGroups(['US', 'BR'], (c) => c).at(-1)).toEqual({ id: 'more', codes: ['BR'] });
  });
  it('are counted beside the large ones only while those are whole', () => {
    expect(moreThanBig(FREE_COUNTRIES)).toBe(9);
    expect(moreThanBig(FREE_COUNTRIES.filter((c) => c !== 'FR'))).toBeNull();
  });
  it("without a list of the API's own they are Hoody's; anything else but codes is no answer", () => {
    expect(countriesOf({ data: { countries: null } })).toEqual(FREE_COUNTRIES);
    expect(countriesOf({ data: { countries: ['US', 'CA'] } })).toEqual(['US', 'CA']);
    for (const bad of [undefined, null, {}, { data: null }, { data: { countries: [] } }, { data: { countries: ['usa'] } }]) expect(() => countriesOf(bad as never)).toThrow();
  });
});

describe('on the list', () => {
  it('says so, asks for nothing, and that renting changes nothing about it', async () => {
    await open(free('waiting'));
    const it_ = await card(words['list.title']);
    expect(it_).toHaveTextContent(words['list.body']);
    expect(it_).toHaveTextContent(words['list.limit']);
    expect(within(it_).queryByRole('button', { name: words['ready.claim'] })).toBeNull();
    const paid = screen.getByRole('region', { name: words.paid });
    // Under the Free card, not over the plans.
    expect(screen.getByText(words['list.rent'])).toBeInTheDocument();
    expect(paid).not.toHaveTextContent(words['list.rent']);
    // Under the first screen, so they come a moment later.
    expect(await screen.findByRole('navigation', { name: words.today }, WAIT)).toHaveTextContent(words['today.domain']);
    expect(await screen.findByRole('region', { name: doWords.title }, WAIT)).toBeInTheDocument();
  }, SLOW);

  it('opens the whole list of countries and closes it', async () => {
    await open(free('waiting'));
    const it_ = await card(words['list.title']);
    const line = await within(it_).findByRole('button', { name: /9 more countries/ }, WAIT);
    expect(within(it_).queryByText('Iceland')).toBeNull();
    await press(line);
    expect(within(it_).getAllByRole('listitem').filter((x) => x.closest('[data-group]'))).toHaveLength(38);
    expect(within(it_).getByText('Iceland')).toBeInTheDocument();
    await press(line);
    expect(within(it_).queryByText('Iceland')).toBeNull();
  }, SLOW);

  it.each([
    ['the API has none (null)', freeCountriesFixture(null)],
    ['the API has no such address yet (404)', reply(freeCountriesRoute, answers.refused(404, 'NOT_FOUND'))],
  ])("names Hoody's own countries where %s", async (_, rule) => {
    await open([rule, ...free('waiting')]);
    const it_ = await card(words['list.title']);
    expect(await within(it_).findByRole('button', { name: /9 more countries/ }, WAIT)).toBeInTheDocument();
  }, SLOW);

  it("the API's own list wins", async () => {
    await open([freeCountriesFixture(['US', 'BR']), ...free('waiting')]);
    const it_ = await card(words['list.title']);
    expect(await within(it_).findByRole('button', { name: /residents of 2 countries/ }, WAIT)).toBeInTheDocument();
  }, SLOW);
});

describe('ready', () => {
  it('claims with one press', async () => {
    let sent = 0;
    await open([reply(retrySetupRoute, () => { sent += 1; return answers.ok({ data: {} }); }), ...free('held', { claim: true })]);
    const it_ = await card(words['ready.title']);
    // What renting does to it, under the card.
    expect(screen.getByText(words['ready.rent'])).toBeInTheDocument();
    await press(within(it_).getByRole('button', { name: words['ready.claim'] }));
    await waitFor(() => expect(sent).toBe(1), WAIT);
  }, SLOW);

  it('a lost answer is held, and nothing is sent again', async () => {
    let sent = 0;
    await open([reply(retrySetupRoute, () => { sent += 1; return answers.pending5xx(503); }), ...free('held', { claim: true })]);
    const it_ = await card(words['ready.title']);
    const button = within(it_).getByRole('button', { name: words['ready.claim'] });
    await press(button);
    await within(it_).findByText(words['claim.unclear'], undefined, WAIT);
    await press(button);
    expect(sent).toBe(1);
  }, SLOW);
});

describe('closed', () => {
  it('for the country: where Free is offered, and the way to Support, never whose country it is', async () => {
    await open(free('unavailable', { country: true }), 'buyer');
    const it_ = await card(words['not.title']);
    await waitFor(() => expect(it_).toHaveTextContent('Free is for residents of the US, Canada, the EU and 9 more countries'), WAIT);
    expect(within(it_).getByText(words['not.support'])).toBeInTheDocument();
    expect(it_).not.toHaveTextContent(/you are not|you're not|resident of/i);
    expect(screen.queryByText(words['list.rent'])).toBeNull();
  }, SLOW);

  it('without a named reason: says so of the account, with the same list', async () => {
    await open(free('unavailable'), 'buyer');
    const it_ = await card(words['not.other']);
    expect(it_).not.toHaveTextContent(words['not.title']);
    await waitFor(() => expect(it_).toHaveTextContent('Free is for residents of the US, Canada, the EU and 9 more countries'), WAIT);
    expect(within(it_).getByText(words['not.support'])).toBeInTheDocument();
  }, SLOW);

  it('with a list that could not be read: no countries, and still the way to Support', async () => {
    await open([reply(freeCountriesRoute, answers.refused(503, 'UNAVAILABLE')), ...free('unavailable')], 'buyer');
    const it_ = await card(words['not.other']);
    await waitFor(() => expect(it_).toHaveTextContent(words['not.wrong']), WAIT);
    expect(it_).not.toHaveTextContent(/countries|residents/);
  }, SLOW);

  it('to someone who has servers: nothing is said', async () => {
    await open(free('unavailable', { country: true }), 'buyerRenting');
    await screen.findByRole('region', { name: lineup.cards }, WAIT);
    expect(screen.queryByText(words['not.title'])).toBeNull();
    expect(screen.queryByText(words['not.other'])).toBeNull();
  }, SLOW);
});

describe('has it', () => {
  it('is none of the plans: one line over them says that it stays', async () => {
    await open(free('owned'), 'plans-free-only');
    const said = await screen.findByText(words['have.stays'], { exact: false }, WAIT);
    expect(screen.getByRole('region', { name: lineup.cards })).toContainElement(said);
    expect(document.querySelector('[data-plan-id="free"]')).toBeNull();
    expect(screen.queryByRole('navigation', { name: words.today })).toBeNull();
  }, SLOW);

  it('About Free opens the question that says what Free has not', async () => {
    await open(free('owned'), 'plans-free-only');
    const said = await screen.findByText(words['have.stays'], { exact: false }, WAIT);
    await userEvent.click(within(said).getByRole('link', { name: words['have.about'] }));
    await waitFor(() => expect(document.getElementById('faq-planFree')).toHaveTextContent(/No backups.*end it after notice/), WAIT);
  }, SLOW);

  it('is not offered a second one while the status still says it can be claimed', async () => {
    await open(free('empty'), 'plans-free-only');
    expect(await screen.findByText(words['have.stays'], { exact: false }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: words['ready.claim'] })).toBeNull();
  }, SLOW);
});

describe('the server ended', () => {
  it.each(['expired', 'reinstalled'] as const)('%s: says what happened and what to do', async (kind) => {
    await open(setupFixtures(kind, { full: true }));
    const said = (await screen.findByText(words[`ended.${kind}`], undefined, WAIT)).parentElement!;
    expect(said).toHaveTextContent(words[`ended.${kind}.text`]);
    expect(screen.getByRole('region', { name: /^(Paid servers|Choose a server)$/ })).toBeInTheDocument();
  }, SLOW);
});

describe('the steps that stood on Home', () => {
  it('redeems an invite code, and says beside the field when it was refused', async () => {
    const codes: unknown[] = [];
    await open([reply(redeemRoute, (req) => { codes.push((req.body as { code?: string } | undefined)?.code); return answers.refused(404, 'INVITE_NOT_FOUND'); }), ...free('invite')]);
    const it_ = await card(words['invite.title']);
    await press(within(it_).getByRole('button', { name: words['invite.redeem'] }));
    expect(it_).toHaveTextContent(words['invite.empty']);
    expect(codes).toEqual([]);
    await userEvent.type(within(it_).getByRole('textbox', { name: words['invite.field'] }), 'abc-1');
    await press(within(it_).getByRole('button', { name: words['invite.redeem'] }));
    await waitFor(() => expect(it_).toHaveTextContent(words['invite.refused']), WAIT);
    expect(codes).toEqual(['ABC-1']);
  }, SLOW);

  it('Stop tracking lets go only of the code it was shown for, never of one sent later', async () => {
    let sent = 0;
    bootFixtureCore({ rules: [reply(redeemRoute, () => { sent += 1; return answers.pending5xx(503); })] });
    const { result } = renderHook(() => useInviteCode(() => undefined), { wrapper: CoreQueryProvider });
    await act(async () => { result.current.press('ABC-1'); });
    await waitFor(() => expect(result.current.says).toBe('pending'), WAIT);
    const first = result.current;
    expect(first.hold).toBeTruthy();
    await act(async () => { first.forget!(); });
    await waitFor(() => expect(result.current.isDisabled).toBe(false), WAIT);
    await act(async () => { result.current.press('ABC-2'); });
    await waitFor(() => expect(result.current.says).toBe('pending'), WAIT);
    expect(sent).toBe(2);
    const second = result.current.hold;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first.hold);
    // The press of the first one's question, late.
    await act(async () => { first.forget!(); await new Promise((r) => setTimeout(r, 50)); });
    expect(result.current).toMatchObject({ says: 'pending', isDisabled: true, hold: second });
    await act(async () => { result.current.forget!(); });
    await waitFor(() => expect(result.current.isDisabled).toBe(false), WAIT);
  }, SLOW);

  it('starts the check and shows its code', async () => {
    await open([...claimCheckFixtures(), ...free('checkRequired')]);
    const it_ = await card(words['check.title']);
    await press(within(it_).getByRole('button', { name: words['check.go'] }));
    await waitFor(() => expect(it_).toHaveTextContent(words['check.running']), WAIT);
    expect(it_).toHaveTextContent(words['check.code']);
  }, SLOW);

  it.each([
    ['capacity', {}, 'capacity.title'], ['review', {}, 'review.title'], ['held', {}, 'held.title'], ['emailChange', {}, 'emailChange.title'], ['replacing', {}, 'replacing.title'],
  ] as [Kind, Opts, keyof typeof words][])('%s: says it and asks again on a press', async (kind, o, title) => {
    await open(free(kind, o));
    expect(within(await card(words[title])).getByRole('button', { name: words.again })).toBeInTheDocument();
  }, SLOW);

  it.each([
    ['checkPhone', 'check.phone'], ['checkWaiting', 'checkWaiting.title'], ['checkReview', 'checkReview.title'], ['checkRefused', 'checkRefused.title'], ['mailbox', 'mailbox.title'],
  ] as [Kind, keyof typeof words][])('%s: has a card of its own', async (kind, title) => {
    await open(free(kind));
    expect(await card(words[title])).toBeInTheDocument();
  }, SLOW);

  it('is where other pages send people for it: /plans?setup=1', async () => {
    await renderPage(plansPage, { path: '/plans?setup=1', state: 'eligible', rules: free('waiting') });
    expect(await card(words['list.title'])).toHaveTextContent(words['list.body']);
  }, SLOW);

  it("shows the team's own words where there are some", async () => {
    await open(free('review', { denied: true, deniedReason: 'Too many accounts.' }));
    expect(await card(words['denied.title'])).toHaveTextContent('Too many accounts.');
  }, SLOW);
});
