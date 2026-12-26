// Make it live did not go out, the page is reloaded, Try again is pressed. The code was in the page only, so the draft is empty
// now, and the computer finds nothing wrong with an empty file: nothing is sent. A script written by hand leads to the Write
// step, and goes live once it is written again; the assistant's work is gone, and the step says so. A schedule set again after
// the reload puts the Hub's own line in the file, which is no code either.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ writes: [] as string[], checked: 0 }));
vi.mock('../data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./flowfix');
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1')]),
    useScriptsTarget: () => fx.targetOf(fx.shown.id),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBoundSends: () => ({
      shown: true,
      validate: async () => { io.checked += 1; return { outcome: 'done', data: { publishable: true, results: { dependencies: {} } } }; },
      resolve: async () => ({ outcome: 'done', data: { matched: false } }),
      write: async (v: { content: string }) => { io.writes.push(v.content); return { outcome: 'done', data: { revision: 'r1' } }; },
      instantiate: async () => ({ outcome: 'pending' }),
      exists: async () => false,
      clock: async () => 1000,
    }),
  };
});

import { fixtureWorld, type DraftRecord } from '@core';
import { pathFor } from '../logic';
import page from '../page';
import strings from '../strings.en.json';
import { clearDrafts } from './draft';
import { ATLAS, clearScriptStore, shown } from './flowfix';
import { beginDeploy, markDeploy, nextAttempt, openRecord, readDraftRecord } from './records';

const SLOW = { timeout: 14000 };
const ID = 'rstrdrafta';
const OP = 'd'.repeat(32);
const HOME = { target: { project: { id: fixtureWorld.computers.find((c) => c.id === ATLAS)!.project_id }, container: { id: ATLAS } }, realm: 'global', owner: 'fp1', exec: 1 };
const rec = () => readDraftRecord(ID) as DraftRecord;
const settle = () => act(async () => { await new Promise((f) => setTimeout(f, 300)); });

beforeEach(async () => { clearDrafts(); shown.id = ATLAS; await clearScriptStore(); io.writes.length = 0; io.checked = 0; });

/** The page after the reload: this tab holds no draft, only the stored record of a send that did not go out. */
async function reloaded(mode: 'write' | 'ai') {
  const r = await renderPage(page, { state: 'many', path: '/scripts' });
  await screen.findByRole('heading', { level: 1 }, SLOW);
  expect((await openRecord(ID, mode, HOME as never)).ok).toBe(true);
  if (mode === 'ai') expect((await nextAttempt(rec(), false)).ok).toBe(true);
  expect((await beginDeploy(rec(), { kind: 'write', path: pathFor('/notes')!, opId: OP, sentAfter: 1000, attempt: rec().current })).ok).toBe(true);
  expect((await markDeploy(rec(), OP, 'didnt')).ok).toBe(true);
  await act(async () => { r.router.history.push(`/scripts/new/${ID}`); });
  await screen.findByRole('button', { name: strings['flow.live.act.tryAgain'] }, SLOW);
  // The page checks the empty text by itself: the send must not take that for a checked script.
  await waitFor(() => expect(io.checked).toBeGreaterThan(0));
  await settle();
  return r;
}
const tryAgain = async () => userEvent.click(await screen.findByRole('button', { name: strings['flow.live.act.tryAgain'] }, SLOW));

it('a script written by hand: Try again after a reload puts nothing empty live, and leads to writing it again', async () => {
  await reloaded('write');
  await tryAgain();
  expect(await screen.findByText(strings['flow.write.missing'], undefined, SLOW)).toBeInTheDocument();
  expect(io.writes).toEqual([]);
  expect(screen.queryByText(strings['flow.live.done'])).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: strings['flow.write.title'] }));
  const code = await screen.findByRole('textbox', { name: strings['new.code'] }, SLOW);
  await userEvent.clear(code);
  await userEvent.type(code, 'export default 7');
  const next = () => userEvent.click(screen.getByRole('button', { name: strings['flow.continue'] }));
  // A draft restored after a reload passes Where once more (its address is confirmed there) before Check.
  await next();
  const address = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
  await userEvent.clear(address);
  await userEvent.type(address, '/notes');
  await next();
  expect(await screen.findByRole('textbox', { name: strings['new.code'] }, SLOW)).toHaveValue('export default 7');
  await next();
  await screen.findByText(strings['flow.check.ready'], undefined, SLOW);
  await next();
  await tryAgain();
  await waitFor(() => expect(io.writes).toEqual(['export default 7']), SLOW);
}, 40_000);

it('a script the assistant built: Try again after a reload puts nothing empty live, and says its work is gone', async () => {
  await reloaded('ai');
  await tryAgain();
  expect(await screen.findByText(strings['build.discardBody'], undefined, SLOW)).toBeInTheDocument();
  expect(screen.queryByText(strings['review.checkFirst'])).toBeNull();
  expect(screen.getByRole('button', { name: strings['flow.live.discard'] })).toBeInTheDocument();
  expect(io.writes).toEqual([]);
  expect(screen.queryByText(strings['flow.live.done'])).toBeNull();
});

it('a schedule set again after the reload: a file with only the schedule line is not put live', async () => {
  const r = await reloaded('write');
  await act(async () => { r.router.history.push(`/scripts/new/${ID}?step=where`); });
  await userEvent.click(await screen.findByRole('radio', { name: new RegExp(strings['flow.where.alsoSchedule']) }, SLOW));
  await settle();
  const before = io.checked;
  await act(async () => { r.router.history.push(`/scripts/new/${ID}?step=live`); });
  await screen.findByRole('button', { name: strings['flow.live.act.tryAgain'] }, SLOW);
  await waitFor(() => expect(io.checked).toBeGreaterThan(before), SLOW);
  await settle();
  await tryAgain();
  expect(await screen.findByText(strings['flow.write.missing'], undefined, SLOW)).toBeInTheDocument();
  expect(io.writes).toEqual([]);
});
