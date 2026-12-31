// Start pressed in Files: the list says "running" before the computer's programs answer. The pane says that the computer is
// starting and asks again by itself until they do, for a limited time; a computer that Files saw no start of gets no such wait.
// drawn: which of the two states shows, and when, is only on the drawn page
import { agentHomeRoute, answers, computerHandle, computerLifecycleRoute, containersRoute, fixtureWorld, queryClient, reply, resetSettling, type FixtureAnswer } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import kit from '@kit/states/strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import { START_ASK_MS, START_WAIT_MS } from '../justStarted';
import page from '../page';
import { folderRoute, rootRoute } from '../routes';
import strings from '../strings.en.json';

const WAIT = { timeout: 10_000 };
const cedar = fixtureWorld.computer('cedar'), atlas = fixtureWorld.computer('atlas');
const starting = strings['st.starting'].replace('{{name}}', 'cedar');
const away = (name: string) => kit['unreach.titleNamed'].replace('{{computer}}', name);
const proxy = (status: number, code: string): FixtureAnswer => ({ status, headers: { 'x-hoody-error-code': code }, body: { error: code, errorCode: code } });
const NOBODY = proxy(502, 'BACKEND_UNREACHABLE');

/** What answers for a folder: null, the folder itself, with one folder "music" in it. */
let instead: FixtureAnswer | null;
let on: boolean;
/** cedar has access rules of its own. */
let ruled: boolean;
let asked: number;
const folder = (body: unknown) => () => { asked += 1; return instead ?? answers.ok(body); };
const rules = [
  reply(computerLifecycleRoute, () => { on = true; return answers.ok({ status: 'success', data: {} }); }),
  reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, has_proxy_permissions: false, proxy_permissions_scope: 'none', ...(c.id === cedar.id && on ? { status: 'running' } : {}), ...(c.id === cedar.id && ruled ? { has_proxy_permissions: true, proxy_permissions_scope: 'computer' } : {}) })) } })),
  reply(agentHomeRoute, () => instead ?? answers.ok({ home: '/home/user' })),
  reply(rootRoute, folder({ paths: [{ path_type: 'Dir', name: 'music', mtime: 1_760_000_000_000, size: 0 }] })),
  reply(folderRoute, folder({ path: '/home/user', count: 1, skipped: [], entries: [{ name: 'music', is_dir: true, size: 0, modified: 1_760_000_000, type: 'dir', mode: '755' }] })),
];
const open = (c: Parameters<typeof computerHandle>[0], at: string) => renderPage(page, { path: `/files?a=${computerHandle(c)}&ap=${encodeURIComponent(at)}`, rules });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
async function start(at: string) {
  const r = await open(cedar, at);
  await userEvent.click(await screen.findByRole('button', { name: 'Start' }, WAIT));
  await waitFor(() => expect(asked).toBeGreaterThan(0), WAIT);
  await screen.findByText(starting, undefined, WAIT);
  return r;
}
async function asksNoMore(): Promise<void> {
  const before = asked;
  await pass(3 * START_ASK_MS);
  expect(asked).toBe(before);
}

