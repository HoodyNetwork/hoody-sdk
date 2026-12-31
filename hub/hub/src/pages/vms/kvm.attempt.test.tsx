// Vitest: the KVM band's "Stop tracking this?" belongs to the hold it was opened for (AGENTS.md "Attempts bind to their
// target"; the kit HeldBand's `attempt`). The band of a computer stays in place when its held change is stopped in
// another tab and sent again there and this tab reads both at once (one redraw, the same computer): the open question
// was asked about the first send, so it closes, and the second send stays held.
// One redraw: this tab's page learns of held changes through core's version (useChangesVersion). The test holds that
// number still while the other tab's two steps happen, then lets it go: the page sees only the second send.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computersList, fixtureWorld, heldChanges, lifecycleLock } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import kitStrings from '@kit/strings.en.json';
// fixtures.ts first: it imports fixtures.kvm and calls its states(), so it must start the cycle.
import './fixtures';
import { kvmLog, lifecycleLog, resetKvmFixtures } from './fixtures.kvm';
import { kvmSet } from './kvm';
import page from './page';
import strings from './strings.en.json';

const still = vi.hoisted(() => ({ on: false, at: 0 }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const real = core.useChangesVersion as () => number;
  return { ...core, useChangesVersion: () => { const v = real(); if (!still.on) still.at = v; return still.at; } };
});

const WAIT = { timeout: 10000 };
const ATLAS = fixtureWorld.current.id;
const SWITCH = interpolate(strings['kvm.switch'], { name: 'atlas' });
const HELD = strings['kvm.held.on'].replaceAll('{{name}}', 'atlas');

beforeEach(() => {
  still.on = false;
  resetKvmFixtures();
  kvmLog.length = 0;
  lifecycleLog.length = 0;
});

describe('This computer: the held KVM change', () => {
  it('another send of the change held in its place closes the open Stop tracking question, and nothing is freed', async () => {
    await renderPage(page, { state: 'kvm-lost' });
    await userEvent.click(await screen.findByRole('switch', { name: SWITCH }, WAIT));
    expect(await screen.findByText(HELD, undefined, WAIT)).toBeInTheDocument();
    const first = heldChanges(lifecycleLock.lock)[0]!.hold!;
    await userEvent.click(screen.getByRole('button', { name: kitStrings['held.dismiss'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStrings['held.dismissTitle'] }, WAIT)).toBeInTheDocument();
    const band = screen.getByText(HELD);
    // Elsewhere (another tab of this page): the first send is stopped and the change is sent again; its answer is lost
    // too. This tab draws both at once: the band never leaves, it now shows the second send.
    still.on = true;
    expect(await kvmSet.dismiss({ id: ATLAS, kvm: true }, first)).toBe(true);
    expect((await kvmSet.run({ id: ATLAS, kvm: true })).outcome).toBe('pending');
    const second = heldChanges(lifecycleLock.lock)[0]!.hold!;
    expect(second).not.toBe(first);
    still.on = false;
    await act(async () => { await computersList.invalidate(); });
    // The same band (never unmounted), now of the second send.
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(screen.getByText(HELD)).toBe(band);
    expect(heldChanges(lifecycleLock.lock).map((h) => h.hold)).toEqual([second]);
  });

  it('the same hold redrawn keeps the question, and its confirm stops tracking that send', async () => {
    await renderPage(page, { state: 'kvm-lost' });
    await userEvent.click(await screen.findByRole('switch', { name: SWITCH }, WAIT));
    expect(await screen.findByText(HELD, undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStrings['held.dismiss'] }));
    const dialog = await screen.findByRole('alertdialog', { name: kitStrings['held.dismissTitle'] }, WAIT);
    await userEvent.click(within(dialog).getByRole('button', { name: kitStrings['held.dismissGo'] }));
    await waitFor(() => expect(heldChanges(lifecycleLock.lock)).toEqual([]), WAIT);
    expect(kvmLog).toHaveLength(1);
  });
});
