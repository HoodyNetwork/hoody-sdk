// The Backups tab as the user meets it, on real core (fixture transport): the glance, the list, Take (its drawer from the
// card head), New computer from a snapshot (the row's ⋯ menu), and the unknown-outcome rule for both changes (one send, an unknown outcome held until a fresh read proves it or a warned
// Dismiss of the shown hold; never shown as failed; a remount or a realm switch shows the hold, never a fresh form).
import { answers, bootFixtureCore, containersRoute, FIXTURE_REALM, fixtureSession, heldChanges, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
import { bump, setRealm } from '@core/ctx';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { interpolate } from '@kit';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { networkSettingRoute } from '../firewall.data';
import ruleStrings from '../parts/CopyRules.strings.en.json';
import { routes } from '../routes';
import type { Computer } from '../types';
import { snapshotRows } from './fixtures';
import { COPY_FROM_LOCK, SNAP_LOCK, useTakeSnapshot } from './data';
import { snapshotRoutes } from './routes';
import { SnapshotsTab } from './SnapshotsTab';
import pickStrings from '../../../kit/pick/strings.en.json';
import strings from './strings.en.json';

/** The tables read the URL (kit DataTable): the tab renders inside a memory router. */
const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;

const P = 'p'.repeat(24);
const S1 = 's'.repeat(24);
const C: Computer = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: P, server_id: S1, server_name: 'n12' } as Computer;

interface World { servers?: Array<Record<string, unknown>>; malformed?: boolean; snaps: Array<Record<string, unknown>>; rows: Array<Record<string, unknown>>; takes: unknown[]; copies: unknown[]; drops: string[]; lists: number; max: number; rowReads?: number }

function rules(w: World, o: { take?: 'ok' | 'pending' | string; copy?: 'ok' | 'pending' | 'SNAPSHOT_REPLACED'; drop?: 'ok' | 'pending'; servers?: Array<Record<string, unknown>> } = {}): FixtureRule[] {
  const unknown = answers.pending5xx(502);
  return [
    reply(snapshotRoutes.list, () => {
      w.lists += 1;
      if (w.malformed) return answers.ok({ data: {} });
      return answers.ok({ data: { computer_id: C.id, snapshot_count: w.snaps.length, max_snapshots: w.max, snapshots: w.snaps } });
    }),
    reply(snapshotRoutes.create, (r: FixtureRequest) => {
      w.takes.push(r.body);
      const take = o.take ?? 'ok';
      if (take === 'pending') return unknown;
      if (take !== 'ok') return answers.refused(400, take);
      const alias = String((r.body as { alias?: string }).alias);
      w.snaps = [{ name: alias, alias, created_at: '2026-10-24T06:00:00.000Z', size: 1 }, ...w.snaps];
      return answers.ok({ statusCode: 201, data: { snapshot: { name: alias, alias } } });
    }),
    reply(snapshotRoutes.remove, (r: FixtureRequest) => {
      const name = decodeURIComponent(r.path.split('/').pop() ?? '');
      w.drops.push(name);
      if ((o.drop ?? 'ok') === 'pending') return unknown;
      w.snaps = w.snaps.filter((x) => x.name !== name);
      return answers.ok({ data: { snapshot_name: name } });
    }),
    reply(snapshotRoutes.copyFrom, (r: FixtureRequest) => {
      w.copies.push(r.body);
      if (o.copy === 'SNAPSHOT_REPLACED') return answers.refused(412, o.copy);
      return (o.copy ?? 'ok') === 'pending' ? unknown : answers.ok({ statusCode: 201, data: { id: 'f'.repeat(24), status: 'copying' } });
    }),
    reply(containersRoute, () => {
      w.rowReads = (w.rowReads ?? 0) + 1;
      return answers.ok({ data: { computers: w.rows } });
    }),
    reply(routes.projects, answers.ok({ data: { projects: [{ id: P, alias: 'Personal' }] } })),
    reply(networkSettingRoute, answers.ok({ statusCode: 200, data: { configured: true, type: 'block', status: 'running' } })),
    reply(routes.servers, () => answers.ok({ data: w.servers ?? o.servers ?? [{ server: { id: S1, name: 'n12', city: 'Singapore', specs: {} }, status: 'active' }] })),
  ];
}

const world = (): World => ({ snaps: snapshotRows.map((x) => ({ ...x })), rows: [{ id: C.id, name: 'atlas', project_id: P }], takes: [], copies: [], drops: [], lists: 0, max: 10 });

function mount(c: Computer = C, canWrite = true) {
  return render(
    routed(<QueryClientProvider client={queryClient}>
      <SnapshotsTab computer={c} canWrite={canWrite} />
    </QueryClientProvider>),
  );
}

