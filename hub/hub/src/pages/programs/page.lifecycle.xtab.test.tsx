// Start, stop and restart while another tab removes the program (view.tsx run, sandbox/busy.ts pressBlocked): while
// that removal's request is out, and once its answer is not known (held), a press of the program in this tab sends
// nothing; another program's press still goes. The two-tab setting is page.edit.xtab.test.tsx's: tab A's request
// stays out, then this tab knows it only from storage.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { CHANGE_STORE_KEY } from '@core/change-store';
import * as C from '@core/changes';
import { snapshot } from '@core/ctx';
import { many } from './fixtures';
import { editStore } from './parts/edit';
import { opsStore } from './parts/ops';
import { REMOVE_LOCK, removeStore } from './parts/remove';
import page from './page';

const sent = vi.hoisted(() => [] as string[]);
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      const overview = real.reply(real.programRoutes.overview, () => real.answers.ok(many));
      const lifecycle = (['start', 'stop', 'restart'] as const).map((a) =>
        real.reply(real.programRoutes[a], (req) => {
          sent.push(req.path.replace(/^.*\/programs\//, ''));
          return real.answers.ok({ success: true });
        }),
      );
      return real.bootFixtureCore({ ...o, rules: [overview, ...lifecycle, ...(o.rules ?? [])] });
    },
  };
});

const outs: Array<() => void> = [];
/** Tab A sends a removal of a program (default 1, web) on the computer shown and its request stays out. */
async function removalOutInA(id = '1', name = 'web') {
  const at = snapshot();
  const target = at.target as NonNullable<typeof at.target>;
  const meta = { base: 'lock:' + REMOVE_LOCK, target: { project: { id: target.project.id }, container: { id: target.container.id } }, realm: at.realm, identity: { id, name }, by: 'q:test@' + REMOVE_LOCK };
  let open: (v: { outcome: 'pending'; idem: string }) => void = () => {};
  const p = new Promise<{ outcome: 'pending'; idem: string }>((r) => { open = r; });
  outs.push(() => open({ outcome: 'pending', idem: 'K-after' }));
  const send = vi.fn((_k: string | undefined) => p);
  const done = C.guarded(C.realmScoped(`${REMOVE_LOCK}|${id}`), 'd', send, meta as never);
  for (let i = 0; i < 20 && !send.mock.calls.length; i++) await Promise.resolve();
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => { C.reloadChangesForTests(); });
  return { open, done };
}

const rowOf = (name: string) => {
  const row = screen.getAllByText(name).map((el) => el.closest('tr')).find((tr): tr is HTMLTableRowElement => !!tr);
  if (!row) throw new Error('no row');
  return row;
};
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
/** Presses the row's Restart or Start (inline hover button if shown, else inside the row's ⋯ menu), through its
 *  confirmation when one is asked: 'disabled' when the control refuses the press (the view's own guard), else 'pressed'. */
async function press(name: string, act: 'Restart' | 'Start' = 'Restart'): Promise<'pressed' | 'disabled'> {
  const row = rowOf(name);
  const inline = within(row).queryByRole('button', { name: `${act} ${name}` });
  if (inline) {
    if (off(inline)) return 'disabled';
    await userEvent.click(inline);
  } else {
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    const item = within(await screen.findByRole('menu')).getByRole('menuitem', { name: `${act} ${name}` });
    if (off(item)) {
      await userEvent.keyboard('{Escape}');
      return 'disabled';
    }
    await userEvent.click(item);
  }
  const dialog = screen.queryByRole('alertdialog');
  if (dialog) {
    const go = within(dialog).getAllByRole('button').find((b) => new RegExp(act, 'i').test(b.textContent ?? ''));
    if (go) await userEvent.click(go);
  }
  return 'pressed';
}
/** A system program's Restart (its inspector, opened by the page address) asks first: the question opens while
 *  nothing is out, and its answer is the press. */
async function askRestart(name: string) {
  const button = (await screen.findAllByRole('button', { name: `Restart ${name}` }))[0] as HTMLElement;
  expect(off(button)).toBe(false);
  await userEvent.click(button);
  await screen.findByRole('button', { name: 'Restart it' });
  return () => screen.getByRole('button', { name: 'Restart it' });
}
const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const SLOW = 40000;

beforeEach(() => {
  C.resetChanges();
  opsStore.reset();
  removeStore.reset();
  editStore.reset();
  sent.length = 0;
});
afterEach(async () => { for (const o of outs.splice(0)) o(); for (let i = 0; i < 50; i++) await Promise.resolve(); });

describe('programs: a lifecycle press while another tab removes the program', () => {
  it('its removal request is out: Restart of that program sends nothing, another program\'s Start goes', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await screen.findAllByRole('button', { name: 'Restart web' });
    await removalOutInA();
    expect(await press('web')).toBe('disabled');
    await pause(400);
    expect(sent.filter((p) => p.startsWith('1/'))).toEqual([]);
    await press('docs-preview', 'Start');
    await waitFor(() => expect(sent.filter((p) => p.startsWith('6/'))).toEqual(['6/start']), { timeout: 10000 });
  }, SLOW);

  it('its removal is held (answer not known): Restart of that program still sends nothing', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await screen.findAllByRole('button', { name: 'Restart web' });
    const a = await removalOutInA();
    a.open({ outcome: 'pending', idem: 'KA' });
    await a.done;
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY })); });
    expect(await press('web')).toBe('disabled');
    await pause(400);
    expect(sent.filter((p) => p.startsWith('1/'))).toEqual([]);
  }, SLOW);

  it('control: with nothing out, Restart of the program is sent', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await screen.findAllByRole('button', { name: 'Restart web' });
    expect(await press('web')).toBe('pressed');
    await waitFor(() => expect(sent.filter((p) => p.startsWith('1/'))).toEqual(['1/restart']), { timeout: 10000 });
  }, SLOW);

  it('a press asked while nothing was out, answered once the removal is out, sends nothing (the send-time guard)', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A100' });
    const go = await askRestart('hoody-agent');
    // Another tab's removal of the same program goes out while the question is open.
    await removalOutInA('100', 'hoody-agent');
    const answer = go();
    expect(off(answer)).toBe(false);
    await userEvent.click(answer);
    await pause(400);
    expect(sent.filter((p) => p.startsWith('100/'))).toEqual([]);
    // Another program's press still goes.
    expect(await press('docs-preview', 'Start')).toBe('pressed');
    await waitFor(() => expect(sent.filter((p) => p.startsWith('6/'))).toEqual(['6/start']), { timeout: 10000 });
  }, SLOW);

  it('control: the same question answered with nothing out sends the restart', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A100' });
    const go = await askRestart('hoody-agent');
    await userEvent.click(go());
    await waitFor(() => expect(sent.filter((p) => p.startsWith('100/'))).toEqual(['100/restart']), { timeout: 10000 });
  }, SLOW);
});
