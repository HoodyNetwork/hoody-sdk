// Edit on the Programs page: a program the person added offers Edit… in its row menu and in the inspector's
// More actions; a system program never does. The drawer shows the stored name and command; one Save is one request
// to the daemon's edit route for that id, with only the changed field; "saved" is said only after the program read
// again shows it; a refusal stays in the drawer; a lost answer shows "may have gone through" with Check again and is
// never sent twice.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { showToast } from '@kit';
import { routes, type useComputer } from './data';
import { many } from './fixtures';
import { editStore } from './parts/edit';
import { opsStore } from './parts/ops';
import { removeStore } from './parts/remove';
import page from './page';
import { sandboxRoutes } from './sandbox/routes';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

// The tab as a terminal shows it: in the browser ?tab=ports leads to the computer's own place (portsMoved.test.tsx).
vi.mock('./portsMoved', () => ({ portsMoved: () => false }));

const world = vi.hoisted(() => ({
  name: 'web',
  command: 'node server.js',
  sends: [] as { id: string; body: unknown; computer: string | undefined }[],
  answer: 'ok' as 'ok' | 'lost' | 'refused',
  /** The computer stores what an edit sends (off: a lost answer whose edit a read does not show). */
  apply: true,
  /** More programs in the list (a test's own). */
  extra: [] as Record<string, unknown>[],
  /** While set, program reads wait for it. */
  gate: null as null | Promise<void>,
  /** While set, the reads after an edit wait for it (the read before the send does not). */
  gateAfterSend: null as null | Promise<void>,
  /** Reads of program 1 fail. */
  readFails: false,
  /** Reads of program 2 (api): each Edit drawer for it reads it once when it is drawn. */
  apiReads: 0,
  /** The computer reads as stopped (the page's own computer read, ./data useComputer) while set. */
  stopped: false,
}));
// The page's computer read, as it is, except that a test can stop the computer.
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown> & { useComputer: typeof useComputer }>();
  return {
    ...real,
    useComputer: () => {
      const r = real.useComputer();
      return world.stopped && r.data ? { ...r, data: { ...r.data, running: false } } : r;
    },
  };
});
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      // Program 1 (web) under the world's name and command; every other program as the page's fixtures have it.
      const overview = real.reply(routes.overview, () => real.answers.ok({ ...many, programs: [...(many.programs ?? []).map((p) => (String(p.id) === '1' ? { ...p, name: world.name } : p)), ...world.extra] }));
      const program = real.reply(
        sandboxRoutes.program,
        async () => {
          if (world.gate) await world.gate;
          if (world.readFails) return { status: 502, body: { error: 'BAD_GATEWAY' } };
          return real.answers.ok({ success: true, program: { id: 1, name: world.name, command: world.command, user: 'user', enabled: true, boot: true, hoody_kit: false, environment: { API_TOKEN: 'FAKE-never-shown' } } });
        },
        { when: (req) => /\/programs\/1(?:\?.*)?$/.test(req.path) },
      );
      const edit = real.reply(
        sandboxRoutes.edit,
        (req) => {
          const body = (req.body ?? {}) as { name?: string; command?: string };
          world.sends.push({ id: '1', body, computer: req.target?.container.id });
          if (world.gateAfterSend) world.gate = world.gateAfterSend;
          if (world.answer === 'refused') return { status: 400, body: { success: false, error: 'command: refused by the test' } };
          if (world.apply) {
            if (typeof body.name === 'string') world.name = body.name;
            if (typeof body.command === 'string') world.command = body.command;
          }
          return world.answer === 'lost' ? real.answers.pending5xx() : real.answers.ok({ success: true, program: { id: 1, name: world.name, environment: { API_TOKEN: 'FAKE-never-shown' } } });
        },
        // Only Edit's sends (the sandbox save carries `sandbox`, and stays the fixtures').
        { when: (req) => /\/programs\/edit\/1(?:\?.*)?$/.test(req.path) && !('sandbox' in ((req.body ?? {}) as object)) },
      );
      const api = real.reply(
        sandboxRoutes.program,
        () => {
          world.apiReads += 1;
          return real.answers.ok({ success: true, program: { id: 2, name: 'api', command: 'python api.py', user: 'user', enabled: true, boot: false, hoody_kit: false, environment: {} } });
        },
        { when: (req) => /\/programs\/2(?:\?.*)?$/.test(req.path) },
      );
      return real.bootFixtureCore({ ...o, rules: [overview, program, api, edit, ...(o.rules ?? [])] });
    },
  };
});

