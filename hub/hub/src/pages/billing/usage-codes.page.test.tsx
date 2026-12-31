// The two pages behind Wallet & usage: AI usage (what is used up first, then every server) and Codes (what works now, what
// became of the others, and the field to check one).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import codeWords from './codes/strings.en.json';
import type { LaneReading, UsageRow } from './logic';
import page from './page';
import outWords from './parts/MayBuy.strings.en.json';
import strings from './strings.en.json';
import { backAt, firstOf, readAt } from './usage/first.pure';
import words from './usage/strings.en.json';

const T = { timeout: 10_000 };
const USAGE = '/billing?view=wallet&show=usage', CODES = '/billing?view=wallet&show=codes';
const lane = (pct: number | null, resets: string | null = null, id: LaneReading['lane'] = 'chat'): LaneReading => ({ lane: id, off: false, pct, resets });
const row = (name: string, lanes: LaneReading[], more: Partial<UsageRow> = {}): UsageRow =>
  ({ id: name, name, ok: true, asOf: '2026-12-29T10:00:00Z', lanes, plan: null, tier: null, mult: null, bare: false, suggest: null, bareNext: false, sub: null, upPlan: null, ...more });

describe('what AI usage says first', () => {
  it('names the used-up allowance that drops back first, and counts them', () => {
    const f = firstOf([row('a', [lane(100, '2026-12-29T15:00:00Z')]), row('b', [lane(100, '2026-12-29T12:00:00Z', 'search'), lane(90)])]);
    expect(f).toMatchObject({ kind: 'full', row: { name: 'b' }, lane: 'search', count: 2 });
  });
  it('else the one at 80 % or more, else that there is room, never "all" while a server is unread', () => {
    expect(firstOf([row('a', [lane(80)]), row('b', [lane(70)])])).toMatchObject({ kind: 'high', row: { name: 'a' }, pct: 80 });
    expect(firstOf([row('a', [lane(70)])])).toEqual({ kind: 'room', servers: 1, all: true, name: 'a' });
    expect(firstOf([row('a', [lane(0)]), row('b', [], { ok: false })])).toMatchObject({ kind: 'room', all: false });
    expect(firstOf([row('a', [], { ok: false })])).toEqual({ kind: 'unread' });
    expect(firstOf([row('a', [lane(null)])])).toEqual({ kind: 'unread' });
  });
  it('says the oldest reading, none when one has no time; a time today stands without its day', () => {
    expect(readAt([row('a', []), row('b', [], { asOf: '2026-12-29T09:00:00Z' })])).toBe('2026-12-29T09:00:00Z');
    expect(readAt([row('a', []), row('b', [], { asOf: null })])).toBeNull();
    const now = new Date(2026, 11, 29, 9, 0);
    expect(backAt(new Date(2026, 11, 29, 15, 5).toISOString(), now)).toMatch(/^3:05\sPM$/);
    expect(backAt(new Date(2026, 11, 30, 15, 5).toISOString(), now)).toMatch(/^Wed/);
    expect(backAt(null, now)).toBeNull();
  });
});

