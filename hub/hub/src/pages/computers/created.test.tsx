// When a computer was created, on its page: relative words for a recent computer, the full date on hand.
// The header line ends with "Created 5 minutes ago" (the kit When, live="past": the kit's relative words at every age,
// the full date and time on hover, and "Created <full date>" for a screen reader, kept current by the kit); Overview >
// Details holds the full date and time. These hold:
//   - the words follow the computer's age (the fixture world's computers, at the world's fixed now)
//   - Details: the full date and time, in a <time> with the moment
//   - no date, an unreadable one, an impossible one or one in 1970: nothing in the head or in Details, never
//     "Invalid Date" or 1970
//   - clock skew: three minutes ahead reads "Created now"; ten minutes ahead reads "Created <full date>" (never
//     "in 10 minutes"), and turns into "Created now" once it is within five minutes, with no other render of the page
//   - a computer handed out from the pre-made pool shows its owned_since (the hand-over, stamped by the API), not the
//     pool row's created_at; a row from before owned_since (null or absent) shows its created_at
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, within } from '@app/testing';
import { WORLD_NOW, answers, containersRoute, reply, type FixtureRule } from '@core';
import { formatDateTime, interpolate } from '@kit';
import { createdOf } from './logic';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import type { Computer } from './types';

const M = 60_000;
const D = 24 * 60 * M;
const phrase = (when: string) => interpolate(strings['head.created'], { when });
const dated = (date: string) => interpolate(strings['head.createdOn'], { date });

const head = async (name = 'atlas') => {
  const h = await screen.findByRole('heading', { level: 2, name }, { timeout: 20000 });
  return h.closest('header') as HTMLElement;
};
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
  const h = await screen.findByRole('heading', { name: strings['facts.title'] }, { timeout: 8000 });
  return h.closest('section') as HTMLElement;
};
const createdFact = (details: HTMLElement) => within(details).queryByText(strings['fact.created'], { selector: 'dt' });

