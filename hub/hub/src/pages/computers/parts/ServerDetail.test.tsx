// The server detail panel on a live page: the real core over a fake fetch, only the places it links to are stubbed.
// Reads fall back to the Servers row. Rename is sent only from a freshly verified assignment.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { commerceRules } from '@core';
import { interpolate } from '@kit';
import type { Computer, Server, Subscription } from '../types';
import { ServerDetailBody, ServerDetailDrawer } from './ServerDetail';
import detail from './ServerDetail.strings.en.json';
import strings from '../strings.en.json';
import { links as billingLinks } from '../../billing/links';

const out = vi.hoisted(() => ({ billing: vi.fn(), plans: vi.fn(), pay: vi.fn(), has: { billing: true, buy: true } }));
// The kit upgrade piece reads the purchase leaf itself; the rest of core is real.
const gate = vi.hoisted(() => ({ purchase: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const can = core.useCan as (cap: string) => boolean;
  return { ...core, useCan: (cap: string) => (cap === 'financial.subscriptions.purchase' ? gate.purchase : can(cap)) };
});
const upgrade = () => screen.queryByRole('link', { name: new RegExp(strings['srv.upgrade']) });
vi.mock('./useOut', () => ({
  useOut: () => ({ ...out, has: out.has, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const RID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const row = (o: Record<string, unknown> = {}) => ({
  id: RID,
  status: 'active',
  rental_end: '2026-12-01T00:00:00.000Z',
  amount: '70.00',
  remaining_days: 38,
  server_id: SID,
  is_free_tier: false,
  server: {
    id: SID,
    name: 'node-7',
    country: 'SG',
    city: 'Singapore',
    datacenter: 'SIN-DC1',
    kvm_supported: false,
    specs: {
      cpu: { model: 'AMD EPYC 7763', cores: 64, threads: 128 },
      ram: { capacity_gb: 256 },
      disks: { total_gb: 2000 },
      additional: { ipv4_count: 5 },
    },
  },
  ...o,
});
/** A row whose server reports its computer room (`server.computer_capacity`). */
const rowCap = (used: number, max: number) => {
  const r = row();
  return { ...r, server: { ...r.server, computer_capacity: { used, max } } };
};
const server: Server = {
  id: SID,
  name: 'node-7',
  displayName: 'Swift Otter',
  place: 'Singapore',
  cc: 'SG',
  cpu: null,
  ram: null,
  disk: null,
  free: false,
  days: 38,
  status: 'active',
  cap: null,
};
const computer = (id: string, name: string, server_id: string): Computer => ({ id, name, status: 'running', project_id: 'p', server_id }) as Computer;
const computers = [computer('0123456789abcdef0000a1b2', 'atlas', SID), computer('0123456789abcdef0000c3d4', 'other', 'eeeeeeeeeeeeeeeeeeeeeeee')];

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
const mount = async (el: React.ReactElement) => {
  render(wrap(el));
  await act(flush);
};
const serve = (
  rows: unknown[],
  runtime: { status: number; body: unknown } = {
    status: 200,
    body: { data: { scope: 'server', cpu: { busy_pct: 0.12884237357487155 }, mem: { pct: 41.6 }, storage: { pct: 70 }, stale: false } },
  },
) => onFetch((c) => (c.url.includes('/runtime') ? runtime : { status: 200, body: { data: rows } }));

beforeEach(() => {
  boot();
  queryClient.clear();
  out.billing.mockReset();
  out.plans.mockReset();
  out.pay.mockReset();
  out.has.billing = true;
  out.has.buy = true;
  gate.purchase = true;
});

/** The value cell of the "Allowed to run VMs" fact. */
function kvmCell(): HTMLElement {
  const dd = screen.getByText(detail['sd.kvm']).nextElementSibling;
  if (!(dd instanceof HTMLElement)) throw new Error('no VMs value');
  return dd;
}
const kvmAnswer = () => kvmCell().textContent;

describe('server display name', () => {
  const technical = 'paid-aabbccddeeff001122334455';
  const version = '102030405060708090a0b0c0';
  const next = '102030405060708090a0b0c1';
  const writes = () => calls.filter((c) => c.method === 'PATCH');

  async function open(mode: 'success' | 'lost' | 'conflict' | 'stale' | 'readonly' | 'slow' | 'policy' | 'unproved', desired = 'Denver Lab') {
    const user = userEvent.setup();
    const initial = mode === 'unproved' ? 'O‘zbek Lab' : 'Bright Lynx';
    let saved = false;
    onFetch((c) => {
      if (c.method === 'PATCH') {
        if (mode === 'slow') return { status: 429, headers: { 'Retry-After': '59' }, body: { statusCode: 429, error: 'WRITE_SLOWDOWN' } };
        if (mode === 'policy') return { status: 400, body: { statusCode: 400, error: 'NAME_NOT_ALLOWED', data: { field: 'display_name', reason: 'reserved' } } };
        if (mode === 'unproved') return { status: 502, network: true };
        if (mode === 'conflict') return { status: 409, body: { statusCode: 409, error: 'SERVER_DISPLAY_NAME_TAKEN' } };
        saved = true;
        if (mode === 'stale') return { status: 409, body: { statusCode: 409, error: 'SERVER_DISPLAY_NAME_STALE' } };
        if (mode === 'lost') return { status: 502, network: true };
        return { status: 200, body: { statusCode: 200, data: { server_id: SID, display_name: desired, display_name_version: next } } };
      }
      const r = row();
      const current = { ...r, server: { ...r.server, name: technical, display_name: saved ? mode === 'stale' ? 'Denver Studio' : desired : initial,
        display_name_version: mode === 'readonly' ? null : saved ? next : version } };
      return { status: 200, body: { data: c.url.endsWith('/servers/' + SID) ? current : [current] } };
    });
    await mount(<ServerDetailDrawer server={{ ...server, name: technical, displayName: initial }} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: initial });
    expect(d.textContent).not.toContain(technical);
    expect(screen.getByText('paid-aabb…4455')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: detail['sd.copyTechnical'] }));
    expect(await navigator.clipboard.readText()).toBe(technical);
    if (mode === 'readonly') return;
    await user.click(await screen.findByRole('button', { name: detail['sd.rename'] }));
    const input = await screen.findByRole('textbox', { name: detail['sd.displayName'] });
    expect(input).toHaveValue(initial);
    const submit = screen.getByRole('button', { name: detail['sd.saveName'] });
    expect(submit.matches(':disabled, [aria-disabled="true"]')).toBe(true);
    await user.clear(input);
    await user.type(input, desired);
    await user.click(submit);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]!.url).toMatch(new RegExp('/servers/' + SID + '/display-name$'));
    expect(writes()[0]!.body).toEqual({ display_name: desired, expected_version: version });
  }

  it('requires an editable detail revision', async () => {
    await open('readonly');
    expect(screen.queryByRole('button', { name: detail['sd.rename'] })).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it('refreshes the name after one verified response', async () => {
    await open('success', 'Ha‘ena Lab');
    expect(await screen.findByRole('dialog', { name: 'Ha‘ena Lab' })).toBeInTheDocument();
    expect(await screen.findByText(detail['sd.savedName'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: detail['sd.rename'] })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(writes()).toHaveLength(1);
  });

  it.each(['stale', 'conflict'] as const)('keeps the draft on %s and never automatically retries', async (mode) => {
    await open(mode);
    expect(await screen.findByText(detail[mode === 'stale' ? 'sd.staleName' : 'sd.takenName'])).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: detail['sd.displayName'] })).toHaveValue('Denver Lab');
    if (mode === 'stale') {
      const dialog = screen.getByRole('dialog', { name: detail['sd.renameTitle'] });
      expect(await within(dialog).findByText('Denver Studio')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: detail['sd.saveName'] })).toBeEnabled();
    }
    expect(writes()).toHaveLength(1);
  });

  it('keeps a policy refusal editable with an explanation', async () => {
    await open('policy');
    expect(await screen.findByText(detail['sd.reservedName'])).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: detail['sd.displayName'] })).toHaveValue('Denver Lab');
  });

  it('respects Retry-After without retrying', async () => {
    await open('slow');
    expect(await screen.findByText(/Wait \d+ seconds before saving again/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: detail['sd.saveName'] }).matches(':disabled, [aria-disabled="true"]')).toBe(true);
    expect(writes()).toHaveLength(1);
  });

  it('keeps inconclusive reads held until the exact warned stop is confirmed', async () => {
    await open('unproved');
    expect(await screen.findByText(/This may have gone through/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(detail['sd.renameUnproved'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking' }));
    expect(await screen.findByText(detail['sd.renameWarning'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop tracking anyway' }));
    expect(await screen.findByRole('button', { name: detail['sd.rename'] })).toBeInTheDocument();
    expect(writes()).toHaveLength(1);
  });

  it('recovers a lost reply by GET alone', async () => {
    await open('lost', 'O‘zbek Lab');
    const check = await screen.findByRole('button', { name: 'Check again' });
    const before = calls.length;
    await userEvent.click(check);
    expect(await screen.findByRole('dialog', { name: 'O‘zbek Lab' })).toBeInTheDocument();
    expect(calls[before]?.url).toContain('/servers/' + SID);
    expect(writes()).toHaveLength(1);
  });
});

describe('server detail', () => {
  it('shows plan, place, hardware, addresses, time left and whether the server is allowed to run VMs', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(strings['srv.paid'])).toBeInTheDocument();
    expect(screen.getByText('Singapore · SIN-DC1')).toBeInTheDocument();
    expect(screen.getByText(/64 cores · 256 GB RAM · 2 TB disk/)).toBeInTheDocument();
    expect(screen.getByText(/AMD EPYC 7763 \(64 cores, 128 threads\)/)).toBeInTheDocument();
    expect(screen.getByText('5 IPv4 addresses')).toBeInTheDocument();
    expect(kvmAnswer()).toBe('No');
    expect(screen.getByText(interpolate(strings['srv.days_other'], { count: 38 }))).toBeInTheDocument();
    expect(screen.getByText('$70.00')).toBeInTheDocument();
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument();
  });

  it('the status reads in words and the amount in the money format; an unknown status shows no row, never the raw word', async () => {
    serve([row({ status: 'hold', amount: '1234.50' })]);
    await mount(<ServerDetailBody server={{ ...server, status: 'hold' }} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.status.hold'])).toBeInTheDocument();
    expect(screen.queryByText('hold')).toBeNull();
    expect(screen.getByText('$1,234.50')).toBeInTheDocument();
    cleanup();
    queryClient.clear();
    serve([row({ status: 'something_new' })]);
    await mount(<ServerDetailBody server={{ ...server, status: 'something_new' }} computers={computers} subs={[]} />);
    expect(await screen.findByText(strings['srv.paid'])).toBeInTheDocument();
    expect(screen.queryByText(detail['sd.status'])).toBeNull();
    expect(screen.queryByText(/something_new/)).toBeNull();
  });

  it('the disks read in the Hub units: each disk group by formatStorage, never the API summary words', async () => {
    serve([row({ server: { ...row().server, specs: { ...row().server.specs, disks: { config: [{ count: 2, capacity_gb: 1000, type: 'NVMe', interface: 'PCIe' }, { count: 1, capacity_gb: 1920, type: 'HDD' }], total_gb: 3920, summary: '2x1.024TB NVMe + 1x2TB HDD' } } } })]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText('2 × 1 TB NVMe + 1.92 TB HDD')).toBeInTheDocument();
    expect(screen.getByText(/3\.92 TB disk/)).toBeInTheDocument();
    expect(screen.queryByText(/2x1\.024TB|1x2TB/)).toBeNull();
  });

  it('a summary without disk groups is shown as given (the one opaque fallback, as in the Market)', async () => {
    serve([row({ server: { ...row().server, specs: { ...row().server.specs, disks: { total_gb: 2000, summary: '1x2TB NVMe' } } } })]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText('1x2TB NVMe')).toBeInTheDocument();
    expect(screen.getByText(/· 2 TB disk/)).toBeInTheDocument();
  });

  it('usage is rounded the page way and says the resources are shared by every computer', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(interpolate(strings['usage.cpu'], { pct: '0.1' }))).toBeInTheDocument();
    expect(screen.getByText(interpolate(strings['usage.mem'], { pct: '42' }))).toBeInTheDocument();
    expect(screen.getByText(detail['sd.usageShared'])).toBeInTheDocument();
    expect(screen.getAllByRole('meter').length).toBeGreaterThanOrEqual(3);
  });

  it('lists only the computers on this server, each a link to it', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const link = await screen.findByRole('link', { name: /atlas/ });
    expect(link.getAttribute('href')).toContain('/computers?sel=atlas.');
    expect(screen.queryByRole('link', { name: /other/ })).toBeNull();
  });

  it('a server with no computer of yours says so', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={[]} whole everyone={[]} subs={[]} />);
    expect(await screen.findByText(detail['sd.computersNone'])).toBeInTheDocument();
  });

  it('an empty list that was not read to its end is not "none": there may be more', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={[]} subs={[]} />);
    expect(await screen.findByText(detail['sd.computersPartial'])).toBeInTheDocument();
    expect(screen.queryByText(detail['sd.computersNone'])).toBeNull();
  });

  it('a runtime that cannot be read says live usage is not available, the rest stays', async () => {
    serve([row()], { status: 409, body: { message: 'shared' } });
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.usageNone'])).toBeInTheDocument();
    expect(screen.getByText('Singapore · SIN-DC1')).toBeInTheDocument();
  });

  it('a failed list read keeps the Servers row and says the detail could not be read', async () => {
    onFetch(() => ({ status: 500, body: { message: 'down' } }));
    await mount(<ServerDetailBody server={{ ...server, cpu: 8, ram: 16, disk: 100 }} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.basic'])).toBeInTheDocument();
    expect(screen.getByText(/8 cores · 16 GB RAM · 100 GB disk/)).toBeInTheDocument();
  });

  it('VMs read as a plain body-font capability, with a reason only where the data proves one', async () => {
    serve([row({ server: { ...row().server, kvm_supported: true } })]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    await screen.findByText(detail['sd.kvm']);
    expect(kvmAnswer()).toBe('Yes');
    cleanup();
    queryClient.clear();
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    await screen.findByText(detail['sd.kvm']);
    expect(kvmAnswer()).toBe('No');
    expect(screen.queryByText(detail['sd.kvmNoFree'], { exact: false })).toBeNull();
    cleanup();
    queryClient.clear();
    serve([row({ is_free_tier: true, rental_end: '2099-01-01T00:00:00.000Z', remaining_days: 99999 })]);
    await mount(<ServerDetailBody server={{ ...server, free: true, days: null }} computers={computers} subs={[]} />);
    await screen.findByText(detail['sd.kvm']);
    expect(kvmCell().textContent).toBe(`No ${detail['sd.kvmNoFree']}`);
    expect(screen.queryByText(/Full virtual machines/)).toBeNull();
    // Not known (null, or no field at all): no row, never a guessed No.
    for (const srv of [{ ...row().server, kvm_supported: null }, (({ kvm_supported: _k, ...rest }) => rest)(row().server)]) {
      cleanup();
      queryClient.clear();
      serve([row({ server: srv })]);
      await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
      expect(await screen.findByText('Singapore · SIN-DC1')).toBeInTheDocument();
      expect(screen.queryByText(detail['sd.kvm'])).toBeNull();
    }
  });

  it('a free server has nothing to renew and offers the plans', async () => {
    serve([row({ is_free_tier: true, rental_end: '2099-01-01T00:00:00.000Z', remaining_days: 99999 })]);
    await mount(<ServerDetailBody server={{ ...server, free: true, days: null }} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.freeNoRenew'])).toBeInTheDocument();
    expect(screen.queryByText(detail['sd.paidUntil'])).toBeNull();
    // A free slice: the quiet upgrade to the plans.
    expect(upgrade()).toHaveAttribute('href', billingLinks.plans);
    expect(upgrade()).toHaveAttribute('data-upgrade', 'quiet');
  });

  it('a paid slice gets the upgrade only near or at its limit: full when full, near from 75 %, none below', async () => {
    serve([rowCap(3, 3)]);
    await mount(<ServerDetailBody server={{ ...server, cap: { used: 3, max: 3 } }} computers={computers} subs={[]} />);
    await screen.findByText(strings['srv.paid']);
    expect(upgrade()).toHaveAttribute('data-upgrade', 'full');
    cleanup();
    queryClient.clear();
    serve([rowCap(3, 4)]);
    await mount(<ServerDetailBody server={{ ...server, cap: { used: 3, max: 4 } }} computers={computers} subs={[]} />);
    await screen.findByText(strings['srv.paid']);
    expect(upgrade()).toHaveAttribute('data-upgrade', 'near');
    cleanup();
    queryClient.clear();
    serve([rowCap(1, 4)]);
    await mount(<ServerDetailBody server={{ ...server, cap: { used: 1, max: 4 } }} computers={computers} subs={[]} />);
    await screen.findByText(strings['srv.paid']);
    expect(upgrade()).toBeNull();
  });

  it('a whole machine gets no upgrade, even full', async () => {
    serve([rowCap(3, 3)]);
    await mount(<ServerDetailBody server={{ ...server, kind: 'metal', cap: { used: 3, max: 3 } }} computers={computers} subs={[]} />);
    await screen.findByText(strings['srv.paid']);
    expect(upgrade()).toBeNull();
  });

  it('an overdue subscription says Payment overdue, shows Pay now as the footer\'s one primary beside since when it is unpaid, and Pay now opens its own pay checkout back to this server; nothing is sent from here', async () => {
    serve([row()]);
    const sub: Subscription = { id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
    // Another server's owed subscription with the same name, listed first: never the one paid here.
    const other: Subscription = { ...sub, id: 'sOther', server_id: 'cccccccccccccccccccccccc' };
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[other, sub]} isOpen onOpenChange={() => undefined} />);
    expect((await screen.findAllByText(strings['sub.stPastDue'])).length).toBeGreaterThan(0);
    // The header line and About's Status say what is owed, never the rental's "Active".
    const d = screen.getByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.lineStatus'], { place: 'Singapore', status: strings['sub.stPastDue'] })));
    expect(screen.getByText(detail['sd.status']).nextElementSibling?.textContent).toBe(strings['sub.stPastDue']);
    // Nothing renews on the past paid_through date. Since when it is unpaid is said once, beside Pay now in the footer
    // (below): the billing facts do not repeat it.
    expect(screen.queryByText(detail['sub.fact.unpaidSince'])).toBeNull();
    expect(screen.queryByText(detail['sub.fact.nextRenewal'])).toBeNull();
    expect(screen.queryByText(interpolate(strings['sub.renews'], { date: 'Oct 20, 2026' }))).toBeNull();
    // Pay now is in the drawer's footer (in view at any scroll), once: the billing row no longer repeats it.
    const dialog = screen.getByRole('dialog', { name: 'Swift Otter' });
    const foot = dialog.querySelector('footer') as HTMLElement;
    expect(within(foot).getAllByRole('button').map((x) => x.textContent?.trim())).toEqual([strings['sub.payNow']]);
    expect(screen.getAllByRole('button', { name: strings['sub.payNow'] })).toHaveLength(1);
    const payNow = within(foot).getByRole('button', { name: strings['sub.payNow'] });
    expect(payNow).toHaveAttribute('data-variant', 'primary');
    // Since when it is unpaid sits beside Pay now, read just before it.
    const unpaid = interpolate(strings['sub.unpaidSince'], { date: 'Oct 20, 2026' });
    expect(foot.querySelector('[data-drawer-reason]')?.textContent).toBe(unpaid);
    payNow.click();
    expect(out.pay).toHaveBeenCalledTimes(1);
    // Back to this server by its id (two servers may share a name).
    expect(out.pay).toHaveBeenCalledWith('s1', `/computers/servers?server=${SID}`);
    expect(out.billing).not.toHaveBeenCalled();
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it('an overdue subscription being stopped still says Payment overdue, with no Pay now', async () => {
    serve([row()]);
    const sub: Subscription = { id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true, active_operation_id: 'op1' };
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[sub]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.lineStatus'], { place: 'Singapore', status: strings['sub.stPastDue'] })));
    expect(d.querySelector('footer')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });

  it.each([
    ['a slice', true, 'sd.kindSlice'],
    ['a whole machine', false, 'sd.kindMetal'],
  ] as const)('the header line of %s names the place, the kind and the state', async (_, isVm, kindKey) => {
    const r = row();
    serve([{ ...r, server: { ...r.server, is_vm: isVm } }]);
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.line'], { place: 'Singapore', kind: detail[kindKey], status: detail['sd.status.active'] })));
  });

  it('with no place, the header line still names the kind and the state', async () => {
    const r = row();
    serve([{ ...r, server: { ...r.server, city: '', is_vm: false } }]);
    await mount(<ServerDetailDrawer server={{ ...server, place: '' }} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.lineKindStatus'], { kind: detail['sd.kindMetal'], status: detail['sd.status.active'] })));
  });

  it('when the server\'s facts cannot be read, the kind comes from the Servers row', async () => {
    onFetch(() => ({ status: 500, body: {} }));
    await mount(<ServerDetailDrawer server={{ ...server, kind: 'metal' }} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.line'], { place: 'Singapore', kind: detail['sd.kindMetal'], status: detail['sd.status.active'] })));
  });

  it('a server with nothing owed has no footer, and its header line says where it is, what kind and its state', async () => {
    serve([row()]);
    const sub: Subscription = { id: 's1', state: 'active', server_id: SID, server_name: 'node-7', paid_through: '2099-10-20T00:00:00.000Z', auto_renew: true };
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[sub]} isOpen onOpenChange={() => undefined} />);
    const dialog = await screen.findByRole('dialog', { name: 'Swift Otter' });
    // The row says no kind here (a slice or a whole machine is not told), so the line is the place and the state.
    await waitFor(() => expect(dialog).toHaveAccessibleDescription(interpolate(detail['sd.lineStatus'], { place: 'Singapore', status: detail['sd.status.active'] })));
    expect(screen.getByText(detail['sd.status']).nextElementSibling?.textContent).toBe(detail['sd.status.active']);
    expect(dialog.querySelector('footer')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });

  it('yearly billing: an owing row shows "Unpaid since" with the monthly price Pay now charges instead of Next renewal; a paid hold and an active row keep their yearly renewal', async () => {
    // Terms as the page's boundary parses them (data.ts select): yearly, $15.00 a month at list, 2 months free.
    const yearly = (rules: [number, number][]) =>
      rules.map(([m, free]) => ({ term_months: m, billed_months: m - free, free_months: free, discount_percent: 0, list_cents: 1500 * m, charge_cents: 1500 * (m - free), savings_cents: 1500 * free, effective_cents_per_month: Math.floor((1500 * (m - free)) / m) }));
    const terms = commerceRules.parseSubTerms({
      billing_term_months: 12,
      next_billing_term_months: null,
      renewal: { ...yearly([[12, 2]])[0], falls_back_to_monthly: false },
      plan: { price_cents_per_month: 1500, billing_terms: yearly([[1, 0], [12, 2]]) },
    });
    const base: Subscription = { id: 's1', state: 'held', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true, plan: { title: 'Small', price_cents_per_month: 1500 }, terms };
    const unpaid = interpolate(detail['sub.fact.unpaidSinceValue'], { date: 'Oct 20, 2026', price: '$15.00' });
    const cases: [string, Partial<Subscription>, string, string][] = [
      ['unpaid hold', { state: 'held', delete_at: '2026-10-27T00:00:00.000Z' }, detail['sub.fact.unpaidSince'], unpaid],
      ['overdue', { state: 'past_due', delete_at: null }, detail['sub.fact.unpaidSince'], unpaid],
      ['overdue, no plan price', { state: 'past_due', delete_at: null, plan: { title: 'Small' } }, detail['sub.fact.unpaidSince'], 'Oct 20, 2026'],
      ['paid hold', { state: 'held', delete_at: null }, detail['sub.fact.nextRenewal'], interpolate(detail['sub.fact.nextRenewalValue'], { date: 'Oct 20, 2026', price: '$150.00' })],
      ['active', { state: 'active', delete_at: null }, detail['sub.fact.nextRenewal'], interpolate(detail['sub.fact.nextRenewalValue'], { date: 'Oct 20, 2026', price: '$150.00' })],
    ];
    for (const [name, o, label, want] of cases) {
      cleanup();
      queryClient.clear();
      serve([row()]);
      await mount(<ServerDetailBody server={server} computers={computers} subs={[{ ...base, ...o }]} />);
      await screen.findByText(label);
      expect(screen.getByText(label).nextElementSibling?.textContent, name).toBe(want);
      // One of the two facts, never both; the Renews words are not shown beside them.
      const other = label === detail['sub.fact.unpaidSince'] ? detail['sub.fact.nextRenewal'] : detail['sub.fact.unpaidSince'];
      expect(screen.queryByText(other), name).toBeNull();
      expect(screen.queryByText(detail['sub.fact.renews']), name).toBeNull();
      expect(screen.queryByText(detail['sub.fact.ends']), name).toBeNull();
    }
  });

  it('with no billing page to go to, no billing button is offered', async () => {
    out.has.billing = false;
    out.has.buy = false;
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    await screen.findByText(strings['srv.paid']);
    expect(screen.queryByRole('button', { name: detail['sd.billingOpen'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
    // An owed subscription in the drawer: no Pay now and no footer, though the header still says what is owed.
    cleanup();
    queryClient.clear();
    serve([row()]);
    const owed: Subscription = { id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[owed]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(interpolate(detail['sd.lineStatus'], { place: 'Singapore', status: strings['sub.stPastDue'] })));
    expect(d.querySelector('footer')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });

  it('a session that may not buy gets no Upgrade and no Pay now; Open billing stays (it only reads)', async () => {
    out.has.buy = false;
    gate.purchase = false;
    serve([row({ is_free_tier: true, rental_end: '2099-01-01T00:00:00.000Z', remaining_days: 99999 })]);
    await mount(<ServerDetailBody server={{ ...server, free: true, days: null }} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.freeNoRenew'])).toBeInTheDocument();
    expect(upgrade()).toBeNull();
    cleanup();
    queryClient.clear();
    serve([row()]);
    const sub: Subscription = { id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
    await mount(<ServerDetailBody server={server} computers={computers} subs={[sub]} />);
    expect((await screen.findAllByText(strings['sub.stPastDue'])).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
    expect(screen.getByRole('button', { name: detail['sd.billingOpen'] })).toBeInTheDocument();
    // The drawer itself: the owed subscription draws no Pay now in the footer either.
    cleanup();
    queryClient.clear();
    serve([row()]);
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[sub]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await screen.findAllByText(strings['sub.stPastDue']);
    expect(d.querySelector('footer')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });

  it('About and Billing are one column of label and value at any drawer width (a widened drawer never splits them in two)', async () => {
    serve([row()]);
    const sub: Subscription = { id: 's1', state: 'active', server_id: SID, server_name: 'node-7', paid_through: '2099-10-20T00:00:00.000Z', auto_renew: true };
    await mount(<ServerDetailBody server={server} computers={computers} subs={[sub]} />);
    for (const name of [detail['sd.about'], detail['sd.billing']]) {
      const dl = await screen.findByLabelText(name, { selector: 'dl' });
      expect(dl.className, name).toMatch(/cols1/);
      expect(dl.className, name).not.toMatch(/cols2/);
    }
  });

  it('a full server says so', async () => {
    serve([row({ server: { ...row().server, computer_capacity: { used: 3, max: 3 } } })]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(strings['srv.capFull'])).toBeInTheDocument();
  });

  it('the drawer carries the server name and reads nothing while closed', async () => {
    serve([row()]);
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[]} isOpen={false} onOpenChange={() => undefined} />);
    expect(calls).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const dialog = await screen.findByRole('dialog', { name: 'Swift Otter' });
    expect(within(dialog).getByText(strings['srv.paid'])).toBeInTheDocument();
  });

  it('opening an old row of a server shows that row, not the newer rental, and reads its runtime', async () => {
    const OLD = '1'.repeat(24);
    const old = row({ id: OLD, status: 'expired', rental_end: '2026-01-01T00:00:00.000Z', remaining_days: 0, amount: '55.00' });
    serve([row(), old]);
    await mount(<ServerDetailBody server={server} rentalId={OLD} computers={computers} subs={[]} />);
    expect(await screen.findByText('$55.00')).toBeInTheDocument();
    expect(screen.getByText('Jan 1, 2026')).toBeInTheDocument();
    expect(screen.queryByText('$70.00')).toBeNull();
    expect(calls.some((c) => c.url.includes(`/rentals/${OLD}/runtime`))).toBe(true);
    expect(calls.some((c) => c.url.includes(`/rentals/${RID}/runtime`))).toBe(false);
  });

  it('a runtime refresh that fails does not leave the older readings up as current', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(interpolate(strings['usage.mem'], { pct: '42' }))).toBeInTheDocument();
    serve([row()], { status: 409, body: { message: 'shared' } });
    await act(async () => {
      await queryClient.refetchQueries();
      await flush();
    });
    expect(await screen.findByText(detail['sd.usageNone'])).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['usage.mem'], { pct: '42' }))).toBeNull();
  });

  it('a list that does not hold the server says the detail is only what the Servers view knew', async () => {
    serve([]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(detail['sd.missing'])).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/runtime'))).toBe(false);
  });

  it('computers and subscriptions that are not known are not said to be none', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={undefined} subs={undefined} />);
    expect(await screen.findByText(detail['sd.computersUnknown'])).toBeInTheDocument();
    expect(screen.getByText(detail['sd.subUnknown'])).toBeInTheDocument();
    expect(screen.queryByText(detail['sd.computersNone'])).toBeNull();
    expect(screen.queryByText(detail['sd.noSub'])).toBeNull();
  });
});

// A calm Verdict plate on top, one Section kind, the loose fallback lines as Facts rows, a
// Section note or a Section state.
describe('server detail: Verdict plate and one Section kind', () => {
  const plate = () => screen.getByRole('group', { name: detail['sd.verdictLabel'] });

  it('the plate says the room left on a server with room', async () => {
    serve([rowCap(1, 3)]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    expect(await screen.findByText(interpolate(detail['sd.verdict.room_other'], { count: 2 }))).toBeInTheDocument();
    expect(plate()).toHaveTextContent(interpolate(detail['sd.verdict.room_other'], { count: 2 }));
  });

  it('a full server is the plate\'s one marked phrase', async () => {
    serve([rowCap(3, 3)]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const mark = await screen.findByText(strings['srv.capFull']);
    expect(plate()).toContainElement(mark);
    expect(plate().querySelectorAll('[data-verdict-mark]')).toHaveLength(1);
  });

  it('a detail that cannot be read is said in the plate, not in a loose line', async () => {
    onFetch(() => ({ status: 500, body: { message: 'down' } }));
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const said = await screen.findByText(detail['sd.basic']);
    expect(plate()).toContainElement(said);
    expect(said.closest('[data-verdict-mark]')).not.toBeNull();
  });

  it('every block is the one Section kind (AnatomySection, as Server control is): an anchor and its own heading', async () => {
    serve([row()]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const ids = { 'server-about': 'sd.about', 'server-usage': 'sd.usage', 'server-computers': 'sd.computers', 'server-billing': 'sd.billing' } as const;
    for (const [id, k] of Object.entries(ids)) {
      const sec = document.getElementById(id);
      expect(sec).not.toBeNull();
      expect(within(sec as HTMLElement).getByRole('heading', { name: detail[k] })).toBeInTheDocument();
    }
  });

  it('subscription and renewal fallbacks are Facts rows, not loose lines', async () => {
    serve([row({ rental_end: null, amount: null, remaining_days: null })]);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const none = await screen.findByText(detail['sd.noSub']);
    expect(none.closest('dd')).not.toBeNull();
    expect(none.closest('dl')).toHaveAttribute('aria-label', detail['sd.billing']);
  });

  it('a free server has one billing row: nothing to renew', async () => {
    serve([row({ is_free_tier: true })]);
    await mount(<ServerDetailBody server={{ ...server, free: true }} computers={computers} subs={[]} />);
    const only = await screen.findByText(detail['sd.freeNoRenew']);
    expect(only.closest('dd')).not.toBeNull();
    expect(only.closest('dl')?.querySelectorAll('dd')).toHaveLength(1);
  });
});

// What the drawer says and offers for each subscription state, by this server's id.
describe('server detail: owed or not, by subscription state', () => {
  const OTHER = 'cccccccccccccccccccccccc';
  const owedSub = (o: Partial<Subscription> = {}): Subscription => ({ id: 's1', state: 'past_due', server_id: SID, server_name: 'node-7', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true, ...o }) as Subscription;
  const drawer = async (subs: Subscription[] | undefined) => {
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={subs} isOpen onOpenChange={() => undefined} />);
    return screen.findByRole('dialog', { name: 'Swift Otter' });
  };
  const desc = (status: string) => interpolate(detail['sd.lineStatus'], { place: 'Singapore', status });
  const aboutStatus = () => screen.queryByText(detail['sd.status'])?.nextElementSibling?.textContent ?? null;
  const OVERDUE = strings['sub.stPastDue'];

  it('two subscriptions with the same server name, the other server first: Pay now pays the one with this server id', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ id: 'sOther', server_id: OTHER }), owedSub({ id: 'sMine' })]);
    within(d.querySelector('footer') as HTMLElement).getByRole('button', { name: strings['sub.payNow'] }).click();
    expect(out.pay).toHaveBeenCalledWith('sMine', `/computers/servers?server=${SID}`);
  });

  it('the same name, only the other server owes: nothing overdue here, no Pay now', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ id: 'sOther', server_id: OTHER }), owedSub({ id: 'sMine', state: 'active', paid_through: '2099-01-01T00:00:00.000Z' })]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(detail['sd.status.active'])));
    expect(d.querySelector('footer')).toBeNull();
    expect(aboutStatus()).toBe(detail['sd.status.active']);
  });

  it('an unpaid hold (delete_at set): Payment overdue in the header and About, Pay now beside since when', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ state: 'held', delete_at: '2026-12-20T00:00:00.000Z' })]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(OVERDUE)));
    expect(aboutStatus()).toBe(OVERDUE);
    expect(d.querySelector('footer [data-drawer-reason]')?.textContent).toBe(interpolate(strings['sub.unpaidSince'], { date: 'Oct 20, 2026' }));
    expect(within(d.querySelector('footer') as HTMLElement).getByRole('button', { name: strings['sub.payNow'] })).toBeInTheDocument();
  });

  it('a paid hold (delete_at null, its start did not complete): never overdue, no footer', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ state: 'held', delete_at: null })]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(detail['sd.status.active'])));
    expect(aboutStatus()).toBe(detail['sd.status.active']);
    expect(d.querySelector('footer')).toBeNull();
  });

  it('a paid hold offers Start it again, which opens Billing\'s step for this subscription and back to this server; none while it is starting', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ id: 'sOther', server_id: OTHER, state: 'held', delete_at: null }), owedSub({ id: 'sMine', state: 'held', delete_at: null })]);
    (await within(d).findByRole('button', { name: detail['sd.startAgain'] })).click();
    expect(out.pay).toHaveBeenCalledTimes(1);
    expect(out.pay).toHaveBeenCalledWith('sMine', `/computers/servers?server=${SID}`);
    expect(within(d).queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });

  it.each([
    ['being started again', { state: 'held', delete_at: null, active_operation_id: 'op1' }],
    ['an unpaid hold', { state: 'held', delete_at: '2026-12-20T00:00:00.000Z' }],
    ['active', { state: 'active', paid_through: '2099-01-01T00:00:00.000Z' }],
  ] as const)('%s: no Start it again', async (_name, o) => {
    serve([row()]);
    const d = await drawer([owedSub(o)]);
    await within(d).findByRole('button', { name: detail['sd.billingOpen'] });
    expect(within(d).queryByRole('button', { name: detail['sd.startAgain'] })).toBeNull();
  });

  it.each(['active', 'provisioning', 'cancelled', 'closed'])('%s: not overdue, no footer', async (state) => {
    serve([row()]);
    const d = await drawer([owedSub({ state, paid_through: '2099-01-01T00:00:00.000Z' })]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(detail['sd.status.active'])));
    expect(aboutStatus()).toBe(detail['sd.status.active']);
    expect(d.querySelector('footer')).toBeNull();
  });

  it('subscriptions not readable (subs undefined): nothing overdue, no price, no footer', async () => {
    serve([row()]);
    const d = await drawer(undefined);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(detail['sd.status.active'])));
    expect(d.querySelector('footer')).toBeNull();
    expect(d.textContent ?? '').not.toContain(OVERDUE);
    expect(d.textContent ?? '').not.toMatch(/Unpaid since/);
  });

  it('owed with a plan price: the reason carries the monthly price', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ plan: { price_cents_per_month: 1500 } } as Partial<Subscription>)]);
    await waitFor(() => expect(d.querySelector('footer [data-drawer-reason]')?.textContent).toBe(interpolate(strings['sub.unpaidSincePrice'], { date: 'Oct 20, 2026', price: commerceRules.centsText(1500) })));
  });

  it('owed with no paid_through: Pay now, and no reason line at all (never an empty "Unpaid since ")', async () => {
    serve([row()]);
    const d = await drawer([owedSub({ paid_through: null } as unknown as Partial<Subscription>)]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(OVERDUE)));
    const foot = d.querySelector('footer') as HTMLElement;
    expect(within(foot).getByRole('button', { name: strings['sub.payNow'] })).toBeInTheDocument();
    expect(foot.querySelector('[data-drawer-reason]')).toBeNull();
  });

  it('owed, may not buy: overdue said as a fact, no Pay now, no footer', async () => {
    out.has.buy = false;
    serve([row()]);
    const d = await drawer([owedSub({ plan: { price_cents_per_month: 1500 } } as Partial<Subscription>)]);
    await waitFor(() => expect(d).toHaveAccessibleDescription(desc(OVERDUE)));
    expect(aboutStatus()).toBe(OVERDUE);
    expect(d.querySelector('footer')).toBeNull();
  });
});
