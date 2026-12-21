// Vitest: an ActionBar action that turns disabled under the focus keeps the focus. The web draws a disabled action that
// says why as a ReasonButton, a new element, and the bar's focus follow (as InlineActions') moves the focus onto it. The
// terminal bar draws one Button in both states (ActionBar.focus.term.test.tsx).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement, type ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { CONTENT_CONTAINER } from '../../media';
import { ActionBar } from './ActionBar';

async function show(ui: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

afterEach(() => {
  document.getElementById('hub-main')?.remove();
});

/** A marked `content` container wide enough that the bar folds nothing. */
function Region({ children }: { children: ReactNode }) {
  return (
    <div {...{ [CONTENT_CONTAINER]: '' }} ref={(el) => { if (el) Object.defineProperty(el, 'clientWidth', { configurable: true, value: 1200 }); }}>
      {children}
    </div>
  );
}

const WHY = 'Waiting for the snapshot to finish.';

function Snapshots() {
  const [sending, setSending] = useState(false);
  return (
    <Region>
      <ActionBar
        label="Snapshots"
        primary={{ id: 'restore', label: 'Restore', onPress: () => setSending(false) }}
        secondary={[{ id: 'take', label: 'Take a snapshot', onPress: () => setSending(true), ...(sending ? { disabledReason: WHY } : {}) }]}
      />
    </Region>
  );
}

it('a focused action that goes away is forgotten: when it comes back it does not take the focus from where the person went', async () => {
  let setShown: (on: boolean) => void = () => {};
  function Host() {
    const [on, set] = useState(true);
    setShown = set;
    return (
      <Region>
        <input aria-label="Note" />
        <ActionBar label="Run" secondary={on ? [{ id: 'start', label: 'Start', onPress: () => {} }] : [{ id: 'stop', label: 'Stop', onPress: () => {} }]} />
      </Region>
    );
  }
  await show(() => <Host />);
  act(() => screen.getByRole('button', { name: 'Start' }).focus());
  act(() => setShown(false));
  // The person goes on: into the note and out of it (the focus ends on the page).
  const note = screen.getByRole('textbox', { name: 'Note' });
  act(() => note.focus());
  act(() => note.blur());
  expect(document.activeElement).toBe(document.body);
  act(() => setShown(true));
  expect(screen.getByRole('button', { name: 'Start' })).not.toHaveFocus();
});

it('a bar whose one action goes (the bar draws nothing) forgets it too: when it comes back it does not take the focus', async () => {
  let setShown: (on: boolean) => void = () => {};
  function Host() {
    const [on, set] = useState(true);
    setShown = set;
    return (
      <Region>
        <input aria-label="Note" />
        <ActionBar label="Run" secondary={on ? [{ id: 'start', label: 'Start', onPress: () => {} }] : undefined} />
      </Region>
    );
  }
  await show(() => <Host />);
  act(() => screen.getByRole('button', { name: 'Start' }).focus());
  act(() => setShown(false));
  expect(screen.queryByRole('group', { name: 'Run' })).toBeNull();
  const note = screen.getByRole('textbox', { name: 'Note' });
  act(() => note.focus());
  act(() => note.blur());
  expect(document.activeElement).toBe(document.body);
  act(() => setShown(true));
  expect(screen.getByRole('button', { name: 'Start' })).not.toHaveFocus();
});

it('a pressed action that turns disabled keeps the focus; a press elsewhere keeps its own', async () => {
  await show(() => <Snapshots />);
  await userEvent.click(screen.getByRole('button', { name: 'Take a snapshot' }));
  const take = screen.getByRole('button', { name: 'Take a snapshot' });
  expect(take).toHaveAttribute('aria-disabled', 'true');
  expect(document.activeElement).toBe(take);
  // Restore draws it enabled again; the focus stays on Restore, where the person put it.
  const restore = screen.getByRole('button', { name: 'Restore' });
  await userEvent.click(restore);
  expect(screen.getByRole('button', { name: 'Take a snapshot' })).not.toHaveAttribute('aria-disabled');
  expect(document.activeElement).toBe(restore);
});
