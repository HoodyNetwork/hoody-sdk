// Settings > Time zone: what the computer's clock says, and the one change of it.
// drawn: when Save may be pressed, what the drawer keeps while the computer stops answering, and that a lost change is sent once, show only on the page.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import * as C from '@core/changes';
import { queryClient } from '@core/query';
import { zoneSample } from './fixtures';
import page from './page';
import { movingOf, timersLeftOf, zoneClock, zoneProved, zoneStateOf } from './parts/Zone.pure';
import strings from './parts/Zone.strings.en.json';

const SEL = '/computers?sel=atlas.00a1&tab=settings';
const change = () => screen.findByRole('button', { name: strings['zone.changeOf'] }, { timeout: 20000 });
const drawer = () => screen.findByRole('dialog', { name: new RegExp(strings['zone.drawer'].replace('{{name}}', 'atlas')) });
const save = (d: HTMLElement) => within(d).getByRole('button', { name: strings['zone.save'] });
const off = (b: HTMLElement) => b.matches(':disabled, [aria-disabled="true"]');
async function pick(city: string) {
  await userEvent.click(await change());
  const d = await drawer();
  await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['zone.label']) }));
  await screen.findByRole('listbox');
  await userEvent.keyboard(city);
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(city) }));
  // Save waits until it is said which commands move.
  await waitFor(() => expect(off(save(d))).toBe(false));
  return d;
}

beforeEach(() => {
  C.resetChanges();
  Object.assign(zoneSample, { can: true, moves: 'all', slow: 0, late: false, agent: 'new', left: [], unread: false, put: 'done', read: 'ok', sends: [], set: new Map() });
});

describe('the time zone, pure', () => {
  it('reads the zone, its offset and whether it can be changed; an answer without an offset is none', () => {
    expect(zoneStateOf({ timezone: 'Asia/Calcutta', utc_offset_seconds: 19800, features: ['set_timezone'] }, 'a')).toEqual({ computer: 'a', zone: 'Asia/Kolkata', offset: 19800, can: true });
    expect(zoneStateOf({ timezone: null, utc_offset_seconds: 3600 }, 'a')).toEqual({ computer: 'a', zone: null, offset: 3600, can: false });
    expect(() => zoneStateOf({ timezone: 'UTC' }, 'a')).toThrow();
  });
  it('only a read of that computer with that zone proves a lost change', () => {
    const asked = { computer: 'a', zone: 'Europe/Paris' };
    const read = (computer: string, zone: string) => [[{ computer, zone, offset: 0, can: true }]];
    expect(zoneProved(asked, read('a', 'Europe/Paris'))).toBe('applied');
    expect(zoneProved(asked, read('a', 'UTC'))).toBeUndefined();
    expect(zoneProved(asked, read('b', 'Europe/Paris'))).toBeUndefined();
    expect(zoneProved(asked, [])).toBeUndefined();
  });
  it('counts the commands with a set hour, and names those that run only once', () => {
    const e = (schedule: string, more: object = {}) => ({ name: 'x', command: 'x.sh', schedule, ...more });
    const timer = 'sh /home/user/.hoody/timers/tea-0123456789ab/timer.sh run';
    expect(movingOf({ total: 10, entries: [
      e('0 2 * * *'), e('0 2,14 * * 1'), e('0 9 14 1 *', { name: 'once', expires_at: '2027-01-15T09:00:00Z' }), e('0 9 14 1 *'),
      e('*/5 * * * *'), e('0 */2 * * *'), e('@daily'), e('0 9-17/2 * * 1-5'), e('0 3 * * *', { tz_override: 'UTC' }), e('0 3 * * *', { command: timer }),
    ] })).toEqual({ fixed: 6, once: ['once'], all: true });
    const end = { name: ' ', expires_at: '2027-01-15T09:00:00Z' };
    // Without a name: its program, and never a word that can hold a key.
    expect(movingOf({ total: 2, entries: [e('0 9 14 1 *', { ...end, command: '/opt/report.sh --key abc' }), e('5 9 14 1 *', { ...end, command: 'KEY=abc run' })] }).once).toEqual(['report.sh', '5 9 14 1 *']);
    expect(movingOf({ total: 200, entries: [e('0 2 * * *')] }).all).toBe(false);
    expect(movingOf({ total: 1, unreadable_users: ['postgres'], entries: [e('0 2 * * *')] }).all).toBe(false);
  });
  it('a job line the service cannot read, and a folder that only looks like a timer of an agent', () => {
    const e = { name: 'x', command: `sh /home/user/.hoody/timers/-${'0'.repeat(12)}/timer.sh run`, schedule: '0 2 * * *' };
    expect(movingOf({ total: 1, entries: [e] })).toEqual({ fixed: 1, once: [], all: true });
    expect(movingOf({ total: 1, job_lines: 1, entries: [e] }).all).toBe(false);
  });
  it('the clock follows the zone into summer time, and its own offset where the zone has no name', () => {
    const summer = Date.UTC(2027, 6, 1, 12, 0);
    expect(zoneClock({ zone: 'Europe/Paris', offset: 3600 }, summer)).toBe(zoneClock({ zone: null, offset: 7200 }, summer));
  });
  it('an answer from before timers were named leaves none', () => {
    expect(timersLeftOf({ timezone: 'UTC' })).toEqual({ names: [], more: false });
    expect(timersLeftOf({ timers_left: ['tea', 5], timers_unread: true })).toEqual({ names: ['tea'], more: true });
  });
});