// A start pressed in one test is remembered (core settling.ts): the next one would find cedar already starting, its button busy.
beforeEach(() => { resetSettling(); resetFiles(); instead = NOBODY; on = false; ruled = false; asked = 0; vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { vi.useRealTimers(); });

it('a computer that Files saw no start of shows at once that it gives no answer, and is not asked again', async () => {
  await open(atlas, '/');
  expect(await screen.findByText(away('atlas'), undefined, WAIT)).toBeVisible();
  const before = asked;
  await pass(3 * START_ASK_MS);
  expect(asked).toBe(before);
  expect(screen.getByText(away('atlas'))).toBeVisible();
}, 40_000);

it.each([['the top folder', '/', NOBODY], ['its home folder', '~', NOBODY], ['the top folder, with a plain 503', '/', answers.pending5xx(503)], ['the top folder, with no answer at all', '/', answers.lost(0)]])('%s shows by itself once the started computer answers', async (_, at, first) => {
  instead = first;
  await start(at);
  for (let i = 0; i < 2; i++) {
    const before = asked;
    await pass(START_ASK_MS);
    await waitFor(() => expect(asked).toBeGreaterThan(before), WAIT);
    expect(screen.getByText(starting)).toBeVisible();
    expect(screen.queryByText(away('cedar'))).toBeNull();
  }
  instead = null;
  await pass(START_ASK_MS);
  expect(await screen.findByText('music', undefined, WAIT)).toBeVisible();
  expect(screen.queryByText(starting)).toBeNull();
  const after = asked;
  await pass(3 * START_ASK_MS);
  expect(asked).toBe(after);
}, 60_000);

it('one that never answers says so after a while, with Try again, and is asked no more', async () => {
  await start('/');
  await pass(START_WAIT_MS);
  expect(await screen.findByText(away('cedar'), undefined, WAIT)).toBeVisible();
  expect(screen.queryByText(starting)).toBeNull();
  const before = asked;
  await pass(3 * START_ASK_MS);
  expect(asked).toBe(before);
  instead = null;
  await userEvent.click(screen.getByRole('button', { name: kit['state.retry'] }));
  expect(await screen.findByText('music', undefined, WAIT)).toBeVisible();
}, 60_000);

it('access rules that keep the Hub out show at once, and end the wait', async () => {
  ruled = true;
  await start('/');
  instead = answers.refused(403, 'FORBIDDEN');
  await pass(START_ASK_MS);
  expect(await screen.findByText(strings['pr.access'], undefined, WAIT)).toBeVisible();
  expect(screen.queryByText(starting)).toBeNull();
  await asksNoMore();
}, 40_000);

it('the pane keeps saying it while a read is out', async () => {
  await start('/');
  instead = { ...NOBODY, delayMs: 2_000 };
  const before = asked;
  await pass(START_ASK_MS + 500);
  expect(asked).toBe(before + 1);
  expect(screen.getByText(starting)).toBeVisible();
  await pass(2_000);
  expect(screen.getByText(starting)).toBeVisible();
}, 40_000);

it('a computer that is off again says so, and is not asked', async () => {
  await start('/');
  on = false;
  await act(async () => { await queryClient.invalidateQueries(); });
  expect(await screen.findByText(strings['st.stopped'].replace('{{name}}', 'cedar'), undefined, WAIT)).toBeVisible();
  await asksNoMore();
}, 40_000);

it('another computer shown meanwhile has no part in the wait', async () => {
  const r = await start('/');
  await act(async () => { r.router.history.push(`/files?a=${computerHandle(atlas)}&ap=%2F`); });
  expect(await screen.findByText(away('atlas'), undefined, WAIT)).toBeVisible();
  expect(screen.queryByText(starting)).toBeNull();
  await asksNoMore();
}, 40_000);

it('nothing is asked once the page is left', async () => {
  const r = await start('/');
  r.unmount();
  await asksNoMore();
}, 40_000);

it('a folder shown before the computer was off is read again too', async () => {
  on = true;
  instead = null;
  await open(cedar, '/');
  await screen.findByText('music', undefined, WAIT);
  on = false;
  await act(async () => { await queryClient.invalidateQueries(); });
  const press = await screen.findByRole('button', { name: 'Start' }, WAIT);
  // Longer than a listing counts as fresh.
  await pass(20_000);
  instead = NOBODY;
  asked = 0;
  await userEvent.click(press);
  await waitFor(() => expect(asked).toBe(1), WAIT);
  await pass(START_ASK_MS);
  await waitFor(() => expect(asked).toBe(2), WAIT);
  expect(screen.getByText(starting)).toBeVisible();
  expect(screen.queryByText(away('cedar'))).toBeNull();
  instead = null;
  await pass(START_ASK_MS);
  expect(await screen.findByText('music', undefined, WAIT)).toBeVisible();
}, 60_000);