// The tab is the page; the copy form is its drawer.
const tab = () => document.body;
const dlg = () => screen.getByRole('dialog');
const switchTo = (r: string) => act(() => { setRealm(r); bump('switch'); });
const user = () => userEvent.setup();
/** Another tab's sender of a snapshot, on the same core: its lost answer is held without this tab's drawer sending anything. */
let otherTake: ReturnType<typeof useTakeSnapshot> | null = null;
function OtherTab() {
  otherTake = useTakeSnapshot();
  return null;
}
/** The Take button in the Snapshots card head (the drawer's submit has the same words, so the card's own). */
const takeHead = () => within(document.getElementById('snapshots')!).getByRole('button', { name: strings['take.go'] });
/** Opens the Take drawer from the card head and gives it. */
async function openTake() {
  await user().click(takeHead());
  return screen.findByRole('dialog');
}
/** The drawer's Take submit. */
const takeGo = async () => user().click(within(await screen.findByRole('dialog')).getByRole('button', { name: strings['take.go'] }));
const rowOf = async (name: string) => (await screen.findByText(name)).closest('[data-row-id]') as HTMLElement;
/** A row's ⋯ menu item (opened from that row). */
async function menuItem(snap: string, label: string) {
  await user().click(within(await rowOf(snap)).getByRole('button', { name: 'Row actions' }));
  return within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(label) });
}
const closeMenu = async () => user().keyboard('{Escape}');
/** Every row menu holds this item off (aria-disabled), looked at row by row. */
async function allOff(label: string, snaps = ['before-upgrade', 'snap-20261018-2140']) {
  for (const n of snaps) {
    expect(await menuItem(n, label)).toHaveAttribute('aria-disabled', 'true');
    await closeMenu();
  }
}

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('snapshots tab: list and take', () => {
  it('lists the kept snapshots with the count and cap', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    expect(await within(tab()).findByText('before-upgrade')).toBeInTheDocument();
    expect(within(tab()).getByText('snap-20261018-2140')).toBeInTheDocument();
    expect(within(document.getElementById('snap-glance')!).getByText('2 of 10')).toBeInTheDocument();
    expect(within(tab()).getAllByRole('button', { name: /^Restore / })).toHaveLength(2);
    expect(await menuItem('before-upgrade', strings['snap.row.new'])).toBeInTheDocument();
  });

  it('Take sends one POST with the typed name as the alias, then the list shows it', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'pre-deploy');
    await takeGo();
    expect(await within(tab()).findByText('pre-deploy')).toBeInTheDocument();
    // A proved take closes the drawer and says so in the card.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(document.getElementById('snapshots')!).getByText(strings['take.done'])).toBeInTheDocument();
    expect(w.takes).toEqual([{ alias: 'pre-deploy' }]);
  });

  it('a typed name survives a list read that moves (a refetch never replaces it)', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'mine');
    const before = w.lists;
    w.snaps = [{ name: 'other', alias: null, created_at: '2026-10-24T07:00:00.000Z', size: 1 }, ...w.snaps];
    await act(async () => { await queryClient.invalidateQueries(); });
    await waitFor(() => expect(w.lists).toBeGreaterThan(before));
    expect(await within(tab()).findByText('other')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: strings['field.snapName'] })).toHaveValue('mine');
  });

  it('an invalid name or a computer that cannot take one sends nothing', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount({ ...C, status: 'paused' } as Computer);
    await within(tab()).findByText('before-upgrade');
    // Take stays focusable but does nothing, and says why.
    expect(takeHead()).toHaveAttribute('aria-disabled', 'true');
    expect(takeHead()).toHaveAccessibleDescription(strings['take.state']);
    await user().click(takeHead());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(w.takes).toEqual([]);
  });

  it('an invalid name in the drawer keeps its Take off', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, '-bad name-');
    await takeGo();
    expect(w.takes).toEqual([]);
  });

  it('a cleared name is marked at the field (the form needs one though it opens filled in)', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    // The suggested name is no error.
    expect(field).not.toHaveAttribute('aria-invalid', 'true');
    await user().clear(field);
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    await takeGo();
    expect(w.takes).toEqual([]);
  });

  it('a refusal keeps its sentence and is not held', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'COMPUTER_SNAPSHOT_LIMIT' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await openTake();
    await takeGo();
    expect(await within(screen.getByRole('dialog')).findByText(strings['err.COMPUTER_SNAPSHOT_LIMIT'])).toBeInTheDocument();
    expect(within(tab()).queryByText(/A snapshot named .+ may already have been taken/)).toBeNull();
    expect(w.takes).toHaveLength(1);
  });

  it('a refusal code the tab has no sentence for reads the kit\'s general words, not held', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'SOME_OTHER_REFUSAL' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await openTake();
    await takeGo();
    const d = screen.getByRole('dialog');
    expect(await within(d).findByText("Didn't go through")).toBeInTheDocument();
    for (const [k, v] of Object.entries(strings)) if (k.startsWith('err.')) expect(within(d).queryByText(v)).toBeNull();
    expect(within(tab()).queryByText(/A snapshot named .+ may already have been taken/)).toBeNull();
    expect(w.takes).toHaveLength(1);
  });
});

