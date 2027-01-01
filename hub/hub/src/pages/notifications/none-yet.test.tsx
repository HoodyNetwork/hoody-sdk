// "No notifications yet" stands only once every running computer has said what its programs reported. Until then the same place has
// the page's name, and the line above the list says who has not answered.
// drawn: which of the two sentences stands while a read hangs is decided by the page's mounted reads and their waits together
import { act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { answers, computersPage, fixtureWorld, PATIENCE, reply, type FixtureRule } from '@core';
import { renderPage, screen, waitFor } from '@app/testing';
import states from '@kit/states/Heard.strings.en.json';
import { computerNoticeRoutes } from './computerNotices';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { vi.useRealTimers(); });

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const none = answers.ok({ success: true, data: { notifications: [] } });
const open = async (rules: readonly FixtureRule[]) => {
  await renderPage(page, { state: 'empty', rules });
  // The shell reads the list of computers; the page only looks at it.
  await act(async () => { await computersPage.readFresh(undefined); });
};

it('a computer that has not answered is waited for, then named; "No notifications yet" comes with its answer', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let answer!: () => void;
  const gate = new Promise<void>((done) => { answer = done; });
  await open([reply(computerNoticeRoutes.list, async (req) => { if (req.target?.container.id === atlas.id) await gate; return none; })]);
  expect(await screen.findByText(states.reading, undefined, { timeout: 8_000 })).toBeInTheDocument();
  expect(screen.queryByText(strings.noneAtAll)).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE));
  expect(await screen.findByText(states.missing.replace('{{names}}', atlas.name))).toBeInTheDocument();
  expect(screen.queryByText(strings.noneAtAll)).toBeNull();
  await act(async () => { answer(); await gate; });
  expect(await screen.findByText(strings.noneAtAll)).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText(states.missing.replace('{{names}}', atlas.name))).toBeNull());
}, 30_000);

it.each([['at once', 0], ['after 30 seconds', 30_000]])('a read that ends %s without an answer: the computer stays named, and nothing says that there are none', async (_, ms) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await open([reply(computerNoticeRoutes.list, (req) => (req.target?.container.id === atlas.id ? answers.lost(ms) : none))]);
  // The page's name, not the sentence: the account's own list has answered by then.
  await screen.findByText(strings.noneAtAllHint, undefined, { timeout: 8_000 });
  await act(() => vi.advanceTimersByTimeAsync(ms + 5_000));
  expect(await screen.findByText(states.missing.replace('{{names}}', atlas.name))).toBeInTheDocument();
  expect(screen.queryByText(strings.noneAtAll)).toBeNull();
}, 30_000);

it('a computer that refuses the call has nothing to report, and is not named', async () => {
  await open([reply(computerNoticeRoutes.list, answers.refused(403, 'FORBIDDEN'))]);
  expect(await screen.findByText(strings.noneAtAll, undefined, { timeout: 8_000 })).toBeInTheDocument();
});
