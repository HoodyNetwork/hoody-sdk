// Vitest: the onboarding page. Logic: a step is done only when a read proves it (stageOf, stepsOf), the page reads again
// on a bounded schedule (pollDelay) and never counts time as progress; only a failed start or a full free pool is a
// hazard; question 1 orders What next and the topics. Rendered on fixtures: the way out is always there, the accent
// button appears only once the computer runs, What next only at Ready, a blocked setup points at Home, a failed read
// says so, and still (Performance mode) nothing plays while the tabs work. Every card's text fits the explain budget.
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import type { SetupState } from '@core';
import { inRealm, rereadAll, rowOf, staleRead } from './data';
import { CARDS, CARD_BUDGET, FIRST_GOAL_NEXT, FIRST_GOAL_TOPICS, NEXT, NEXT_PAGE, hazardOf, nextActions, FAST_MS, FAST_POLLS, SLOW_MS, SLOW_POLLS, firstName, phaseOf, pickRow, playOf, pollDelay, programsExampleHost, promoted, shownSteps, stageOf, standingOf, headlineOf, stepsOf, waitNote, waits, workOf, type Block, type Reads, type Row, type Stage } from './logic';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const row = (phase: Row['phase'], id = 'c1'): Row => ({ id, name: 'atlas', handle: 'atlas.0001', phase, ...(phase === 'making' ? { work: 'start' as const } : {}) });
const adding = (): Row => ({ ...row('making'), work: 'add' });
const reads = (over: Partial<Reads>): Reads => ({ rows: [], whole: true, setup: undefined, ...over });
const setup = (s: Record<string, unknown>) => s as unknown as SetupState;
const states = (stage: Stage) => stepsOf(stage).map((s) => s.state);