describe('snapshots tab: Take reads the list first', () => {
  it('a name the fresh list already holds sends nothing and says so', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'late-one');
    // Another tab takes a snapshot of that name after this tab's list was read.
    w.snaps = [{ name: 'late-one', alias: 'late-one', created_at: '2026-10-24T05:00:00.000Z', size: 1 }, ...w.snaps];
    await takeGo();
    expect(await within(d).findByText(interpolate(strings['take.taken'], { name: 'late-one' }))).toBeInTheDocument();
    expect(w.takes).toEqual([]);
    expect(heldChanges(SNAP_LOCK, { realm: 'all' })).toHaveLength(0);
  });

  it('a list that cannot be read just before the send sends nothing and says so', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    w.malformed = true;
    await takeGo();
    expect(await within(d).findByText(strings['take.unread'])).toBeInTheDocument();
    expect(w.takes).toEqual([]);
  });

  it('an unknown take sent after a fresh list lacked its name is held marked fresh', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await openTake();
    await takeGo();
    await within(screen.getByRole('dialog')).findByText(/A snapshot named .+ may already have been taken/);
    expect(heldChanges(SNAP_LOCK, { realm: 'all' }).map((h) => (h.identity as { fresh?: boolean } | undefined)?.fresh)).toEqual([true]);
  });
});

