// Vitest: the schedule editor's rules.
// - The draft is bound to the row as it was when the editor opened: a poll that brings a newer revision (someone else's
//   rename) never lets the old draft be saved over it with the new revision; the editor says so and Save stays off.
//   A row opened without a revision counts as changed when a read gives it one or reads its schedule or name differently.
// - An unnamed entry opens with an empty name, so changing only its time never gives it one (its label is the command's
//   basename, shown only).
// - With the computer's offset unknown, the preview is not computed as if the computer ran on UTC and labelled as the
//   computer's clock: the kit is asked, and the times are labelled as yours.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import { model, type RawCronEntry, type RawSchedules, type SchedRow } from './logic';
import { Editor, type EditorProps } from './parts/Editor';
import strings from './strings.en.json';

const describeKit = vi.hoisted(() => vi.fn(async (_expr: string) => ({ next: [Date.parse('2026-01-16T06:00:00Z')] }) as { next: number[] } | null));
vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), useDescribe: () => describeKit }));

afterEach(() => {
  cleanup();
  describeKit.mockClear();
});

const NOW = Date.parse('2026-01-15T06:00:00Z');
function rowOf(e: Partial<RawCronEntry>): SchedRow {
  const none = { state: 'ok' as const, complete: true, items: [] };
  const raw: RawSchedules = {
    now: NOW, utcOffset: 0, exec: none, curl: none, loop: { ...none, caps: {} }, programsRunning: 0,
    cron: { state: 'ok', complete: true, hand: [], caps: { runs: true }, items: [{ user: 'user', id: 'e1', command: 'x', schedule: '0 8 * * *', enabled: true, ...e } as RawCronEntry] },
  };
  return model(raw).rows[0] as SchedRow;
}
const props = (target: EditorProps['target'], over: Partial<EditorProps> = {}): EditorProps => ({
  target, now: NOW, zone: { offset: 0, mine: 'UTC' }, busy: false, outcome: undefined, checking: false, onSave: vi.fn(), onClose: vi.fn(), ...over,
});

describe('editor: bound to the revision it opened', () => {
  it('a poll with a newer revision does not let the old draft save over it', async () => {
    const onSave = vi.fn();
    const first = rowOf({ name: 'Nightly', revision: 'r1' });
    const { rerender } = render(<Editor {...props(first, { onSave })} />);
    const dialog = screen.getByRole('dialog');
    // The draft is dirty against what was opened.
    await userEvent.type(within(dialog).getByLabelText(strings['e.name']), ' 2');
    // Someone else renamed it: the poll brings the same entry at a newer revision.
    rerender(<Editor {...props(rowOf({ name: 'Renamed elsewhere', revision: 'r2' }), { onSave })} />);
    expect(await within(dialog).findByText(strings['ed.changed'])).toBeInTheDocument();
    const save = within(dialog).getByRole('button', { name: strings['ed.save'] });
    await userEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
    // The name field still holds the draft, not the new name.
    expect(within(dialog).getByLabelText(strings['e.name'])).toHaveValue('Nightly 2');
  });

  it('without a newer revision, Save sends the row it opened (its revision)', async () => {
    const onSave = vi.fn();
    const first = rowOf({ name: 'Nightly', revision: 'r1' });
    const { rerender } = render(<Editor {...props(first, { onSave })} />);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(strings['e.name']), ' 2');
    rerender(<Editor {...props(rowOf({ name: 'Nightly', revision: 'r1' }), { onSave })} />);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ed.save'] }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const sent = onSave.mock.calls[0]?.[2] as SchedRow;
    expect(sent.ref.revision).toBe('r1');
  });

  it('opened without a revision, a poll that gives the entry one (renamed elsewhere) stops Save until reopened', async () => {
    const onSave = vi.fn();
    const { rerender } = render(<Editor {...props(rowOf({ name: 'Nightly' }), { onSave })} />);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(strings['e.name']), ' 2');
    rerender(<Editor {...props(rowOf({ name: 'Renamed elsewhere', revision: 'r2' }), { onSave })} />);
    expect(await within(dialog).findByText(strings['ed.changed'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ed.save'] }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('opened without a revision, a poll that reads the schedule differently (still no revision) stops Save', async () => {
    const onSave = vi.fn();
    const { rerender } = render(<Editor {...props(rowOf({ name: 'Nightly' }), { onSave })} />);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(strings['e.name']), ' 2');
    rerender(<Editor {...props(rowOf({ name: 'Nightly', schedule: '0 9 * * *' }), { onSave })} />);
    expect(await within(dialog).findByText(strings['ed.changed'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ed.save'] }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('opened without a revision, a poll that shows only its command changed elsewhere stops a typed replacement', async () => {
    const onSave = vi.fn();
    const { rerender } = render(<Editor {...props(rowOf({ name: 'Nightly', command: '/usr/bin/backup' }), { onSave })} />);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(strings['e.cmd'], { exact: false }), '/usr/bin/mine');
    rerender(<Editor {...props(rowOf({ name: 'Nightly', command: '/usr/bin/theirs' }), { onSave })} />);
    expect(await within(dialog).findByText(strings['ed.changed'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ed.save'] }));
    expect(onSave).not.toHaveBeenCalled();
    // The row keeps a fingerprint of the command, never its text.
    expect(JSON.stringify(rowOf({ command: '/usr/bin/theirs' }).ref)).not.toContain('theirs');
  });

  it('opened without a revision, the same entry read again lets Save send', async () => {
    const onSave = vi.fn();
    const { rerender } = render(<Editor {...props(rowOf({ name: 'Nightly' }), { onSave })} />);
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(strings['e.name']), ' 2');
    rerender(<Editor {...props(rowOf({ name: 'Nightly' }), { onSave })} />);
    expect(within(dialog).queryByText(strings['ed.changed'])).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ed.save'] }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
  });
});

describe('editor: an unnamed entry keeps no name', () => {
  it('opens with an empty name, not the command basename', () => {
    const r = rowOf({ command: '/usr/bin/backup', revision: 'r1' });
    expect(r.label).toEqual({ k: 'cmd', name: 'backup' });
    render(<Editor {...props(r)} />);
    expect(within(screen.getByRole('dialog')).getByLabelText(strings['e.name'])).toHaveValue('');
  });
});

describe('editor: preview with the computer offset unknown', () => {
  it('asks the kit and labels the times as yours, never as the computer clock computed on UTC', async () => {
    render(<Editor {...props(rowOf({ name: 'Nightly', revision: 'r1' }), { zone: { offset: null, mine: 'UTC' } })} />);
    await waitFor(() => expect(describeKit).toHaveBeenCalledWith('0 8 * * *'), { timeout: 2000 });
    const dialog = screen.getByRole('dialog');
    // The clock's name ends the line under the runs' title.
    expect(await within(dialog).findByText(strings['pv.zoneMine'], { exact: false })).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['tip.zoneSystem'], { exact: false })).toBeNull();
  });
  it('with the offset known, computes the runs here on the computer clock', async () => {
    render(<Editor {...props(rowOf({ name: 'Nightly', revision: 'r1' }), { zone: { offset: 2 * 3600, mine: 'UTC' } })} />);
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText(strings['tip.zoneSystem'], { exact: false })).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['pv.zoneMine'], { exact: false })).toBeNull();
    expect(describeKit).not.toHaveBeenCalled();
  });
});
