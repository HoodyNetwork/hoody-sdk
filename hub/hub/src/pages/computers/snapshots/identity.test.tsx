// A rename and a computer made from a snapshot go by the snapshot's name: each reads the list just before sending and
// sends nothing when the name now belongs to a replacement (another created time), is gone, or cannot be read. A
// computer made from a snapshot also reads the servers again (their room moved). A snapshot whose created time
// cannot be read cannot be told from a replacement: nothing is sent. Every refusal offers Details (error=) on take,
// restore, delete and rename too; one the tab has its own sentence for shows that sentence.
import { answers, bootFixtureCore, containersRoute, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { findDialog } from '@app/testing.either';
import { pressOffline } from '@app/testing.offline';
import kitStrings from '@kit/states/strings.en.json';
import { interpolate } from '@kit';
import { routes } from '../routes';
import type { Computer } from '../types';
import { snapshotRoutes } from './routes';
import { SnapshotsTab } from './SnapshotsTab';
import strings from './strings.en.json';

const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;

const P = 'p'.repeat(24);
const S1 = 's'.repeat(24);
const C: Computer = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: P, server_id: S1, server_name: 'n12' } as Computer;

type Row = Record<string, unknown>;
interface World { snaps: Row[]; renames: string[]; copies: unknown[]; takes: unknown[]; restores: string[]; drops: string[]; serverReads: number; replaceOnRead?: boolean; lists: number }
const row = (name: string, more: Row = {}): Row => ({ name, alias: null, created_at: '2026-10-20T09:12:00.000Z', last_used_at: null, expires_at: null, stateful: false, size: 1, ...more });
const world = (): World => ({ snaps: [row('before-upgrade')], renames: [], copies: [], takes: [], restores: [], drops: [], serverReads: 0, lists: 0 });
const nameOf = (r: FixtureRequest) => decodeURIComponent(/\/snapshots\/([^/?]+)/.exec(r.path)?.[1] ?? '');

function rules(w: World, o: { refuse?: string; renameLost?: boolean } = {}): FixtureRule[] {
  return [
    reply(snapshotRoutes.list, () => {
      w.lists += 1;
      return answers.ok({ data: { computer_id: C.id, snapshot_count: w.snaps.length, max_snapshots: 10, snapshots: w.snaps } });
    }),
    reply(snapshotRoutes.create, (r: FixtureRequest) => { w.takes.push(r.body); return o.refuse ? answers.refused(409, o.refuse) : answers.ok({ statusCode: 201, data: {} }); }),
    reply(snapshotRoutes.restore, (r: FixtureRequest) => { w.restores.push(nameOf(r)); return o.refuse ? answers.refused(409, o.refuse) : answers.ok({ data: {} }); }),
    reply(snapshotRoutes.remove, (r: FixtureRequest) => { w.drops.push(nameOf(r)); return o.refuse ? answers.refused(409, o.refuse) : answers.ok({ data: {} }); }),
    reply(snapshotRoutes.rename, (r: FixtureRequest) => {
      w.renames.push(nameOf(r));
      if (o.renameLost) return answers.pending5xx(502);
      if (o.refuse) return answers.refused(409, o.refuse);
      const alias = (r.body as { alias: string | null }).alias;
      w.snaps = w.snaps.map((x) => (x.name === nameOf(r) ? { ...x, alias } : x));
      return answers.ok({ data: { snapshot: { name: nameOf(r), alias } } });
    }),
    reply(snapshotRoutes.copyFrom, (r: FixtureRequest) => { w.copies.push(r.body); return answers.ok({ statusCode: 201, data: { id: 'f'.repeat(24), status: 'copying' } }); }),
    reply(containersRoute, () => answers.ok({ data: { computers: [{ id: C.id, name: 'atlas', project_id: P }] } })),
    reply(routes.projects, answers.ok({ data: { projects: [{ id: P, alias: 'Personal' }] } })),
    reply(routes.servers, () => { w.serverReads += 1; return answers.ok({ data: [{ server: { id: S1, name: 'n12', city: 'Singapore', specs: {} }, status: 'active' }] }); }),
  ];
}