describe('snapshots tab: an unknown take', () => {
  it('is held across a remount, never sent again, and freed only by a list showing the sent name', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    const first = mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'lost-one');
    await takeGo();
    // The drawer shows the hold instead of the form.
    expect(await within(d).findByText(/A snapshot named lost-one may already have been taken/)).toBeInTheDocument();
    expect(within(tab()).queryByRole('textbox', { name: strings['field.snapName'] })).toBeNull();
    expect(within(tab()).queryByText(/failed|could not be (taken|deleted|made)/i)).toBeNull();
    first.unmount();
    mount();
    expect(await within(tab()).findByText(/A snapshot named lost-one may already have been taken/)).toBeInTheDocument();
    expect(takeHead()).toHaveAttribute('aria-disabled', 'true');
    expect(takeHead()).toHaveAccessibleDescription(strings['take.heldReason']);
    // A list without the name proves nothing.
    await user().click(within(tab()).getAllByRole('button', { name: strings['held.check'] })[0]!);
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(within(tab()).getByText(/A snapshot named lost-one may already have been taken/)).toBeInTheDocument();
    // The snapshot shows up: Check again frees the hold.
    w.snaps = [{ name: 'lost-one', alias: 'lost-one', created_at: '2026-10-24T06:00:00.000Z', size: 1 }, ...w.snaps];
    await user().click(within(tab()).getAllByRole('button', { name: strings['held.check'] })[0]!);
    await waitFor(() => expect(within(tab()).queryByText(/A snapshot named .+ may already have been taken/)).toBeNull());
    expect(takeHead()).not.toHaveAttribute('aria-disabled');
    const again = await openTake();
    expect(within(again).getByRole('textbox', { name: strings['field.snapName'] })).toBeInTheDocument();
    expect(w.takes).toHaveLength(1);
  });

  it('a warned Dismiss frees exactly the shown hold and sends nothing', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await openTake();
    await takeGo();
    await within(screen.getByRole('dialog')).findByText(/A snapshot named .+ may already have been taken/);
    await user().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user().click(within(tab()).getByRole('button', { name: strings['held.dismiss'] }));
    const ask = await screen.findByRole('alertdialog').catch(() => screen.getAllByRole('dialog').at(-1)!);
    await user().click(within(ask).getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(() => expect(screen.queryByText(/A snapshot named .+ may already have been taken/)).toBeNull());
    expect(w.takes).toHaveLength(1);
  });

  it.each(['held.check', 'held.dismiss'] as const)('closed over its hold and ended in the list by %s, it leaves neither its days nor its name in the next form', async (way) => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'lost-one');
    await user().type(within(d).getByRole('textbox', { name: strings['take.expiry'] }), '3');
    await takeGo();
    await within(screen.getByRole('dialog')).findByText(/A snapshot named lost-one may already have been taken/);
    await user().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    if (way === 'held.check') w.snaps = [{ name: 'lost-one', alias: 'lost-one', created_at: '2026-10-24T06:00:00.000Z', size: 1 }, ...w.snaps];
    await user().click(within(tab()).getByRole('button', { name: strings[way] }));
    if (way === 'held.dismiss') {
      const ask = await screen.findByRole('alertdialog').catch(() => screen.getAllByRole('dialog').at(-1)!);
      await user().click(within(ask).getByRole('button', { name: strings['held.dismissGo'] }));
    }
    await waitFor(() => expect(screen.queryByText(/A snapshot named .+ may already have been taken/)).toBeNull());
    await waitFor(() => expect(takeHead()).not.toHaveAttribute('aria-disabled'));
    const again = await openTake();
    expect(within(again).getByRole('textbox', { name: strings['take.expiry'] })).toHaveValue('');
    const suggested = within(again).getByRole('textbox', { name: strings['field.snapName'] });
    expect(suggested).not.toHaveValue('lost-one');
    expect(suggested).not.toHaveValue('');
    expect(w.takes).toHaveLength(1);
  });

  it("closed over a hold of another tab: the name and days typed here, never sent, are in the form when it opens again", async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    render(<QueryClientProvider client={queryClient}><OtherTab /></QueryClientProvider>);
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'mine');
    await user().type(within(d).getByRole('textbox', { name: strings['take.expiry'] }), '3');
    // The other tab's snapshot of the same computer loses its answer: this drawer shows its hold in place of the form.
    await act(async () => { await otherTake!.mutateAsync({ id: C.id, name: 'theirs', fresh: true }).catch(() => undefined); });
    await within(screen.getByRole('dialog')).findByText(/A snapshot named theirs may already have been taken/);
    await user().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    w.snaps = [{ name: 'theirs', alias: 'theirs', created_at: '2026-10-24T06:00:00.000Z', size: 1 }, ...w.snaps];
    await user().click(within(tab()).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(screen.queryByText(/A snapshot named .+ may already have been taken/)).toBeNull());
    await waitFor(() => expect(takeHead()).not.toHaveAttribute('aria-disabled'));
    const again = await openTake();
    expect(within(again).getByRole('textbox', { name: strings['field.snapName'] })).toHaveValue('mine');
    expect(within(again).getByRole('textbox', { name: strings['take.expiry'] })).toHaveValue('3');
    expect(w.takes).toHaveLength(1);
  });

  it("a hold of another tab proved inside the drawer gives the form back with what was typed here", async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    render(<QueryClientProvider client={queryClient}><OtherTab /></QueryClientProvider>);
    mount();
    await within(tab()).findByText('before-upgrade');
    const d = await openTake();
    const field = within(d).getByRole('textbox', { name: strings['field.snapName'] });
    await user().clear(field);
    await user().type(field, 'mine');
    await user().type(within(d).getByRole('textbox', { name: strings['take.expiry'] }), '3');
    await act(async () => { await otherTake!.mutateAsync({ id: C.id, name: 'theirs', fresh: true }).catch(() => undefined); });
    await within(screen.getByRole('dialog')).findByText(/A snapshot named theirs may already have been taken/);
    w.snaps = [{ name: 'theirs', alias: 'theirs', created_at: '2026-10-24T06:00:00.000Z', size: 1 }, ...w.snaps];
    await user().click(within(screen.getByRole('dialog')).getByRole('button', { name: strings['held.check'] }));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: strings['field.snapName'] })).toHaveValue('mine'));
    expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: strings['take.expiry'] })).toHaveValue('3');
    expect(w.takes).toHaveLength(1);
  });
});

