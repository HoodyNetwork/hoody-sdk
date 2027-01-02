// drawn: whether a report was on the screen is known only to the open page: its tab, its messages and the marks in the list of all Bots.
// A scheduled run ended while nobody looked: its Bot carries a mark in words. Opening the Bot's messages tells the agent, once, and
// the mark is gone at once; another tab of the Bot shows no report, so nothing is told.
import { act, renderPage, screen, waitFor } from '@app/testing';
import { answers, localSetting, reply, resetReportsSeen, versionRoute, type FixtureRule } from '@core';
import { LOOK_MS } from '@kit/endShown';
import { configure } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { registerTargets, ROUTES } from './data';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import W from './reports.strings.en.json';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
beforeAll(async () => { configure({ asyncUtilTimeout: 5 * LOOK_MS }); await import('./view'); }, 30000);
afterEach(resetReportsSeen);
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));

const open = async (path: string, answer: () => ReturnType<typeof answers.ok> | ReturnType<typeof answers.refused> = () => answers.ok({ cleared: true }), more: FixtureRule[] = []) => {
  const sent: unknown[] = [];
  registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
  drawn = await renderPage(page, { state: 'unseenReports', path, rules: [...more, reply(ROUTES.seen, (req) => { sent.push({ path: req.path, query: req.query, body: req.body }); return answer(); })] });
  await screen.findAllByText(/^(Chief|Support|Digest)$/);
  return sent;
};
const REPORTS_ONLY = reply(versionRoute, answers.ok({ capabilities: [{ name: 'bot_unseen_report', supported: true, available: true }] }));
let drawn: Awaited<ReturnType<typeof renderPage>>;
/** The places that say this word: a failed run's own, or the dot's for who cannot see it. */
const marks = (word: string) => screen.queryAllByText((said) => said.replace(/^, /, '') === word);

/** Longer than an end has to stand on the screen to count as seen. */
const lookedLongEnough = async () => { const from = performance.now(); await waitFor(() => { expect(performance.now() - from).toBeGreaterThan(2 * LOOK_MS); }, { interval: LOOK_MS / 2 }); };

/** From the open Bot to the list of all Bots, where the marks stand: this many Bots still have a new report. */
const marksLeft = async (n: number) => {
  await act(async () => { await drawn.router.navigate({ href: ALL_BOTS }); });
  await screen.findByRole('table');
  await waitFor(() => { expect(marks(W.new)).toHaveLength(n); });
};

it('every Bot with a report says so in words, whatever else it does; a failed run is called that', async () => {
  const sent = await open(ALL_BOTS);
  expect(await screen.findAllByText(W.failed)).toHaveLength(1);
  expect(marks(W.new)).toHaveLength(3);
  expect(sent).toEqual([]);
}, 60000);

it('a Bot that has written says so, and its open chat tells the agent up to its newest row', async () => {
  let sent = await open(ALL_BOTS);
  await waitFor(() => { expect(marks(W.message)).toHaveLength(1); });
  expect(sent).toEqual([]);
  drawn.unmount();
  sent = await open(`/bots?sel=${encodeURIComponent(CHIEF.replace('chief', 'digest'))}`);
  await waitFor(() => { expect(sent).toHaveLength(1); });
  expect(sent[0]).toMatchObject({ body: { seq: 504 } });
  await marksLeft(3);
  expect(marks(W.message)).toHaveLength(0);
}, 60000);

it('an answer that was read as it came is told too, though no list names it: the newest row, not the report\'s', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}`);
  // Up to the report first where the agent's abilities are known later than its rows; the last word is the newest row.
  await waitFor(() => { expect(sent.at(-1)).toMatchObject({ body: { seq: 113 } }); });
}, 60000);

it('its messages on the screen: an agent that counts reports only is told once, up to that row, and the mark goes', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}`, undefined, [REPORTS_ONLY]);
  await waitFor(() => { expect(sent).toHaveLength(1); });
  expect(sent[0]).toMatchObject({ query: { expect_uid: '0192f3a0-7c11-7592-8b1d-5c0a9e3f4d05' }, body: { seq: 112 } });
  expect(String((sent[0] as { path: string }).path)).toMatch(/\/bots\/chief\/seen$/);
  await marksLeft(2);
  expect(sent).toHaveLength(1);
}, 60000);

it('a refusal costs the person nothing: the mark stays gone and no error is shown', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}`, () => answers.refused(500, 'SERVER_ERROR'));
  await waitFor(() => { expect(sent.length).toBeGreaterThan(0); });
  expect(screen.queryByRole('alert')).toBeNull();
  await marksLeft(2);
  expect(screen.queryByRole('alert')).toBeNull();
}, 60000);

it('another tab of the Bot shows no report: nothing is told, the mark stays', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}&tab=work`);
  await waitFor(() => { expect(document.querySelector('[data-bot-pane]')).not.toBeNull(); });
  await marksLeft(3);
  expect(sent).toEqual([]);
}, 60000);

it('a replacement Bot keeps its mark', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}`, () => answers.refused(412, 'bot_changed'));
  await waitFor(() => { expect(sent).toHaveLength(1); });
  await marksLeft(3);
}, 60000);

it('a task over Messages leaves the report unread', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}&wsel=sess-a1`);
  await screen.findByRole('dialog');
  await marksLeft(3);
  expect(sent).toEqual([]);
}, 60000);

it('a drawer over Messages leaves it unread, also with an agent that counts messages', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}&settings=model`);
  await screen.findByRole('dialog');
  await lookedLongEnough();
  expect(sent).toEqual([]);
}, 60000);

it('later messages alone do not clear a missing row', async () => {
  const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF.replace('chief', 'support'))}`);
  await screen.findByRole('list', { name: strings['activity.title'] });
  await marksLeft(3);
  expect(sent).toEqual([]);
}, 60000);

it('a hidden tab waits until the person comes back', async () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  try {
    const sent = await open(`/bots?sel=${encodeURIComponent(CHIEF)}`);
    await screen.findByRole('list', { name: strings['activity.title'] });
    expect(sent).toEqual([]);
    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(sent).toHaveLength(1));
  } finally {
    visibility.mockRestore();
  }
}, 60000);

it('List keeps the report beside the name in the table', async () => {
  await open(ALL_BOTS);
  await act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
  await waitFor(() => expect(screen.getByText('Chief').closest('tr')).toHaveTextContent(W.new));
  expect(screen.getByText('Scout').closest('tr')).toHaveTextContent(W.failed);
}, 60000);

it('a press on the mark says what the report is about, and does not open the Bot', async () => {
  const sent = await open(ALL_BOTS);
  await act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
  const press = await screen.findByRole('button', { name: W.failed });
  press.focus();
  expect(press).toHaveFocus();
  act(() => press.click());
  expect(await screen.findByText('Nightly deploy check · The app did not answer, so the check could not run.')).toBeVisible();
  expect(sent).toEqual([]);
  expect(marks(W.new)).toHaveLength(3);
}, 60000);
