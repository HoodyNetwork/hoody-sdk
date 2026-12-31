// The running processes of a terminal's computer: what the list says, and that a stop asks first and names exactly the one chosen.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { resetProcesses, signals } from './fixtures.processes';
import page from './page';
import strings from './parts/processes.strings.en.json';
import { processRoutes, processesOf, sameProcess } from './processes';

afterEach(() => resetProcesses());

const row = { pid: 7, ppid: 1, name: 'node', cmdline: 'node a.js', state: 'S', user: 'user', cpu_percent: 1.5, rss: 1024 };

describe('processesOf', () => {
  it('leaves out kernel threads, ended ones and rows without a number; anything but a list is null', () => {
    const got = processesOf({ processes: [row, { ...row, pid: 8, cmdline: '' }, { ...row, pid: 9, state: 'Z' }, { ...row, pid: 'x' }, null, { ...row, pid: 10, name: 'hoody-files', state: 'T' }] });
    expect(got?.map((p) => [p.pid, p.paused, p.hoody])).toEqual([[7, false, false], [10, true, true]]);
    expect(processesOf({ processes: 'x' })).toBeNull();
    expect(processesOf(null)).toBeNull();
  });

  it('says where each one prints, and never guesses', () => {
    const got = processesOf({ processes: ['pty', 'file', 'pipe', 'null', 'other', 'unknown', undefined].map((output_type, i) => ({ ...row, pid: 20 + i, output_type })) });
    expect(got?.map((p) => p.prints)).toEqual(['terminal', 'file', 'away', 'away', 'away', 'unknown', 'unknown']);
  });

  it('a number given to another program is not the same process', () => {
    const [a] = processesOf({ processes: [row] }) ?? [], [b] = processesOf({ processes: [{ ...row, cmdline: 'node b.js' }] }) ?? [];
    expect(sameProcess(a!, a)).toBe(true);
    expect(sameProcess(a!, b)).toBe(false);
    expect(sameProcess(a!, undefined)).toBe(false);
  });
});

describe('the list from a terminal', () => {
  const open = async (rules: NonNullable<Parameters<typeof renderPage>[1]>['rules'] = []) => {
    await renderPage(page, { path: '/board/open/atlas.00a1/terminal-1', rules });
    await userEvent.click(await screen.findByRole('button', { name: /menu/i }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.menu }));
    const list = await screen.findByRole('dialog', { name: 'What runs on atlas' });
    await userEvent.click(await within(list).findByRole('button', { name: 'node' }));
    return list;
  };

  it('shows a program in a terminal of its own number each time, a log as a log, and nothing where nobody can read along', async () => {
    const opened: string[] = [];
    const was = window.open;
    window.open = ((url: string) => { opened.push(String(url)); return null; }) as typeof window.open;
    try {
      const list = await open();
      await userEvent.click(within(list).getByRole('button', { name: strings.watch }));
      await userEvent.click(within(list).getByRole('button', { name: 'postgres' }));
      expect(within(list).queryByRole('button', { name: strings.watch })).toBeNull();
      await userEvent.click(within(list).getByRole('button', { name: strings.log }));
      expect(opened.map((u) => new URL(u).searchParams.get('pid'))).toEqual(['4121', '5012']);
      const [a, b] = opened.map((u) => { const x = new URL(u); x.searchParams.delete('pid'); return x.href; });
      expect(a).not.toBe(b);
      await userEvent.click(within(list).getByRole('button', { name: 'rg' }));
      expect(within(list).getByText(/no log to show/)).toBeVisible();
      expect(within(list).queryByRole('button', { name: strings.log })).toBeNull();
    } finally { window.open = was; }
  }, 40000);

  it('Stop asks first, then sends one signal for that process, and its row goes', async () => {
    const list = await open();
    await userEvent.click(within(list).getByRole('button', { name: strings.stop }));
    const ask = await screen.findByRole('alertdialog', { name: 'Stop node?' });
    expect(signals).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: strings.stop }));
    await waitFor(() => expect(within(list).queryByRole('button', { name: 'node' })).toBeNull(), { timeout: 8000 });
    expect(signals).toEqual([{ pid: 4121, signal: 'SIGTERM' }]);
  }, 40000);

  it('is searched by name, command or number, and opens again without the words of the last time', async () => {
    const list = await open();
    await userEvent.type(within(list).getByRole('searchbox', { name: strings.find }), 'nothing like it');
    expect(await within(list).findByText(strings.none)).toBeVisible();
    await userEvent.clear(within(list).getByRole('searchbox'));
    await userEvent.type(within(list).getByRole('searchbox'), '4121');
    expect(within(list).getByRole('button', { name: 'node' })).toBeVisible();
    await userEvent.click(within(list).getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 8000 });
    await userEvent.click(await screen.findByRole('button', { name: /menu/i }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.menu }));
    const again = await screen.findByRole('dialog', { name: 'What runs on atlas' });
    await waitFor(() => expect(within(again).getByRole('searchbox')).toHaveValue(''), { timeout: 8000 });
  }, 40000);

  it('sends nothing when another program has that number by now', async () => {
    let other = false;
    const list = await open([reply(processRoutes.list, () => answers.ok({ processes: [{ ...row, pid: 4121, cmdline: other ? 'node b.js' : 'node a.js' }] }))]);
    await userEvent.click(within(list).getByRole('button', { name: strings.stop }));
    const ask = await screen.findByRole('alertdialog');
    other = true;
    await userEvent.click(within(ask).getByRole('button', { name: strings.stop }));
    expect(await screen.findByText('node has already ended.')).toBeVisible();
    expect(signals).toEqual([]);
  }, 40000);
});