describe('snapshots tab: a new computer from a snapshot', () => {
  it('sends one copy with source_snapshot, the suggested name and the project, from its drawer', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    expect(await within(dlg()).findByRole('textbox', { name: strings['field.name'] })).toHaveValue('atlas-before-upgrade');
    await user().click(within(dlg()).getByRole('button', { name: strings['from.go'] }));
    await waitFor(() => expect(w.copies).toHaveLength(1));
    // The snapshot's created time exactly as the list gave it; the source's firewall and network rules unless a box is cleared.
    expect(w.copies[0]).toEqual({ name: 'atlas-before-upgrade', target_project_id: P, target_server_id: S1, source_snapshot: 'before-upgrade', source_snapshot_created_at: snapshotRows[0]!.created_at, copy_firewall_rules: true, copy_network_rules: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('the boxes say the rules are the ones set now, not the snapshot\'s; a cleared box is sent as false', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    expect(await within(dlg()).findByRole('group', { name: ruleStrings['group.now'] })).toBeInTheDocument();
    await user().click(await within(dlg()).findByRole('checkbox', { name: new RegExp(`^${ruleStrings.firewall}`) }));
    await user().click(within(dlg()).getByRole('button', { name: strings['from.go'] }));
    await waitFor(() => expect(w.copies).toHaveLength(1));
    expect(w.copies[0]).toMatchObject({ copy_firewall_rules: false, copy_network_rules: true });
  });

  it('waits for the source\'s network setting: it can be sent only once the box is there', async () => {
    const w = world();
    const slow = reply(networkSettingRoute, answers.slow({ statusCode: 200, data: { configured: true, type: 'block', status: 'running' } }, 1500));
    bootFixtureCore({ rules: [slow, ...rules(w)] });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    expect(await within(dlg()).findByText(ruleStrings.reading)).toBeInTheDocument();
    await waitFor(() => expect(within(dlg()).getByRole('button', { name: strings['from.go'] })).toBeEnabled(), { timeout: 8000 });
    expect(within(dlg()).getByRole('checkbox', { name: ruleStrings.network })).toBeChecked();
  });

  it('locks the boxes while the copy is being sent: a change then would show and never be sent', async () => {
    const w = world();
    const slow = reply(snapshotRoutes.copyFrom, (r: FixtureRequest) => {
      w.copies.push(r.body);
      return answers.slow({ statusCode: 201, data: { id: 'f'.repeat(24), status: 'copying' } }, 1500);
    });
    bootFixtureCore({ rules: [slow, ...rules(w)] });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await within(dlg()).findByRole('checkbox', { name: ruleStrings.network });
    await user().click(within(dlg()).getByRole('button', { name: strings['from.go'] }));
    await waitFor(() => expect(w.copies).toHaveLength(1));
    expect(within(dlg()).getByRole('checkbox', { name: ruleStrings.firewall })).toBeDisabled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8000 });
  });

  it('offers only the computer\'s own server: another listed server is never offered or sent', async () => {
    const S2 = 't'.repeat(24);
    const w = world();
    bootFixtureCore({ rules: rules(w, { servers: [{ server: { id: S2, name: 'other-9', city: 'Paris', specs: {} }, status: 'active' }, { server: { id: S1, name: 'n12', city: 'Singapore', specs: {} }, status: 'active' }] }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await waitFor(() => expect(within(dlg()).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) })).toHaveTextContent(/Singapore/));
    await user().click(within(dlg()).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) }));
    const opts = await screen.findAllByRole('option');
    expect(opts.map((o) => o.textContent ?? '').some((x) => /other-9/.test(x))).toBe(false);
    expect(opts).toHaveLength(1);
    await user().keyboard('{Escape}');
    await user().click(within(dlg()).getByRole('button', { name: strings['from.go'] }));
    await waitFor(() => expect(w.copies).toHaveLength(1));
    expect((w.copies[0] as { target_server_id?: string }).target_server_id).toBe(S1);
  });

  it('the computer\'s own server not listed: it is offered as the computer names it, never another', async () => {
    const S2 = 't'.repeat(24);
    const w = world();
    bootFixtureCore({ rules: rules(w, { servers: [{ server: { id: S2, name: 'other-9', city: 'Paris', specs: {} }, status: 'active' }] }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await waitFor(() => expect(within(dlg()).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) })).toHaveTextContent(pickStrings['server.unknown']));
    await user().click(within(dlg()).getByRole('button', { name: strings['from.go'] }));
    await waitFor(() => expect(w.copies).toHaveLength(1));
    expect((w.copies[0] as { target_server_id?: string }).target_server_id).toBe(S1);
  });

  it('the computer\'s own server listed without room: no other server is offered and nothing is sent', async () => {
    const S2 = 't'.repeat(24);
    const w = world();
    bootFixtureCore({ rules: rules(w, { servers: [{ server: { id: S2, name: 'other-9', city: 'Paris', specs: {} }, status: 'active' }, { server: { id: S1, name: 'n12', city: 'Singapore', specs: {}, computer_capacity: { used: 2, max: 2 } }, status: 'active' }] }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await within(dlg()).findByText(strings['field.noRoom']);
    const go = within(dlg()).getByRole('button', { name: strings['from.go'] });
    if (!go.hasAttribute('disabled') && go.getAttribute('aria-disabled') !== 'true') await user().click(go);
    await new Promise((r) => setTimeout(r, 300));
    expect(w.copies).toHaveLength(0);
  });

  it('the own server filling up while the drawer is open: the field empties and nothing is sent', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await waitFor(() => expect(within(dlg()).getByRole('button', { name: new RegExp(`${strings['field.server']}$`) })).toHaveTextContent(/Singapore/));
    w.servers = [{ server: { id: S1, name: 'n12', city: 'Singapore', specs: {}, computer_capacity: { used: 2, max: 2 } }, status: 'active' }];
    await act(async () => { await queryClient.invalidateQueries(); });
    await within(dlg()).findByText(strings['field.noRoom']);
    const go = within(dlg()).getByRole('button', { name: strings['from.go'] });
    if (!go.hasAttribute('disabled') && go.getAttribute('aria-disabled') !== 'true') await user().click(go);
    await new Promise((r) => setTimeout(r, 300));
    expect(w.copies).toHaveLength(0);
  });

  it('SNAPSHOT_REPLACED (412): its own sentence, nothing held, and the list is read again', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { copy: 'SNAPSHOT_REPLACED' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const lists = w.lists;
    await user().click(await within(dlg()).findByRole('button', { name: strings['from.go'] }));
    expect((await screen.findAllByText(strings['err.SNAPSHOT_REPLACED'])).length).toBeGreaterThan(0);
    expect(screen.queryByText(/may already have been made/)).toBeNull();
    await waitFor(() => expect(w.lists).toBeGreaterThan(lists + 1));
    expect(heldChanges(COPY_FROM_LOCK, { realm: 'all' })).toHaveLength(0);
    expect(w.copies).toHaveLength(1);
  });

  it('closing the copy form after an edit asks before the edit is lost', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const field = await within(dlg()).findByRole('textbox', { name: strings['field.name'] });
    await user().clear(field);
    await user().type(field, 'mine-now');
    await user().keyboard('{Escape}');
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(within(dlg()).getByRole('textbox', { name: strings['field.name'] })).toHaveValue('mine-now');
    expect(w.copies).toEqual([]);
  });

  it('an unknown copy is held, shown in the tab after a remount, and only a new row of exactly that origin, handed to the host, frees it', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { copy: 'pending' }) });
    const first = mount();
    await within(tab()).findByText('before-upgrade');
    // The page's list is in before the press: what it shows under the name is what a read-back must not count.
    await waitFor(() => expect(w.rowReads ?? 0).toBeGreaterThan(0));
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await user().click(await within(dlg()).findByRole('button', { name: strings['from.go'] }));
    expect(await within(dlg()).findByText(/A computer named atlas-before-upgrade may already have been made/)).toBeInTheDocument();
    expect(within(dlg()).queryByRole('button', { name: strings['from.go'] })).toBeNull();
    first.unmount();
    mount();
    // The tab shows the held copy above the list, and no snapshot offers a fresh copy while it is held.
    expect(await within(tab()).findByText(/A computer named atlas-before-upgrade may already have been made/)).toBeInTheDocument();
    await within(tab()).findByText('before-upgrade');
    await allOff(strings['snap.row.new']);
    const at = snapshotRows[0]!.created_at;
    const made = (more: Record<string, unknown>) => ({ id: 'f'.repeat(24), name: 'atlas-before-upgrade', project_id: P, server_id: S1, realm_ids: [FIXTURE_REALM], status: 'copying', source_computer_id: C.id, source_snapshot: 'before-upgrade', source_snapshot_created_at: at, copy_dispatched_at: '2026-10-25T08:00:00.000Z', ...more });
    const check = async () => {
      const reads = w.rowReads ?? 0;
      await user().click(within(tab()).getByRole('button', { name: strings['held.check'] }));
      await waitFor(() => expect(w.rowReads ?? 0).toBeGreaterThan(reads));
      await act(async () => new Promise((r) => setTimeout(r, 50)));
    };
    const base = [...w.rows];
    // The hold records the realm it was sent under: the realm shown.
    expect(heldChanges(COPY_FROM_LOCK, { realm: 'all' })[0]?.identity).toMatchObject({ realm: FIXTURE_REALM });
    // None of these is this copy: not handed to the host yet (it may still be refused and removed), another origin
    // (a live copy, another snapshot, another snapshot of that name), a failed copy, another project, a row the list
    // already showed at the press, or an identical row that lives only in another realm.
    for (const r of [made({ realm_ids: ['b'.repeat(24)] }), made({ copy_dispatched_at: null }), made({ source_snapshot: null }), made({ source_snapshot: 'snap-20261018-2140' }), made({ source_snapshot_created_at: '2026-10-25T07:00:00.000Z' }), made({ source_computer_id: 'd'.repeat(24) }), made({ status: 'failed' }), made({ project_id: 'q'.repeat(24) }), made({ id: C.id })]) {
      w.rows = [...base, r];
      await check();
      expect(within(tab()).getByText(/may already have been made/)).toBeInTheDocument();
    }
    expect(heldChanges(COPY_FROM_LOCK, { realm: 'all' })).toHaveLength(1);
    // A new row naming exactly the origin sent, handed to the host: Check again proves it, and the band goes.
    w.rows = [...base, made({})];
    await check();
    await waitFor(() => expect(within(tab()).queryByText(/may already have been made/)).toBeNull());
    expect(heldChanges(COPY_FROM_LOCK, { realm: 'all' })).toHaveLength(0);
    expect(w.copies).toHaveLength(1);
  });
});