describe('logic: what a read proves', () => {
  it('phaseOf parses the list status; an unknown word is never a guess', () => {
    expect(phaseOf('running')).toBe('running');
    expect(['creating', 'claiming', 'copying', 'CREATING'].map(phaseOf)).toEqual(['making', 'making', 'making', 'making']);
    // On its way up after being made (core computerState's 'starting' words): still not running, never "no computer".
    expect(['starting', 'provisioning', 'pending', 'restarting'].map(phaseOf)).toEqual(['making', 'making', 'making', 'making']);
    expect(['stopped', 'paused'].map(phaseOf)).toEqual(['stopped', 'stopped']);
    expect(phaseOf('failed')).toBe('failed');
    expect([undefined, 7, 'deleting', 'host_reinstalled', ''].map(phaseOf)).toEqual(['other', 'other', 'other', 'other', 'other']);
  });

  it('pickRow: the shell\'s computer when it runs, else the furthest along; rows it cannot read are left out', () => {
    const a = row('stopped', 'a'), b = row('running', 'b'), c = row('making', 'c'), d = row('running', 'd');
    expect(pickRow([a, b, c, d], 'd')).toBe(d);
    expect(pickRow([a, b, c], 'a')).toBe(b);
    expect(pickRow([a, c])).toBe(c);
    expect(pickRow([row('other')])).toBeUndefined();
  });

  it('stageOf: the list unread, failed, and each row phase', () => {
    expect(stageOf(reads({ rows: undefined })).kind).toBe('loading');
    expect(stageOf(reads({ rows: null })).kind).toBe('unread');
    expect(stageOf(reads({ rows: [row('running')] })).kind).toBe('ready');
    expect(stageOf(reads({ rows: [row('making')] })).kind).toBe('making');
    expect(stageOf(reads({ rows: [row('stopped')] })).kind).toBe('stopped');
    expect(stageOf(reads({ rows: [row('failed')] })).kind).toBe('failed');
  });

  it('stageOf: a computer in a state the page cannot name is never "no computer"', () => {
    const odd = stageOf(reads({ rows: [row('other')], setup: setup({ kind: 'empty', freeSetup: false }) }));
    expect(odd).toEqual({ kind: 'unknown', computer: row('other') });
    expect(waits(odd)).toBe(false);
    expect(states(odd)).toEqual(['done', 'done', 'done', 'next']);
  });

  it('stageOf: the setup read failed on an empty whole list is a failed read, not a wait', () => {
    const s = stageOf(reads({ setup: null }));
    expect(s.kind).toBe('unread');
    expect(waits(s)).toBe(false);
    // An unfinished list answers nothing either way.
    expect(stageOf(reads({ setup: null, whole: false })).kind).toBe('looking');
  });

  it('stageOf: a shared session with no computer claims nothing and does not wait', () => {
    const s = stageOf(reads({ account: false }));
    expect(s.kind).toBe('shared');
    expect(waits(s)).toBe(false);
    expect(states(s)).toEqual(['done', 'next', 'next', 'next']);
    expect(stageOf(reads({ account: false, rows: [row('running')] })).kind).toBe('ready');
  });

  it('stageOf with no row: claims nothing unless the list is whole and the setup state answered', () => {
    const claimed = setup({ kind: 'empty', freeSetup: false });
    expect(stageOf(reads({ setup: claimed })).kind).toBe('reserved');
    expect(stageOf(reads({ setup: claimed, whole: false })).kind).toBe('looking');
    expect(stageOf(reads({ setup: undefined })).kind).toBe('looking');
    // In a realm the free-tier answer says nothing about this realm's server.
    expect(stageOf(reads({ setup: setup({ kind: 'empty', freeSetup: false, accountComputers: false }) })).kind).toBe('looking');
    expect(stageOf(reads({ setup: setup({ kind: 'empty', accountComputers: true }) })).kind).toBe('elsewhere');
    expect(stageOf(reads({ setup: setup({ kind: 'provisioning' }) })).kind).toBe('looking');
  });

  it('stageOf: a setup that needs the person is blocked, with its reason', () => {
    for (const kind of ['invite', 'waiting', 'capacity', 'mailbox', 'expired', 'reinstalled'] as const) expect(stageOf(reads({ setup: setup({ kind }) }))).toEqual({ kind: 'blocked', why: kind });
    expect(stageOf(reads({ setup: setup({ kind: 'empty', freeSetup: true }) }))).toEqual({ kind: 'blocked', why: 'unclaimed' });
    // A free server under review, on hold or waiting on an email change is blocked with its own reason; a hold that
    // has ended is a free server to claim on Home.
    expect(stageOf(reads({ setup: setup({ kind: 'review', denied: false }) }))).toEqual({ kind: 'blocked', why: 'review' });
    expect(stageOf(reads({ setup: setup({ kind: 'review', denied: true }) }))).toEqual({ kind: 'blocked', why: 'reviewDenied' });
    expect(stageOf(reads({ setup: setup({ kind: 'held', claim: false }) }))).toEqual({ kind: 'blocked', why: 'held' });
    expect(stageOf(reads({ setup: setup({ kind: 'held', claim: true }) }))).toEqual({ kind: 'blocked', why: 'unclaimed' });
    expect(stageOf(reads({ setup: setup({ kind: 'emailChange' }) }))).toEqual({ kind: 'blocked', why: 'emailChange' });
    for (const why of ['review', 'reviewDenied', 'held', 'emailChange'] as const) expect(strings[`now.blocked.${why}`]).toBeTruthy();
    for (const why of ['review', 'held', 'emailChange'] as const) expect(stepsOf({ kind: 'blocked', why }).map((x) => x.state)).toEqual(['done', 'next', 'next', 'next']);
    expect(stepsOf({ kind: 'blocked', why: 'reviewDenied' }).map((x) => x.state)).toEqual(['done', 'stuck', 'next', 'next']);
  });

  it('stepsOf: the account is always done; later steps only when proven; all four only when the computer runs', () => {
    expect(states({ kind: 'loading' })).toEqual(['done', 'next', 'next', 'next']);
    expect(states({ kind: 'looking' })).toEqual(['done', 'now', 'next', 'next']);
    expect(states({ kind: 'unread' })).toEqual(['done', 'stuck', 'next', 'next']);
    // A claimed server proves no computer is being made: the computer step is not shown as under way.
    expect(states({ kind: 'reserved' })).toEqual(['done', 'done', 'next', 'next']);
    expect(states({ kind: 'making', computer: row('making') })).toEqual(['done', 'done', 'done', 'now']);
    // Still being added (creating, copying): Add computer is the step under way.
    expect(states({ kind: 'making', computer: adding() })).toEqual(['done', 'done', 'now', 'next']);
    expect(states({ kind: 'ready', computer: row('running') })).toEqual(['done', 'done', 'done', 'done']);
    expect(states({ kind: 'stopped', computer: row('stopped') })).toEqual(['done', 'done', 'done', 'next']);
    expect(states({ kind: 'failed', computer: row('failed') })).toEqual(['done', 'done', 'done', 'stuck']);
    expect(states({ kind: 'blocked', why: 'invite' })).toEqual(['done', 'stuck', 'next', 'next']);
    // On the list for a free server: under way by itself, never stuck on the person.
    expect(states({ kind: 'blocked', why: 'waiting' })).toEqual(['done', 'now', 'next', 'next']);
    const all: Stage[] = [{ kind: 'loading' }, { kind: 'unread' }, { kind: 'looking' }, { kind: 'reserved' }, { kind: 'making', computer: row('making') }, { kind: 'stopped', computer: row('stopped') }, { kind: 'failed', computer: row('failed') }, { kind: 'elsewhere' }, { kind: 'blocked', why: 'capacity' }];
    for (const s of all) expect(states(s).every((x) => x === 'done')).toBe(false);
  });

  it('pollDelay: 5 s reads, then 30 s reads, then none; only while a read can still move the stage', () => {
    const making: Stage = { kind: 'making', computer: row('making') };
    expect(pollDelay(making, 0)).toBe(FAST_MS);
    expect(pollDelay(making, FAST_POLLS - 1)).toBe(FAST_MS);
    expect(pollDelay(making, FAST_POLLS)).toBe(SLOW_MS);
    expect(pollDelay(making, FAST_POLLS + SLOW_POLLS)).toBeNull();
    // A reserved server's computer is still to come: the page keeps reading on the same schedule.
    for (const s of [{ kind: 'looking' }, { kind: 'reserved' }, { kind: 'making', computer: adding() }] as Stage[]) {
      expect(waits(s)).toBe(true);
      expect(pollDelay(s, 0)).toBe(FAST_MS);
      expect(pollDelay(s, FAST_POLLS)).toBe(SLOW_MS);
      expect(pollDelay(s, FAST_POLLS + SLOW_POLLS)).toBeNull();
    }
    for (const s of [{ kind: 'ready', computer: row('running') }, { kind: 'blocked', why: 'invite' }, { kind: 'unread' }, { kind: 'loading' }, { kind: 'stopped', computer: row('stopped') }] as Stage[]) {
      expect(waits(s)).toBe(false);
      expect(pollDelay(s, 0)).toBeNull();
    }
    expect(waitNote(making, 0)).toBeNull();
    expect(waitNote(making, FAST_POLLS)).toBe('slow');
    expect(waitNote(making, FAST_POLLS + SLOW_POLLS)).toBe('paused');
    expect(waitNote({ kind: 'ready', computer: row('running') }, 999)).toBeNull();
  });

  it('waitNote: every waiting step says "longer than usual" while the page reads slowly, then "stopped checking"', () => {
    for (const s of [{ kind: 'looking' }, { kind: 'reserved' }, { kind: 'making', computer: adding() }] as Stage[]) {
      expect(waitNote(s, FAST_POLLS - 1)).toBeNull();
      expect(waitNote(s, FAST_POLLS)).toBe('slow');
      expect(waitNote(s, FAST_POLLS + SLOW_POLLS - 1)).toBe('slow');
      expect(waitNote(s, FAST_POLLS + SLOW_POLLS)).toBe('paused');
    }
    // Paused: the step under way waits on the person, Add computer included.
    expect(shownSteps({ kind: 'making', computer: adding() }, FAST_POLLS + SLOW_POLLS).map((x) => x.state)).toEqual(['done', 'done', 'stuck', 'next']);
  });

  it('workOf: creating and copying add the computer; every other making word starts it', () => {
    expect(workOf('creating')).toBe('add');
    expect(workOf('Copying')).toBe('add');
    for (const w of ['claiming', 'starting', 'provisioning', 'pending', 'restarting', undefined, 7]) expect(workOf(w)).toBe('start');
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'creating' })?.work).toBe('add');
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'claiming' })?.work).toBe('start');
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running' })?.work).toBeUndefined();
  });

  it('rowOf: where the computer runs, only as the row says it; a bad country code or a whole id never shows', () => {
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: { city: 'Singapore', country: 'sg', name: 'n12' } })?.place).toEqual({ city: 'Singapore', flag: 'SG', server: 'n12' });
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server_name: 'n12' })?.place).toEqual({ server: 'n12' });
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: { country: 'Singapore' } })?.place).toBeUndefined();
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: [] })?.place).toBeUndefined();
    const masked = rowOf({ id: 'c1', name: 'atlas', status: 'running', server_name: '5e0000000000000000000012' })?.place?.server ?? '';
    expect(masked).not.toContain('5e0000000000000000000012');
  });

  it('hazardOf: only a computer that did not start and a full free pool get hazard stripes', () => {
    expect(hazardOf({ kind: 'failed', computer: row('failed') })).toBe('running');
    expect(hazardOf({ kind: 'blocked', why: 'capacity' })).toBe('server');
    for (const s of [{ kind: 'unread' }, { kind: 'blocked', why: 'invite' }, { kind: 'blocked', why: 'waiting' }, { kind: 'stopped', computer: row('stopped') }, { kind: 'making', computer: row('making') }, { kind: 'ready', computer: row('running') }] as Stage[]) expect(hazardOf(s)).toBeUndefined();
  });

  it('playOf: nothing plays before the first read; setup plays; ready and a stop pause', () => {
    expect(playOf({ kind: 'loading' })).toBe('checking');
    expect(playOf({ kind: 'looking' })).toBe('setup');
    expect(playOf({ kind: 'making', computer: row('making') })).toBe('setup');
    expect(playOf({ kind: 'ready', computer: row('running') })).toBe('ready');
    for (const s of [{ kind: 'failed', computer: row('failed') }, { kind: 'blocked', why: 'capacity' }, { kind: 'unread' }, { kind: 'stopped', computer: row('stopped') }] as Stage[]) expect(playOf(s)).toBe('halted');
  });

  it('standingOf: no computer and nothing asked of the person is a wait; a block on the person points at Home; any other stage neither', () => {
    const wait: Block[] = ['waiting', 'review', 'held', 'emailChange', 'checkWaiting', 'checkPassed', 'checkReview'];
    const home: Block[] = ['invite', 'capacity', 'mailbox', 'reviewDenied', 'expired', 'reinstalled', 'unclaimed', 'checkRequired', 'checkAhead', 'checkPhone', 'checkRefused'];
    for (const why of wait) expect(standingOf({ kind: 'blocked', why }), why).toBe('wait');
    for (const why of home) expect(standingOf({ kind: 'blocked', why }), why).toBe('home');
    const others: Stage[] = [{ kind: 'loading' }, { kind: 'unread' }, { kind: 'looking' }, { kind: 'reserved' }, { kind: 'shared' }, { kind: 'elsewhere' }, { kind: 'making', computer: row('making') }, { kind: 'ready', computer: row('running') }, { kind: 'stopped', computer: row('stopped') }, { kind: 'failed', computer: row('failed') }, { kind: 'unknown', computer: row('other') }];
    for (const s of others) expect(standingOf(s), s.kind).toBeNull();
  });

  it('headlineOf: in line, under review, not claimable yet, or the page that holds the next step; never a page this load does not serve', () => {
    const all = () => true;
    const blocked = (why: Block): Stage => ({ kind: 'blocked', why });
    for (const why of ['waiting', 'checkWaiting', 'checkPassed'] as const) expect(headlineOf(blocked(why), all), why).toBe('queue');
    for (const why of ['review', 'checkReview'] as const) expect(headlineOf(blocked(why), all), why).toBe('review');
    for (const why of ['held', 'emailChange'] as const) expect(headlineOf(blocked(why), all), why).toBe('later');
    for (const why of ['invite', 'capacity', 'mailbox', 'checkRequired'] as const) expect(headlineOf(blocked(why), all), why).toBe('home');
    // A refused check is a decision, not a step: no headline reads as one (the card says it).
    expect(headlineOf(blocked('checkRefused'), all)).toBeNull();
    expect(headlineOf({ kind: 'reserved' }, all)).toBe('computers');
    // Home or Computers not served: no line points at them (the promise stays); a wait needs no page.
    expect(headlineOf(blocked('invite'), (p) => p !== 'home')).toBeNull();
    expect(headlineOf({ kind: 'reserved' }, (p) => p !== 'computers')).toBeNull();
    expect(headlineOf(blocked('checkWaiting'), () => false)).toBe('queue');
    for (const s of [{ kind: 'loading' }, { kind: 'looking' }, { kind: 'elsewhere' }, { kind: 'ready', computer: row('running') }, { kind: 'failed', computer: row('failed') }] as Stage[]) expect(headlineOf(s, all), s.kind).toBeNull();
  });

  it('playOf: waiting for a free server with nothing to do plays the topics; a block on the person pauses them', () => {
    for (const why of ['waiting', 'checkWaiting', 'checkPassed', 'checkReview', 'review', 'held', 'emailChange'] as const) expect(playOf({ kind: 'blocked', why }), why).toBe('setup');
    for (const why of ['invite', 'capacity', 'checkRequired', 'checkPhone', 'checkRefused', 'mailbox', 'unclaimed'] as const) expect(playOf({ kind: 'blocked', why }), why).toBe('halted');
  });

  it('shownSteps: once the page stopped reading on its own, the step under way waits for the person', () => {
    const making: Stage = { kind: 'making', computer: row('making') };
    expect(shownSteps(making, 0).map((s) => s.state)).toEqual(['done', 'done', 'done', 'now']);
    expect(shownSteps(making, FAST_POLLS).map((s) => s.state)).toEqual(['done', 'done', 'done', 'now']);
    expect(shownSteps(making, FAST_POLLS + SLOW_POLLS).map((s) => s.state)).toEqual(['done', 'done', 'done', 'stuck']);
  });

  it('rereadAll: a poll never cancels a read still under way (a slow answer would never land)', () => {
    const calls: unknown[] = [];
    rereadAll((o) => void calls.push(['list', o]), (o) => void calls.push(['setup', o]), true);
    expect(calls).toEqual([['list', { cancelRefetch: false }], ['setup', { cancelRefetch: false }]]);
    calls.length = 0;
    rereadAll((o) => void calls.push(['list', o]), (o) => void calls.push(['setup', o]), false);
    expect(calls).toEqual([['list', { cancelRefetch: false }]]);
  });

  it('staleRead: a failed read again over a kept answer is said, never hidden behind it', () => {
    expect(staleRead({ isRefetchError: false, data: {} }, { isRefetchError: false, data: undefined })).toBe(false);
    expect(staleRead({ isRefetchError: true, data: {} }, { isRefetchError: false, data: undefined })).toBe(true);
    // A first read that failed has no kept answer: that is the error band, not this one.
    expect(staleRead({ isRefetchError: true, data: undefined }, { isRefetchError: false, data: undefined })).toBe(false);
    expect(staleRead({ isRefetchError: false, data: {} }, { isRefetchError: true, data: {} })).toBe(true);
  });

  it('data: rows of another realm are left out; a computer without a name is shown by its masked id', () => {
    const A = 'a'.repeat(24), B = 'b'.repeat(24);
    const rows = [{ id: '1'.repeat(24), name: 'atlas', status: 'running', project_id: 'p', realm_ids: [A] }, { id: '2'.repeat(24), name: 'ember', status: 'running', project_id: 'p', realm_ids: [B] }];
    expect(inRealm(rows, A).map((r) => (r as { name: string }).name)).toEqual(['atlas']);
    expect(inRealm(rows, 'all').length).toBe(2);
    expect(inRealm([null, 7, {}], 'all')).toEqual([]);
    // A realm list holding anything but realm ids is no membership (core realmSetOf), never the ids that parse.
    for (const bad of [[null, A], [A, 'x'], [A, 7], 'x', { 0: A }]) expect([bad, inRealm([{ ...rows[0], realm_ids: bad }], A)]).toEqual([bad, []]);
    const nameless = rowOf({ id: 'c'.repeat(24), status: 'creating' });
    expect(nameless?.name).toBe('cccc…cccc');
    expect(nameless?.phase).toBe('making');
  });

  it('firstName: the first word, a lowercase user name capitalised', () => {
    expect(firstName('Ada Lovelace')).toBe('Ada');
    expect(firstName('ada')).toBe('Ada');
    expect(firstName('McKay')).toBe('McKay');
    expect(firstName('  ')).toBeUndefined();
    expect(firstName(undefined)).toBeUndefined();
  });
});