describe('computers: when a computer was created', () => {
  beforeEach(() => {
    // Only the Date is fixed (at the fixture world's now); timers run, so the page loads as it does.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(WORLD_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the header line ends with "Created …", the moment on its <time>, the full date for a screen reader', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const hd = await head();
    const atlas = computers.find((c) => c.name === 'atlas')!;
    // atlas is 40 days old at the fixture world's clock: the kit's words for that age.
    const shown = within(hd).getByText(phrase('last month'));
    const time = shown.closest('time') as HTMLElement;
    expect(time.getAttribute('datetime')).toBe(new Date(atlas.created_at!).toISOString());
    expect(time.getAttribute('title')).toBe(formatDateTime(atlas.created_at!));
    expect(shown.getAttribute('aria-hidden')).toBe('true');
    // The screen reader's reading is the dated sentence (head.createdOn, its own key; in English it reads like the
    // relative phrase around a date, in other languages it does not: created.locale.test.tsx).
    expect(within(time).getByText(dated(formatDateTime(atlas.created_at!)))).toBeInTheDocument();
    // Last on the line, after the project and the realm.
    const project = within(hd).getByText('Home base');
    const realm = within(hd).getByText('Personal');
    for (const before of [project, realm]) expect(before.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hd.textContent).not.toMatch(/Invalid Date|1970/);
  }, 40000);

  it('a computer made three minutes ago says so in minutes', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: new Date(WORLD_NOW - 3 * M).toISOString() })] });
    const hd = await head();
    expect(within(hd).getByText(phrase('3 minutes ago'))).toBeInTheDocument();
  }, 40000);

  it.each([
    ['ember', 'ember.00e5', '5 hours ago'],
    ['harbor', 'harbor.0118', '2 days ago'],
    ['cedar', 'cedar.00c3', '3 months ago'],
  ])('%s: "Created %s" (its age in the kit words)', async (name, handle, words) => {
    await renderPage(page, { path: `/computers?sel=${handle}` });
    const hd = await head(name);
    expect(within(hd).getByText(phrase(words))).toBeInTheDocument();
  }, 40000);

  it('Details: Created is the full date and time, in a <time> with the moment', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await head();
    const details = await detailsOf();
    const atlas = computers.find((c) => c.name === 'atlas')!;
    const value = createdFact(details)!.nextElementSibling as HTMLElement;
    expect(value).toHaveTextContent(formatDateTime(atlas.created_at!));
    expect(value.querySelector('time')?.getAttribute('datetime')).toBe(new Date(atlas.created_at!).toISOString());
  }, 40000);

  it.each([
    ['no created_at', undefined],
    ['an empty one', ''],
    ['one that does not read', 'not a date'],
    ['a zero stamp', '1970-01-01T00:00:00.000Z'],
    ['a stamp later in 1970', '1970-06-30T12:00:00.000Z'],
    ['an impossible calendar date', '2026-02-30T00:00:00.000Z'],
  ])('%s: nothing in the head or in Details, never "Invalid Date" or 1970', async (_what, value) => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: value })] });
    const hd = await head();
    expect(within(hd).queryByText(/^Created /)).toBeNull();
    expect(hd.querySelector('time')).toBeNull();
    const details = await detailsOf();
    expect(createdFact(details)).toBeNull();
    expect(document.body.textContent).not.toMatch(/Invalid Date|1970/);
  }, 40000);

  it('clock skew: three minutes ahead reads "Created now", never "in 3 minutes"', async () => {
    const ahead = new Date(WORLD_NOW + 3 * M).toISOString();
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: ahead })] });
    const hd = await head();
    expect(within(hd).getByText(phrase('now'))).toBeInTheDocument();
    expect(hd.textContent).not.toMatch(/in 3 minutes/);
  }, 40000);

  it('ten minutes ahead is no clock skew: the head shows the full date, Details keeps it as the row says it', async () => {
    const ahead = new Date(WORLD_NOW + 10 * M).toISOString();
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: ahead })] });
    const hd = await head();
    const shown = within(hd).getByText(dated(formatDateTime(ahead)), { selector: '[aria-hidden="true"]' });
    expect(shown.closest('time')?.getAttribute('datetime')).toBe(ahead);
    expect(hd.textContent).not.toMatch(/in 10 minutes/);
    const details = await detailsOf();
    expect(createdFact(details)!.nextElementSibling).toHaveTextContent(formatDateTime(ahead));
  }, 40000);

  it('the head item comes back to relative words once the moment is within five minutes, with no other render', async () => {
    // Real timers from here: the part's own minute tick is what moves it (the page is not re-rendered).
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(WORLD_NOW);
    const ahead = new Date(WORLD_NOW + 5 * M + 30_000).toISOString();
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: ahead })] });
    const hd = await head();
    expect(within(hd).getByText(dated(formatDateTime(ahead)), { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    await act(async () => void vi.advanceTimersByTime(M));
    expect(within(hd).getByText(phrase('now'))).toBeInTheDocument();
  }, 40000);

  it('a computer from the pre-made pool: Created is when the person got it (owned_since), in the head and in Details', async () => {
    // The pool made it 3 days ago (created_at); the person got it 2 minutes ago (owned_since, stamped at the hand-over).
    const made = new Date(WORLD_NOW - 3 * D).toISOString();
    const handedOver = new Date(WORLD_NOW - 2 * M).toISOString();
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: made, owned_since: handedOver })] });
    const hd = await head();
    const shown = within(hd).getByText(phrase('2 minutes ago'));
    expect(shown.closest('time')?.getAttribute('datetime')).toBe(handedOver);
    expect(within(hd).queryByText(phrase('3 days ago'))).toBeNull();
    const details = await detailsOf();
    const value = createdFact(details)!.nextElementSibling as HTMLElement;
    expect(value).toHaveTextContent(formatDateTime(handedOver));
    expect(value).not.toHaveTextContent(formatDateTime(made));
  }, 40000);

  it('a computer from before owned_since (null, or absent): Created is its created_at', async () => {
    const made = new Date(WORLD_NOW - 3 * D).toISOString();
    for (const owned of [null, undefined]) {
      const { unmount } = await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [atlasWith({ created_at: made, owned_since: owned })] });
      const hd = await head();
      expect(within(hd).getByText(phrase('3 days ago'))).toBeInTheDocument();
      unmount();
    }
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