describe('snapshots tab: delete', () => {
  const ask = async () => screen.findByRole('alertdialog').catch(() => screen.getAllByRole('dialog').at(-1)!);

  it('asks first, naming the snapshot; Cancel sends nothing; confirm sends one DELETE and the list drops it', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    let q = await ask();
    expect(within(q).getByText('Delete before-upgrade?')).toBeInTheDocument();
    await user().click(within(q).getByRole('button', { name: /cancel/i }));
    await act(async () => new Promise((r) => setTimeout(r, 30)));
    expect(w.drops).toEqual([]);
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    q = await ask();
    await user().click(within(q).getByRole('button', { name: strings['drop.go'] }));
    await waitFor(() => expect(within(tab()).queryByText('before-upgrade')).toBeNull());
    expect(w.drops).toEqual(['before-upgrade']);
  });

  it('an unknown delete is held across a remount, blocks every row action, and is freed only by a list without the name', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { drop: 'pending' }) });
    const first = mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    await user().click(within(await ask()).getByRole('button', { name: strings['drop.go'] }));
    expect(await within(tab()).findByText(/The snapshot before-upgrade may already have been deleted/)).toBeInTheDocument();
    expect(within(tab()).queryByText(/failed|could not be (taken|deleted|made)/i)).toBeNull();
    first.unmount();
    mount();
    expect(await within(tab()).findByText(/The snapshot before-upgrade may already have been deleted/)).toBeInTheDocument();
    await within(tab()).findByText('before-upgrade');
    await allOff(strings['snap.row.delete']);
    await allOff(strings['snap.row.new']);
    // Soft-disabled with its reason (the kit's disabled row action, as the menu items above): focusable, and its one tip
    // says the whole action (the visible word is only "Restore") and why it waits.
    for (const b of within(tab()).getAllByRole('button', { name: /^Restore \S/ })) {
      expect(b).toHaveAttribute('aria-disabled', 'true');
      expect(b).toHaveAccessibleDescription(`${b.getAttribute('aria-label') ?? ''}. ${strings['row.busy']}`);
    }
    // A list still holding the name proves nothing.
    await user().click(within(tab()).getAllByRole('button', { name: strings['held.check'] })[0]!);
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(within(tab()).getByText(/may already have been deleted/)).toBeInTheDocument();
    w.snaps = w.snaps.filter((x) => x.name !== 'before-upgrade');
    await user().click(within(tab()).getAllByRole('button', { name: strings['held.check'] })[0]!);
    await waitFor(() => expect(within(tab()).queryByText(/may already have been deleted/)).toBeNull());
    expect(w.drops).toEqual(['before-upgrade']);
  });

  it('a snapshot replaced under the same name since the question opened is not deleted, and says so', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    const q = await ask();
    // Another tab deletes it and takes a new one of the same name while the question is open.
    w.snaps = w.snaps.map((x) => (x.name === 'before-upgrade' ? { ...x, created_at: '2026-10-25T09:00:00.000Z' } : x));
    await user().click(within(q).getByRole('button', { name: strings['drop.go'] }));
    expect(await within(tab()).findByText(interpolate(strings['drop.changed'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.drops).toEqual([]);
  });

  it('a snapshot already gone from a fresh list is not sent for, and says it is already deleted', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    const q = await ask();
    w.snaps = w.snaps.filter((x) => x.name !== 'before-upgrade');
    await user().click(within(q).getByRole('button', { name: strings['drop.go'] }));
    expect(await within(tab()).findByText(interpolate(strings['drop.gone'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.drops).toEqual([]);
  });

  it('a list that cannot be read just before the delete sends nothing and says so', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    const q = await ask();
    w.malformed = true;
    await user().click(within(q).getByRole('button', { name: strings['drop.go'] }));
    expect(await within(tab()).findByText(strings['drop.unread'])).toBeInTheDocument();
    expect(w.drops).toEqual([]);
  });

  it('a malformed list answer never proves an unknown delete (no second DELETE)', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { drop: 'pending' }) });
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    await user().click(within(await ask()).getByRole('button', { name: strings['drop.go'] }));
    await within(tab()).findByText(/may already have been deleted/);
    w.malformed = true;
    await user().click(within(tab()).getAllByRole('button', { name: strings['held.check'] })[0]!);
    await act(async () => new Promise((r) => setTimeout(r, 80)));
    expect(within(tab()).getByText(/may already have been deleted/)).toBeInTheDocument();
    expect(within(tab()).getByText(strings['snap.error'])).toBeInTheDocument();
    expect(w.drops).toHaveLength(1);
  });

  it('at the cap Take is off with the reason and a pointer to Delete; a delete brings it back', async () => {
    const w = world();
    w.max = 2;
    bootFixtureCore({ rules: rules(w) });
    mount();
    await within(tab()).findByText('before-upgrade');
    const fullText = interpolate(strings['snap.full'], { max: 2 });
    expect(within(tab()).getByText(fullText)).toBeInTheDocument();
    expect(takeHead()).toHaveAttribute('aria-disabled', 'true');
    expect(takeHead()).toHaveAccessibleDescription(strings['take.fullReason']);
    await user().click(takeHead());
    expect(w.takes).toEqual([]);
    await user().click(await menuItem('snap-20261018-2140', strings['snap.row.delete']));
    await user().click(within(await ask()).getByRole('button', { name: strings['drop.go'] }));
    await waitFor(() => expect(within(tab()).queryByText(fullText)).toBeNull());
    expect(takeHead()).not.toHaveAttribute('aria-disabled');
    expect(w.drops).toEqual(['snap-20261018-2140']);
  });
});

