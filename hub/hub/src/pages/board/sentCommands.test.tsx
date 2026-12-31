// The commands that programs sent to a terminal: the newest first, each with how it ended as far as that is known, and what it printed.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import strings from './parts/sentCommands.strings.en.json';
import { printedOf, sentOf, sentRoutes } from './sentCommands';

const row = (over: Record<string, unknown>) => ({ command_id: '7', command: 'ls', status: 'completed', start_time: 1758805971, exit_code: 0, completion: 'marker', timed_out: false, cancelled: false, started: true, ...over });

describe('the list', () => {
  it('puts the newest first and leaves out what is no command; anything but a list is null', () => {
    expect(sentOf({ commands: [row({ command_id: '1', command: 'old' }), null, row({ command_id: 'x' }), row({ command: ' ' }), row({ command_id: '2', command: 'new\n' })] })?.map((c) => c.command)).toEqual(['new', 'old']);
    expect(sentOf({ commands: 'x' })).toBeNull();
    expect(sentOf(null)).toBeNull();
  });

  it('says how a command ended only as far as it is known', () => {
    const state = (over: Record<string, unknown>) => sentOf({ commands: [row(over)] })?.[0]?.state;
    expect(state({})).toBe('ok');
    expect(state({ exit_code: 3 })).toBe('code');
    expect(state({ exit_code: null, completion: 'output_quiet' })).toBe('unknown');
    expect(state({ exit_code: 124, timed_out: true, status: 'timed_out' })).toBe('timeout');
    expect(state({ exit_code: 130, cancelled: true, status: 'cancelled' })).toBe('stopped');
    expect(state({ exit_code: null, completion: 'ended', started: false })).toBe('notRun');
    expect(state({ exit_code: null, status: 'running' })).toBe('running');
    expect(state({ exit_code: null, status: 'queued', started: false })).toBe('waiting');
  });

  it('reads what was printed, and says when a part is missing', () => {
    expect(printedOf({ stdout: 'a', stderr: '', stdout_truncated: true })).toEqual({ out: 'a', note: '', cut: true });
    expect(printedOf({ error: 'x' })).toBeNull();
  });
});

describe('from the menu of a terminal', () => {
  const open = async (rules: NonNullable<Parameters<typeof renderPage>[1]>['rules'] = []) => {
    await renderPage(page, { path: '/board/open/atlas.00a1/terminal-1', rules });
    await userEvent.click(await screen.findByRole('button', { name: /menu/i }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.menu }));
    return screen.findByRole('dialog', { name: 'Commands sent to Terminal 1' });
  };

  it('lists them, and a press on one shows what it printed', async () => {
    const d = await open();
    await userEvent.click(await within(d).findByText('bun run build', undefined, { timeout: 8000 }));
    expect(await within(d).findByText(/built in 2\.41s/, undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 40000);

  it('a list that could not be read is never "no command"', async () => {
    const d = await open([reply(sentRoutes.list, answers.refused(404, 'SESSION_NOT_FOUND'))]);
    expect(await within(d).findByText('The commands of Terminal 1 could not be read.', undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(within(d).queryByText(strings.none)).toBeNull();
  }, 40000);
});
