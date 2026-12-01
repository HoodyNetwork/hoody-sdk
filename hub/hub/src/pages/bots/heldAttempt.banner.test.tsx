// Vitest: a Bot change's Stop tracking question belongs to the held sends it was opened for (heldAttempt). Another send
// held in their place closes the question and frees nothing; the same sends read again keep it. The same holds for the
// "Waiting for you" card's decision that may have gone through.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import kitStates from '@kit/states/strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';
import kit from '@kit/strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import { heldAttempt, type BotView, type Change, type Gate, type HeldSend, type SavedSettings, type SettingsPatch } from './data';
import { AutoApproveNote } from './parts/AutoApprove';
import { GateCard } from './parts/GateCard';

type Save = Change<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>;
const saveHolding = (rows: () => ReadonlyArray<HeldSend>, dismiss: () => void): Save =>
  ({ outcome: 'pending', running: false, held: rows, dismiss, readBack: () => Promise.resolve(false) }) as unknown as Save;

describe('heldAttempt', () => {
  it('names the held sends by their tokens, the same across reads, undefined without holds', () => {
    const rows = [{ identity: { computerId: 'c1' }, hold: 'h1' }, { identity: { computerId: 'c1' }, hold: 'h2' }];
    expect(heldAttempt({ held: () => rows })).toBe('h1 h2');
    expect(heldAttempt({ held: () => [...rows] })).toBe(heldAttempt({ held: () => rows }));
    expect(heldAttempt({ held: () => undefined })).toBeUndefined();
  });
});

describe('Bots: the Stop tracking question follows its held sends', () => {
  it('another send held in their place closes the open question and frees nothing', async () => {
    const dismiss = vi.fn();
    const { rerender } = render(<AutoApproveNote save={saveHolding(() => [{ identity: null, hold: 'a#1' }], dismiss)} />);
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // The same send read again (a new list, the same token): the question stays.
    rerender(<AutoApproveNote save={saveHolding(() => [{ identity: null, hold: 'a#1' }], dismiss)} />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<AutoApproveNote save={saveHolding(() => [{ identity: null, hold: 'a#2' }], dismiss)} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('confirmed for the sends it was opened for, it stops tracking them', async () => {
    const dismiss = vi.fn();
    render(<AutoApproveNote save={saveHolding(() => [{ identity: null, hold: 'a#1' }], dismiss)} />);
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});

type Decide = Change<{ replayed: boolean }, { approve: boolean; reason?: string; answer?: string }>;
const waiting = { gate: { id: 'g1', generation: 1, type: 'confirm', summary: 'Run the release step', tool: null, advanced: null } as Gate } as unknown as BotView;
const decisionHolding = (rows: () => ReadonlyArray<HeldSend>, dismiss: () => void): Decide =>
  ({ outcome: 'pending', running: false, held: rows, dismiss, readBack: () => Promise.resolve(false), run: vi.fn() }) as unknown as Decide;

describe('Bots: the gate card\'s Stop tracking question follows its held decision', () => {
  it('another decision held in its place closes the open question and frees nothing; the same one read again keeps it', async () => {
    const dismiss = vi.fn();
    const { rerender } = render(<GateCard bot={waiting} change={decisionHolding(() => [{ identity: null, hold: 'g#1' }], dismiss)} />);
    await userEvent.click(screen.getByRole('button', { name: K['agent.dismissDecision'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<GateCard bot={waiting} change={decisionHolding(() => [{ identity: null, hold: 'g#1' }], dismiss)} />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<GateCard bot={waiting} change={decisionHolding(() => [{ identity: null, hold: 'g#2' }], dismiss)} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('confirmed for the decision it was opened for, it stops tracking it', async () => {
    const dismiss = vi.fn();
    render(<GateCard bot={waiting} change={decisionHolding(() => [{ identity: null, hold: 'g#1' }], dismiss)} />);
    await userEvent.click(screen.getByRole('button', { name: K['agent.dismissDecision'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kit['held.dismissGo'] }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