describe('snapshots tab: a realm switch never offers a second send', () => {
  const R1 = 'a'.repeat(24);
  const R2 = 'b'.repeat(24);
  afterEach(() => { setRealm('all'); bump('switch'); });

  it('a held take stays held in another realm view, and nothing is sent again', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { take: 'pending' }) });
    switchTo(R1);
    mount();
    await within(tab()).findByText('before-upgrade');
    await openTake();
    await takeGo();
    await within(tab()).findByText(/A snapshot named .+ may already have been taken/);
    switchTo(R2);
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(within(tab()).getByText(/A snapshot named .+ may already have been taken/)).toBeInTheDocument();
    expect(within(tab()).queryByRole('textbox', { name: strings['field.snapName'] })).toBeNull();
    expect(takeHead()).toHaveAttribute('aria-disabled', 'true');
    expect(w.takes).toHaveLength(1);
  });

  it('a held copy stays held in another realm view, and no snapshot offers a fresh copy', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { copy: 'pending' }) });
    switchTo(R1);
    const first = mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    await user().click(await within(dlg()).findByRole('button', { name: strings['from.go'] }));
    await within(dlg()).findByText(/may already have been made/);
    first.unmount();
    switchTo(R2);
    mount();
    expect(await within(tab()).findByText(/may already have been made/)).toBeInTheDocument();
    await within(tab()).findByText('before-upgrade');
    await allOff(strings['snap.row.new']);
    expect(w.copies).toHaveLength(1);
  });

  it('a held delete stays held in another realm view, and nothing is sent again', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { drop: 'pending' }) });
    switchTo(R1);
    mount();
    await within(tab()).findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    const q = await screen.findByRole('alertdialog').catch(() => screen.getAllByRole('dialog').at(-1)!);
    await user().click(within(q).getByRole('button', { name: strings['drop.go'] }));
    await within(tab()).findByText(/may already have been deleted/);
    switchTo(R2);
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(within(tab()).getByText(/may already have been deleted/)).toBeInTheDocument();
    await allOff(strings['snap.row.delete']);
    expect(w.drops).toHaveLength(1);
  });
});

