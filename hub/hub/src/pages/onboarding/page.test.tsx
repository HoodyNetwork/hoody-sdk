// Vitest: the onboarding page. Logic: a step is done only when a read proves it (stageOf, stepsOf), the page reads again
// on a bounded schedule (pollDelay) and never counts time as progress; only a failed start or a full free pool is a
// hazard; question 1 orders What next and the topics. Rendered on fixtures: the way out is always there, the accent
// button appears only once the computer runs, What next only at Ready, a blocked setup points at Home, a failed read
// says so, and still (Performance mode) nothing plays while the tabs work. Every card's text fits the explain budget.
import { act, fireEvent, renderHook, renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { answers, containersRoute, fixtureWorld, reply, type SetupState } from '@core';
import { countryFlag, keepUnits } from '@kit';
import { links as ai } from '../ai/links';
import { links as domains } from '../domains/links';
import { links as mail } from '../mail/links';
import { OPTIONS_WAIT_MS, inRealm, rereadAll, rowOf, staleRead } from './data';
import { CARDS, CARD_BUDGET, FIRST_GOAL_NEXT, FIRST_GOAL_TOPICS, NEXT, NEXT_PAGE, stoppedStep, nextActions, FAST_MS, FAST_POLLS, SLOW_MS, SLOW_POLLS, firstName, phaseOf, pickRow, playOf, pollDelay, programsExampleHost, promoted, shownSteps, stageOf, standingOf, headlineOf, stepsOf, waitNote, waits, workOf, type Block, type Reads, type Row, type Stage } from './logic';
import { resetFixtureServer } from './fixtures';
import { OFFER } from './fixtures.links';
import { useStepWords } from './options';
import page from './page';
import { routes } from './routes';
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

  it('waitNote: a paid plan\'s server never reads as setup going on, however long the page has read', () => {
    const paid: Stage = { kind: 'reserved', paid: true };
    for (const polls of [0, FAST_POLLS, FAST_POLLS + SLOW_POLLS, FAST_POLLS + SLOW_POLLS + 5]) expect(waitNote(paid, polls)).toBeNull();
    // The free server's wait keeps its notes.
    expect(waitNote({ kind: 'reserved' }, FAST_POLLS)).toBe('slow');
    expect(waitNote({ kind: 'reserved' }, FAST_POLLS + SLOW_POLLS)).toBe('paused');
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
    // Only an answer that says the free server is owned is the free server; without it the state is a paid plan's.
    expect(stageOf(reads({ setup: claimed }))).toEqual({ kind: 'reserved', paid: true });
    expect(stageOf(reads({ setup: setup({ kind: 'empty', freeSetup: false, claimed: true }) }))).toEqual({ kind: 'reserved' });
    expect(stageOf(reads({ setup: claimed, whole: false })).kind).toBe('looking');
    expect(stageOf(reads({ setup: undefined })).kind).toBe('looking');
    // In a realm the free-tier answer says nothing about this realm's server.
    expect(stageOf(reads({ setup: setup({ kind: 'empty', freeSetup: false, accountComputers: false }) })).kind).toBe('looking');
    expect(stageOf(reads({ setup: setup({ kind: 'empty', accountComputers: true }) })).kind).toBe('elsewhere');
    expect(stageOf(reads({ setup: setup({ kind: 'provisioning' }) })).kind).toBe('looking');
  });

  it('stageOf: a paid plan being set up is its own wait (the server step under way), never a free-server block', () => {
    const s = stageOf(reads({ setup: setup({ kind: 'paidSetup' }) }));
    expect(s).toEqual({ kind: 'planSetup' });
    expect(waits(s)).toBe(true);
    expect(states(s)).toEqual(['done', 'now', 'next', 'next']);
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
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: { city: 'Singapore', country: 'sg', name: 'n12' } })?.place).toEqual({ flag: 'SG', server: 'Server · Singapore' });
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server_name: 'n12' })?.place).toEqual({ server: 'Server' });
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: { country: 'Singapore' } })?.place).toBeUndefined();
    expect(rowOf({ id: 'c1', name: 'atlas', status: 'running', server: [] })?.place).toBeUndefined();
    const masked = rowOf({ id: 'c1', name: 'atlas', status: 'running', server_name: '5e0000000000000000000012' })?.place?.server ?? '';
    expect(masked).not.toContain('5e0000000000000000000012');
  });

  it('stoppedStep: a computer that did not start, and a free server that was refused or has no room; never a wait', () => {
    expect(stoppedStep({ kind: 'failed', computer: row('failed') })).toBe('running');
    for (const why of ['capacity', 'reviewDenied', 'checkRefused', 'mailbox'] as const) expect(stoppedStep({ kind: 'blocked', why }), why).toBe('server');
    for (const s of [{ kind: 'loading' }, { kind: 'unread' }, { kind: 'blocked', why: 'invite' }, { kind: 'blocked', why: 'waiting' }, { kind: 'stopped', computer: row('stopped') }, { kind: 'making', computer: row('making') }, { kind: 'ready', computer: row('running') }] as Stage[]) expect(stoppedStep(s)).toBeUndefined();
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
  const ready: Stage = { kind: 'ready', computer: row('running') };
  const every = { stage: ready, served: (_: string) => true, mayAct: true, account: true, mailbox: true, domain: true };
  it('only once the computer runs', () => {
    expect(nextActions(every)).toEqual([...NEXT]);
    expect([...NEXT]).toEqual(['bot', 'chat', 'program', 'terminal', 'ai', 'key', 'mail', 'domains', 'guide']);
    for (const stage of [{ kind: 'making', computer: row('making') }, { kind: 'stopped', computer: row('stopped') }, { kind: 'looking' }, { kind: 'loading' }, { kind: 'blocked', why: 'invite' }] as Stage[])
      expect(nextActions({ ...every, stage })).toEqual([]);
  });

  it('a step whose page this load does not serve is left out', () => {
    expect(nextActions({ ...every, served: (p) => p !== 'bots' })).toEqual(['program', 'terminal', 'ai', 'key', 'mail', 'domains', 'guide']);
    expect(nextActions({ ...every, served: (p) => p === 'guide' })).toEqual(['guide']);
    expect(nextActions({ ...every, served: () => false })).toEqual([]);
  });

  it('a session that may not act on the account (an access key) gets no account step; a framed one still makes a key', () => {
    expect(nextActions({ ...every, mayAct: false, account: false, mailbox: false, domain: false })).toEqual(['bot', 'chat', 'program', 'terminal', 'guide']);
    expect(nextActions({ ...every, account: false, mailbox: false, domain: false })).toEqual(['bot', 'chat', 'program', 'terminal', 'key', 'guide']);
  });

  it('Hoody Email and domains only when there is something to set up', () => {
    expect(nextActions({ ...every, mailbox: false })).not.toContain('mail');
    expect(nextActions({ ...every, domain: false })).not.toContain('domains');
  });

  it('promoted: question 1 moves what it names first, in the picks\' order, each once; the rest keep the Hub\'s order', () => {
    expect(promoted([...NEXT], ['ai_agents', 'host_app'], FIRST_GOAL_NEXT)).toEqual([...NEXT]);
    expect(promoted([...NEXT], ['host_app', 'browser'], FIRST_GOAL_NEXT)).toEqual(['program', 'bot', 'chat', 'terminal', 'ai', 'key', 'mail', 'domains', 'guide']);
    expect(promoted([...NEXT], ['dev_env', 'automation'], FIRST_GOAL_NEXT)).toEqual(['terminal', 'bot', 'chat', 'program', 'ai', 'key', 'mail', 'domains', 'guide']);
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
    }
    const words = renderHook(() => useStepWords()).result.current;
    expect(Object.keys(words).sort()).toEqual([...NEXT].sort());
    for (const word of Object.values(words)) expect(Object.values(strings)).toContain(word);
    expect(words.bot).toBe('Make your first Bot');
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

  const stepStates = () =>
    within(screen.getByRole('list', { name: strings['steps.label'] }))
      .getAllByRole('listitem')
      .map((li) => li.getAttribute('data-state'));
  const lastStep = () => within(screen.getByRole('list', { name: strings['steps.label'] })).getAllByRole('listitem').at(-1)!;

  it.each([
    [{ city: 'Denver' }, 'Paid · Denver · 6 vCPU · 16 GB'],
    [{ city: 'Denver', display_name: 'Bright Lynx' }, 'Denver · Bright Lynx'],
    [{ display_name: 'Bright Lynx' }, 'Bright Lynx'],
  ])('shows the flagged placement once for %j', async (fields, expected) => {
    const { id, name, realm_ids, project_id } = fixtureWorld.computers[0]!;
    const server = { country: 'US', paid_subserver: true, specs: { cpu_cores: 6, ram_gb: 16 }, ...fields };
    const computers = [{ id, name, realm_ids, project_id, status: 'running', server }];
    await renderPage(page, { rules: [reply(containersRoute, answers.ok({ data: { computers } }))] });
    await find(strings['now.ready']);
    expect(screen.getByText(expected).parentElement?.textContent).toBe(countryFlag('US') + keepUnits(expected));
  });

  it('the Bots topic card names Telegram through ChatNames with its platform mark', async () => {
    await renderPage(page);
    await find(strings['now.ready']);
    // Question 1 promotes Bots onto the first page of tour cards.
    const botsCard = screen.getByText(strings['card.bots']).closest('li') ?? screen.getByText(strings['card.bots']).parentElement!;
    expect(within(botsCard).getByText('Telegram', { exact: false })).toBeTruthy();
  });

  it('ready: every step done, Open my computer is the one accent, Go to Home in header, no Skip', async () => {
    await renderPage(page);
    await find(strings['now.ready']);
    expect(stepStates()).toEqual(['done', 'done', 'done', 'done']);
    expect(lastStep().getAttribute('aria-label')).toBe(strings['stage.done'].replace('{{label}}', strings['stage.running']));
    expect(document.querySelector('[data-stopped]')).toBeNull();
    expect(inPlate(strings['action.open'])?.getAttribute('href')).toMatch(/computers\?sel=atlas/);
    expect(primaries().length).toBe(1);
    expect(primaries()[0]!.textContent).toContain(strings['action.open']);
    expect(link(strings['action.home'])).toBeTruthy();
    expect(link(strings['action.skip'])).toBeNull();
    expect(inPlate(strings['action.guide'])).toBeNull();
  });

  it('ready: Choose a first task is the one list of first steps, above the tour cards, every step in it', async () => {
    await renderPage(page);
    await find(strings['now.ready']);
    expect(await screen.findByRole('heading', { name: strings['next.title'] }, { timeout: 10000 })).toBeTruthy();
    const list = (await screen.findByRole('list', { name: strings['next.label'] }, { timeout: 10000 })) as HTMLElement;
    const tourHeading = screen.getByRole('heading', { name: strings['cards.label'] });
    expect(list.compareDocumentPosition(tourHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One list: no second heading with links of its own beside it.
    expect(screen.queryByRole('heading', { name: strings['do.title'] })).toBeNull();
    expect(screen.getAllByRole('list', { name: strings['next.label'] })).toHaveLength(1);
    // Six steps stand at first; one press shows the rest in the same list.
    expect(within(list).getAllByRole('link')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: strings['next.more'].replace('{{n}}', '3') }));
    // The fixture's question 1 is "Run AI agents" and "Host an app or a website": Bot, chat and program come first.
    const links = within(list).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      expect.stringMatching(/\/bots\?drawer=new$/),
      expect.stringMatching(/\/bots$/),
      expect.stringMatching(/\/programs$/),
      expect.stringMatching(/\/computers\?sel=atlas/),
      expect.stringContaining(ai.connect()),
      expect.stringMatching(/\/keys\?new=1$/),
      expect.stringContaining(mail.newMailbox),
      expect.stringContaining(domains.list),
      expect.stringMatching(/\/guide$/),
    ]);
    // All three chat apps are named beside the link, which has the task's own name.
    expect(links[1]).toHaveAccessibleName(strings['next.chat']);
    expect(links[1]!.closest('li')).toHaveTextContent(/Telegram ?, Slack or Discord$/);
    expect(primaries().length).toBe(1);
  });

  it('ready: a slow read of the email or domain allowance holds the list back for three seconds, no longer', async () => {
    const slow = 60_000;
    await renderPage(page, { rules: [reply(routes.mail, answers.ok({}, slow)), reply(routes.domains, answers.ok({}, slow))] });
    await find(strings['now.ready']);
    const list = await screen.findByRole('list', { name: strings['next.label'] }, { timeout: OPTIONS_WAIT_MS + 7000 });
    const hrefs = within(list).getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs[0]).toMatch(/\/bots\?drawer=new$/);
    expect(hrefs.some((h) => h.includes(mail.newMailbox) || h.includes(domains.list))).toBe(false);
  }, 30000);

  it('ready: question 1\'s answer comes first in the list', async () => {
    await renderPage(page, { state: 'readyDev' });
    await find(strings['now.ready']);
    const list = await screen.findByRole('list', { name: strings['next.label'] }, { timeout: 10000 });
    await waitFor(() => expect(within(list).getAllByRole('link')[0]!.getAttribute('href')).toMatch(/\/computers\?sel=atlas/));
  });

  it('ready: the questions fold into "Your answers" with question 1\'s picks, and Edit opens them again in place', async () => {
    await renderPage(page);
    await find(strings['now.ready']);
    const answers = await waitFor(() => {
      const el = document.querySelector('[data-load-answers]');
      if (!el) throw new Error('no answers yet');
      return el as HTMLElement;
    }, { timeout: 10000 });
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
    await find(strings['now.ready']);
    await waitFor(() => expect(within(document.querySelector('[data-load-answers]') as HTMLElement).getByText(strings['ask.skipped'])).toBeTruthy(), { timeout: 10000 });
  });

  it('ready: eight topic cards in two pages of four, paused on direct load', async () => {
    await renderPage(page);
    await find(strings['now.ready']);
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
    // Page 0 holds the promoted topics first (agent, bots, programs, computers).
    expect(screen.getByText(strings['card.agent'])).toBeTruthy();
    expect(screen.getByText(strings['card.bots'])).toBeTruthy();
    expect(screen.queryByText(strings['card.keys'])).toBeNull();
    // More topics turns to the second set of four.
    fireEvent.click(screen.getByRole('button', { name: strings['tour.more'] }));
    expect(screen.getByRole('button', { name: strings['tour.previous'] })).toBeTruthy();
    expect(screen.getByText(strings['card.files'])).toBeTruthy();
    expect(screen.getByText(strings['card.keys'])).toBeTruthy();
  });

  it('making: no Choose a first task yet; Start computer under way, Skip to the Hub, question shown', async () => {
    await renderPage(page, { state: 'making' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    expect(screen.queryByRole('heading', { name: strings['next.title'] })).toBeNull();
    // Only what can be finished without a computer: Hoody Email and domains.
    const list = await screen.findByRole('list', { name: strings['do.title'] }, { timeout: 10000 });
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual([strings['do.mail'], strings['do.domains']]);
    expect(stepStates()).toEqual(['done', 'done', 'done', 'now']);
    expect(link(strings['action.skip'])).toBeTruthy();
    expect(link(strings['action.open'])).toBeNull();
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
  });

  it('adding: Add computer is the step under way, Start computer still to come', async () => {
    await renderPage(page, { state: 'adding' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    expect(stepStates()).toEqual(['done', 'done', 'now', 'next']);
    await waitFor(() => expect(document.querySelector('[data-load-ask]')).toBeTruthy(), { timeout: 10000 });
    expect(link(strings['action.skip'])).toBeTruthy();
  });

  it('did not start: a new computer is the one accent, Computers beside it, Go to Home and Read the Guide, Start computer stuck', async () => {
    await renderPage(page, { state: 'failed' });
    await find(strings['now.failedHere']);
    expect([...primaries()].map((x) => x.textContent?.trim())).toEqual([strings['action.get']]);
    expect(inPlate(strings['action.computers'])).toBeTruthy();
    expect(link(strings['action.home'])).toBeTruthy();
    expect(inPlate(strings['action.guide'])).toBeTruthy();
    expect(stepStates()).toEqual(['done', 'done', 'done', 'stuck']);
    // The failure wins: the mark stands on the step that failed, on no other, and nothing on the card says the computer runs.
    expect(lastStep().getAttribute('aria-label')).toBe(strings['stage.failed'].replace('{{label}}', strings['stage.start']));
    expect([...document.querySelectorAll('[data-stopped]')]).toEqual([lastStep()]);
    expect(screen.queryByText(strings['stage.running'])).toBeNull();
  });

  it.each(['making', 'adding', 'stopped', 'failed'])('%s: the last step is Start; "Running" is said only of a computer that runs', async (state) => {
    await renderPage(page, { state });
    await screen.findByRole('list', { name: strings['steps.label'] }, { timeout: 10000 });
    await waitFor(() => expect(stepStates().slice(0, 2)).toEqual(['done', 'done']), { timeout: 10000 });
    expect(lastStep().getAttribute('aria-label')).toContain(strings['stage.start']);
    expect(lastStep().getAttribute('aria-label')).not.toContain(strings['stage.running']);
    expect(screen.queryByText(strings['stage.running'])).toBeNull();
  });

  it('servers full: Reserve server stuck, Check again, Go to Plans and Read the Guide', async () => {
    await renderPage(page, { state: 'capacity', realm: 'all' });
    await find(strings['now.blocked.capacity']);
    expect(stepStates()).toEqual(['done', 'stuck', 'next', 'next']);
    expect(screen.getByText(strings['hero.capacity'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['go.recheck'] })).toBeTruthy();
    expect(link(strings['plans.go'])).toBeTruthy();
    expect(inPlate(strings['action.guide'])).toBeTruthy();
    expect(primaries().length).toBeLessThanOrEqual(1);
  });

  it('check waiting, no computer: waiting hero, invitation email line, the step it stands at', async () => {
    await renderPage(page, { state: 'checkWaiting', realm: 'all' });
    await find(strings['now.blocked.checkWaiting']);
    expect(screen.getByText(strings['hero.checkWaiting'])).toBeTruthy();
    expect(screen.getByText(strings['wait.invitation'])).toBeTruthy();
    expect(screen.getByText(strings['wait.time'])).toBeTruthy();
    // The numbered steps stand where the picture was.
    expect(document.querySelector('[data-step="server"]')?.getAttribute('aria-current')).toBe('step');
  });

  const answerBlock = async () =>
    waitFor(() => {
      const el = document.querySelector('[data-load-answers]');
      if (!el?.textContent?.includes(strings['ask.summary'])) throw new Error('no answer rows yet');
      return el as HTMLElement;
    }, { timeout: 10000 });

  it('check waiting, every question answered: "Your answers" shows each one, its short name and its picks (question 1 with two)', async () => {
    await renderPage(page, { state: 'checkWaiting', realm: 'all' });
    const answers = await answerBlock();
    for (const [label, value] of [
      [strings['q.first_goal.v1.short'], `${strings['q.first_goal.v1.o.ai_agents']}, ${strings['q.first_goal.v1.o.files']}`],
      [strings['q.main_users.v1.short'], strings['q.main_users.v1.o.team']],
      [strings['q.found_via.v1.short'], strings['q.found_via.v1.o.github']],
      [strings['q.ai_access.v1.short'], `${strings['q.ai_access.v1.o.claude_sub']}, ${strings['q.ai_access.v1.o.cursor']}`],
    ] as const) {
      expect(within(answers).getByText(label)).toBeTruthy();
      expect(within(answers).getByText(value)).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: strings['ask.edit'] })).toBeTruthy();
  });

  it('on the list, two answered and two skipped: the answers show, each skip is a quiet Skipped row', async () => {
    await renderPage(page, { state: 'waitingMixed', realm: 'all' });
    await find(strings['now.blocked.waiting']);
    const answers = await answerBlock();
    expect(within(answers).getByText(strings['q.first_goal.v1.o.host_app'])).toBeTruthy();
    expect(within(answers).getByText(strings['q.found_via.v1.o.friend'])).toBeTruthy();
    expect(within(answers).getAllByText(strings['ask.rowSkipped'])).toHaveLength(2);
    expect(screen.getByText(strings['hero.waiting'])).toBeTruthy();
  });

  it('a paid plan and no computer: the plan\'s words, never the free server\'s; Computers is the way on', async () => {
    await renderPage(page, { state: 'paid', realm: 'all' });
    await find(strings['now.plan']);
    expect(screen.queryByText(strings['now.blocked.waiting'])).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/free server/i);
    expect(screen.getByText(strings['hero.plan'])).toBeTruthy();
    expect(link(strings['action.computers'])).toBeTruthy();
  });

  it('a paid plan being set up and no computer: the plan\'s words, never a free server\'s', async () => {
    await renderPage(page, { state: 'planSetup', realm: 'all' });
    await find(strings['now.planSetup']);
    expect(screen.queryByText(strings['now.blocked.checkWaiting'])).toBeNull();
    expect(screen.queryByText(strings['now.blocked.waiting'])).toBeNull();
    expect(document.body.textContent ?? '').not.toMatch(/free server/i);
  });

  it('reserved: the server step is done only because the status read says so', async () => {
    await renderPage(page, { state: 'reserved', realm: 'all' });
    await find(strings['now.reserved']);
    expect(stepStates()).toEqual(['done', 'done', 'next', 'next']);
    expect(screen.queryByText(/on its way/i)).toBeNull();
    expect(screen.getByText(strings['hero.reserved'])).toBeTruthy();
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
    expect(stepStates()).toEqual(['done', 'now', 'next', 'next']);
    expect(link(strings['action.skip'])).toBeTruthy();
  });

  it('needs an invite: Reserve server waits on the person, the paid servers lead and the code on Home is the quiet way', async () => {
    await renderPage(page, { state: 'invite' });
    await find(strings['offer.body']);
    expect(stepStates()).toEqual(['done', 'stuck', 'next', 'next']);
    const goCode = inPlate(strings['plans.code']);
    expect(goCode?.getAttribute('href')).toBe('#/plans');
    expect(goCode?.getAttribute('data-variant')).toBe('secondary');
    // The servers have the Servers page's own dark buttons: no accent here.
    expect(await screen.findByRole('button', { name: OFFER.plus }, { timeout: 10000 })).toBeTruthy();
    expect(primaries()).toHaveLength(0);
    expect(link(strings['action.open'])).toBeNull();
  });

  it.each([
    ['stopped', 'now.stoppedHere'],
    ['failed', 'now.failedHere'],
  ] as const)('%s: says so and offers Computers, never Open my computer', async (state, key) => {
    await renderPage(page, { state });
    await find(strings[key]);
    expect(link(strings['action.computers'])).toBeTruthy();
    expect(link(strings['action.open'])).toBeNull();
  });

  it('a failed read: puts the failure inside the hero with primary Try again, Details and neutral steps; the way out stays', async () => {
    await renderPage(page, { state: 'error' });
    await waitFor(() => expect(screen.getAllByText(strings['hero.unread']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(screen.queryByRole('alert')).toBeNull();
    const retry = within(plate()).getByRole('button', { name: strings['note.retry'] });
    expect(retry.getAttribute('data-variant')).toBe('primary');
    expect(within(plate()).getByRole('button', { name: /details/i })).toBeTruthy();
    expect(stepStates()).toEqual(['next', 'next', 'next', 'next']);
    expect(link(strings['action.skip'])).toBeTruthy();
  });

  it('while the first read is out the way out is already there, steps stay neutral, and the tour cards remain readable', async () => {
    await renderPage(page, { state: 'loading' });
    await find(strings['hero.loading']);
    expect(stepStates()).toEqual(['next', 'next', 'next', 'next']);
    expect(link(strings['action.skip'])).toBeTruthy();
    expect(link(strings['action.guide'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
  });

  it('still (Performance mode): hides Play/Pause motion controls while topic paging still works', async () => {
    await renderPage(page, { state: 'making' });
    await find(strings['now.making'].replace('{{name}}', 'atlas'));
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
    await act(async () => {
      document.documentElement.setAttribute('data-hx-perf', 'on');
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['tour.play'] })).toBeNull());
    expect(screen.queryByRole('button', { name: strings['tour.pause'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['tour.more'] }));
    expect(screen.getByRole('button', { name: strings['tour.previous'] })).toBeTruthy();
  });
});
