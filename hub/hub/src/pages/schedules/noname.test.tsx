// Vitest: a schedule without a name. The cron program takes no entry with an empty one (400
// INVALID_NAME; a name is one line, at most 120 bytes), so the page names it as the list would show it. A refusal says its reason.
// drawn: the name is given at the press, between the window and what is sent, from the list as it was just read; no logic test shows that.
import { answers, bootFixtureCore, reply } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import defaultFixtures from './fixtures';
import { liveSave } from './live-act';
import { type RawSchedules, model, nameForCommand } from './logic';
import page from './page';
import { opsStore } from './parts/ops';
import { saveRefused } from './parts/words';
import { routes } from './routes';
import strings from './strings.en.json';
import { createIn, fillCommand } from './testNew';

const raw = (defaultFixtures.states.many!.schedules as { data: RawSchedules }).data;
const w = vi.hoisted(() => ({ data: null as unknown, saves: [] as unknown[], answer: { outcome: 'done' } as { outcome: string; code?: string } }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useSchedules: () => ({ data: w.data, isPending: false, error: null, refetch: async () => ({ data: w.data }) }),
    useSave: () => async (a: unknown) => { w.saves.push(a); return w.answer; },
  };
});
const listed = (...rows: { name: string; command: string }[]): RawSchedules =>
  ({ ...raw, cron: { ...raw.cron, items: rows.map((r, i) => ({ user: 'user', id: `n${i + 1}`, schedule: '0 3 * * *', enabled: true, ...r })) } }) as unknown as RawSchedules;
beforeEach(() => { opsStore.reset(); w.data = listed(); w.saves = []; w.answer = { outcome: 'done' }; });

const create = async (command: string) => {
  await renderPage(page, { path: '/schedules?edit=new' });
  const d = await fillCommand(command);
  await userEvent.click(createIn(d));
  await waitFor(() => expect(w.saves).toHaveLength(1));
  return d;
};

describe('a new command without a name', () => {
  it('is saved under what the list would show for it', async () => {
    await create('/usr/bin/df -h /srv');
    expect(w.saves[0]).toMatchObject({ row: null, command: '/usr/bin/df -h /srv', name: 'df' });
  });
  it('takes a number when the list shows that name already, stored or not', async () => {
    w.data = listed({ name: '', command: 'df' }, { name: 'df 2', command: 'ls' });
    await create('df -h');
    expect(w.saves[0]).toMatchObject({ name: 'df 3' });
  });
  it('a command without a plain first word tells nothing of it', async () => {
    await create('"$TOKEN" run');
    expect(w.saves[0]).toMatchObject({ name: strings['label.unnamed'] });
  });
  it.each([
    ['FLAGS="--token sk_live_abc123 --quiet" ./sync.sh', 'Unnamed'], ["AUTH='Bearer sk_live_abc123 ' curl x", 'Unnamed'], ['A=$(cat /key) run', 'Unnamed'], ['A=one\\ two run', 'Unnamed'],
    ['A="b" C=1 run.sh', 'run.sh'],
  ])('a value with blanks in it never gives the name: %s', (command, name) => { expect(nameForCommand(command, 'Unnamed', [])).toBe(name); });
  it('is never read as a timer of the agent, and fits the cron program', () => {
    expect(nameForCommand('hoody-timer-x', 'Unnamed', [])).toBe('Unnamed');
    expect(new TextEncoder().encode(nameForCommand('a'.repeat(40), 'Unnamed', [{ name: 'a'.repeat(40) }])).length).toBeLessThanOrEqual(120);
  });
});

describe('a refusal says why', () => {
  it.each([['INVALID_NAME', 'e.badName'], ['INVALID_COMMAND', 'e.badCmd'], ['ENTRY_EXISTS', 'no.exists']] as const)('%s, in the New window', async (code, words) => {
    w.answer = { outcome: 'failed', code };
    const d = await create('df -h');
    expect(await within(d).findByText(strings[words])).toBeInTheDocument();
  });
  // The command and the address may hold a key, so core keeps of their refusals only the codes that their routes name.
  it.each([
    // 'exists': the page's own word for it (live-act.ts SAID). The window has a sentence for each of them.
    [routes.create, { command: 'df' }, 'ENTRY_EXISTS', 'exists', 'no.exists'], [routes.create, { command: 'df' }, 'INVALID_NAME', 'INVALID_NAME', 'e.badName'],
    [routes.curlCreate, { command: '', web: { url: 'https://x.example', post: false, body: '' } }, 'INVALID_URL', 'INVALID_URL', 'no.badUrl'],
  ] as const)('the reason arrives from the computer (%#)', async (route, over, sent, code, words) => {
    bootFixtureCore({ rules: [reply(route, () => answers.refused(400, sent))] });
    expect(await liveSave({ row: null, name: 'df', schedule: '0 3 * * *', runAs: 'user', computer: 'c-1', ...over })).toEqual({ outcome: 'failed', code });
    expect(saveRefused(((key: keyof typeof strings) => strings[key]) as Parameters<typeof saveRefused>[0], code)).toBe(strings[words]);
  });
  it('and in the Edit window', async () => {
    w.data = listed({ name: '', command: 'df -h' });
    w.answer = { outcome: 'failed', code: 'INVALID_COMMAND' };
    const d = await edit(strings['e.cmd'], 'du -s');
    expect(await within(d).findByText(strings['e.badCmd'])).toBeInTheDocument();
  });
});

const edit = async (field: string, text: string) => {
  await renderPage(page, { path: '/schedules?edit=cron%3Auser%2Fn1' });
  const d = await screen.findByRole('dialog', undefined, { timeout: 8000 });
  const box = within(d).getByRole('textbox', { name: new RegExp(`^${field}`) });
  await userEvent.clear(box);
  if (text) await userEvent.type(box, text);
  await userEvent.click(within(d).getByRole('button', { name: strings['ed.save'] }));
  await waitFor(() => expect(w.saves).toHaveLength(1));
  return d;
};

describe('an edit', () => {
  it('that empties the name saves the one the list would show, its own not counted', async () => {
    w.data = listed({ name: 'Disk', command: 'df -h' }, { name: 'du', command: 'du' });
    await edit(strings['e.name'], '');
    expect(w.saves[0]).toMatchObject({ name: 'df' });
  });
  it('that leaves only blanks for a name is the same', async () => {
    w.data = listed({ name: 'Disk', command: 'df -h' });
    await edit(strings['e.name'], '   ');
    expect(w.saves[0]).toMatchObject({ name: 'df' });
  });
  it('of an entry without a stored name leaves the name out of what is sent', async () => {
    const sent: unknown[] = [];
    bootFixtureCore({ rules: [reply(routes.edit, (r) => { sent.push(r.body); return answers.ok({}); })] });
    const row = model(listed({ name: '', command: 'df -h' })).rows.find((r) => r.key === 'cron:user/n1')!;
    await liveSave({ row, name: '', command: '', schedule: '0 4 * * *', runAs: 'user', computer: 'c-1' });
    expect(sent).toEqual([{ schedule: '0 4 * * *' }]);
  });
});
