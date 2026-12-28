// Edit and another change of the same program starting while the drawer is open (parts/EditProgram.tsx): a drawer
// with something typed stays open with what was typed, its Save waits (soft-disabled, with its reason and a line in
// the footer) and is available again once that change settles; a drawer with nothing typed closes, as before.
// The other change here is another tab's Stop (the two-tab setting of page.edit.xtab.test.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld, programLock } from '@core';
import { CHANGE_STORE_KEY } from '@core/change-store';
import * as C from '@core/changes';
import { snapshot } from '@core/ctx';
import { routes } from './data';
import { many } from './fixtures';
import { editStore } from './parts/edit';
import { opsStore } from './parts/ops';
import { removeStore } from './parts/remove';
import page from './page';
import { sandboxRoutes } from './sandbox/routes';
import strings from './strings.en.json';

const world = vi.hoisted(() => ({
  /** While set, reads of program 1 wait for it. */
  gate: null as null | Promise<void>,
  /** The stored command of program 1. */
  command: 'node server.js',
  /** The computers an edit of program 1 was sent to. */
  sends: [] as (string | undefined)[],
}));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      // Program 1 is "web", a program the person added (page.edit.test.tsx's world).
      const overview = real.reply(routes.overview, () => real.answers.ok({ ...many, programs: (many.programs ?? []).map((p) => (String(p.id) === '1' ? { ...p, name: 'web' } : p)) }));
      const program = real.reply(
        sandboxRoutes.program,
        async () => {
          if (world.gate) await world.gate;
          return real.answers.ok({ success: true, program: { id: 1, name: 'web', command: world.command, user: 'user', enabled: true, boot: true, hoody_kit: false } });
        },
        { when: (req) => /\/programs\/1(?:\?.*)?$/.test(req.path) },
      );
      const edit = real.reply(
        sandboxRoutes.edit,
        (req) => {
          world.sends.push(req.target?.container.id);
          world.command = (req.body as { command?: string }).command ?? world.command;
          return real.answers.ok({ success: true, program: { id: 1, name: 'web' } });
        },
        { when: (req) => /\/programs\/edit\/1(?:\?.*)?$/.test(req.path) },
      );
      return real.bootFixtureCore({ ...o, rules: [overview, program, edit, ...(o.rules ?? [])] });
    },
  };
});

type Answer = { outcome: 'pending' | 'done'; idem?: string };
const outs: Array<() => void> = [];
/** Tab A sends a Stop of program 1 on the computer shown and its request stays out; this tab then knows it only from
 *  storage (a fresh registry), as another tab would. `answer` lets tab A's request end. */
async function stopOutInA() {
  const lock = programLock.stop;
  const at = snapshot();
  const target = at.target as NonNullable<typeof at.target>;
  const meta = { base: 'lock:' + lock, target: { project: { id: target.project.id }, container: { id: target.container.id } }, realm: at.realm, identity: { id: '1', port: null, all: false }, by: 'q:test@' + lock };
  let open: (v: Answer) => void = () => {};
  const p = new Promise<Answer>((r) => { open = r; });
  outs.push(() => open({ outcome: 'pending', idem: 'K-after' }));
  const send = vi.fn((_k: string | undefined) => p);
  const done = C.guarded(C.realmScoped(`${lock}|1`), 'd', send, meta as never);
  for (let i = 0; i < 20 && !send.mock.calls.length; i++) await Promise.resolve();
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => { C.reloadChangesForTests(); });
  expect(C.sendingChanges(lock).some((c) => c.attributed)).toBe(true);
  return {
    /** Tab A's Stop is answered as done; this tab hears of it as another tab does (the storage event). */
    answer: async () => {
      open({ outcome: 'done' });
      await done;
      await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY })); });
    },
  };
}

async function rowMenu(name: string) {
  await screen.findAllByRole('button', { name: `Restart ${name}` });
  const row = screen.getAllByText(name).map((el) => el.closest('tr')).find((tr): tr is HTMLTableRowElement => !!tr);
  if (!row) throw new Error('no row');
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  return screen.findByRole('menu');
}
/** Opens Edit from the row menu and waits for the stored command to be read into the drawer. */
async function openEdit() {
  await userEvent.click(within(await rowMenu('web')).getByRole('menuitem', { name: /^Edit web/ }));
  const command = (await screen.findByDisplayValue('node server.js')) as HTMLInputElement;
  const drawer = command.closest('[role="dialog"]') as HTMLElement | null;
  if (!drawer) throw new Error('the command field is not in a dialog');
  return { drawer, command };
}
/** Replaces a field's text: cleared, then pasted in one step. */
async function retype(field: HTMLElement, text: string) {
  await userEvent.clear(field);
  field.focus();
  await userEvent.paste(text);
}
const saveOf = (drawer: HTMLElement) => within(drawer).getByRole('button', { name: strings['ed.save'] });
const WAITS = strings['ed.waits'].replace('{{name}}', 'web');
const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const SLOW = 40000;

