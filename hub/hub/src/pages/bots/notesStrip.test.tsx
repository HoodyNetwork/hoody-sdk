// Vitest: the note under the Start banner for a hold another page sent links to the page that sent it (Computers when the
// hold names none, which Computers and Board holds do today) and offers no Dismiss; our own hold's Dismiss frees the hold
// that was shown when its dialog opened. A hidden sender page gets no link: that is the kit HeldFromLink's own test.
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CoreQueryProvider, bootFixtureCore, computerLifecycleRoute, containersRoute, heldChanges, reply } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStartComputer, type Computer, type StartHold } from './data';
import { ComputerNotesStrip } from './view';
import strings from './strings.en.json';

const C1 = 'aaaaaaaaaaaaaaaaaaaaaac1';
const computer: Computer = { id: C1, name: 'atlas', server: 'n1', flag: 'SG', state: 'stopped', listState: 'ok', suspended: 0, hasMore: false };
const hold = (over: Partial<StartHold>): StartHold => ({ computerId: C1, op: 'stop', ours: false, hold: 'h1', from: null, ...over });

const strip = (holds: StartHold[], onDismissStart: (s: { computerId: string; hold: string }) => void = () => undefined) => (
  <ComputerNotesStrip computers={[]} allComputers={[computer]} holds={holds} onRetry={() => undefined} onResume={() => undefined} resuming={false} starting={false} onCheckStart={() => undefined} onDismissStart={onDismissStart} />
);

describe('ComputerNotesStrip', () => {
  it('a hold that names no sender page links to Computers, read-only', () => {
    render(strip([hold({})]));
    expect(screen.getByText(strings['start.elsewhereLink']).closest('a')?.getAttribute('href')).toBe('/computers');
    expect(screen.queryByRole('button', { name: /^(?:close|stop tracking…|hide this note)$/i })).toBeNull();
  });

  it('a hold another page sent links to that page and words a foreign Stop neutrally', () => {
    render(strip([hold({ from: { page: 'board', path: '/board' } })]));
    expect(screen.getByText(strings['start.elsewhereLink']).closest('a')?.getAttribute('href')).toBe('/board');
    expect(screen.getByText(strings['start.heldTitleOther'].replace('{{name}}', 'atlas'))).toBeInTheDocument();
  });
});

describe('ComputerNotesStrip Dismiss of our own hold', () => {
  beforeEach(() => {
    bootFixtureCore({
      rules: [
        reply(containersRoute, () => ({ body: { data: { computers: [{ id: C1, status: 'stopped' }] } } })),
        reply(computerLifecycleRoute, () => ({ status: 502, body: {} })),
      ],
    });
  });

  it('passes the hold shown when the dialog opened, and frees it', async () => {
    const hook = renderHook(() => useStartComputer(), { wrapper: CoreQueryProvider });
    await act(async () => {
      await hook.result.current.run({ computerId: C1 });
    });
    const own = hook.result.current.holds[0];
    expect(own?.ours).toBe(true);
    const seen: Array<{ computerId: string; hold: string }> = [];
    render(
      strip(hook.result.current.holds, (shown) => {
        seen.push(shown);
        void hook.result.current.dismiss(shown);
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['start.dismissGo'] }));
    expect(seen).toEqual([{ computerId: C1, hold: own?.hold }]);
    await waitFor(() => expect(heldChanges('computer.lifecycle')).toHaveLength(0));
  });
});

describe('ComputerNotesStrip: the Stop tracking warning follows its hold', () => {
  const own = (token: string) => hold({ op: 'start', ours: true, hold: token });
  const open = async (onDismiss: (s: { computerId: string; hold: string }) => void) => {
    const view = render(strip([own('h1')], onDismiss));
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    return view;
  };

  it('another hold of the computer in its place closes the warning, and nothing is dismissed', async () => {
    const seen: unknown[] = [];
    const view = await open((s) => seen.push(s));
    // The same hold drawn again keeps the warning.
    view.rerender(strip([own('h1')], (s) => seen.push(s)));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    view.rerender(strip([own('h2')], (s) => seen.push(s)));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(seen).toEqual([]);
  });

  it('a hold that settled takes its warning with it', async () => {
    const seen: unknown[] = [];
    const view = await open((s) => seen.push(s));
    view.rerender(strip([], (s) => seen.push(s)));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(seen).toEqual([]);
  });
});

describe('ComputerNotesStrip: the Resume warning follows the sends it showed', () => {
  const resumed = (tokens: string[], outcome: 'pending' | 'idle', onDismiss: (rows: unknown) => void) => ({
    outcome, computerId: C1, held: () => tokens.map((t) => ({ identity: { computerId: C1 }, hold: t })), onCheck: () => undefined, onDismiss, onClose: () => undefined,
  });
  const strip2 = (r: ReturnType<typeof resumed>) => (
    <ComputerNotesStrip computers={[]} allComputers={[computer]} holds={[]} onRetry={() => undefined} onResume={() => undefined} resuming={false} resumed={r as never} starting={false} onCheckStart={() => undefined} onDismissStart={() => undefined} />
  );
  const open = async (seen: unknown[]) => {
    const view = render(strip2(resumed(['r1'], 'pending', (rows) => seen.push(rows))));
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    // The same sends read again keep the warning.
    view.rerender(strip2(resumed(['r1'], 'pending', (rows) => seen.push(rows))));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    return view;
  };

  it('another send held in their place closes the warning, and nothing is dismissed', async () => {
    const seen: unknown[] = [];
    const view = await open(seen);
    view.rerender(strip2(resumed(['r2'], 'pending', (rows) => seen.push(rows))));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(seen).toEqual([]);
  });

  it('a Resume that settled takes its warning with it', async () => {
    const seen: unknown[] = [];
    const view = await open(seen);
    view.rerender(strip2(resumed([], 'idle', (rows) => seen.push(rows))));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(seen).toEqual([]);
  });
});
