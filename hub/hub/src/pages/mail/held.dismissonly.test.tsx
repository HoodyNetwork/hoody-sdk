// A held mail write no read can prove (`HeldWrites dismissOnly`: a test call, an emptied trash, a batch, a cancel, a
// removal) is freed only by the warned Stop tracking (hub/AGENTS.md "Unknown outcome": "only the warned Dismiss"): the
// band asks "Stop tracking this?" first and frees nothing until the person confirms, and waits while a read of the
// change is out. It was a plain Band whose dismiss freed the hold on one press, with no question and no wait.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { HeldRow } from '@core';
import kit from '@kit/strings.en.json';
import type { Write } from './data';
import { HeldWrites } from './parts/common';
import strings from './strings.en.json';

const TEXT = 'A test call to this hook may have gone through.';
const ROW: HeldRow = { hold: 'h1', at: 1, identity: null, target: null, account: 'u1', by: 'self' };

function fakeWrite(checking = false) {
  const stopped: HeldRow[] = [];
  let checks = 0;
  const write = {
    held: [ROW],
    checking,
    running: false,
    lastCheck: null,
    lastResource: null,
    run: async () => ({}) as never,
    check: async () => { checks++; return false; },
    clearCheck: () => undefined,
    stop: async (row: HeldRow) => { stopped.push(row); },
  } as unknown as Write<never>;
  return { write, stopped, checks: () => checks };
}

const sentence = strings['held.noCheckThen'].replace('{{text}}', TEXT);

describe('HeldWrites dismissOnly: the warned Stop tracking', () => {
  it('says no read can check it, offers no Check again, and frees the shown hold only after the question', async () => {
    const f = fakeWrite();
    render(<HeldWrites write={f.write} text={TEXT} dismissOnly />);
    expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: kit['held.dismiss'] }));
    const ask = await screen.findByRole('alertdialog');
    expect(f.stopped).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: kit['held.dismissGo'] }));
    await waitFor(() => expect(f.stopped).toEqual([ROW]));
    expect(f.checks()).toBe(0);
  });

  it('closing the question frees nothing', async () => {
    const f = fakeWrite();
    render(<HeldWrites write={f.write} text={TEXT} dismissOnly />);
    await userEvent.click(screen.getByRole('button', { name: kit['held.dismiss'] }));
    await screen.findByRole('alertdialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(f.stopped).toEqual([]);
  });

  // `inFlight` is the write's `checking`: a read of this change (a Check again) is out, which is what this state is. It
  // does not track an out-going send, which the band never sees (the same `inFlight` the band without dismissOnly had).
  it('while a read of this change is out (checking), Stop tracking waits and says why', async () => {
    const f = fakeWrite(true);
    render(<HeldWrites write={f.write} text={TEXT} dismissOnly />);
    const stop = screen.getByRole('button', { name: kit['held.dismiss'] });
    expect(stop).toHaveAttribute('aria-disabled', 'true');
    expect(stop).toHaveAccessibleDescription(kit['held.inFlight']);
    await userEvent.click(stop).catch(() => undefined);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(f.stopped).toEqual([]);
  });

  it('without dismissOnly the band keeps Check again and its own text', async () => {
    const f = fakeWrite();
    render(<HeldWrites write={f.write} text={TEXT} />);
    expect(screen.getByText(TEXT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
    await waitFor(() => expect(f.checks()).toBe(1));
  });
});