describe('logic: what next', () => {
  const all = () => true;
  it('only once the computer runs', () => {
    expect(nextActions({ stage: { kind: 'ready', computer: row('running') }, served: all, account: true })).toEqual([...NEXT]);
    for (const stage of [{ kind: 'making', computer: row('making') }, { kind: 'stopped', computer: row('stopped') }, { kind: 'looking' }, { kind: 'loading' }, { kind: 'blocked', why: 'invite' }] as Stage[])
      expect(nextActions({ stage, served: all, account: true })).toEqual([]);
  });

  it('an action whose page this load does not serve is left out', () => {
    const ready: Stage = { kind: 'ready', computer: row('running') };
    expect(nextActions({ stage: ready, served: (p) => p !== 'bots', account: true })).toEqual(['program', 'terminal', 'key', 'guide']);
    expect(nextActions({ stage: ready, served: (p) => p === 'guide', account: true })).toEqual(['guide']);
    expect(nextActions({ stage: ready, served: () => false, account: true })).toEqual([]);
  });

  it('a session that may not act on the account (an access key) gets no "Make an API key"', () => {
    expect(nextActions({ stage: { kind: 'ready', computer: row('running') }, served: all, account: false })).toEqual(['program', 'bot', 'chat', 'terminal', 'guide']);
  });

  it('promoted: question 1 moves what it names first, in the picks\' order, each once; the rest keep the Hub\'s order', () => {
    expect(promoted([...NEXT], ['ai_agents', 'host_app'], FIRST_GOAL_NEXT)).toEqual(['bot', 'chat', 'program', 'terminal', 'key', 'guide']);
    expect(promoted([...NEXT], ['host_app', 'browser'], FIRST_GOAL_NEXT)).toEqual([...NEXT]);
    expect(promoted([...NEXT], ['dev_env', 'automation'], FIRST_GOAL_NEXT)).toEqual(['terminal', 'program', 'bot', 'chat', 'key', 'guide']);
    expect(promoted([...NEXT], ['files'], FIRST_GOAL_NEXT)).toEqual([...NEXT]);
    expect(promoted([...NEXT], [], FIRST_GOAL_NEXT)).toEqual([...NEXT]);
    // A page this load does not serve stays out: a pick never brings an action back.
    expect(promoted(['program', 'guide'], ['ai_agents', 'other'], FIRST_GOAL_NEXT)).toEqual(['guide', 'program']);
    expect(promoted([...CARDS], ['ai_agents', 'dev_env'], FIRST_GOAL_TOPICS)).toEqual(['agent', 'bots', 'computers', 'programs', 'files', 'scripts', 'realms', 'keys']);
    expect(promoted([...CARDS], ['unknown_key'], FIRST_GOAL_TOPICS)).toEqual([...CARDS]);
  });

  it('programsExampleHost: the deployment\'s programs domain as display text, or nothing', () => {
    expect(programsExampleHost('computers.hoody.com')).toBe('*.computers.hoody.com');
    expect(programsExampleHost(' Example.ORG. ')).toBe('*.example.org');
    for (const bad of ['', 'localhost', 'a..b', '-a.com', 'a b.com', 'x'.repeat(64) + '.com', 'https://a.com']) expect(programsExampleHost(bad)).toBeUndefined();
  });

  it('every action names the page that holds it and has its strings', () => {
    for (const id of NEXT) {
      expect(NEXT_PAGE[id]).toMatch(/^[a-z]+$/);
      expect((strings as Record<string, string>)[`next.${id}`]).toBeTruthy();
    }
  });
});

