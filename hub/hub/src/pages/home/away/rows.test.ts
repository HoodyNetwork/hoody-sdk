// rows.ts: a line says only what its source recorded, a repeat is one line, and what did not answer is never "nothing".
import { describe, expect, it } from 'vitest';
import { awayOf, botRows, cutIn, eventRows, namesLinks, programRows, quoteOf, QUOTE_MAX, scheduleRows, type AwayInput, type AwayRow } from './rows';

const NOW = Date.UTC(2026, 5, 18, 19, 58);
const MIN = 60_000;
const SINCE = NOW - 78 * MIN;
const ago = (min: number): string => new Date(NOW - min * MIN).toISOString();
const ATLAS = 'a'.repeat(24);
const LINK = 'b'.repeat(24);
const names = { computers: new Map([[ATLAS, 'atlas']]), links: new Map([[LINK, 'signup-form']]) };
let n = 0;
const event = (event_type: string, min: number, resource_id = ATLAS, payload: unknown = {}) => ({ id: String(++n), event_type, resource_id, payload, created_at: ago(min) });
const page = (events: unknown, has_more = false) => ({ statusCode: 200, data: { events, pagination: { has_more } } });
const of = (events: unknown) => eventRows(page(events), names, SINCE);
const row = (id: string, at: number): AwayRow => ({ id, kind: 'mail', at, who: '', count: 1 });

describe("the account's events", () => {
  it('counts mail, and repeats of a computer, in one line with the newest time', () => {
    const rows = of([event('mail.received', 3), event('mail.received', 9), event('computer.stopped', 20), event('computer.stopped', 40), event('computer.running', 30)]);
    expect(rows?.map((r) => [r.kind, r.who, r.count, r.at])).toEqual([
      ['mail', '', 2, NOW - 3 * MIN],
      ['stopped', 'atlas', 2, NOW - 20 * MIN],
      ['started', 'atlas', 1, NOW - 30 * MIN],
    ]);
  });

  it('leaves out what is older than the last visit, comes twice, has no time or is of another kind', () => {
    const one = event('mail.received', 3);
    expect(of([one, one, event('mail.received', 79), event('vault.key.read', 5), { ...event('mail.received', 4), created_at: 'soon' }])?.map((r) => r.count)).toEqual([1]);
  });

  it('names a new link once: it is not "switched on" too', () => {
    expect(of([event('proxy.alias.enabled', 5, LINK), event('proxy.alias.created', 5, LINK)])?.map((r) => [r.kind, r.who])).toEqual([['linkNew', 'signup-form']]);
  });

  it("takes a computer's name from the event when the Hub does not list it, and leaves out one without a name", () => {
    expect(of([event('computer.stopped', 5, 'c'.repeat(24), { computer: { name: 'cedar' } }), event('computer.stopped', 6, 'd'.repeat(24))])?.map((r) => r.who)).toEqual(['cedar']);
  });

  it('is no answer without a list', () => {
    expect(eventRows({ data: {} }, names, SINCE)).toBeNull();
    expect(eventRows(null, names, SINCE)).toBeNull();
  });

  it('knows when there was more, and when the names of the links are wanted', () => {
    expect(cutIn(page([], true))).toBe(true);
    expect(cutIn(page([]))).toBe(false);
    expect(namesLinks(page([event('mail.received', 1)]))).toBe(false);
    expect(namesLinks(page([event('proxy.alias.enabled', 1, LINK)]))).toBe(true);
  });
});

describe("a computer's schedules", () => {
  const entry = (last_run: unknown, over: object = {}) => ({ id: 'e1', name: 'Daily backup', last_run, ...over });
  const run = (raw: unknown) => scheduleRows({ entries: [raw], total: 1 }, 'atlas', SINCE);

  it('says finished for exit code 0, failed with the code for any other', () => {
    expect(run(entry({ status: 'finished', finished_at: ago(5), exit_code: 0 }))).toMatchObject([{ kind: 'runDone', who: 'Daily backup', computer: 'atlas' }]);
    expect(run(entry({ status: 'finished', finished_at: ago(5), exit_code: 2 }))).toMatchObject([{ kind: 'runFailed', exit: 2 }]);
  });

  it('never calls a run without an exit code finished, and says nothing of one that still runs', () => {
    expect(run(entry({ status: 'finished', finished_at: ago(5) }))).toEqual([]);
    expect(run(entry({ status: 'running', started_at: ago(5) }))).toEqual([]);
    expect(run(entry(null))).toEqual([]);
  });

  it('says of a lost run only that it began', () => {
    expect(run(entry({ status: 'lost', started_at: ago(5) }))).toMatchObject([{ kind: 'runLost', at: NOW - 5 * MIN }]);
  });

  it('leaves out what ended before the last visit, and is no answer without a list', () => {
    expect(run(entry({ status: 'finished', finished_at: ago(80), exit_code: 1 }))).toEqual([]);
    expect(scheduleRows({}, 'atlas', SINCE)).toBeNull();
    expect(cutIn({ entries: [1], total: 2 })).toBe(true);
  });
});

