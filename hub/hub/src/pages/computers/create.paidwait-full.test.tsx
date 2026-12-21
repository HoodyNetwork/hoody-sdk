// The Server row pairs each paid wait with its recovery, including beside a full free server.
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { CreateDrawer } from './parts/CreateDrawer';
import { projects } from './fixtures';
import strings from './strings.en.json';
import type { Server } from './types';

const row = (o: Partial<Server>): Server => ({ id: 'a'.repeat(24), name: 'free-1', place: 'Frankfurt, Germany', cc: 'DE', cpu: 2, ram: 4, disk: 40, free: true, days: null, status: 'active', cap: { used: 2, max: 2 }, ...o });
const fullFree = row({});
const roomyFree = row({ cap: { used: 1, max: 2 } });
const paid = (status: string): Server => row({ id: 'b'.repeat(24), name: 'fra-7', free: false, status, cap: null, kind: 'subserver' });

async function mount(servers: Server[]) {
  const Harness = () => <CreateDrawer isOpen servers={servers} serversError={false} projects={projects} realms={undefined} onClose={() => {}} onDone={() => {}} />;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
}
const serverRow = (d: HTMLElement) => d.querySelector('[data-create-row="server"]') as HTMLElement;

describe('Get a computer: a full free server beside a paid server that waits', () => {
  it('on hold: the Server field gives the paid reason and its Billing step, never "no room"', async () => {
    const d = await mount([fullFree, paid('paid_held')]);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidHeld']);
    expect(serverRow(d)).toHaveTextContent(strings['create.sum.fixPaidBilling']);
    expect(serverRow(d)).not.toHaveTextContent(strings['field.noRoom']);
    expect(within(d).queryByRole('group', { name: strings['create.sum.label'] })).toBeNull();
    expect(within(d).queryByText(strings['field.noRoom'])).toBeNull();
  }, 60000);

  it('a payment due: the Server row says so', async () => {
    const d = await mount([fullFree, paid('paid_past_due')]);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidPastDue']);
    expect(serverRow(d)).not.toHaveTextContent(strings['field.noRoom']);
  }, 60000);

  it('the Server list still offers Get a new server: the full server is no dead end while the paid one waits', async () => {
    const d = await mount([fullFree, paid('paid_held')]);
    expect(await within(d).findByText(strings['create.newServer'], undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 60000);

  it('control: a full free server alone still says there is no room', async () => {
    const d = await mount([fullFree]);
    expect(within(d).getByText(strings['field.noRoom'])).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['create.paidHeld']);
  }, 60000);

  it('control: a free server with room is offered, and the waiting paid server is not the reason for anything', async () => {
    const d = await mount([roomyFree, paid('paid_held')]);
    expect(d).not.toHaveTextContent(strings['create.paidHeld']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidHeld']);
  }, 60000);
});

describe('Get a computer: a paid server whose wait is not "a few minutes"', () => {
  it('a plan change that did not finish: the team is checking it', async () => {
    const d = await mount([paid('paid_stuck')]);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidStuck']);
    expect(serverRow(d)).toHaveTextContent(strings['create.sum.fixPaidStuck']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidCheckLater']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidBusy']);
  }, 60000);

  it('a paid period that has ended: said as that, with no promise of minutes', async () => {
    const d = await mount([paid('paid_ended')]);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidEnded']);
    expect(serverRow(d)).toHaveTextContent(strings['create.sum.fixPaidEnded']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidBusy']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidPastDue']);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.paidCheckLater']);
  }, 60000);

  it('control: a change that is running suggests checking again', async () => {
    const d = await mount([paid('paid_busy')]);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidBusy']);
    expect(serverRow(d)).toHaveTextContent(strings['create.paidCheckLater']);
  }, 60000);
});

describe('Get a computer on a short screen: the one-line footer of a waiting paid server', () => {
  it.each([
    ['paid_setting_up', 'create.sum.shortSettingUp', 'create.paidCheckLater'],
    ['paid_busy', 'create.sum.shortBusy', 'create.paidCheckLater'],
    ['paid_stuck', 'create.sum.shortStuck', 'create.sum.fixPaidStuck'],
    ['paid_ended', 'create.sum.shortEnded', 'create.sum.fixPaidEnded'],
    ['paid_held', 'create.sum.shortHeld', 'create.sum.fixPaidBilling'],
    ['paid_past_due', 'create.sum.shortPastDue', 'create.sum.fixPaidPay'],
  ] as const)('%s has its own reason and its own step', async (status, why, step) => {
    const d = await mount([paid(status)]);
    const go = within(d).getByRole('button', { name: strings['create.go'] });
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(go).toHaveAccessibleDescription(strings[why]);
    expect(serverRow(d)).toHaveTextContent(strings[step]);
  }, 60000);
});
