// Vitest: Check again of a build whose Stop was not confirmed reads the build's own computer. After a switch of realm it is gone and
// that computer is not read; also when the switch came before the Stop was answered.
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearToasts, expectNoWayBack, standing, switchAway, toastButton } from '@app/testing.left';
import { CoreQueryProvider } from '@core';
import { R1, TARGET, boot, deferred } from '@core/test/env';
import { Toaster } from '@kit';
import { useBuilds, type BuildIO, type BuildLine } from './parts/Building';
import strings from './strings.en.json';

const TITLE = strings['build.stopUnknownOn'].replace('{{computer}}', 'atlas');
const LABEL = strings['build.check'];
const ask = { askId: 'a1', phase: 'running', sessionId: 's1', turnId: 't1', sentAt: 1, compId: 'c1' };
// What Stop reads of a row: its ask's turn, its computer and its name.
const LINE = {
  entry: { key: 'a1', ask, asks: [ask], legacy: false }, row: { pill: 'building' }, binding: { target: TARGET, realm: R1 }, name: 'atlas', label: 'Nightly job', step: null, stopping: false,
} as unknown as BuildLine;

function builds(stop: BuildIO['stop']) {
  const receipt = vi.fn(async () => 'unreadable' as const);
  const none = async () => 'unreadable' as const;
  const io = {
    records: () => ({ drafts: [], asks: [] }),
    reads: { session: none, receipt, transcript: none, state: none, replay: none },
    stop, discard: vi.fn(), close: vi.fn(),
  } as unknown as BuildIO;
  render(<Toaster />);
  // Not enabled: the section itself reads nothing, so every read counted here is the toast's.
  const { result } = renderHook(() => useBuilds(io, {}, false), { wrapper: CoreQueryProvider });
  return { result, receipt };
}

beforeEach(() => { boot({ realm: R1 }); });
afterEach(clearToasts);

it('a switch while the message stands takes Check again away, and nothing is read', async () => {
  const { result, receipt } = builds(async () => 'unknown');
  await act(async () => { await result.current.stop(LINE); });
  const toast = await standing(TITLE);
  expect(toastButton(LABEL)).not.toBeNull();
  switchAway();
  await expectNoWayBack(toast, LABEL);
  expect(receipt).not.toHaveBeenCalled();
});

it('a switch before the Stop is answered: the message comes without Check again', async () => {
  const answer = deferred<'unknown'>();
  const { result, receipt } = builds(() => answer.p);
  let stopped: Promise<void> = Promise.resolve();
  act(() => { stopped = result.current.stop(LINE); });
  switchAway();
  await act(async () => { answer.res('unknown'); await stopped; });
  await expectNoWayBack(await standing(TITLE), LABEL);
  expect(receipt).not.toHaveBeenCalled();
});
