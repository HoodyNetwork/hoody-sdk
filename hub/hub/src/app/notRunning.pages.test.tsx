// A computer that is starting, paused, failed, being deleted or on a reinstalled server is never said to be stopped or off, on any
// page that needs it running: Programs, Tunnels, Logs, Schedules, Scripts (a computer's Storage tab: files/storage/tab.test).
// The words come from one place (shell ComputerRequired), so each page is asked for the same ones. renderPage mounts no
// shell, so the shell's data is replaced, as in pages/programs/computers.read.test.tsx.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { FIXTURE_TARGET, type ComputerStanding } from '@core';
import type { PageManifest, ShellData } from '@kit';
import logs from '../pages/logs/page';
import programs from '../pages/programs/page';
import schedules from '../pages/schedules/page';
import scripts from '../pages/scripts/page';
import tunnels from '../pages/tunnels/page';
import type * as ShellContext from '../shell/context';
import shell from '../shell/strings.en.json';

const held = vi.hoisted(() => ({ shell: null as Partial<ShellData> | null }));
vi.mock('../shell/context', async (orig) => {
  const m = await orig<typeof ShellContext>();
  return { ...m, useShellData: () => (held.shell ? { realms: [], realmId: 'all', computers: [], ...held.shell } : m.useShellData()) };
});

afterEach(() => { held.shell = null; });

const STATES = [
  ['starting', shell['cr.on.title']],
  ['paused', shell['cr.paused.title']],
  ['failed', shell['cr.failed.title']],
  ['attention', shell['cr.attention.title']],
  ['gone', shell['cr.gone.title']],
  ['reinstalled', shell['cr.reinstalled.title']],
  ['expired', shell['cr.expired.title']],
] as const satisfies readonly (readonly [ComputerStanding, string])[];
// Logs' own fixture states answer `computer` themselves (always running) and that answer goes before the shell's list; the
// state named here holds none, so the list says how the computer stands, as it always does for a person.
const SHELL_PAGES: readonly (readonly [string, PageManifest, { state?: string }])[] = [
  ['Programs', programs, {}],
  ['Tunnels', tunnels, {}],
  ['Logs', logs, { state: 'computerStarting' }],
];

const says = async (title: string) => {
  expect(await screen.findByText(title.replace('{{name}}', 'atlas'))).toBeInTheDocument();
  // Neither the title nor the advice of a stopped computer.
  expect(screen.queryByText(/ is (stopped|off)\b/i)).toBeNull();
  expect(screen.queryByText(/\bStart (it|atlas)\b/)).toBeNull();
};

describe('a computer that is not running is said to be what it is', () => {
  it.each(SHELL_PAGES)('%s: the shell\'s own state for it, never "stopped"', async (_, page, at) => {
    for (const [lifecycle, title] of STATES) {
      held.shell = { computers: [{ id: FIXTURE_TARGET.container.id, name: 'atlas', running: false, lifecycle }] };
      await renderPage(page, at);
      await says(title);
      cleanup();
    }
  });

  it.each(SHELL_PAGES)('%s: a stopped one says that it is off, with the way to start it', async (_, page, at) => {
    held.shell = { computers: [{ id: FIXTURE_TARGET.container.id, name: 'atlas', running: false, lifecycle: 'stopped' }] };
    await renderPage(page, at);
    expect(await screen.findByText(shell['cr.off.title'].replace('{{name}}', 'atlas'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^(Start|Open Computers)/ })).toBeEnabled();
  });

  it('Schedules: a computer being made is starting, a failed one failed', async () => {
    await renderPage(schedules, { state: 'computer-starting' });
    await says(shell['cr.on.title']);
    cleanup();
    await renderPage(schedules, { state: 'computer-failed' });
    await says(shell['cr.failed.title']);
  });

  it('Scripts: a computer being made is starting, on the list and on a new script', async () => {
    await renderPage(scripts, { state: 'computerStarting' });
    await says(shell['cr.on.title']);
    cleanup();
    await renderPage(scripts, { state: 'computerStarting', path: '/scripts/new' });
    await says(shell['cr.on.title']);
  });
});