describe('strings: the cards stay a short, plain read', () => {
  const S = strings as Record<string, string>;
  it.each(CARDS)('card %s has a name and a body within the budget', (id) => {
    expect(S[`card.${id}`]?.length).toBeGreaterThan(0);
    const body = S[`card.${id}.body`] ?? '';
    expect(body.length).toBeGreaterThan(0);
    expect(body.length).toBeLessThanOrEqual(CARD_BUDGET);
  });

  it('no string names an internal word or a backend', () => {
    // The words are joined from parts, so this file does not spell them out either.
    const words = [['pre', 'spawn'], ['expo', 'sure'], ['pro', 'xy'], ['in', 'cus'], ['con', 'tainer']].map((w) => w.join(''));
    const named = new RegExp(words.join('|'), 'i');
    for (const v of Object.values(S)) expect(v).not.toMatch(named);
  });
});

const find = (text: string) => screen.findByText(text, undefined, { timeout: 10000 });
const link = (name: string) => screen.queryByRole('link', { name });
const plate = () => document.querySelector('[data-tour-plate]') as HTMLElement;
const inPlate = (name: string) => within(plate()).queryByRole('link', { name });
const primaries = () => document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]');

describe('rendered', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-hx-perf');
    resetFixtureServer();
  });

  it('the Bots topic\'s chat chip shows the chat app\'s own mark once (no second icon beside ChatNames)', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: strings['card.bots'] }));
    const chips = [...(document.querySelector('[data-tour-stage]') as HTMLElement).querySelectorAll('[data-wire-from]')];
    expect(chips).toHaveLength(2);
    const chat = chips[1]!;
    expect(chat.textContent).toMatch(/Telegram/);
    expect(chat.querySelectorAll(':scope > svg').length).toBe(0);
  });

  it('the stage tile\'s Open my computer is the page\'s own link in the theme\'s case, never the accent', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    const stage = document.querySelector('[data-tour-stage]') as HTMLElement;
    const open = within(stage).getByRole('link', { name: strings['action.open'] });
    expect(open.getAttribute('data-variant')).toBe('secondary');
    expect(open.hasAttribute('data-literal')).toBe(false);
  });

  it('ready: every step done, Open my computer is the one accent, Home beside it, no Skip; the Guide once (in What next)', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('4');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(within(plate()).getByText('Ready')).toBeTruthy();
    expect(inPlate(strings['action.open'])?.getAttribute('href')).toMatch(/computers\?sel=atlas/);
    expect(primaries().length).toBe(1);
    expect(inPlate(strings['action.home'])).toBeTruthy();
    expect(link(strings['action.skip'])).toBeNull();
    expect(screen.getAllByRole('link', { name: strings['next.guide'] })).toHaveLength(1);
    expect(inPlate(strings['next.guide'])).toBeNull();
  });

  it('ready: What next sits above the topics, six links into their pages, question 1\'s picks first', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    const block = (await screen.findByRole('group', { name: strings['next.title'] }, { timeout: 10000 })) as HTMLElement;
    // Above the tab grid in the document (and so in reading and focus order).
    const tabs = screen.getByRole('tablist', { name: strings['cards.label'] });
    expect(block.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const list = within(block).getByRole('list', { name: strings['next.label'] });
    // The fixture's question 1 is "Run AI agents" and "Host an app or a website": Bot, chat and program come first.
    expect([...list.querySelectorAll('[data-next]')].map((x) => x.getAttribute('data-next'))).toEqual(['bot', 'chat', 'program', 'terminal', 'key', 'guide']);
    const href = (id: string) => list.querySelector(`[data-next="${id}"] a`)?.getAttribute('href') ?? '';
    expect(href('program')).toMatch(/\/programs$/);
    expect(href('bot')).toMatch(/\/bots\?drawer=new/);
    expect(href('chat')).toMatch(/\/bots$/);
    expect(href('terminal')).toMatch(/\/computers\?sel=atlas/);
    expect(href('key')).toMatch(/\/keys\?new=1/);
    expect(href('guide')).toMatch(/\/guide$/);
    // The chat row names its one live chat app for assistive tech too.
    const chat = within(list).getByRole('link', { name: strings['next.chat'] });
    const described = document.getElementById(chat.getAttribute('aria-describedby') ?? '');
    expect(described?.textContent).toMatch(/Telegram/);
    expect(primaries().length).toBe(1);
  });

  it('ready: the questions fold into "Your answers" with question 1\'s picks, and Edit opens them again in place', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    const answers = (await waitFor(() => {
      const el = document.querySelector('[data-load-answers]');
      if (!el) throw new Error('no answers yet');
      return el as HTMLElement;
    }, { timeout: 10000 }));
    expect(within(answers).getByText(strings['ask.summary'])).toBeTruthy();
    expect(within(answers).getByText(`${strings['q.first_goal.v1.o.ai_agents']}, ${strings['q.first_goal.v1.o.host_app']}`)).toBeTruthy();
    fireEvent.click(within(answers).getByRole('button', { name: strings['ask.edit'] }));
    const ask = document.querySelector('[data-load-ask]') as HTMLElement;
    expect(within(ask).getByRole('heading', { name: strings['q.first_goal.v1.title'] })).toBeTruthy();
    // The stored picks are ticked; Close folds them back with nothing sent.
    expect((within(ask).getByRole('checkbox', { name: strings['q.first_goal.v1.o.ai_agents'] }) as HTMLInputElement).checked).toBe(true);
    expect((within(ask).getByRole('checkbox', { name: strings['q.first_goal.v1.o.browser'] }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(ask).getByRole('button', { name: strings['ask.close'] }));
    expect(document.querySelector('[data-load-answers]')).toBeTruthy();
  });

  it('ready, every question skipped: "Your answers" says Skipped', async () => {
    await renderPage(page, { state: 'readySkipped' });
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    await waitFor(() => expect(within(document.querySelector('[data-load-answers]') as HTMLElement).getByText(strings['ask.skipped'])).toBeTruthy(), { timeout: 10000 });
  });

  it('ready: eight topic tabs over one panel, Computers first and paused (a direct load never plays by itself)', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    const tabs = within(screen.getByRole('tablist', { name: strings['cards.label'] })).getAllByRole('tab');
    expect(tabs.map((x) => x.getAttribute('data-topic'))).toEqual([...CARDS]);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0]!.id);
    expect(tabs.every((x) => x.getAttribute('aria-controls') === panel.id)).toBe(true);
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
    // A tab jumps to its topic in the same panel.
    fireEvent.click(tabs[4]!);
    expect(screen.getByRole('tabpanel')).toBe(panel);
    expect(within(panel).getByRole('heading', { name: strings['card.bots'] })).toBeTruthy();
    expect(within(panel).getByText('Telegram', { exact: false })).toBeTruthy();
  });

  it('making: no What next yet; Start computer under way with running stripes, Skip to the Hub, the question first', async () => {
    await renderPage(page, { state: 'making' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    expect(document.querySelector('[data-load-next]')).toBeNull();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('3');
    const steps = within(screen.getByRole('list', { name: strings['steps.label'] })).getAllByRole('listitem');
    expect(steps.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'now']);
    expect(within(plate()).getByText('Step 4 of 4')).toBeTruthy();
    expect(link(strings['action.skip'])).toBeTruthy();
    expect(link(strings['action.open'])).toBeNull();
    expect(primaries().length).toBe(0);
    expect(document.querySelectorAll('[data-tour-hazard]').length).toBe(0);
    expect(screen.getByRole('button', { name: strings['tour.pause'] })).toBeTruthy();
  });

  it('adding: Add computer is the step under way (3 of 4), Start computer still to come', async () => {
    await renderPage(page, { state: 'adding' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    const steps = within(screen.getByRole('list', { name: strings['steps.label'] })).getAllByRole('listitem');
    expect(steps.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'done', 'now', 'next']);
    expect(within(plate()).getByText('Step 3 of 4')).toBeTruthy();
    // While setup runs the question comes before the way out.
    const ask = document.querySelector('[data-load-ask]') as HTMLElement;
    await waitFor(() => expect(document.querySelector('[data-load-ask]')).toBeTruthy(), { timeout: 10000 });
    const skip = inPlate(strings['action.skip']) as HTMLElement;
    expect((document.querySelector('[data-load-ask]') ?? ask).compareDocumentPosition(skip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('did not start: Computers is the one accent, Home and the Guide; static hazard on Start computer (bar, mark, picture); paused', async () => {
    await renderPage(page, { state: 'failed' });
    await find(strings['now.failed'].replace('{{name}}', 'atlas'));
    const primary = primaries();
    expect(primary.length).toBe(1);
    expect(primary[0]!.textContent).toContain(strings['action.computers']);
    expect(inPlate(strings['action.home'])).toBeTruthy();
    expect(inPlate(strings['action.guide'])).toBeTruthy();
    expect(screen.getByRole('heading', { name: strings.started })).toBeTruthy();
    expect(within(plate()).getByText('Step 4 of 4')).toBeTruthy();
    const hazards = [...document.querySelectorAll('[data-tour-hazard]')];
    expect(hazards.length).toBe(3);
    expect(document.querySelector('[data-step="running"] [data-tour-hazard]')).toBeTruthy();
    expect(document.querySelector('[data-tone="hazard"]')?.textContent).toContain(strings['step.running']);
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
  });

  it('servers full: static hazard on Reserve server, Home and the Guide, no accent, the question under them', async () => {
    await renderPage(page, { state: 'capacity', realm: 'all' });
    await find(strings['now.blocked.capacity']);
    expect(within(plate()).getByText('Step 2 of 4')).toBeTruthy();
    expect(document.querySelector('[data-step="server"] [data-tour-hazard]')).toBeTruthy();
    // No computer: the picture's computer is an example and carries no step of the person's setup (the card has it).
    expect(document.querySelector('[data-tour-example]')?.textContent).toContain(strings['tour.example']);
    expect(document.querySelector('[data-tone]')).toBeNull();
    // Home holds the next step: the large line says so in place of the promise.
    expect(screen.getByText(strings['hero.home'])).toBeTruthy();
    expect(screen.queryByText(strings['intro.promise'])).toBeNull();
    expect(inPlate(strings['action.home'])).toBeTruthy();
    expect(inPlate(strings['action.guide'])).toBeTruthy();
    // No link is the accent: the question's Next is the screen's one accent here, as while setup runs.
    expect(document.querySelectorAll('a[data-variant="primary"]').length).toBe(0);
    expect(primaries().length).toBeLessThanOrEqual(1);
  });

  it('check waiting, no computer: the large line says nothing is needed, the topics are for while they wait and play, the picture\'s computer is an example', async () => {
    await renderPage(page, { state: 'checkWaiting', realm: 'all' });
    await find(strings['now.blocked.checkWaiting']);
    expect(screen.getByText(strings['hero.queue'])).toBeTruthy();
    expect(screen.queryByText(strings['intro.promise'])).toBeNull();
    expect(screen.getByRole('tablist', { name: strings['cards.label.wait'] })).toBeTruthy();
    const example = document.querySelector('[data-tour-example]');
    expect(example?.textContent).toContain(strings['tour.example']);
    // No step of the person's setup sits on the example, and no name.
    expect(document.querySelector('[data-tone]')).toBeNull();
    expect(within(example as HTMLElement).queryByText('atlas')).toBeNull();
    // Nothing waits on the person: the topics play on their own (Pause is offered), and nothing is a hazard.
    await waitFor(() => expect(screen.getByRole('button', { name: strings['tour.pause'] })).toBeTruthy());
    expect(document.querySelectorAll('[data-tour-hazard]').length).toBe(0);
  });

  const answerRowsShown = async () => {
    const answers = await waitFor(() => {
      const el = document.querySelector('[data-load-answers]');
      if (!el?.querySelector('dt')) throw new Error('no answer rows yet');
      return el as HTMLElement;
    }, { timeout: 10000 });
    return [...answers.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
  };

  it('check waiting, every question answered: "Your answers" shows each one, its short name and its picks (question 1 with two)', async () => {
    await renderPage(page, { state: 'checkWaiting', realm: 'all' });
    expect(await answerRowsShown()).toEqual([
      [strings['q.first_goal.v1.short'], `${strings['q.first_goal.v1.o.ai_agents']}, ${strings['q.first_goal.v1.o.files']}`],
      [strings['q.main_users.v1.short'], strings['q.main_users.v1.o.team']],
      [strings['q.found_via.v1.short'], strings['q.found_via.v1.o.github']],
      [strings['q.ai_access.v1.short'], `${strings['q.ai_access.v1.o.claude_sub']}, ${strings['q.ai_access.v1.o.cursor']}`],
    ]);
    expect(screen.getByRole('button', { name: strings['ask.edit'] })).toBeTruthy();
  });

  it('on the list, two answered and two skipped: the answers show, each skip is a quiet Skipped row; the large line says nothing is needed', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['now.blocked.waiting']);
    expect(await answerRowsShown()).toEqual([
      [strings['q.first_goal.v1.short'], strings['q.first_goal.v1.o.host_app']],
      [strings['q.main_users.v1.short'], strings['ask.rowSkipped']],
      [strings['q.found_via.v1.short'], strings['q.found_via.v1.o.friend']],
      [strings['q.ai_access.v1.short'], strings['ask.rowSkipped']],
    ]);
    expect(screen.getByText(strings['hero.queue'])).toBeTruthy();
  });

  it('ready, unchanged: the promise is the large line, the topics keep their label, the picture is the computer itself', async () => {
    await renderPage(page);
    await find(strings['now.ready'].replace('{{name}}', 'atlas'));
    expect(screen.getByText(strings['intro.promise'])).toBeTruthy();
    expect(screen.queryByText(strings['hero.queue'])).toBeNull();
    expect(screen.queryByText(strings['hero.home'])).toBeNull();
    expect(screen.getByRole('tablist', { name: strings['cards.label'] })).toBeTruthy();
    expect(document.querySelector('[data-tour-example]')).toBeNull();
    expect(document.querySelector('[data-tone="complete"]')?.textContent).toContain(strings['tour.running']);
  });

  it('reserved: the server step is done only because the status read says so', async () => {
    await renderPage(page, { state: 'reserved', realm: 'all' });
    await find(strings['now.reserved']);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2');
    // No claim that the computer is on its way: Computers is where to add one, Home the way on.
    expect(screen.queryByText(/on its way/i)).toBeNull();
    expect(screen.getByText(strings['hero.computers'])).toBeTruthy();
    expect(document.querySelector('[data-tour-example]')).toBeTruthy();
    expect(link(strings['action.computers'])).toBeTruthy();
    expect(link(strings['action.home'])).toBeTruthy();
  });

  it('unknown: a row without a readable status says its state is unknown, never that it is not running', async () => {
    await renderPage(page, { state: 'unknown' });
    await find(strings['now.unknown'].replace('{{name}}', 'atlas'));
    expect(screen.queryByText(/not running/i)).toBeNull();
    expect(link(strings['action.computers'])).toBeTruthy();
  });

  it('looking: with no answer about the server only the account step is done; Reserve server under way', async () => {
    await renderPage(page, { state: 'looking' });
    await find(strings['now.looking']);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    expect(within(plate()).getByText('Step 2 of 4')).toBeTruthy();
    expect(link(strings['action.skip'])).toBeTruthy();
  });

  it('needs an invite: the step waits on the person, neutral (no hazard), and Home is the way on', async () => {
    await renderPage(page, { state: 'invite' });
    await find(strings['now.blocked.invite']);
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('stuck');
    expect(within(plate()).getByText('Needs you')).toBeTruthy();
    expect(document.querySelectorAll('[data-tour-hazard]').length).toBe(0);
    expect(link(strings['action.home'])).toBeTruthy();
    expect(link(strings['action.open'])).toBeNull();
  });

  it.each([
    ['stopped', 'now.stopped'],
    ['failed', 'now.failed'],
  ] as const)('%s: says so and offers Computers, never Open my computer', async (state, key) => {
    await renderPage(page, { state });
    await find(strings[key].replace('{{name}}', 'atlas'));
    expect(link(strings['action.computers'])).toBeTruthy();
    expect(link(strings['action.open'])).toBeNull();
  });

  it('a failed read: says the account could not be read, offers Try again, and the way out stays', async () => {
    await renderPage(page, { state: 'error' });
    await waitFor(() => expect(screen.getAllByText(strings['now.unread']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(screen.getByRole('button', { name: strings['note.retry'] })).toBeTruthy();
    expect(link(strings['action.skip'])).toBeTruthy();
  });

  it('while the first read is out the way out is already there, and the topics wait for it', async () => {
    await renderPage(page, { state: 'loading' });
    await find(strings['now.loading']);
    expect(link(strings['action.skip'])).toBeTruthy();
    expect(link(strings['action.guide'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
  });

  it('waiting with no computer: each topic\'s picture acts out its own sentence (the scene named as the topic), one at a time', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['now.blocked.waiting']);
    const stage = document.querySelector('[data-tour-stage]') as HTMLElement;
    for (const id of CARDS) {
      fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: strings[`card.${id}`] }));
      const shown = [...stage.querySelectorAll('[data-tour-scene]')];
      expect(shown.map((x) => x.getAttribute('data-tour-scene'))).toEqual([id]);
      expect(shown[0]!.parentElement!.closest('[aria-hidden="true"]')).toBeTruthy();
    }
  });

  it('still (Performance mode): nothing plays and nothing moves; the eight tabs still work', async () => {
    await renderPage(page, { state: 'making' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    expect(screen.getByRole('button', { name: strings['tour.pause'] })).toBeTruthy();
    await act(async () => {
      document.documentElement.setAttribute('data-hx-perf', 'on');
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['tour.pause'] })).toBeNull());
    expect(screen.queryByRole('button', { name: strings['tour.play'] })).toBeNull();
    expect(document.querySelectorAll('[data-tour-packet]').length).toBe(0);
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(tabs).toHaveLength(8);
    fireEvent.click(tabs[2]!);
    expect(within(screen.getByRole('tabpanel')).getByRole('heading', { name: strings['card.files'] })).toBeTruthy();
    // The topic's scene stays drawn, still: its end frame.
    expect(document.querySelector('[data-tour-stage]')?.getAttribute('data-tour-playing')).toBe('off');
    expect(document.querySelector('[data-tour-stage] [data-tour-scene]')?.getAttribute('data-tour-scene')).toBe('files');
  });
});
