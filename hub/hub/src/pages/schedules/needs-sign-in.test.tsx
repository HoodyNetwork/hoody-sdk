// Vitest: a schedule whose `hoody` command had no login says so in words. Cron keeps no output, so the page only had
// "Failed · exit 77". The words are for a command that runs `hoody`: another program may end with 77 too.
import { describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { renderPage, screen } from '@app/testing';
import { readHistory } from './data';
import defaultFixtures from './fixtures';
import { model, needsSignIn, runsHoody, type RawSchedules, type SchedRow } from './logic';
import page from './page';
import strings from './strings.en.json';

const answer = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  // Core itself while no answer is set: the page's own test runs on the fixtures.
  return {
    ...core,
    capture: (...a: Parameters<typeof core.capture>) => (answer.value === undefined ? core.capture(...a) : {}),
    api: (...a: Parameters<typeof core.api>) => (answer.value === undefined ? core.api(...a) : Promise.resolve(answer.value)),
  };
});

const row = (hoody: 1 | null) => ({ key: 'cron:user/a', src: 'cron', ref: { user: 'user', entry: 'a', hoody }, can: { history: true } }) as unknown as SchedRow;

describe('which commands and exit codes', () => {
  it.each([
    'hoody notifications send --title hi', '/usr/local/bin/hoody notifications send', 'cd /home/user && hoody files list',
    'LANG=C hoody agent sessions list', 'sleep 1; hoody computers list', '(hoody projects list)', "bash -c 'x' | hoody files put a",
    'sudo -n hoody files list', 'timeout 30 hoody files list', 'cd /x\nhoody files list', 'if true; then hoody files list; fi',
  ])('runs hoody: %s', (command) => expect(runsHoody(command)).toBe(true));

  it.each(['echo hoody', 'curl https://hoody.com/x', '/home/user/hoody/backup.sh now', 'hoodyctl run', 'my-hoody run', '', undefined,
    // `hoody` as a word of another program's command: 77 of `curl` is a certificate it cannot read.
    'curl -fsS https://example.com -d "hoody ok"', 'grep hoody -q /var/log/app', 'echo hoody failed', '# hoody files list', 'mytool --tag hoody --check'])(
    'does not: %s', (command) => expect(runsHoody(command)).toBe(false));

  it('77 of a hoody command only', () => {
    expect(needsSignIn(row(1), 77)).toBe(true);
    expect(needsSignIn(row(1), 1)).toBe(false);
    expect(needsSignIn(row(1), null)).toBe(false);
    expect(needsSignIn(row(null), 77)).toBe(false);
  });
});

describe('the page', () => {
  it('says it under the last result, with no output to open', async () => {
    await renderPage(page, { path: '/schedules?sel=cron%3Auser%2Fa1', state: 'history-sign-in' });
    expect(await screen.findByText(strings['d.needsSignIn'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['hist.seeOutput'] })).toBeNull();
  });

  it('names the user whose login is missing, when it is not the one a terminal opens as', async () => {
    await renderPage(page, { path: '/schedules?sel=cron%3Aroot%2Fa5', state: 'history-sign-in' });
    expect(await screen.findByText(strings['d.needsSignInAs'].replaceAll('{{user}}', 'root'))).toBeTruthy();
    expect(screen.queryByText(strings['d.needsSignIn'])).toBeNull();
  });
});

describe('the read', () => {
  it('a row carries whether its command runs hoody', () => {
    const many = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;
    const item = many.cron.items[0]!;
    const hoodyOf = (command: string) => model({ ...many, cron: { ...many.cron, items: [{ ...item, command }] } }).rows.find((r) => r.src === 'cron' && r.ref.entry === item.id)!.ref.hoody;
    expect(hoodyOf('hoody notifications send --summary hi')).toBe(1);
    expect(hoodyOf('curl -d "hoody ok" https://example.com')).toBeNull();
  });

  it('marks the run of a hoody command that ended with 77', async () => {
    answer.value = { runs: [{ run_id: 'r1', status: 'finished', started_at: '2026-10-25T08:00:00Z', finished_at: '2026-10-25T08:00:01Z', exit_code: 77 }, { run_id: 'r2', status: 'finished', started_at: '2026-10-25T07:00:00Z', finished_at: '2026-10-25T07:00:01Z', exit_code: 1 }] };
    const flags = async (hoody: 1 | null) => (await readHistory(row(hoody), null)).runs.map((r) => r.needsSignIn === true);
    expect(await flags(1)).toEqual([true, false]);
    expect(await flags(null)).toEqual([false, false]);
    answer.value = undefined;
  });
});