describe("a computer's programs", () => {
  const program = (over: object) => ({ id: 3, name: 'photo-import', status: 'exited', states_known: true, hoody_kit: false, instances: [], last_result: { final: true, exit_code: 1, ended_at: NOW - 5 * MIN, failure: null }, ...over });
  const read = (p: unknown) => programRows({ programs: [p] }, 'atlas', SINCE, NOW);

  it('names one that ended with an error, with its exit code', () => {
    expect(read(program({}))?.rows).toMatchObject([{ kind: 'ended', who: 'photo-import', computer: 'atlas', exit: 1 }]);
  });

  it('says nothing of one that ended well, or before the last visit', () => {
    expect(read(program({ last_result: { final: true, exit_code: 0, ended_at: NOW - 5 * MIN, failure: null } }))?.rows).toEqual([]);
    expect(read(program({ last_result: { final: true, exit_code: 1, ended_at: NOW - 90 * MIN, failure: null } }))?.rows).toEqual([]);
  });
});

describe('a Bot', () => {
  const bot = { id: 'b', name: 'Support', computer: 'atlas' };
  const said = (seq: number, min: number, text: string, over: object = {}) => ({ seq, at: ago(min), role: 'bot', text, ...over });

  it('quotes its newest own reply and counts the others', () => {
    const log = { items: [said(1, 90, 'Old.'), said(2, 30, 'One.'), { seq: 3, at: ago(20), role: 'user', text: 'Thanks' }, said(4, 10, '**Two.**')] };
    expect(botRows(log, bot, SINCE)).toMatchObject([{ kind: 'said', who: 'Support', quote: 'Two.', count: 2, at: NOW - 10 * MIN }]);
  });

  it('quotes no row of the program itself, and nothing when it wrote nothing since', () => {
    expect(botRows({ items: [said(1, 5, 'Not delivered', { kind: 'file_delivery_unknown' }), said(2, 5, '  ')] }, bot, SINCE)).toEqual([]);
    expect(botRows({}, bot, SINCE)).toBeNull();
  });

  it('says "or more" when the read does not reach back to the last visit', () => {
    expect(botRows({ has_more: true, items: [said(1, 30, 'One.')] }, bot, SINCE)?.[0]?.more).toBe(true);
    expect(botRows({ has_more: true, items: [said(1, 90, 'Old.'), said(2, 30, 'One.')] }, bot, SINCE)?.[0]?.more).toBeUndefined();
  });

  it('cuts a long reply at a sentence or a word, and marks a cut word', () => {
    expect(quoteOf(`${'a'.repeat(60)}. ${'b '.repeat(100)}`)).toBe(`${'a'.repeat(60)}.`);
    const cut = quoteOf('word '.repeat(60));
    expect(cut.endsWith('word…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(QUOTE_MAX + 1);
  });
});

describe('all of it', () => {
  const input = (over: Partial<AwayInput>): AwayInput => ({ last: SINCE, from: SINCE, fresh: false, account: [], computers: [{ name: 'atlas', parts: [[]] }], ...over });

  it('is not there for a new account, or on a first visit where nothing happened', () => {
    expect(awayOf(input({ fresh: true, account: [row('a', 1)] }))).toMatchObject({ state: 'hidden', rows: [] });
    expect(awayOf(input({ last: null })).state).toBe('hidden');
  });

  it('says nothing is new only when every source answered', () => {
    expect(awayOf(input({}))).toMatchObject({ state: 'nothing', whole: true, missing: [] });
    expect(awayOf(input({ account: 'loading' }))).toMatchObject({ state: 'reading', whole: false });
  });

  it('names a computer that could not be asked and the account, and is not whole then', () => {
    expect(awayOf(input({ computers: [{ name: 'atlas', parts: [[], 'failed'] }, { name: 'fjord', parts: [[]] }] }))).toMatchObject({ state: 'nothing', missing: ['atlas'], whole: false });
    expect(awayOf(input({ account: 'failed' }))).toMatchObject({ noAccount: true, whole: false });
    expect(awayOf(input({ account: 'denied' }))).toMatchObject({ noAccount: false, whole: false });
  });

  it('holds the lines until the answers are in, then shows what there is', () => {
    const half = input({ account: [row('a', 5)], computers: [{ name: 'atlas', parts: ['loading'] }, { name: 'fjord', parts: ['failed'] }] });
    expect(awayOf({ ...half, hold: true })).toMatchObject({ state: 'reading', rows: [], missing: [] });
    expect(awayOf({ ...half, hold: false })).toMatchObject({ state: 'rows', missing: ['fjord'], reading: true });
  });

  it('puts the newest first, and leaves out a Bot whose question stands above', () => {
    const away = awayOf(input({ account: [row('a', 1), row('b', 2)], computers: [{ name: 'atlas', parts: [[row('said:x', 3)]] }], waiting: new Set(['said:x']) }));
    expect(away.rows.map((r) => r.id)).toEqual(['b', 'a']);
  });
});