async function rowMenu(name: string) {
  await screen.findAllByRole('button', { name: `Restart ${name}` });
  const row = screen.getAllByText(name).map((el) => el.closest('tr')).find((tr): tr is HTMLTableRowElement => !!tr);
  if (!row) throw new Error('no row');
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  return screen.findByRole('menu');
}
// The toasts the page shows (the test render mounts no Toaster): their titles, in order.
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));
const toasts = () => vi.mocked(showToast).mock.calls.map((c) => c[0].title);
const of = (key: 'ed.done' | 'ed.unk' | 'ed.refused' | 'ed.title', name = 'web') => strings[key].replace('{{name}}', name);

const pane = () => screen.getByRole('region', { name: 'Details' });
async function moreActions() {
  const head = pane().querySelector('header') as HTMLElement;
  await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
  return screen.findByRole('menu');
}
const EDIT_WEB = /^Edit web/;
/** Opens Edit from the row menu and waits for the stored command to be read into the drawer. */
async function openEdit() {
  await userEvent.click(within(await rowMenu('web')).getByRole('menuitem', { name: EDIT_WEB }));
  const command = (await screen.findByDisplayValue('node server.js')) as HTMLInputElement;
  const drawer = command.closest('[role="dialog"]') as HTMLElement | null;
  if (!drawer) throw new Error('the command field is not in a dialog');
  return { drawer, command };
}
const save = (drawer: HTMLElement) => userEvent.click(within(drawer).getByRole('button', { name: strings['ed.save'] }));
/** Replaces a field's text: cleared, then pasted in one step (a key per character redraws the page each time). */
async function retype(field: HTMLElement, text: string) {
  await userEvent.clear(field);
  field.focus();
  await userEvent.paste(text);
}
// The page with its inspector and a drawer is heavy to draw: room for a loaded host.
const SLOW = 40000;

beforeEach(() => {
  resetChanges();
  opsStore.reset();
  removeStore.reset();
  editStore.reset();
  world.name = 'web';
  world.command = 'node server.js';
  world.sends = [];
  world.answer = 'ok';
  world.apply = true;
  world.extra = [];
  world.gate = null;
  world.gateAfterSend = null;
  world.readFails = false;
  world.apiReads = 0;
  world.stopped = false;
  vi.mocked(showToast).mockClear();
});

