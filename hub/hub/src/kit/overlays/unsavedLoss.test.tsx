// Unsaved changes are named to core's switch guards (a realm switch, a sign-out and the terminal's `q` ask those): by a
// LeaveGuard that leaves the question to the kit, a dirty Drawer and a dirty Dialog, all of them as one sentence, and by
// nobody once nothing is left to lose.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdLeave, switchLosses } from '@core';
import { Button } from '../controls/Button';
import { LeaveGuard } from './LeaveGuard';
import { Dialog, Drawer } from './Overlays';
import words from './strings.en.json';
import { useWordsKept } from './unsavedLoss';

const LOSS = [words.unsavedLoss];
afterEach(() => {
  cleanup();
  expect(switchLosses()).toEqual([]);
});

/** Draws `of(now)`; the returned setter draws it again with another state. */
async function draw<T extends object>(first: T, of: (now: T) => ReactElement) {
  let set!: (next: Partial<T>) => void;
  function Page() {
    const [now, setNow] = useState(first);
    set = (next) => setNow((was) => ({ ...was, ...next }));
    return of(now);
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/page'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return (next: Partial<T>) => act(async () => { set(next); });
}
const nothing = () => undefined;
/** A button in a form that saves the typed words, then switches. */
function AllRealms() {
  return <Button chip={false} onPress={useWordsKept()}>All realms</Button>;
}

describe('unsaved changes at a realm switch or a sign-out', () => {
  it('a page the kit asks for: named while they stand, not while they are being saved, nor once they are', async () => {
    const set = await draw({ active: false, saving: false }, (now) => <LeaveGuard {...now} />);
    expect(switchLosses()).toEqual([]);
    await set({ active: true });
    expect(switchLosses()).toEqual(LOSS);
    await set({ saving: true });
    expect(switchLosses()).toEqual([]);
    await set({ saving: false });
    expect(switchLosses()).toEqual(LOSS);
    await set({ active: false });
    expect(switchLosses()).toEqual([]);
  });

  it('a page with its own question: named only when it says that typed text is at risk (a broadcast that runs is not)', async () => {
    const onBlock = vi.fn();
    const set = await draw({ active: true, unsaved: false }, (now) => <LeaveGuard {...now} onBlock={onBlock} />);
    expect(switchLosses()).toEqual([]);
    await set({ unsaved: true });
    expect(switchLosses()).toEqual(LOSS);
    await set({ active: false });
    expect(switchLosses()).toEqual([]);
  });

  it('a dirty side panel, until it is closed or sends', async () => {
    const set = await draw({ isOpen: true, dirty: false, busy: false }, (now) => <Drawer resizeKey="test-loss" title="Edit" onOpenChange={nothing} {...now}>words</Drawer>);
    expect(switchLosses()).toEqual([]);
    await set({ dirty: true });
    expect(switchLosses()).toEqual(LOSS);
    await set({ busy: true });
    expect(switchLosses()).toEqual([]);
    await set({ busy: false, isOpen: false });
    expect(switchLosses()).toEqual([]);
  });

  it('a dirty dialog, and one sentence for several places at once', async () => {
    const set = await draw({ page: true, dirty: true }, (now) => <><LeaveGuard active={now.page} /><Dialog title="Rename" isOpen onOpenChange={nothing} dirty={now.dirty}>words</Dialog></>);
    expect(switchLosses()).toEqual(LOSS);
    await set({ page: false });
    expect(switchLosses()).toEqual(LOSS);
    await set({ dirty: false });
    expect(switchLosses()).toEqual([]);
  });

  it('a side panel whose words come back after the switch: not named for that switch, named again when it did not come', async () => {
    await draw({}, () => <Drawer resizeKey="test-loss-back" title="New address" isOpen dirty onOpenChange={nothing}><AllRealms /></Drawer>);
    const press = () => fireEvent.click(screen.getByRole('button', { name: 'All realms' }));
    vi.useFakeTimers();
    try {
      press();
      expect(switchLosses()).toEqual([]);
      vi.advanceTimersByTime(3_000);
      expect(switchLosses()).toEqual(LOSS);
      // Running work asks before the switch: the panel then closes with the switch, and its words do go.
      const done = holdLeave('upload');
      press();
      expect(switchLosses()).toEqual(LOSS);
      done();
    } finally {
      vi.useRealTimers();
    }
  });

  it('two forms with changes: the words of one coming back do not hide the loss of the other', async () => {
    await draw({}, () => <><LeaveGuard active /><Drawer resizeKey="test-loss-two" title="New address" isOpen dirty onOpenChange={nothing}><AllRealms /></Drawer></>);
    fireEvent.click(screen.getByRole('button', { name: 'All realms' }));
    expect(switchLosses()).toEqual(LOSS);
  });
});