describe('snapshots tab: access', () => {
  it('a session without the snapshots permission reads and sends nothing', async () => {
    const w = world();
    bootFixtureCore({ rules: [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read'] }), ...rules(w)] });
    mount();
    expect(await within(tab()).findByText(strings['snap.noAccess'])).toBeInTheDocument();
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(w.lists).toBe(0);
    expect(within(tab()).queryByRole('button', { name: strings['take.go'] })).toBeNull();
  });

  it('snapshots without the right to make computers: the list and Take show, New computer is off with its reason', async () => {
    const w = world();
    bootFixtureCore({ rules: [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read', 'computers.features.snapshots'] }), ...rules(w)] });
    mount(C, false);
    expect(await within(tab()).findByText('before-upgrade')).toBeInTheDocument();
    expect(takeHead()).toBeInTheDocument();
    await user().click(within(await rowOf('before-upgrade')).getByRole('button', { name: 'Row actions' }));
    const item = within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['snap.row.new']) });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription(strings['from.noAccess']);
    // Restore needs the same right as making a computer.
    expect(within(tab()).queryByRole('button', { name: /^Restore / })).toBeNull();
  });
});

// A session that cannot make computers sees "New computer from this" off, with the reason, never a
// drawer with no footer.
describe('snapshots tab: no right to make computers', () => {
  it('without the right to make computers, New computer from this is off with the reason and opens nothing', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount(C, false);
    await within(tab()).findByText('before-upgrade');
    const item = await menuItem('before-upgrade', strings['snap.row.new']);
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription(strings['from.noAccess']);
    await user().click(item);
    // No copy form opens (the menu's own popover is a dialog too: look for the form's field).
    expect(screen.queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
    expect(w.copies).toEqual([]);
  });

});