describe('programs: Edit a program you added', () => {
  it('the row menu and the inspector menu of a program you added offer Edit…; a system program never does', async () => {
    const first = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    const menu = await rowMenu('web');
    expect(within(menu).getByRole('menuitem', { name: EDIT_WEB })).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    expect(within(await moreActions()).getByRole('menuitem', { name: EDIT_WEB })).toBeTruthy();
    first.unmount();
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A100' });
    await screen.findByRole('region', { name: 'Details' });
    await within(pane()).findAllByText('hoody-agent');
    expect(within(await moreActions()).queryByRole('menuitem', { name: /^Edit/ })).toBeNull();
  }, SLOW);

  it('Edit opens a drawer with the stored name and command; Save is off until something changed, and closing sends nothing', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    expect(within(drawer).getByText(of('ed.title'))).toBeTruthy();
    expect(within(drawer).getByDisplayValue('web')).toBeTruthy();
    expect(within(drawer).getByRole('button', { name: strings['ed.save'] })).toBeDisabled();
    // The environment's values are never drawn.
    expect(document.body.textContent).not.toContain('FAKE');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByDisplayValue('node server.js')).toBeNull());
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('one Save sends one edit of that id on this computer with only the changed field, and says saved once a read shows it', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    expect(world.sends).toHaveLength(1);
    expect(world.sends[0]?.body).toEqual({ command: 'node app.js' });
    expect(world.sends[0]?.computer).toEqual(expect.any(String));
    // The drawer closed, and nothing is held: Edit can be opened again.
    await waitFor(() => expect(screen.queryByDisplayValue('node app.js')).toBeNull());
    const item = within(await rowMenu('web')).getByRole('menuitem', { name: EDIT_WEB });
    expect(item.getAttribute('aria-disabled')).not.toBe('true');
  }, SLOW);

  it('a new name is sent alone, and the list shows it', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    const name = within(drawer).getByDisplayValue('web');
    await retype(name, 'shop');
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done', 'shop')]));
    expect(world.sends.map((s) => s.body)).toEqual([{ name: 'shop' }]);
    await screen.findAllByRole('button', { name: 'Restart shop' });
  }, SLOW);

  it('a name another program has is caught in the drawer: nothing is sent', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    const name = within(drawer).getByDisplayValue('web');
    await retype(name, 'api');
    await save(drawer);
    await within(drawer).findByText(sbStrings['np.err.nameTaken']);
    expect(world.sends).toEqual([]);
    expect(toasts()).toEqual([]);
  }, SLOW);

  it('a refusal stays in the drawer with what was typed, says not saved, and holds nothing', async () => {
    world.answer = 'refused';
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    await save(drawer);
    // The headline is the Hub's own words, never the computer's text; that stays under Details.
    await within(drawer).findByText(of('ed.refused'));
    expect(within(drawer).queryByText(/refused by the test/)).toBeNull();
    expect(within(drawer).getByRole('button', { name: /Details/ })).toBeTruthy();
    expect(command.value).toBe('node app.js');
    expect(world.sends).toHaveLength(1);
    expect(toasts()).toEqual([]);
    // Nothing is held: the next Save is sent.
    world.answer = 'ok';
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    expect(world.sends).toHaveLength(2);
  }, SLOW);

  it('a lost answer a read does not settle: may have gone through with Check again, Edit off, never sent twice, never failed', async () => {
    world.answer = 'lost';
    world.apply = false;
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    await save(drawer);
    await within(pane()).findByText(of('ed.unk'));
    expect(screen.queryByText(of('ed.refused'))).toBeNull();
    expect(toasts()).toEqual([]);
    // The drawer closed; while it is unknown the program's actions wait, Edit included.
    await waitFor(() => expect(screen.queryByDisplayValue('node app.js')).toBeNull());
    expect(within(await moreActions()).queryByRole('menuitem', { name: EDIT_WEB })).toBeNull();
    await userEvent.keyboard('{Escape}');
    const item = within(await rowMenu('web')).getByRole('menuitem', { name: EDIT_WEB });
    expect(item.getAttribute('aria-disabled')).toBe('true');
    await userEvent.keyboard('{Escape}');
    // Check again reads only; once the program reads as sent it says saved.
    world.command = 'node app.js';
    await userEvent.click(within(pane()).getByRole('button', { name: /Check again/ }));
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    expect(world.sends).toHaveLength(1);
  }, SLOW);

  it('the save stays busy through its read-back: no second Save, no typing, no close until it settles', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    let open!: () => void;
    world.gateAfterSend = new Promise<void>((r) => (open = r));
    await retype(command, 'node app.js');
    await save(drawer);
    // The edit answered 2xx; the read-back waits.
    await waitFor(() => expect(world.sends).toHaveLength(1));
    await waitFor(() => expect(command).toBeDisabled());
    expect(within(drawer).getByRole('button', { name: strings['ed.saving'] })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByDisplayValue('node app.js')).toBeTruthy();
    expect(toasts()).toEqual([]);
    open();
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    await waitFor(() => expect(screen.queryByDisplayValue('node app.js')).toBeNull());
    expect(world.sends).toHaveLength(1);
  }, SLOW);

  it('the command was changed elsewhere after the drawer read it: nothing is sent, the line shows what is stored, and only a second Save replaces it', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    world.command = 'node theirs.js';
    await save(drawer);
    await within(drawer).findByText(strings['ed.changed'].replace('{{name}}', 'web').replace('{{now}}', 'node theirs.js'));
    expect(world.sends).toEqual([]);
    expect(world.command).toBe('node theirs.js');
    expect(command.value).toBe('node app.js');
    expect(toasts()).toEqual([]);
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    expect(world.sends.map((s) => s.body)).toEqual([{ command: 'node app.js' }]);
  }, SLOW);

  it('another field changed elsewhere is no reason to stop: the save goes, with the changed field alone', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    await retype(within(drawer).getByDisplayValue('web'), 'shop');
    world.command = 'node theirs.js';
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done', 'shop')]));
    expect(world.sends.map((s) => s.body)).toEqual([{ name: 'shop' }]);
    expect(world.command).toBe('node theirs.js');
  }, SLOW);

  it('the program cannot be read before the send: nothing is sent, the drawer says so and keeps what was typed', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    world.readFails = true;
    await save(drawer);
    await within(drawer).findByText(strings['ed.unread'].replace('{{name}}', 'web'));
    expect(world.sends).toEqual([]);
    expect(command.value).toBe('node app.js');
    world.readFails = false;
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done')]));
    expect(world.sends).toHaveLength(1);
  }, SLOW);

  it('a name the list cuts at 80 characters is not taken by its 80-character start', async () => {
    const long = 'a'.repeat(81);
    world.extra = [{ id: 31, name: long, status: 'stopped', states_known: true, hoody_kit: false, instances: [] }];
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    const name = within(drawer).getByDisplayValue('web');
    await retype(name, long.slice(0, 80));
    await save(drawer);
    await waitFor(() => expect(toasts()).toEqual([of('ed.done', long.slice(0, 80))]));
    expect(world.sends.map((x) => x.body)).toEqual([{ name: long.slice(0, 80) }]);
    expect(within(drawer).queryByText(sbStrings['np.err.nameTaken'])).toBeNull();
  }, SLOW);

  it.each([
    ['exactly 80 characters', 80],
    ['longer than the list shows', 81],
  ])('a whole name of %s that another program has is caught in the drawer: nothing is sent', async (_n, n) => {
    const taken = 'b'.repeat(n);
    world.extra = [{ id: 32, name: taken, status: 'stopped', states_known: true, hoody_kit: false, instances: [] }];
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer } = await openEdit();
    await retype(within(drawer).getByDisplayValue('web'), taken);
    await save(drawer);
    await within(drawer).findByText(sbStrings['np.err.nameTaken']);
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('Back from a program with its Edit drawer open, then another program: no drawer comes back for the first one', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs' });
    await openEdit();
    await act(async () => { router.history.back(); });
    await waitFor(() => expect(screen.queryByDisplayValue('node server.js')).toBeNull(), { timeout: 10000 });
    await act(async () => { router.history.push('/programs?sel=prog%3A2'); });
    await screen.findByRole('region', { name: 'Details' });
    await within(pane()).findAllByText('api');
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(screen.queryByText(of('ed.title'))).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('Back from api with its Edit drawer open to web, shown before it: api\'s drawer is never drawn under web, not even once', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await act(async () => { router.history.push('/programs?sel=prog%3A2'); });
    await within(pane()).findAllByText('api');
    // api is the open program, so its row shows no main action: Edit comes from the inspector's More actions.
    await userEvent.click(within(await moreActions()).getByRole('menuitem', { name: /^Edit api/ }));
    await screen.findByDisplayValue('python api.py');
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    // Each Edit drawer for api reads api once when it is drawn: a drawer flashed under web would read it again.
    const reads = world.apiReads;
    expect(reads).toBeGreaterThan(0);
    await act(async () => { router.history.back(); });
    await within(pane()).findAllByText('web');
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(screen.queryByDisplayValue('python api.py')).toBeNull();
    expect(world.apiReads).toBe(reads);
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('Back to the Ports tab with the same program selected, then Running again: the drawer left open there does not come back', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1&tab=ports' });
    await act(async () => { router.history.push('/programs?sel=prog%3A1'); });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await userEvent.click(within(await moreActions()).getByRole('menuitem', { name: EDIT_WEB }));
    await screen.findByDisplayValue('node server.js');
    await act(async () => { router.history.back(); });
    await waitFor(() => expect(screen.queryByDisplayValue('node server.js')).toBeNull(), { timeout: 10000 });
    await act(async () => { router.history.push('/programs?sel=prog%3A1'); });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(screen.queryByDisplayValue('node server.js')).toBeNull();
    expect(screen.queryByText(of('ed.title'))).toBeNull();
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('the computer stops with the drawer open, then runs again: the drawer does not come back', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1' });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await userEvent.click(within(await moreActions()).getByRole('menuitem', { name: EDIT_WEB }));
    await screen.findByDisplayValue('node server.js');
    // The page draws again on an address change that moves nothing it reads (a parameter it ignores).
    await act(async () => { world.stopped = true; router.history.push('/programs?sel=prog%3A1&redraw=1'); });
    expect(await screen.findByText('atlas is off', {}, { timeout: 10000 })).toBeInTheDocument();
    await act(async () => { world.stopped = false; router.history.push('/programs?sel=prog%3A1'); });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await act(async () => { await new Promise((done) => setTimeout(done, 500)); });
    expect(screen.queryByDisplayValue('node server.js')).toBeNull();
    expect(screen.queryByText(of('ed.title'))).toBeNull();
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('a move between two addresses that both draw Running (an unknown tab, no tab) keeps the drawer open', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A1&tab=legacy' });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 10000 });
    await within(pane()).findAllByText('web');
    await userEvent.click(within(await moreActions()).getByRole('menuitem', { name: EDIT_WEB }));
    await screen.findByDisplayValue('node server.js');
    await act(async () => { router.history.push('/programs?sel=prog%3A1'); });
    await act(async () => { await new Promise((done) => setTimeout(done, 500)); });
    expect(screen.getByDisplayValue('node server.js')).toBeInTheDocument();
    expect(world.sends).toEqual([]);
  }, SLOW);
});
