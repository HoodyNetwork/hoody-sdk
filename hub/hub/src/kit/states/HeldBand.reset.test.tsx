// Confirmation state and Check again busy state: a question whose action went away is dropped, not
// hidden (restoring the action does not reopen it), and a Check again that throws at once still leaves busy.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { HeldBand } from './HeldBand';
import { OutcomeBanner } from './States';
import strings from '../strings.en.json';
import stateStrings from './strings.en.json';

const TEXT = 'A snapshot named nightly may already have been taken.';

describe('HeldBand', () => {
  it('drops an open question when the hold becomes read-only; it stays closed when the band is its own again', async () => {
    const { rerender } = render(<HeldBand text={TEXT} readOnly={false} onCheck={() => {}} onDismiss={() => {}} overlayId="t-held" />);
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<HeldBand text={TEXT} readOnly onCheck={() => {}} onDismiss={() => {}} overlayId="t-held" />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(<HeldBand text={TEXT} readOnly={false} onCheck={() => {}} onDismiss={() => {}} overlayId="t-held" />);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a Check again that throws at once leaves its busy state (a second press reads again)', async () => {
    let calls = 0;
    const onCheck = () => {
      calls++;
      throw new Error('read refused before sending');
    };
    render(<HeldBand text={TEXT} readOnly={false} onCheck={onCheck} onDismiss={() => {}} overlayId="t-held" />);
    const check = screen.getByRole('button', { name: strings['outcome.pending.check'] });
    await userEvent.click(check).catch(() => undefined);
    expect(calls).toBe(1);
    // Busy refuses presses: a button stuck busy would never call the check again.
    await waitFor(async () => {
      await userEvent.click(check).catch(() => undefined);
      expect(calls).toBe(2);
    });
  });
});

describe('OutcomeBanner', () => {
  it('drops an open Stop tracking question when its warning goes; it stays closed when the warning is back', async () => {
    const { rerender } = render(<OutcomeBanner kind="pending" onCheck={() => {}} onDismiss={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: stateStrings['err.stopTracking'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<OutcomeBanner kind="pending" onCheck={() => {}} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(<OutcomeBanner kind="pending" onCheck={() => {}} onDismiss={() => {}} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('HeldBand: Stop tracking while the send is out', () => {
  it('drops an open question when the hold goes in flight; it never confirms and stays closed after', async () => {
    let dismissed = 0;
    const band = (inFlight: boolean) => <HeldBand text={TEXT} readOnly={false} inFlight={inFlight} onCheck={() => {}} onDismiss={() => { dismissed++; }} overlayId="t-held" />;
    const { rerender } = render(band(false));
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(band(true));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(band(false));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(dismissed).toBe(0);
  });
});

describe('OutcomeBanner: the question belongs to the outcome that opened it', () => {
  it('another pending outcome in its place is never dismissed by the earlier question', async () => {
    const calls: string[] = [];
    const { rerender } = render(<OutcomeBanner kind="pending" onCheck={() => {}} onDismiss={() => calls.push('A')} />);
    await userEvent.click(screen.getByRole('button', { name: stateStrings['err.stopTracking'] }));
    const dialog = screen.getByRole('alertdialog');
    rerender(<OutcomeBanner kind="pending" onCheck={() => {}} onDismiss={() => calls.push('B')} />);
    await userEvent.click(within(dialog).getByRole('button', { name: stateStrings['outcome.pending.dismissConfirm'] }));
    expect(calls).toEqual(['A']);
  });

  it('with the attempt named, another attempt in its place closes the question and nothing is dismissed', async () => {
    const calls: string[] = [];
    const { rerender } = render(<OutcomeBanner kind="pending" attempt="a" onCheck={() => {}} onDismiss={() => calls.push('A')} />);
    await userEvent.click(screen.getByRole('button', { name: stateStrings['err.stopTracking'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<OutcomeBanner kind="pending" attempt="b" onCheck={() => {}} onDismiss={() => calls.push('B')} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(calls).toEqual([]);
  });

  it("an attempt named by its record: a new record closes the question; the same record redrawn keeps it", async () => {
    const calls: string[] = [];
    const a = { id: 'a' };
    const { rerender } = render(<OutcomeBanner kind="pending" attempt={a} onCheck={() => {}} onDismiss={() => calls.push('A')} />);
    await userEvent.click(screen.getByRole('button', { name: stateStrings['err.stopTracking'] }));
    rerender(<OutcomeBanner kind="pending" attempt={a} checking onCheck={() => {}} onDismiss={() => calls.push('A')} />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(<OutcomeBanner kind="pending" attempt={{ id: 'a' }} onCheck={() => {}} onDismiss={() => calls.push('B')} />);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(calls).toEqual([]);
  });

  it('the same attempt redrawn keeps the question, and its confirm stops tracking it', async () => {
    const calls: string[] = [];
    const { rerender } = render(<OutcomeBanner kind="pending" attempt="a" onCheck={() => {}} onDismiss={() => calls.push('A1')} />);
    await userEvent.click(screen.getByRole('button', { name: stateStrings['err.stopTracking'] }));
    rerender(<OutcomeBanner kind="pending" attempt="a" checking onCheck={() => {}} onDismiss={() => calls.push('A2')} />);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: stateStrings['outcome.pending.dismissConfirm'] }));
    expect(calls).toEqual(['A1']);
  });
});

describe('HeldBand: the question belongs to the hold it was opened for', () => {
  const band = (hold: string, log: string[], word: string) => (
    <HeldBand text={TEXT} readOnly={false} attempt={hold} onCheck={() => {}} onDismiss={() => { log.push(word); }} overlayId="t-held" />
  );

  it('with the hold named, another hold in its place closes the question and nothing is dismissed', async () => {
    const calls: string[] = [];
    const { rerender } = render(band('inc1#a', calls, 'A'));
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    rerender(band('inc1#b', calls, 'B'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    // It never comes back on its own when the first hold is shown again.
    rerender(band('inc1#a', calls, 'A'));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('the same hold redrawn keeps the question, and its confirm stops tracking it once', async () => {
    const calls: string[] = [];
    const { rerender } = render(band('inc1#a', calls, 'A1'));
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    rerender(band('inc1#a', calls, 'A2'));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['held.dismissGo'] }));
    expect(calls).toEqual(['A1']);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
