// Vitest: the KVM switch over its fixture states. A stopped computer's switch acts at once, a running one asks to stop it
// first (and never chains into the KVM change), turning off is confirmed, a lost or timed-out answer is held under the
// computer's lifecycle lock until a read proves it, and each definite refusal reads in the page's words. The "KVM on
// computers" view runs the same flow for any computer.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computerLifecycle, computersList, fixtureWorld, heldChanges, lifecycleLock } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
// fixtures.ts first: it imports fixtures.kvm and calls its states(), so it must start the cycle.
import './fixtures';
import { changeKvmComputer, kvmLog, kvmReadGate, lifecycleLog, resetKvmFixtures } from './fixtures.kvm';
import { kvmSet } from './kvm';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const ATLAS = fixtureWorld.current.id;
const atlas = { name: 'atlas' };
const switchName = interpolate(strings['kvm.switch'], atlas);
const theSwitch = () => screen.findByRole('switch', { name: switchName }, WAIT);

beforeEach(() => {
  resetKvmFixtures();
  kvmLog.length = 0;
  lifecycleLog.length = 0;
});

describe('This computer: the switch', () => {
  it('stopped with KVM off: one press turns it on, then Start computer is offered and never pressed for the person', async () => {
    await renderPage(page, { state: 'kvm-stopped' });
    const sw = await theSwitch();
    expect(sw).not.toBeChecked();
    await userEvent.click(sw);
    await waitFor(() => expect(kvmLog).toEqual([{ id: ATLAS, kvm: true }]), WAIT);
    expect(await screen.findByText(say('kvm.done.on', atlas), undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('switch', { name: switchName })).toBeChecked(), WAIT);
    expect(lifecycleLog).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: strings['kvm.start'] }));
    await waitFor(() => expect(lifecycleLog).toEqual([{ id: ATLAS, op: 'start' }]), WAIT);
    expect(kvmLog).toHaveLength(1);
  });

  it('running: asks to stop first, sends only the stop, then waits for the person to press the switch again', async () => {
    await renderPage(page, { state: 'kvm-running' });
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog', { name: say('kvm.ask.stopOn.title', atlas) }, WAIT).catch(() => screen.findByRole('dialog', { name: say('kvm.ask.stopOn.title', atlas) }, WAIT));
    expect(dialog).toHaveTextContent(interpolate(strings['kvm.ask.stopOn.title'], atlas));
    expect(kvmLog).toEqual([]);
    expect(lifecycleLog).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['kvm.ask.stop.go'] }));
    await waitFor(() => expect(lifecycleLog).toEqual([{ id: ATLAS, op: 'stop' }]), WAIT);
    expect(await screen.findByText(say('kvm.next.on', atlas), undefined, WAIT)).toBeInTheDocument();
    // No chain: the stop never sends the KVM change by itself.
    await new Promise((r) => setTimeout(r, 300));
    expect(kvmLog).toEqual([]);
    await userEvent.click(await theSwitch());
    await waitFor(() => expect(kvmLog).toEqual([{ id: ATLAS, kvm: true }]), WAIT);
  });

  it('the stop dialog judges the computer again at confirm: one that moved on while it was open gets nothing sent', async () => {
    await renderPage(page, { state: 'kvm-running' });
    await userEvent.click(await theSwitch());
    const dialog = await screen.findByRole('alertdialog', { name: say('kvm.ask.stopOn.title', atlas) }, WAIT).catch(() => screen.findByRole('dialog', { name: say('kvm.ask.stopOn.title', atlas) }, WAIT));
    // Elsewhere, the computer was stopped and KVM turned on; the list reads it.
    changeKvmComputer(ATLAS, { status: 'stopped', kvm: true });
    await computersList.invalidate();
    await waitFor(() => expect(screen.getByRole('switch', { name: switchName })).toBeChecked(), WAIT);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['kvm.ask.stop.go'] }));
    await waitFor(() => expect(screen.queryByText(say('kvm.ask.stopOn.title', atlas))).toBeNull(), WAIT);
    expect(lifecycleLog).toEqual([]);
    expect(kvmLog).toEqual([]);
  });

  it('turning off answered by a 403 with no code: words that cover both the right and holding the server', async () => {
    await renderPage(page, { state: 'kvm-forbidden-off' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(interpolate(strings['kvm.ask.off.title'], atlas), undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: strings['kvm.ask.off.go'] }, WAIT));
    expect(await screen.findByText(strings['kvm.err.forbidden'], undefined, WAIT)).toBeInTheDocument();
    expect(strings['kvm.err.forbidden']).toMatch(/owner/);
    expect(strings['kvm.err.forbidden']).toMatch(/hold its server/);
    expect(heldChanges(lifecycleLock.lock)).toEqual([]);
  });

  it('turning off a stopped computer is confirmed first; cancel sends nothing', async () => {
    await renderPage(page, { state: 'kvm-stopped-on' });
    const sw = await theSwitch();
    expect(sw).toBeChecked();
    await userEvent.click(sw);
    const title = say('kvm.ask.off.title', atlas);
    expect(await screen.findByText(title, undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByText(title)).toBeNull(), WAIT);
    expect(kvmLog).toEqual([]);
    await userEvent.click(await theSwitch());
    await userEvent.click(await screen.findByRole('button', { name: strings['kvm.ask.off.go'] }, WAIT));
    await waitFor(() => expect(kvmLog).toEqual([{ id: ATLAS, kvm: false }]), WAIT);
  });

  it('a lost answer is held: never sent again, the lifecycle lock refuses a start, and a read that shows the old value proves nothing', async () => {
    await renderPage(page, { state: 'kvm-lost' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(say('kvm.held.on', atlas), undefined, WAIT)).toBeInTheDocument();
    expect(heldChanges(lifecycleLock.lock).map((h) => h.identity)).toEqual([{ computer: ATLAS, op: 'kvm', kvm: true }]);
    // The switch is off-limits while held; pressing it sends nothing.
    const sw = await theSwitch();
    expect(sw).toBeDisabled();
    // The lock is the computer's lifecycle lock: another page's start of atlas is refused unsent.
    const start = await computerLifecycle.forPage('computers').run({ id: ATLAS, op: 'start' });
    expect(start.outcome).toBe('not_sent');
    expect(lifecycleLog).toEqual([]);
    // Check again reads; the row still says off, so it stays held.
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByText(say('kvm.held.on', atlas))).toBeInTheDocument();
    expect(kvmLog).toHaveLength(1);
  });

  it('a lost answer that did arrive: Check again proves it from the list and frees the computer', async () => {
    await renderPage(page, { state: 'kvm-lost-applied' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(say('kvm.held.on', atlas), undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(screen.queryByText(say('kvm.held.on', atlas))).toBeNull(), WAIT);
    expect(heldChanges(lifecycleLock.lock)).toEqual([]);
    await waitFor(() => expect(screen.getByRole('switch', { name: switchName })).toBeChecked(), WAIT);
    expect(kvmLog).toHaveLength(1);
  });

  it('a lost answer that did arrive, for a computer past the list\'s first page: Check again reads that computer and frees it', async () => {
    await renderPage(page, { state: 'kvm-lost-applied-far' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(say('kvm.held.on', atlas), undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(screen.queryByText(say('kvm.held.on', atlas))).toBeNull(), WAIT);
    expect(heldChanges(lifecycleLock.lock)).toEqual([]);
    expect(kvmLog).toHaveLength(1);
  });

  it('a hold stopped tracking (another tab) before Check again read is never taken as proved: Start computer is not offered', async () => {
    await renderPage(page, { state: 'kvm-lost-applied' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(say('kvm.held.on', atlas), undefined, WAIT)).toBeInTheDocument();
    const h = heldChanges(lifecycleLock.lock)[0]!;
    let open = (): void => undefined;
    kvmReadGate.wait = new Promise<void>((r) => { open = r; });
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    // Another tab's Stop tracking of exactly this hold, while this tab's Check again is still reading.
    expect(await kvmSet.dismiss({ id: ATLAS, kvm: true }, h.hold!)).toBe(true);
    open();
    await new Promise((r) => setTimeout(r, 500));
    expect(screen.queryByRole('button', { name: strings['kvm.start'] })).toBeNull();
    expect(kvmLog).toHaveLength(1);
  });

  it('KVM_CHANGE_TIMED_OUT is held, never shown as refused', async () => {
    await renderPage(page, { state: 'kvm-timeout' });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(say('kvm.held.on', atlas), undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(say('kvm.out.on', atlas))).toBeNull();
  });

  it.each([
    ['kvm-refused', 'kvm.err.notAvailable'],
    ['kvm-forbidden', 'kvm.err.forbiddenOn'],
  ] as const)('%s: a definite refusal in the page words, nothing held, the switch free again', async (state, words) => {
    await renderPage(page, { state });
    await userEvent.click(await theSwitch());
    expect(await screen.findByText(strings[words], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText(say('kvm.out.on', atlas))).toBeInTheDocument();
    expect(heldChanges(lifecycleLock.lock)).toEqual([]);
    expect(await theSwitch()).not.toBeDisabled();
  });

  it.each([
    ['shared', 'kvm.why.shared'],
    ['server-no', 'kvm.why.notAllowed'],
  ] as const)('%s: turning on is refused here with the reason, and no switch is offered', async (state, why) => {
    await renderPage(page, { state });
    expect(await screen.findByText(strings[why], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: switchName })).toBeNull();
  });

  it('expired with KVM on: turning off is still offered', async () => {
    await renderPage(page, { state: 'computer-expired' });
    const sw = await theSwitch();
    expect(sw).toBeChecked();
    expect(sw).not.toBeDisabled();
  });

  it('a server that was not checked: the switch is offered and the API decides', async () => {
    await renderPage(page, { state: 'server-unchecked' });
    expect(await theSwitch()).not.toBeDisabled();
  });
});

describe('KVM on computers', () => {
  it('lists every computer with what it can do (All realms: every realm\'s computers): on, off, shared dash', async () => {
    await renderPage(page, { state: 'kvm-tab', path: '/vms?view=kvm', realm: 'all' });
    const table = await screen.findByRole('list', { name: strings['kvm.tab.label'] }, WAIT);
    const row = (name: string) => within(table).getByText(name).closest('li') as HTMLElement;
    await within(table).findByText('cedar', undefined, WAIT);
    expect(within(row('atlas')).getByText(strings['kvm.pill.on'])).toBeInTheDocument();
    expect(within(row('granite')).getByText(strings['kvm.pill.on'])).toBeInTheDocument();
    expect(within(row('cedar')).getByText(strings['kvm.pill.off'])).toBeInTheDocument();
    // Computers on a shared server can never run VMs: one sentence names them, with no row and nothing to press.
    expect(within(table).queryByText('harbor')).toBeNull();
    expect(screen.getByText((words) => words.includes('harbor') && !words.includes('atlas'))).toBeInTheDocument();
    expect(within(row('cedar')).getByRole('button', { name: say('kvm.tab.onFor', { name: 'cedar' }) })).toBeInTheDocument();
    expect(within(row('atlas')).getByRole('button', { name: say('kvm.tab.openFor', atlas) })).toBeInTheDocument();
    expect(within(row('atlas')).getByRole('button', { name: new RegExp(`^${say('kvm.tab.offFor', atlas)}`) })).toBeInTheDocument();
    // It is a window over the page: the list is in it.
    expect(screen.getByRole('dialog', { name: strings['view.kvm'] })).toContainElement(table);
  });

  it('a computer being copied or claimed reads as starting, as on the Computers page, not as needing a look', async () => {
    changeKvmComputer(fixtureWorld.computer('cedar').id, { status: 'copying' });
    changeKvmComputer(fixtureWorld.computer('granite').id, { status: 'claiming' });
    await renderPage(page, { state: 'kvm-tab', path: '/vms?view=kvm', realm: 'all' });
    const table = await screen.findByRole('list', { name: strings['kvm.tab.label'] }, WAIT);
    await within(table).findByText('cedar', undefined, WAIT);
    for (const name of ['cedar', 'granite']) {
      const row = within(table).getByText(name).closest('li') as HTMLElement;
      expect(within(row).getByText(strings['kvm.status.starting'])).toBeInTheDocument();
      expect(within(row).queryByText(strings['kvm.status.other'])).toBeNull();
    }
  });

  it('the open computer asks once: the switch under the window opens no second question', async () => {
    await renderPage(page, { state: 'kvm-tab', path: '/vms?view=kvm' });
    const table = await screen.findByRole('list', { name: strings['kvm.tab.label'] }, WAIT);
    const row = (await within(table).findByText('atlas', undefined, WAIT)).closest('li') as HTMLElement;
    await userEvent.click(await within(row).findByRole('button', { name: new RegExp(`^${say('kvm.tab.offFor', atlas)}`) }, WAIT));
    const title = say('kvm.ask.stopOff.title', atlas);
    await screen.findAllByText(title, undefined, WAIT);
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getAllByText(title)).toHaveLength(1);
    // Its yes stops the computer once, and no second question stays behind it.
    await userEvent.click(screen.getByRole('button', { name: strings['kvm.ask.stop.go'] }));
    await waitFor(() => expect(lifecycleLog.length).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(screen.queryAllByText(title)).toHaveLength(0), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(lifecycleLog).toEqual([{ id: ATLAS, op: 'stop' }]);
    expect(kvmLog).toEqual([]);
  });

  it("a row's Turn on KVM runs the flow for that computer: a stopped one changes at once", async () => {
    await renderPage(page, { state: 'kvm-tab', path: '/vms?view=kvm' });
    const table = await screen.findByRole('list', { name: strings['kvm.tab.label'] }, WAIT);
    const cedarRow = (await within(table).findByText('cedar', undefined, WAIT)).closest('li') as HTMLElement;
    await userEvent.click(within(cedarRow).getByRole('button', { name: say('kvm.tab.onFor', { name: 'cedar' }) }));
    const cedar = fixtureWorld.computer('cedar').id;
    await waitFor(() => expect(kvmLog).toEqual([{ id: cedar, kvm: true }]), WAIT);
    await waitFor(() => expect(within(within(table).getByText('cedar').closest('li') as HTMLElement).getByText(strings['kvm.pill.on'])).toBeInTheDocument(), WAIT);
  });
});
