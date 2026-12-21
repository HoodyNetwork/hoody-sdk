// The words a server is named with, in one family: the computer's Overview, the server panel and the Servers list say
// the same kind for the same server, in the Plans page's words. The panel's Usage section speaks about the server (not
// about one computer), its renewal row's label fits its value, and a payment that is due is said once.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import { renderPage } from '@app/testing';
import type { Computer, Server, Subscription } from '../types';
import page from '../page';
import strings from '../strings.en.json';
import { ServerDetailBody, ServerDetailDrawer } from './ServerDetail';
import detail from './ServerDetail.strings.en.json';

const out = vi.hoisted(() => ({ billing: vi.fn(), plans: vi.fn(), pay: vi.fn(), has: { billing: true, buy: true } }));
vi.mock('./useOut', () => ({
  useOut: () => ({ ...out, has: out.has, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const RID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const row = (isVm: boolean) => ({
  id: RID,
  status: 'active',
  remaining_days: 38,
  server_id: SID,
  is_free_tier: false,
  server: { id: SID, name: 'node-7', display_name: 'Swift Otter', country: 'SG', city: 'Singapore', kvm_supported: false, is_vm: isVm, specs: { cpu: { cores: 4 }, ram: { capacity_gb: 8 }, disks: { total_gb: 80 } } },
});
const server: Server = { id: SID, name: 'node-7', displayName: 'Swift Otter', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: null };
const computers = [{ id: '0123456789abcdef0000a1b2', name: 'atlas', status: 'running', project_id: 'p', server_id: SID } as Computer];
const sub = (o: Partial<Subscription> = {}): Subscription => ({ id: 's1', state: 'active', server_id: SID, server_name: 'node-7', paid_through: '2026-12-19T00:00:00.000Z', auto_renew: true, ...o }) as Subscription;

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const mount = async (el: React.ReactElement) => {
  render(<QueryClientProvider client={queryClient}>{el}</QueryClientProvider>);
  await act(flush);
};
const serve = (isVm = true) =>
  onFetch((c) => (c.url.includes('/runtime') ? { status: 200, body: { data: { scope: 'server', cpu: { busy_pct: 12 }, mem: { pct: 41 }, storage: { pct: 23 }, stale: false } } } : { status: 200, body: { data: [row(isVm)] } }));
const valueOf = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent ?? null;

beforeEach(() => {
  boot();
  queryClient.clear();
  out.has.billing = true;
  out.has.buy = true;
});

describe('one wording for what a server runs on', () => {
  it('the Overview and the server panel use the same words: Shared hardware for a plan or free server, Bare metal for a whole machine', () => {
    expect(strings['ov.kind.slice']).toBe('Shared hardware');
    expect(strings['ov.kind.free']).toBe(strings['ov.kind.slice']);
    expect(detail['sd.kindSlice']).toBe(strings['ov.kind.slice']);
    expect(strings['ov.kind.metal']).toBe('Bare metal');
    expect(detail['sd.kindMetal']).toBe(strings['ov.kind.metal']);
    // The Servers list's group for the same servers.
    expect(strings['srv.group.subserver']).toBe('Paid plans');
  });

  it('no text of the Computers page or the server panel names a server by a word only Hoody uses', () => {
    for (const [table, name] of [[strings, 'strings'], [detail, 'ServerDetail.strings']] as const)
      for (const [key, value] of Object.entries(table)) expect(String(value), `${name} ${key}`).not.toMatch(/subserver|shared[ ]host|slice of|host reinstalled/i);
  });

  it.each([
    ['a plan server', true, 'Shared hardware'],
    ['a whole machine', false, 'Bare metal'],
  ] as const)('the panel of %s says so in its header line and its Kind row', async (_n, isVm, words) => {
    serve(isVm);
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d).toHaveAccessibleDescription(`Singapore · ${words} · Active`));
    expect(valueOf(detail['sd.kind'])).toBe(words);
  });

  it.each([['says it is no slice', false], ['does not say', undefined]] as const)('a free server is Shared hardware in the header line and the Kind row, also when its answer %s', async (_n, isVm) => {
    const { is_vm: _drop, ...bare } = row(true).server;
    onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: {} } : { status: 200, body: { data: [{ ...row(true), is_free_tier: true, server: isVm === undefined ? bare : { ...bare, is_vm: isVm } }] } }));
    await mount(<ServerDetailDrawer server={{ ...server, free: true, days: null }} computers={computers} subs={[]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d.getAttribute('aria-describedby') ? d : null).not.toBeNull());
    await waitFor(() => expect(valueOf(detail['sd.kind'])).toBe('Shared hardware'));
    expect(screen.queryByText('Bare metal')).toBeNull();
  });
});

