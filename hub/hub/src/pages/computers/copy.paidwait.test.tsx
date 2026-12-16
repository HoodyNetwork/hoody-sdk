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
const why = (mark: 'create.sum.paidPastDue' | 'create.sum.paidHeld' | 'create.sum.paidSettingUp' | 'create.sum.paidBusy' | 'create.sum.paidStuck' | 'create.sum.paidEnded') => `${strings['create.sum.notReady']} ${strings[mark]}`;
// The step that follows each reason (the copy drawer names it too, so the reason is never a dead end).
const STEP = { 'create.sum.paidPastDue': 'create.sum.fixPaidPay', 'create.sum.paidHeld': 'create.sum.fixPaidBilling', 'create.sum.paidSettingUp': 'create.sum.fixPaidSoon', 'create.sum.paidBusy': 'create.sum.fixPaidSoon', 'create.sum.paidStuck': 'create.sum.fixPaidStuck', 'create.sum.paidEnded': 'create.sum.fixPaidEnded' } as const;
const whyAndStep = (mark: keyof typeof STEP) => `${why(mark)} ${strings[STEP[mark]]}`;

async function mount(list: Server[]) {
  const Harness = () => <CopyDrawer c={src} projects={projects} servers={list} onClose={() => {}} onDone={() => {}} />;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return screen.findByRole('dialog', { name: strings['copyd.title'].replace('{{name}}', src.name) }, { timeout: 30000 });
}

describe('Copy drawer: the paid server takes no computer now', () => {
  it('a payment due: says so, never "no room"', async () => {
    const d = await mount([own('paid_past_due')]);
    expect(within(d).getByText(whyAndStep('create.sum.paidPastDue'))).toBeTruthy();
    expect(d).not.toHaveTextContent(noRoom);
    expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toBeDisabled();
  }, 60000);

  it.each([
    ['on hold', 'paid_held', 'create.sum.paidHeld'],
    ['being set up', 'paid_setting_up', 'create.sum.paidSettingUp'],
    ['being changed', 'paid_busy', 'create.sum.paidBusy'],
    ['a change that did not finish', 'paid_stuck', 'create.sum.paidStuck'],
    ['a paid period that has just ended', 'paid_ended', 'create.sum.paidEnded'],
  ] as const)('%s: says so, never "no room"', async (_n, status, mark) => {
    const d = await mount([own(status)]);
    expect(within(d).getByText(whyAndStep(mark))).toBeTruthy();
    expect(d).not.toHaveTextContent(noRoom);
  }, 60000);

  it('a server that is really full still says there is no room', async () => {
    const d = await mount([own('active', { cap: { used: 8, max: 8 } })]);
    expect(within(d).getByText(noRoom)).toBeTruthy();
    expect(d).not.toHaveTextContent(strings['create.sum.notReady']);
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