const mount = () => render(routed(<QueryClientProvider client={queryClient}><SnapshotsTab computer={C} canWrite /></QueryClientProvider>));
const user = () => userEvent.setup();
const rowOf = (name: string) => within(document.body).getAllByText(name).map((e) => e.closest<HTMLElement>('[data-row-id]')).find(Boolean)!;
async function menuItem(name: string, label: string) {
  await user().click(within(rowOf(name)).getByRole('button', { name: 'Row actions' }));
  return within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(label) });
}
const dlg = () => screen.getByRole('dialog');
/** Another client deletes the snapshot and takes a new one under the same name: same name, another created time. */
const replace = (w: World) => { w.snaps = [row('before-upgrade', { created_at: '2026-10-22T07:00:00.000Z' })]; };

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('rename and copy send only for the snapshot their form was opened on', () => {
  it('a rename whose snapshot was replaced under the same name sends nothing and says so', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
    await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
    replace(w);
    await user().click(within(dlg()).getByRole('button', { name: strings['rename.go'] }));
    expect(await within(dlg()).findByText(interpolate(strings['rename.changed'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.renames).toEqual([]);
  });

  it('a rename of the snapshot still listed as opened is sent once', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
    await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
    await user().click(within(dlg()).getByRole('button', { name: strings['rename.go'] }));
    await waitFor(() => expect(w.renames).toEqual(['before-upgrade']));
  });

  it('a computer from a snapshot replaced under the same name is not made', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const go = await within(dlg()).findByRole('button', { name: strings['from.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    replace(w);
    await user().click(go);
    expect(await within(dlg()).findByText(interpolate(strings['from.changed'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.copies).toEqual([]);
  });

  it('a computer from a snapshot that is gone is not made', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const go = await within(dlg()).findByRole('button', { name: strings['from.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    w.snaps = [];
    await user().click(go);
    expect(await within(dlg()).findByText(interpolate(strings['from.missing'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.copies).toEqual([]);
  });

  it('a computer made from the snapshot as opened is sent once, and the servers are read again', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const go = await within(dlg()).findByRole('button', { name: strings['from.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    const reads = w.serverReads;
    await user().click(go);
    await waitFor(() => expect(w.copies).toHaveLength(1));
    expect(w.copies[0]).toMatchObject({ source_snapshot: 'before-upgrade' });
    await waitFor(() => expect(w.serverReads).toBeGreaterThan(reads));
  });
});

describe('a refusal without the tab\'s own sentence offers Details', () => {
  const details = async (scope: HTMLElement) => {
    await user().click(await within(scope).findByRole('button', { name: kitStrings['err.details'] }));
    // Details opens as its own dialog with the status and the support copy.
    expect(await screen.findByText('409')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStrings['err.copy'] })).toBeInTheDocument();
  };
  it('delete', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { refuse: 'SOME_OTHER_REFUSAL' }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    await user().click(within(await screen.findByRole('alertdialog').catch(() => dlg())).getByRole('button', { name: strings['drop.go'] }));
    await waitFor(() => expect(w.drops).toEqual(['before-upgrade']));
    await details(document.getElementById('snapshots')!);
  });
  it('restore', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { refuse: 'SOME_OTHER_REFUSAL' }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(within(rowOf('before-upgrade')).getByRole('button', { name: 'Restore before-upgrade' }));
    await user().click(within(await screen.findByRole('alertdialog').catch(() => dlg())).getByRole('button', { name: strings['restore.go'] }));
    await waitFor(() => expect(w.restores).toEqual(['before-upgrade']));
    await details(document.getElementById('snapshots')!);
  });
  it('rename, in its form', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { refuse: 'SOME_OTHER_REFUSAL' }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
    await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
    await user().click(within(dlg()).getByRole('button', { name: strings['rename.go'] }));
    await waitFor(() => expect(w.renames).toEqual(['before-upgrade']));
    await details(dlg());
  });
});

describe('a snapshot whose created time cannot be read is never acted on by name', () => {
  // Both the list the form opened on and the fresh read lack the time: a replacement under the name would look the same.
  const undated = (w: World) => { w.snaps = [row('before-upgrade', { created_at: null })]; };
  it('rename sends nothing and says the list could not be read', async () => {
    const w = world();
    undated(w);
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
    await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
    await user().click(within(dlg()).getByRole('button', { name: strings['rename.go'] }));
    expect(await within(dlg()).findByText(interpolate(strings['rename.unread'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.renames).toEqual([]);
  });
  it('a computer from it is not made, and it says the list could not be read', async () => {
    const w = world();
    undated(w);
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
    const go = await within(dlg()).findByRole('button', { name: strings['from.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await user().click(go);
    expect(await within(dlg()).findByText(interpolate(strings['from.unread'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.copies).toEqual([]);
  });
  it('restore and delete send nothing either', async () => {
    const w = world();
    undated(w);
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(within(rowOf('before-upgrade')).getByRole('button', { name: 'Restore before-upgrade' }));
    await user().click(within(await screen.findByRole('alertdialog').catch(() => dlg())).getByRole('button', { name: strings['restore.go'] }));
    expect(await screen.findByText(interpolate(strings['restore.unread'], { name: 'before-upgrade' }))).toBeInTheDocument();
    await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
    await user().click(within(await screen.findByRole('alertdialog').catch(() => dlg())).getByRole('button', { name: strings['drop.go'] }));
    expect(await screen.findByText(interpolate(strings['drop.unread'], { name: 'before-upgrade' }))).toBeInTheDocument();
    expect(w.restores).toEqual([]);
    expect(w.drops).toEqual([]);
  });
});

describe('pressed without a connection: refused at once, and nothing goes out when the connection is back', () => {
  const go = async (name: string) => within(await findDialog()).findByRole('button', { name });
  const cases: [string, keyof typeof strings, () => Promise<HTMLElement>][] = [
    ['restore', 'restore.unread', async () => {
      await user().click(within(rowOf('before-upgrade')).getByRole('button', { name: 'Restore before-upgrade' }));
      return go(strings['restore.go']);
    }],
    ['delete', 'drop.unread', async () => {
      await user().click(await menuItem('before-upgrade', strings['snap.row.delete']));
      return go(strings['drop.go']);
    }],
    ['take', 'take.unread', async () => {
      await user().click(within(document.getElementById('snapshots')!).getByRole('button', { name: strings['take.go'] }));
      return go(strings['take.go']);
    }],
    ['rename', 'rename.unread', async () => {
      await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
      await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
      return go(strings['rename.go']);
    }],
    ['a computer from it', 'from.unread', async () => {
      await user().click(await menuItem('before-upgrade', strings['snap.row.new']));
      const make = await go(strings['from.go']);
      await waitFor(() => expect(make).toBeEnabled());
      return make;
    }],
  ];
  it.each(cases)('%s', async (_what, said, open) => {
    const w = world();
    bootFixtureCore({ rules: rules(w) });
    mount();
    await screen.findByText('before-upgrade');
    const press = await open();
    const seen = await pressOffline(() => user().click(press), () => screen.queryAllByText(interpolate(strings[said], { name: 'before-upgrade' })).length);
    expect([...w.restores, ...w.drops, ...w.takes, ...w.renames, ...w.copies]).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  }, 20000);
});

describe('a refusal the tab has its own sentence for keeps it and still offers Details', () => {
  it('take: the limit sentence, and Details with the status', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { refuse: 'COMPUTER_SNAPSHOT_LIMIT' }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(within(document.getElementById('snapshots')!).getByRole('button', { name: strings['take.go'] }));
    const d = await screen.findByRole('dialog');
    await user().click(within(d).getByRole('button', { name: strings['take.go'] }));
    await waitFor(() => expect(w.takes).toHaveLength(1));
    expect(await within(d).findByText(strings['err.COMPUTER_SNAPSHOT_LIMIT'])).toBeInTheDocument();
    await user().click(within(d).getByRole('button', { name: kitStrings['err.details'] }));
    expect(await screen.findByText('409')).toBeInTheDocument();
  });
  it('restore: the operation sentence in the card, and Details', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { refuse: 'COMPUTER_OPERATION_IN_PROGRESS' }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(within(rowOf('before-upgrade')).getByRole('button', { name: 'Restore before-upgrade' }));
    await user().click(within(await screen.findByRole('alertdialog').catch(() => dlg())).getByRole('button', { name: strings['restore.go'] }));
    const card = document.getElementById('snapshots')!;
    expect(await within(card).findByText(strings['err.COMPUTER_OPERATION_IN_PROGRESS'])).toBeInTheDocument();
    await user().click(within(card).getByRole('button', { name: kitStrings['err.details'] }));
    expect(await screen.findByText('409')).toBeInTheDocument();
  });
});

describe('the rename form\'s held change', () => {
  it('Stop tracking warns that a second send repeats the change, as the card\'s band does', async () => {
    const w = world();
    bootFixtureCore({ rules: rules(w, { renameLost: true }) });
    mount();
    await screen.findByText('before-upgrade');
    await user().click(await menuItem('before-upgrade', strings['snap.row.rename']));
    await user().type(within(dlg()).getByRole('textbox', { name: strings['field.label'] }), 'Keep');
    await user().click(within(dlg()).getByRole('button', { name: strings['rename.go'] }));
    await waitFor(() => expect(w.renames).toHaveLength(1));
    const form = dlg();
    await user().click((await within(form).findAllByRole('button', { name: new RegExp(`^${strings['held.dismiss']}`) }))[0]!);
    const d = await screen.findByRole('alertdialog');
    expect(d).toHaveTextContent(strings['held.dismissBodyChange']);
    expect(d).not.toHaveTextContent(strings['held.dismissBody']);
  });
});