describe('the time zone in Settings', () => {
  it('an agent that cannot move its timers: the zone is shown, Change says what to do, and nothing can be sent', async () => {
    zoneSample.agent = 'old';
    await renderPage(page, { path: `${SEL}&win=timezone` });
    await waitFor(async () => expect(await change()).toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByText(/^UTC, .+ now$/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('an agent that does not answer is no yes: asked again, it can be changed', async () => {
    zoneSample.agent = 'silent';
    await renderPage(page, { path: SEL });
    const again = await screen.findByRole('button', { name: strings['zone.again'] }, { timeout: 20000 });
    expect(await change()).toHaveAttribute('aria-disabled', 'true');
    zoneSample.agent = 'new';
    await userEvent.click(again);
    await waitFor(async () => expect(await change()).not.toHaveAttribute('aria-disabled', 'true'));
  });

  it('says before Save what moves, and after it which timers did not follow', async () => {
    zoneSample.left = ['tea', 'walk'];
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    expect(await within(d).findByText(/Year report/)).toBeInTheDocument();
    expect(d.textContent).toContain(strings['zone.fixed_other'].replace('{{count}}', '2'));
    await userEvent.click(save(d));
    expect(await within(d).findByText(/tea and walk/)).toBeInTheDocument();
    expect(zoneSample.sends).toHaveLength(1);
    await userEvent.click(within(d).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('the agent stops answering while the drawer is open: the choice stays, Save waits, and Try again brings it back', async () => {
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    zoneSample.agent = 'silent';
    await queryClient.refetchQueries({ type: 'active' });
    expect(await within(d).findByText(strings['zone.agentUnread'])).toBeInTheDocument();
    await waitFor(() => expect(off(save(d))).toBe(true));
    await userEvent.click(save(d));
    expect(zoneSample.sends).toEqual([]);
    zoneSample.agent = 'new';
    await userEvent.click(within(d).getByRole('button', { name: strings['zone.again'] }));
    await waitFor(() => expect(off(save(d))).toBe(false));
    expect(within(d).getByRole('button', { name: new RegExp(strings['zone.label']) }).textContent).toContain('Kolkata');
  });

  it('Save waits for the commands, also when the drawer is opened again: an earlier answer may miss one made since', async () => {
    await renderPage(page, { path: SEL });
    await pick('Kolkata');
    await userEvent.click(save(await drawer()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    zoneSample.slow = 2500;
    await userEvent.click(await change());
    const d = await drawer();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['zone.label']) }));
    await screen.findByRole('listbox');
    await userEvent.keyboard('Tokyo');
    await userEvent.click(await screen.findByRole('option', { name: /Tokyo/ }));
    expect(off(save(d))).toBe(true);
    await userEvent.click(save(d));
    expect(zoneSample.sends).toHaveLength(1);
    await waitFor(() => expect(off(save(d))).toBe(false), { timeout: 8000 });
  });

  // The count behind the drawer's row in conformance.allow.ts (layout.explain), besides the picker's own line with the time.
  it('the usual case, where all is read and nothing runs only once: three texts of 72 words, the others only in their own case', async () => {
    zoneSample.moves = 'usual';
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    const texts = ['does', 'fixed_one', 'fixed_other', 'once', 'movingUnread', 'movingMore', 'keeps', 'old', 'agentUnread', 'held', 'notThere', 'left', 'leftMore', 'leftUnknown', 'leftThen'] as const;
    // A text is found by its longest piece without a filled-in word.
    const piece = (s: string) => s.split(/\{\{\w+\}\}/).sort((a, b) => b.length - a.length)[0]!;
    const shown = texts.filter((k) => d.textContent!.includes(piece(strings[`zone.${k}`])));
    expect(shown).toEqual(['does', 'fixed_one', 'keeps']);
    const words = [...shown.map((k) => strings[`zone.${k}`]), strings['zone.see']].join(' ').split(' ').length;
    expect(words).toBe(72);
  });

  it('commands that cannot be read are said, never left out in silence', async () => {
    zoneSample.moves = 'fail';
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    expect(await within(d).findByText(strings['zone.movingUnread'], { exact: false })).toBeInTheDocument();
    zoneSample.moves = 'some';
    await userEvent.click(within(d).getByRole('button', { name: strings['zone.again'] }));
    expect(await within(d).findByText(strings['zone.movingMore'], { exact: false })).toBeInTheDocument();
    expect(within(d).getByText(/Year report/)).toBeInTheDocument();
  });

  it('timers that could not be checked are not called left behind, and a failed read after Save takes the word not away', async () => {
    zoneSample.unread = true;
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings['zone.leftUnknown'], { exact: false })).toBeInTheDocument();
    expect(d.textContent).not.toContain(strings['zone.leftMore']);
    zoneSample.read = 'fail';
    await queryClient.refetchQueries({ type: 'active' });
    expect(within(d).getByText(strings['zone.leftUnknown'], { exact: false })).toBeInTheDocument();
  });

  it('a lost answer whose change shows only later: held, not sent again, then found', async () => {
    Object.assign(zoneSample, { put: 'lost', late: true });
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings['zone.held'].replace('{{zone}}', 'Asia/Kolkata'), { exact: false })).toBeInTheDocument();
    expect(off(save(d))).toBe(true);
    zoneSample.late = false;
    await userEvent.click(within(d).getAllByRole('button', { name: /Check again/ })[0]!);
    await waitFor(() => expect(screen.queryByText(/may have gone through/)).toBeNull());
    expect(zoneSample.sends).toHaveLength(1);
  });

  it('a lost answer from a computer that then cannot be read: the word of it stays in the drawer', async () => {
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    Object.assign(zoneSample, { put: 'lost', read: 'fail' });
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings['zone.held'].replace('{{zone}}', 'Asia/Kolkata'), { exact: false })).toBeInTheDocument();
    await queryClient.refetchQueries({ type: 'active' });
    expect(within(d).getByText(strings['zone.held'].replace('{{zone}}', 'Asia/Kolkata'), { exact: false })).toBeInTheDocument();
    expect(zoneSample.sends).toHaveLength(1);
  });

  it('is saved once under its name of today, and the row then shows it', async () => {
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    expect(d.textContent).toContain(strings['zone.does']);
    await userEvent.click(save(d));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(zoneSample.sends).toEqual([{ timezone: 'Asia/Kolkata' }]);
    expect(await screen.findByText(/^Asia\/Kolkata, .+ now$/)).toBeInTheDocument();
  });

  it('a program that cannot change it says so, and still shows it', async () => {
    zoneSample.can = false;
    await renderPage(page, { path: SEL });
    expect(await change()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(/^UTC, .+ now$/)).toBeInTheDocument();
  });

  it('a zone the computer does not know: says so, keeps the choice, changes nothing', async () => {
    zoneSample.put = 'unknownThere';
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings['zone.notThere'], { exact: false })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: new RegExp(strings['zone.label']) }).textContent).toContain('Kolkata');
  });

  it('a lost answer is never sent again: Check again reads, and finds it saved', async () => {
    zoneSample.put = 'lost';
    await renderPage(page, { path: SEL });
    const d = await pick('Kolkata');
    await userEvent.click(save(d));
    await waitFor(() => expect(zoneSample.sends).toHaveLength(1));
    const again = within(d).queryAllByRole('button', { name: /Check again/ });
    if (again[0]) await userEvent.click(again[0]);
    await waitFor(() => expect(within(d).queryByText(/may have gone through/)).toBeNull());
    expect(zoneSample.sends).toHaveLength(1);
  });

  it('a read that fails offers to try again, without a zone', async () => {
    zoneSample.read = 'fail';
    await renderPage(page, { path: SEL });
    expect(await screen.findByText(strings['zone.unread'], undefined, { timeout: 20000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['zone.changeOf'] })).toBeNull();
  });
});
