// The Copy drawer on a computer whose paid server takes no computer now (a payment due, on hold, being set up, being
// changed): the Server field gives that reason, in the words Get a computer uses, and never "No room on …'s server right
// now" (the server may have room). A server that really is full keeps "no room".
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { CopyDrawer } from './parts/Drawers';
import { computers, projects } from './fixtures';
import { copyWait } from './logic';
import strings from './strings.en.json';
import type { Server } from './types';

const src = computers[0]!;
const own = (status: string, over: Partial<Server> = {}): Server => ({ id: src.server_id ?? 's-a', name: 'fra-7', place: 'Frankfurt, Germany', cc: 'DE', cpu: 4, ram: 8, disk: 80, free: false, days: null, status, cap: { used: 2, max: 8 }, ...over });
const noRoom = strings['copyd.noServer'].replace('{{name}}', src.name);
// The step that follows each reason (the copy drawer names it too, so the reason is never a dead end).
const STEP = { 'create.paidPastDue': 'create.sum.fixPaidPay', 'create.paidHeld': 'create.sum.fixPaidBilling', 'create.paidSettingUp': 'create.paidCheckLater', 'create.paidBusy': 'create.paidCheckLater', 'create.paidStuck': 'create.sum.fixPaidStuck', 'create.paidEnded': 'create.sum.fixPaidEnded' } as const;
const whyAndStep = (mark: keyof typeof STEP) => `${strings[mark]} ${strings[STEP[mark]]}`;

async function mount(list: Server[]) {
  const Harness = () => <CopyDrawer c={src} projects={projects} servers={list} onClose={() => {}} onDone={() => {}} />;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return screen.findByRole('dialog', { name: strings['copyd.title'].replace('{{name}}', src.name) }, { timeout: 30000 });
}

describe('Copy drawer: the paid server takes no computer now', () => {
  it('a payment due: says so, never "no room"', async () => {
    const d = await mount([own('paid_past_due')]);
    expect(d).toHaveTextContent(whyAndStep('create.paidPastDue'));
    // The step that is done in Billing is the link there.
    expect(within(d).getByRole('link', { name: new RegExp(strings['create.sum.fixPaidPay']) })).toHaveAttribute('href', expect.stringContaining('/billing'));
    expect(d).not.toHaveTextContent(noRoom);
    expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toBeDisabled();
  }, 60000);

  it.each([
    ['on hold', 'paid_held', 'create.paidHeld'],
    ['being set up', 'paid_setting_up', 'create.paidSettingUp'],
    ['being changed', 'paid_busy', 'create.paidBusy'],
    ['a change that did not finish', 'paid_stuck', 'create.paidStuck'],
    ['a paid period that has just ended', 'paid_ended', 'create.paidEnded'],
  ] as const)('%s: says so, never "no room"', async (_n, status, mark) => {
    const d = await mount([own(status)]);
    expect(d).toHaveTextContent(whyAndStep(mark));
    expect(d).not.toHaveTextContent(noRoom);
  }, 60000);

  it('a server that is really full still says there is no room', async () => {
    const d = await mount([own('active', { cap: { used: 8, max: 8 } })]);
    expect(within(d).getByText(noRoom)).toBeTruthy();
    expect(d).not.toHaveTextContent(strings['create.paidHeld']);
  }, 60000);
});

describe('copyWait', () => {
  const sv = (id: string, status: string): Server => own(status, { id });
  it('names the wait of the computer\'s own server only', () => {
    expect(copyWait([sv('a', 'paid_past_due'), sv('b', 'active')], { server_id: 'a' })).toBe('pastDue');
    expect(copyWait([sv('a', 'paid_held')], { server_id: 'a' })).toBe('held');
    expect(copyWait([sv('a', 'paid_setting_up')], { server_id: 'a' })).toBe('settingUp');
    expect(copyWait([sv('a', 'paid_busy')], { server_id: 'a' })).toBe('busy');
    expect(copyWait([sv('a', 'paid_stuck')], { server_id: 'a' })).toBe('stuck');
    expect(copyWait([sv('a', 'paid_ended')], { server_id: 'a' })).toBe('ended');
    // Another server's wait is not this computer's.
    expect(copyWait([sv('a', 'paid_past_due'), sv('b', 'active')], { server_id: 'b' })).toBeNull();
  });
  it('is null for a full or stopped server, one not listed, and before the servers are read', () => {
    expect(copyWait([sv('a', 'suspended')], { server_id: 'a' })).toBeNull();
    expect(copyWait([sv('a', 'paid_held')], { server_id: 'z' })).toBeNull();
    expect(copyWait(undefined, { server_id: 'a' })).toBeNull();
    expect(copyWait([sv('a', 'paid_held')], { server_id: undefined })).toBeNull();
  });
});
