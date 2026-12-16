// Get a computer when no server is offered and the account's paid server waits. The plate and the Server field give
// the paid server's reason, each with its own next step:
//  - a full free server beside it never hides that reason behind "no room" (the paid server may have room; it only
//    cannot take a computer now);
//  - a plan change that did not finish says the team is checking it, never "It takes a few minutes";
//  - a paid period that has ended says so, never "is being changed" or "payment due";
//  - the Server list still ends with "Get a new server" beside a full server (more room can be rented meanwhile);
//  - a short screen's one-line footer has its own words for every reason.
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { CreateDrawer } from './parts/CreateDrawer';
import { paidShortWords, type Missing } from './parts/create/Summary';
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
const plate = (d: HTMLElement) => within(d).getByRole('group', { name: strings['create.sum.label'] });

describe('Get a computer: a full free server beside a paid server that waits', () => {
  it('on hold: the plate and the Server field give the paid reason and its Billing step, never "no room"', async () => {
    const d = await mount([fullFree, paid('paid_held')]);
    expect(plate(d)).toHaveTextContent(strings['create.sum.paidHeld']);
    expect(plate(d)).toHaveTextContent(strings['create.sum.fixPaidBilling']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.noServer']);
    expect(within(d).getByText(strings['create.paidWait'])).toBeInTheDocument();
    expect(within(d).queryByText(strings['field.noRoom'])).toBeNull();
  }, 60000);

  it('a payment due: the plate says so', async () => {
    const d = await mount([fullFree, paid('paid_past_due')]);
    expect(plate(d)).toHaveTextContent(strings['create.sum.paidPastDue']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.noServer']);
  }, 60000);

  it('the Server list still offers Get a new server: the full server is no dead end while the paid one waits', async () => {
    const d = await mount([fullFree, paid('paid_held')]);
    expect(await within(d).findByText(strings['create.newServer'], undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 60000);

  it('control: a full free server alone still says there is no room', async () => {
    const d = await mount([fullFree]);
    expect(within(d).getByText(strings['field.noRoom'])).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['create.paidWait']);
  }, 60000);

  it('control: a free server with room is offered, and the waiting paid server is not the reason for anything', async () => {
    const d = await mount([roomyFree, paid('paid_held')]);
    expect(d).not.toHaveTextContent(strings['create.paidWait']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.paidHeld']);
  }, 60000);
});

describe('Get a computer: a paid server whose wait is not "a few minutes"', () => {
  it('a plan change that did not finish: the team is checking it', async () => {
    const d = await mount([paid('paid_stuck')]);
    expect(plate(d)).toHaveTextContent(strings['create.sum.paidStuck']);
    expect(plate(d)).toHaveTextContent(strings['create.sum.fixPaidStuck']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.fixPaidSoon']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.paidBusy']);
  }, 60000);

  it('a paid period that has ended: said as that, with no promise of minutes', async () => {
    const d = await mount([paid('paid_ended')]);
    expect(plate(d)).toHaveTextContent(strings['create.sum.paidEnded']);
    expect(plate(d)).toHaveTextContent(strings['create.sum.fixPaidEnded']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.paidBusy']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.paidPastDue']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.fixPaidSoon']);
  }, 60000);

  it('control: a change that is running keeps "It takes a few minutes"', async () => {
    const d = await mount([paid('paid_busy')]);
    expect(plate(d)).toHaveTextContent(strings['create.sum.paidBusy']);
    expect(plate(d)).toHaveTextContent(strings['create.sum.fixPaidSoon']);
  }, 60000);
});

describe('Get a computer on a short screen: the one-line footer of a waiting paid server', () => {
  const t = (k: keyof typeof strings) => strings[k] as string;
  it.each([
    ['paidSettingUp', 'create.sum.shortSettingUp', 'create.sum.fixPaidSoon'],
    ['paidBusy', 'create.sum.shortBusy', 'create.sum.fixPaidSoon'],
    ['paidStuck', 'create.sum.shortStuck', 'create.sum.fixPaidStuck'],
    ['paidEnded', 'create.sum.shortEnded', 'create.sum.fixPaidEnded'],
    ['paidHeld', 'create.sum.shortHeld', 'create.sum.fixPaidBilling'],
    ['paidPastDue', 'create.sum.shortPastDue', 'create.sum.fixPaidPay'],
  ] as const)('%s has its own reason and its own step', (missing, why, step) => {
    expect(paidShortWords(t, missing as Missing)).toBe(`${strings[why]} ${strings[step]}`);
  });
  it('a change that did not finish and an ended period never borrow "Being set up" or "a few minutes"', () => {
    for (const m of ['paidStuck', 'paidEnded'] as const) {
      expect(paidShortWords(t, m)).not.toContain(strings['create.sum.shortSettingUp']);
      expect(paidShortWords(t, m)).not.toContain(strings['create.sum.fixPaidSoon']);
    }
  });
});
