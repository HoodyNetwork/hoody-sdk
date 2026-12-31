// When a computer was created: one line of the Details in its Settings, the full date and time. (Its head says how long it has
// been running; the words "Created 5 minutes ago" of a terminal's head are the kit's When, in every language:
// created.locale.test.tsx.) These hold:
//   - the full date and time, in a <time> with the moment
//   - no date, an unreadable one, an impossible one or one in 1970: no line, never "Invalid Date" or 1970
//   - a date ahead of this clock stands as the row says it, never "in 10 minutes"
//   - a computer handed out from the pre-made pool shows its owned_since (the hand-over, stamped by the API), not the
//     pool row's created_at; a row from before owned_since (null or absent) shows its created_at
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { WORLD_NOW, answers, containersRoute, reply, type FixtureRule } from '@core';
import { formatDateTime } from '@kit';
import { createdOf } from './logic';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import type { Computer } from './types';

const M = 60_000;
const D = 24 * 60 * M;
const SETTINGS = '/computers?sel=atlas.00a1&tab=settings';

/** The computers list with atlas's row changed (a key set to undefined is left out). */
const atlasWith = (patch: Partial<Record<keyof Computer, unknown>>): FixtureRule =>
  reply(
    containersRoute,
    () =>
      answers.ok({
        data: {
          computers: computers.map((c) => {
            if (c.name !== 'atlas') return c;
            const row: Record<string, unknown> = { ...c, ...patch };
            for (const [k, v] of Object.entries(patch)) if (v === undefined) delete row[k];
            return row;
          }),
        },
      }),
    { when: (r) => r.query.include_expired !== 'true' },
  );
const detailsOf = async () => {
  const h = await screen.findByRole('heading', { name: strings['facts.title'] }, { timeout: 20000 });
  return h.closest('section') as HTMLElement;
};
const createdFact = (details: HTMLElement) => within(details).queryByText(strings['fact.created'], { selector: 'li span' });
const valueIn = async () => createdFact(await detailsOf())!.nextElementSibling as HTMLElement;

describe('computers: when a computer was created', () => {
  beforeEach(() => {
    // Only the Date is fixed (at the fixture world's now); timers run, so the page loads as it does.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WORLD_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('Created is the full date and time, in a <time> with the moment', async () => {
    await renderPage(page, { path: SETTINGS });
    const atlas = computers.find((c) => c.name === 'atlas')!;
    const value = await valueIn();
    expect(value).toHaveTextContent(formatDateTime(atlas.created_at!));
    expect(value.querySelector('time')?.getAttribute('datetime')).toBe(new Date(atlas.created_at!).toISOString());
  }, 60000);

  it.each([
    ['no created_at', undefined],
    ['an empty one', ''],
    ['one that does not read', 'not a date'],
    ['a zero stamp', '1970-01-01T00:00:00.000Z'],
    ['a stamp later in 1970', '1970-06-30T12:00:00.000Z'],
    ['an impossible calendar date', '2026-02-30T00:00:00.000Z'],
  ])('%s: no line, never "Invalid Date" or 1970', async (_what, value) => {
    await renderPage(page, { path: SETTINGS, rules: [atlasWith({ created_at: value })] });
    expect(createdFact(await detailsOf())).toBeNull();
    expect(document.body.textContent).not.toMatch(/Invalid Date|1970/);
  }, 60000);

  it('ten minutes ahead of this clock: the date as the row says it, never "in 10 minutes"', async () => {
    const ahead = new Date(WORLD_NOW + 10 * M).toISOString();
    await renderPage(page, { path: SETTINGS, rules: [atlasWith({ created_at: ahead })] });
    expect(await valueIn()).toHaveTextContent(formatDateTime(ahead));
    expect(document.body.textContent).not.toMatch(/in 10 minutes/);
  }, 60000);

  it('a computer from the pre-made pool: Created is when the person got it (owned_since)', async () => {
    // The pool made it 3 days ago (created_at); the person got it 2 minutes ago (owned_since, stamped at the hand-over).
    const made = new Date(WORLD_NOW - 3 * D).toISOString();
    const handedOver = new Date(WORLD_NOW - 2 * M).toISOString();
    await renderPage(page, { path: SETTINGS, rules: [atlasWith({ created_at: made, owned_since: handedOver })] });
    const value = await valueIn();
    expect(value).toHaveTextContent(formatDateTime(handedOver));
    expect(value).not.toHaveTextContent(formatDateTime(made));
  }, 60000);

  it.each([null, undefined])('a computer from before owned_since (%s): Created is its created_at', async (owned) => {
    const made = new Date(WORLD_NOW - 3 * D).toISOString();
    await renderPage(page, { path: SETTINGS, rules: [atlasWith({ created_at: made, owned_since: owned })] });
    expect(await valueIn()).toHaveTextContent(formatDateTime(made));
  }, 60000);

  it('createdOf: owned_since when it is an API date-time in 1971 or later, else created_at, else null', () => {
    const made = '2026-10-20T10:00:00Z';
    const got = '2026-10-22T08:30:00.123Z';
    expect(createdOf({ created_at: made })?.toISOString()).toBe('2026-10-20T10:00:00.000Z');
    expect(createdOf({ created_at: made, owned_since: got })?.toISOString()).toBe('2026-10-22T08:30:00.123Z');
    expect(createdOf({ created_at: '2026-10-20T12:00:00+02:00' })?.toISOString()).toBe('2026-10-20T10:00:00.000Z');
    // An owned_since that is not an API date-time, or one in 1970 or before, is no moment: the created_at stands.
    const notMoments = [
      '', 'soon', '0', '1', '2026-10-22', '2026-10-22T08:30:00', '2026-02-30T00:00:00Z', '2026-10-22T08:30:00Z'.replace('T', ' '),
      '1970-01-01T00:00:00Z', '1970-01-01T00:00:00.001Z', '1970-06-30T12:00:00Z', '1969-12-31T23:59:59Z',
    ];
    for (const owned of [null, undefined, ...notMoments]) {
      expect(createdOf({ created_at: made, owned_since: owned })?.toISOString()).toBe('2026-10-20T10:00:00.000Z');
    }
    expect(createdOf({ created_at: undefined, owned_since: got })?.toISOString()).toBe('2026-10-22T08:30:00.123Z');
    for (const v of [undefined, ...notMoments]) {
      expect(createdOf({ created_at: v })).toBeNull();
      expect(createdOf({ created_at: v, owned_since: v ?? null })).toBeNull();
    }
    // Numbers are not the API's form: never read as a moment.
    expect(createdOf({ created_at: 1_790_000_000_000 as unknown as string })).toBeNull();
  });
});