describe('AI usage', () => {
  it('leads with the used-up allowance and the way to more, then every server', async () => {
    await renderPage(page, { state: 'many', path: USAGE });
    const first = await screen.findByText(words.full.replace('{{server}}', 'Calm Falcon').replace('{{lane}}', words['lane.chat']), { exact: false }, T);
    expect(first).toHaveTextContent(/It drops back about /);
    const table = screen.getByRole('table', { name: strings['aiu.title'] });
    for (const name of ['Swift Otter', 'Calm Falcon', 'Bright Lynx', 'Vivid Hawk', 'Tokyo Workshop']) expect(within(table).getByText(name)).toBeInTheDocument();
    expect(within(table).getAllByRole('meter', { name: strings['aiu.lane.chat'] })[0]).toHaveAttribute('aria-valuenow', '40');
    expect(within(table).queryByText(strings['aiu.unavailable'])).toBeNull();
    expect(screen.queryByRole('region', { name: strings['subs.heading'] })).toBeNull();
  });
  it('a server that does not answer says so in its row; the others keep their figures', async () => {
    await renderPage(page, { path: USAGE, state: 'usage-unread' });
    const table = await screen.findByRole('table', { name: strings['aiu.title'] }, T);
    expect(within(table).getAllByText(strings['aiu.unavailable'])).toHaveLength(1);
    expect(within(table).getByText('Tokyo Workshop')).toBeInTheDocument();
    expect(within(table).getAllByRole('meter', { name: strings['aiu.lane.chat'] })).toHaveLength(4);
  });
  it('a used-up chat allowance also leads to an AI plan of one\'s own, at no cost', async () => {
    const { router } = await renderPage(page, { state: 'many', path: USAGE });
    await userEvent.click(await screen.findByRole('button', { name: words.own }, T));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/models'));
  });
  it('without a server says what will stand here and leads to the plans', async () => {
    await renderPage(page, { path: USAGE, state: 'empty' });
    expect(await screen.findByText(words.empty, {}, T)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['servers.refreshUsage'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['aiu.more'] })).toBeInTheDocument();
  });
  it('a sign-in that may not read it is told so, without a retry', async () => {
    await renderPage(page, { path: USAGE, state: 'usage-forbidden' });
    expect(await screen.findByText(strings['aiu.noAccess'], {}, T)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['action.tryAgain'] })).toBeNull();
  });
});

describe('Codes', () => {
  it('says what the usable code lowers, lists the others, and never shows an amount', async () => {
    await renderPage(page, { path: CODES, state: 'codes' });
    expect(await screen.findByText(/Your code NEXT-7KQ4-M9XR takes 30% off Plus and Pro\./, {}, T)).toBeInTheDocument();
    const list = screen.getByRole('region', { name: codeWords.list });
    expect(within(list).getAllByRole('listitem').map((x) => x.textContent)).toEqual([
      expect.stringMatching(/^NEXT.*Ready to use$/), expect.stringMatching(/^HELLO.*Used on Oct 14, 2026$/), expect.stringMatching(/^SPRING.*Ended$/),
    ]);
    expect(list.textContent).not.toContain('$');
  });
  it('checks a typed code without its dashes and in small letters', async () => {
    await renderPage(page, { path: CODES, state: 'codes' });
    await userEvent.type(await screen.findByRole('textbox', { name: strings['code.label'] }, T), 'spring9fj3k2lb{Enter}');
    expect((await screen.findAllByText(strings['code.ended'].replace('{{code}}', 'SPRING-9FJ3-K2LB'), {}, T)).length).toBeGreaterThan(0);
  });
  it('a code of another account: Sign out stands behind the words that ask for the other address, and only there', async () => {
    const signOut = vi.fn();
    await renderPage(page, { path: CODES, state: 'codes', shell: { realms: [], realmId: 'all', computers: [], signOut } });
    const field = await screen.findByRole('textbox', { name: strings['code.label'] }, T);
    await userEvent.type(field, 'YE30-AAAA-BBBB{Enter}');
    const said = await screen.findByText(strings['code.unknown'], { selector: '[data-notice] *' }, T);
    await userEvent.click(within(said).getByRole('button', { name: outWords.signOut }));
    expect(signOut).toHaveBeenCalledTimes(1);
    await userEvent.clear(field);
    await userEvent.type(field, 'spring9fj3k2lb{Enter}');
    await waitFor(() => expect(screen.queryByText(strings['code.unknown'], { selector: '[data-notice] *' })).toBeNull(), T);
    expect(screen.queryByRole('button', { name: outWords.signOut })).toBeNull();
  });
  it('without a code says so; the wallet names the page only where codes are known', async () => {
    const { unmount } = await renderPage(page, { path: CODES, state: 'codes-none' });
    expect(await screen.findByText(codeWords.none, { exact: false }, T)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: codeWords.list })).toBeNull();
    unmount();
    const second = await renderPage(page, { path: '/billing?view=wallet', state: 'codes' });
    expect(await screen.findByRole('link', { name: codeWords.title }, T)).toBeInTheDocument();
    second.unmount();
    await renderPage(page, { path: '/billing?view=wallet' });
    await waitFor(() => expect(screen.getByRole('link', { name: strings['aiu.title'] })).toBeInTheDocument(), T);
    expect(screen.queryByRole('link', { name: codeWords.title })).toBeNull();
  });
});