beforeEach(() => {
  C.resetChanges();
  opsStore.reset();
  removeStore.reset();
  editStore.reset();
  world.gate = null;
  world.command = 'node server.js';
  world.sends = [];
});
afterEach(async () => { for (const o of outs.splice(0)) o(); for (let i = 0; i < 50; i++) await Promise.resolve(); });

describe('programs: an open Edit drawer when another change of the program starts', () => {
  it('something typed: the drawer stays with what was typed, and Save waits with its reason', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    expect(saveOf(drawer).getAttribute('aria-disabled')).not.toBe('true');
    await stopOutInA();
    await pause(300);
    // What was typed is still there, in the same drawer.
    const kept = screen.getByDisplayValue('node app.js');
    expect(kept.closest('[role="dialog"]')).toBe(drawer);
    // Save is soft-disabled (focusable, aria-disabled) and the footer says why.
    expect(saveOf(drawer).getAttribute('aria-disabled')).toBe('true');
    expect(within(drawer).getAllByText(WAITS).length).toBeGreaterThan(0);
  }, SLOW);

  it('something typed: Save is available again once the other change settles, with the text still there', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    const a = await stopOutInA();
    await waitFor(() => expect(saveOf(drawer).getAttribute('aria-disabled')).toBe('true'));
    await a.answer();
    await waitFor(() => expect(saveOf(drawer).getAttribute('aria-disabled')).not.toBe('true'));
    expect(within(drawer).queryByText(WAITS)).toBeNull();
    expect(screen.getByDisplayValue('node app.js').closest('[role="dialog"]')).toBe(drawer);
  }, SLOW);

  it('nothing typed: the drawer closes, as before', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await openEdit();
    await stopOutInA();
    await waitFor(() => expect(screen.queryByDisplayValue('node server.js')).toBeNull());
  }, SLOW);

  it('changed elsewhere and another change running: what is stored now is in sight, above the fields, before anything typed takes it away', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    world.command = 'node theirs.js';
    let open!: () => void;
    world.gate = new Promise<void>((r) => { open = r; });
    await userEvent.click(saveOf(drawer));
    await stopOutInA();
    world.gate = null;
    await act(async () => { open(); });
    const line = await within(drawer).findByText(strings['ed.changed'].replace('{{name}}', 'web').replace('{{now}}', 'node theirs.js'));
    expect(line.closest('footer')).toBeNull();
    expect(within(drawer).getAllByText(WAITS).length).toBeGreaterThan(0);
    expect(world.sends).toEqual([]);
  }, SLOW);
});

describe('programs: a Save pressed before the switch to another computer', () => {
  const [A, B] = fixtureWorld.computers;
  /** Save is pressed and its read of the program is still out when another computer is shown. Answers once the read ends. */
  async function saveThenSwitch(between: () => Promise<unknown>) {
    await renderPage(page, { state: 'many', path: '/programs' });
    act(() => void chooseComputer(A!));
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    let open!: () => void;
    world.gate = new Promise<void>((r) => { open = r; });
    await userEvent.click(saveOf(drawer));
    await between();
    act(() => void chooseComputer(B!));
    await waitFor(() => expect(screen.queryByDisplayValue('node app.js')).toBeNull());
    world.gate = null;
    await act(async () => { open(); });
    await pause(300);
  }

  it('goes to the computer it was pressed on, once', async () => {
    await saveThenSwitch(async () => undefined);
    await waitFor(() => expect(world.sends).toEqual([A!.id]), { timeout: 10_000 });
    await pause(300);
    expect(world.sends).toEqual([A!.id]);
  }, SLOW);

  it('is not sent when a Stop of the program began on that computer meanwhile', async () => {
    await saveThenSwitch(stopOutInA);
    expect(world.sends).toEqual([]);
  }, SLOW);

  it('is sent also while an editor open on the other computer waits for a Stop there', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    act(() => void chooseComputer(A!));
    const { drawer, command } = await openEdit();
    await retype(command, 'node app.js');
    let open!: () => void;
    world.gate = new Promise<void>((r) => { open = r; });
    await userEvent.click(saveOf(drawer));
    act(() => void chooseComputer(B!));
    await waitFor(() => expect(screen.queryByDisplayValue('node app.js')).toBeNull());
    // Only the read of the Save on A is still out.
    world.gate = null;
    const other = await openEdit();
    await retype(other.command, 'node other.js');
    await stopOutInA();
    await waitFor(() => expect(saveOf(other.drawer).getAttribute('aria-disabled')).toBe('true'));
    await act(async () => { open(); });
    await waitFor(() => expect(world.sends).toEqual([A!.id]));
    // The editor on B keeps what was typed.
    expect(screen.getByDisplayValue('node other.js').closest('[role="dialog"]')).toBe(other.drawer);
  }, SLOW);
});