describe('server panel: Usage speaks about the server', () => {
  it.each([['a plan server', true], ['a whole machine', false]] as const)('on %s the sentence is the server\'s own, never the one a computer\'s Usage shows', async (_n, isVm) => {
    serve(isVm);
    await mount(<ServerDetailBody server={server} computers={computers} subs={[]} />);
    const usage = (await screen.findByRole('heading', { name: detail['sd.usage'] })).closest('section') as HTMLElement;
    expect(within(usage).getByText(detail['sd.usageShared'])).toBeInTheDocument();
    expect(usage.textContent ?? '').not.toMatch(/reserved for this one|its own disk limit/);
  });
});

describe('server panel: the renewal row is named for what it says', () => {
  it('auto-renew off: the row is "Ends" with the date, and nothing is labelled Renews', async () => {
    serve();
    await mount(<ServerDetailBody server={server} computers={computers} subs={[sub({ auto_renew: false })]} />);
    await screen.findByText(detail['sub.fact.ends'], { selector: 'dt' });
    expect(valueOf(detail['sub.fact.ends'])).toBe('Dec 19, 2026');
    expect(screen.queryByText(detail['sub.fact.renews'], { selector: 'dt' })).toBeNull();
    expect(screen.queryByText('Renews', { selector: 'dt' })).toBeNull();
  });

  it('auto-renew on (no term read): the row is "Renews" with the date alone, the word said once', async () => {
    serve();
    await mount(<ServerDetailBody server={server} computers={computers} subs={[sub()]} />);
    await screen.findByText(detail['sub.fact.renews'], { selector: 'dt' });
    expect(valueOf(detail['sub.fact.renews'])).toBe('Dec 19, 2026');
    expect(screen.queryByText(detail['sub.fact.ends'], { selector: 'dt' })).toBeNull();
  });

  it('the Servers page: the column that holds "Renews …" and "Ends …" has a header that fits both', async () => {
    await renderPage(page, { path: '/computers/servers', state: 'paidHeld' });
    await userEvent.click(await screen.findByRole('radio', { name: 'List' }, { timeout: 8000 }));
    const table = await screen.findByRole('table', { name: strings['srv.title'] }, { timeout: 8000 });
    const ends = await within(table).findByText(/^Ends /, undefined, { timeout: 8000 });
    expect(ends).toBeInTheDocument();
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent?.trim());
    expect(headers).toContain(strings['srv.sub.renews']);
    expect(headers).not.toContain('Renews');
  });
});

describe('server panel: a payment that is due is said once', () => {
  const owed = sub({ state: 'past_due', paid_through: '2026-10-20T00:00:00.000Z', plan: { price_cents_per_month: 1200 } } as Partial<Subscription>);

  it('with Pay now in the footer, since when it is unpaid stands beside it and the billing facts do not repeat it', async () => {
    serve();
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[owed]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await waitFor(() => expect(d.querySelector('footer [data-drawer-reason]')?.textContent).toBe('Unpaid since Oct 20, 2026 · $12.00/mo'));
    expect((d.textContent ?? '').match(/Unpaid since/g)).toHaveLength(1);
    expect(screen.queryByText(detail['sub.fact.unpaidSince'], { selector: 'dt' })).toBeNull();
  });

  it('a session that cannot pay has no footer: the billing facts keep the row', async () => {
    out.has.buy = false;
    serve();
    await mount(<ServerDetailDrawer server={server} computers={computers} subs={[owed]} isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' });
    await screen.findByText(detail['sub.fact.unpaidSince'], { selector: 'dt' });
    expect(d.querySelector('footer')).toBeNull();
    expect(valueOf(detail['sub.fact.unpaidSince'])).toBe('Oct 20, 2026 · $12.00/mo');
    expect((d.textContent ?? '').match(/Unpaid since/g)).toHaveLength(1);
  });
});
