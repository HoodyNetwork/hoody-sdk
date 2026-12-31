// Vitest: the Desktop tab's environment picker. The list comes from the terminal program
// (GET /api/v1/system/desktop-envs) and, until it answers, from one fallback constant. The running
// desktop's environment is never guessed: the computer's process list says it, and until then the field beside the desktop's name
// invites with both names. A desktop that was never opened waits for the first choice. Switching a running desktop asks first (open apps close), then stops it and opens it with ?desktop_env=<id>; only an offered id is sent.
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import * as C from '@core/changes';
import { computerKey, nextFrame, patchSlot, readSlot, rememberedDesktops, resetDesktopSlotsForTests, tick } from './parts/desktopSlots';
import { DESKTOP_ENVS_FALLBACK, desktopEnvsOf, desktopShellOf, envSessionsOf, processDisplayOf, stopUndecided } from './desktop';
import { computers, desktopEnded, desktopReads, desktopSends, ENV_PROCESSES } from './fixtures';
import { openedPlace } from './opened.testing';
import page from './page';
import desk from './parts/inside/desktop/strings.en.json';
import strings from './strings.en.json';
import { desktopUrl } from './urls';

/** Stop desktop sits in the toolbar's ⋯ menu (a live desktop only): open it, then choose Stop. */
const pressStop = async () => {
  await userEvent.click(within(openedPlace()).getByRole('button', { name: new RegExp(`^${strings['desktop.more'].replace('{{n}}', '\\d+')}`) }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['desktop.stop']}`) }));
};

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture computer atlas');

afterEach(() => {
  desktopSends.length = 0;
  desktopEnded.clear();
  resetDesktopSlotsForTests();
  C.resetChanges();
  desktopReads.delayNext = 0;
  ENV_PROCESSES[0]!.name = 'xfce4-session';
});

const open =async (state?: string) => {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop', ...(state ? { state } : {}) });
  return screen.findByTitle('atlas, desktop 1', undefined, { timeout: 8000 });
};
const picker = () => screen.findByRole('button', { name: new RegExp(strings['desktop.env']) }, { timeout: 8000 });
const says = async (words: string) => { await waitFor(async () => expect((await picker()).textContent).toContain(words), { timeout: 8000 }); };
const row = (name: string) => screen.getByRole('option', { name: new RegExp(`^${name}`) });
/** The rows of the field, opened. */
const options = async () => {
  await userEvent.click(await picker());
  return within(await screen.findByRole('listbox')).getAllByRole('option');
};

describe('computers: desktop environments, pure', () => {
  it('reads a listing: valid ids only, once each, labels cleaned, installed only when a boolean', () => {
    expect(desktopEnvsOf([
      { id: 'xfce', label: 'Xfce', installed: true },
      { id: 'xfce', label: 'again' },
      { id: 'mate', label: '  MATE\u0007 ', installed: false },
      { id: 'Bad Id', label: 'x' },
      { id: 'kde', installed: 'yes' },
      { id: '../x' },
      null,
    ])).toEqual([
      { id: 'xfce', label: 'Xfce', installed: true },
      { id: 'mate', label: 'MATE', installed: false },
      { id: 'kde', label: 'kde', installed: null },
    ]);
    expect(desktopEnvsOf({ data: [{ id: 'xfce' }] })).toEqual([{ id: 'xfce', label: 'xfce', installed: null }]);
    expect(desktopEnvsOf({ environments: [{ id: 'mate' }] })).toEqual([{ id: 'mate', label: 'mate', installed: null }]);
    expect(desktopEnvsOf([])).toBeNull();
    expect(desktopEnvsOf({ error: 'x' })).toBeNull();
    expect(DESKTOP_ENVS_FALLBACK.map((e) => e.id)).toEqual(['xfce', 'mate']);
  });

  it('reads which environments run, and only the display of a process', () => {
    expect(envSessionsOf({ processes: [
      { pid: 7, name: 'xfce4-session', state: 'S' },
      { pid: 8, name: 'mate-session', state: 'S' },
      { pid: 9, name: 'mate-session', state: 'Z' },
      { pid: 10, name: 'dbus-run-session', state: 'S' },
      { pid: 'x', name: 'mate-session' },
      null,
    ] })).toEqual([{ pid: 7, env: 'xfce' }, { pid: 8, env: 'mate' }]);
    expect(envSessionsOf([])).toEqual([]);
    expect(envSessionsOf(undefined)).toEqual([]);
    expect(processDisplayOf({ env: { DISPLAY: ':1602' } })).toBe(1602);
    expect(processDisplayOf({ env: { DISPLAY: ':1602.0' } })).toBe(1602);
    for (const at of ['far:0', '', 5]) expect(processDisplayOf({ env: { DISPLAY: at } })).toBeNull();
    expect(processDisplayOf({})).toBeNull();
  });

  it('finds desktop N’s own session and its shell’s incarnation, nothing else', () => {
    const inc = '0123456789abcdef0123456789abcdef';
    expect(desktopShellOf([{ terminal_id: '1601', desktop_mode: true, incarnation: inc }], 1)).toEqual({ listed: true, incarnation: inc });
    expect(desktopShellOf([{ terminal_id: 1601, desktop_mode: true, incarnation: 'XYZ' }], 1)).toEqual({ listed: true, incarnation: null });
    expect(desktopShellOf([{ terminal_id: '1601', desktop_mode: false, incarnation: inc }], 1)).toEqual({ listed: false });
    expect(desktopShellOf([{ terminal_id: '1601', desktop_mode: true, daemon_program: true, incarnation: inc }], 1)).toEqual({ listed: false });
    expect(desktopShellOf([{ terminal_id: '1602', desktop_mode: true, incarnation: inc }], 1)).toEqual({ listed: false });
    expect(desktopShellOf({ data: [] }, 1)).toBeNull();
    expect(desktopShellOf(undefined, 1)).toBeNull();
    expect(desktopShellOf([], 1)).toEqual({ listed: false });
    expect(desktopShellOf([{ terminal_id: '1601', desktop_mode: true, incarnation: inc }], 0)).toEqual({ listed: false });
  });

  it('keeps each computer’s memory apart, a computer recreated under the same id included', () => {
    patchSlot('a', 1, { phase: 'x' });
    expect(readSlot(computerKey({ id: 'atlas.00a1', created_at: '2026-01-01' }), 1)).toEqual({});
    patchSlot(computerKey({ id: 'atlas.00a1', created_at: '2026-01-01' }), 1, { phase: 'off' });
    expect(readSlot(computerKey({ id: 'atlas.00a1', created_at: '2026-01-01' }), 1)).toEqual({ phase: 'off' });
    expect(readSlot(computerKey({ id: 'atlas.00a1', created_at: '2026-02-02' }), 1)).toEqual({});
    expect(rememberedDesktops(computerKey({ id: 'atlas.00a1', created_at: '2026-01-01' }))).toEqual([1]);
    expect(rememberedDesktops(computerKey({ id: 'atlas.00a1', created_at: '2026-02-02' }))).toEqual([]);
  });

  it('puts only an offered-shape id in the desktop address, as its one query', () => {
    expect(desktopUrl(atlas, 1, 'mate')).toBe(`${new URL(desktopUrl(atlas, 1)).origin}/?desktop_env=mate`);
    for (const bad of ['', 'MATE', 'a b', 'x&y=1', '../mate', 'm'.repeat(33)]) expect(desktopUrl(atlas, 1, bad)).toBe(desktopUrl(atlas, 1));
    expect(desktopUrl(atlas, 0, 'mate')).toBe('');
  });
});

describe('computers: desktop environment picker', () => {
  it('names the environment that runs, read from the computer, without loading the desktop anew', async () => {
    const f = await open();
    await says('Xfce');
    expect(await options()).toHaveLength(2);
    expect(row('Xfce')).toHaveAttribute('aria-selected', 'true');
    expect(row('MATE')).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByText(strings['desktop.env.listDown'])).toBeNull();
    expect(screen.getByTitle('atlas, desktop 1')).toBe(f);
    expect(f.getAttribute('src')).toBe(desktopUrl(atlas, 1));
  }, 30000);

  it('invites with both names when the computer does not say which one runs, and never guesses', async () => {
    await open('desktopEnvUnknown');
    await says('Xfce or MATE');
    expect(await options()).toHaveLength(2);
    for (const name of ['Xfce', 'MATE']) {
      expect(row(name)).toHaveAttribute('aria-selected', 'false');
      // Nothing was found at all: that says nothing about one of them.
      expect(row(name)).not.toHaveAttribute('aria-disabled', 'true');
    }
  }, 30000);

  it('stands beside the name of the desktop, and the ⋯ menu has it no more', async () => {
    await open();
    await userEvent.click(within(openedPlace()).getByRole('button', { name: new RegExp(`^${strings['desktop.more'].replace('{{n}}', '\\d+')}`) }));
    expect((await screen.findByRole('menu')).textContent).not.toContain(strings['desktop.env']);
    await userEvent.keyboard('{Escape}');
    await says('Xfce');
  }, 30000);

  it('says how to get one that is not installed', async () => {
    await open('desktopEnvMissing');
    await options();
    await waitFor(() => expect(row('MATE')).toHaveAttribute('aria-disabled', 'true'), { timeout: 8000 });
    expect(document.body.textContent).toContain(desk.get.replace('{{command}}', 'sudo apt install mate-desktop-environment-core'));
  }, 30000);

  it('a desktop that was never opened waits for the first choice, and one press opens it with that', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop', state: 'desktopFirst' });
    expect(await screen.findByText(desk.first.replace('{{n}}', '1'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByTitle('atlas, desktop 1')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'MATE' }));
    expect((await screen.findByTitle('atlas, desktop 1')).getAttribute('src')).toBe(desktopUrl(atlas, 1, 'mate'));
    await says('MATE');
    expect(desktopSends).toEqual([]);
  }, 30000);

  it('lists what the program reports; one not installed cannot be picked; an id the Hub never sends is left out', async () => {
    await open('desktopEnvsListed');
    await waitFor(picker);
    expect(await options()).toHaveLength(3);
    expect(row('KDE Plasma')).not.toHaveAttribute('aria-disabled', 'true');
    expect(row('MATE')).toHaveAttribute('aria-disabled', 'true');
  }, 30000);

  it('a listing that fails offers the fallback list and says so', async () => {
    await open('desktopEnvsDown');
    expect(await screen.findByText(strings['desktop.env.listDown'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(await options()).toHaveLength(2);
  }, 30000);

  it('switching a running desktop asks first; Cancel sends nothing and keeps it as it was', async () => {
    const f = await open();
    await options();
    await userEvent.click(row('MATE'));
    const d = await screen.findByRole('alertdialog', { name: strings['desktop.switch.title'].replace('{{n}}', '1').replace('{{env}}', 'MATE') });
    expect(d.textContent).toContain(strings['desktop.switch.body'].replace('{{env}}', 'MATE'));
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    await new Promise((r) => setTimeout(r, 400));
    expect(desktopSends).toEqual([]);
    expect(screen.getByTitle('atlas, desktop 1')).toBe(f);
    await says('Xfce');
  }, 30000);

  it('confirmed: stops it, ends its session, and opens it with ?desktop_env=mate', async () => {
    await open();
    await options();
    await userEvent.click(row('MATE'));
    const d = await screen.findByRole('alertdialog');
    await userEvent.click(within(d).getByRole('button', { name: strings['desktop.switch.go'] }));
    await waitFor(() => expect(screen.getByTitle('atlas, desktop 1').getAttribute('src')).toBe(desktopUrl(atlas, 1, 'mate')), { timeout: 8000 });
    expect(desktopSends.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /api/v1/system/displays/1601/stop', 'DELETE /api/v1/terminal/1601']);
    expect(screen.getByRole('link', { name: strings['desktop.open'] })).toHaveAttribute('href', desktopUrl(atlas, 1, 'mate'));
    expect((await picker()).textContent).toContain('MATE');
  }, 30000);

  it('opens no frame while the list of desktops has not answered, however long that takes: a frame starts a desktop', async () => {
    const before = desktopReads.asked;
    desktopReads.delayNext = 7000;
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    await waitFor(() => expect(desktopReads.asked).toBeGreaterThan(before), { timeout: 8000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 5000)); });
    expect(await picker()).toBeInTheDocument();
    expect(screen.queryByTitle('atlas, desktop 1')).toBeNull();
    expect(await screen.findByTitle('atlas, desktop 1', undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 30000);

  it('changed from another browser: the field follows, the frame stays, and Open and Reload take the one it runs now', async () => {
    const r = await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    await screen.findByTitle('atlas, desktop 1', undefined, { timeout: 8000 });
    // Opened here with Xfce (after the page: signing in clears what is remembered).
    await act(async () => { patchSlot(computerKey(atlas), 1, { phase: { k: 'live', gen: nextFrame(), env: 'xfce' }, gen: tick() }); });
    await waitFor(() => expect(screen.getByTitle('atlas, desktop 1').getAttribute('src')).toBe(desktopUrl(atlas, 1, 'xfce')), { timeout: 8000 });
    const f = screen.getByTitle('atlas, desktop 1');
    // Seen running what this tab opened: from here on the computer's own answer counts.
    await waitFor(() => expect(r.queryClient.getQueryCache().getAll().some((q) => q.state.status === 'success' && JSON.stringify(q.queryKey).includes('4101'))).toBe(true), { timeout: 8000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    await says('Xfce');
    ENV_PROCESSES[0]!.name = 'mate-session';
    await act(async () => { await r.queryClient.invalidateQueries(); });
    await says('MATE');
    expect(screen.getByTitle('atlas, desktop 1'), 'nothing is loaded anew').toBe(f);
    expect(f.getAttribute('src')).toBe(desktopUrl(atlas, 1, 'xfce'));
    expect(screen.getByRole('link', { name: strings['desktop.open'] })).toHaveAttribute('href', desktopUrl(atlas, 1, 'mate'));
    await userEvent.click(within(openedPlace()).getByRole('button', { name: new RegExp(`^${strings['desktop.more'].replace('{{n}}', '\\d+')}`) }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['desktop.reload']}`) }));
    await waitFor(() => expect(screen.getByTitle('atlas, desktop 1').getAttribute('src')).toBe(desktopUrl(atlas, 1, 'mate')), { timeout: 8000 });
  }, 30000);

  it('on a stopped desktop the choice only sets what Start opens (no question, nothing sent)', async () => {
    await open();
    await pressStop();
    const d = await screen.findByRole('alertdialog');
    await userEvent.click(within(d).getByRole('button', { name: strings['desktop.stop'] }));
    await screen.findByText(strings['desktop.off'].replace('{{n}}', '1'), undefined, { timeout: 8000 });
    desktopSends.length = 0;
    await options();
    await userEvent.click(screen.getByRole('option', { name: 'MATE' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['desktop.start'] }));
    expect((await screen.findByTitle('atlas, desktop 1')).getAttribute('src')).toBe(desktopUrl(atlas, 1, 'mate'));
    expect(desktopSends).toEqual([]);
  }, 30000);
});

describe('computers: a Stop step that decided nothing', () => {
  it('a lost answer, a BUSY refusal (a Stop already on its way), or any refusal after a lost answer stays unknown', () => {
    expect(stopUndecided({ outcome: 'pending' }, false)).toBe(true);
    expect(stopUndecided({ outcome: 'not_sent', code: 'BUSY' }, false)).toBe(true);
    expect(stopUndecided({ outcome: 'not_sent', code: 'STORE_UNAVAILABLE' }, true)).toBe(true);
    expect(stopUndecided({ outcome: 'not_sent', code: 'STORE_UNAVAILABLE' }, false)).toBe(false);
    expect(stopUndecided({ outcome: 'failed', code: 'PERMISSION_DENIED' }, true)).toBe(true);
    expect(stopUndecided({ outcome: 'failed', code: 'PERMISSION_DENIED' }, false)).toBe(false);
    expect(stopUndecided({ outcome: 'done' }, true)).toBe(false);
  });
});

