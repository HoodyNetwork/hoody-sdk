// The row of the person's own terminals beside a chat, tried as a person uses it: another one, one that runs already, its name, closing (which
// ends nothing), really ending one (which asks), and what is there again after a reload.
// drawn: menu, rename field, question and focus are what is tried; no drawn file of this new part existed.
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TerminalRow, useOwnTerminals, type RunningTerminal } from './Terminals';
import { closed, opened, ownOf, renamed, useOwn, type Own } from './useOwn';
import strings from './more.strings.en.json';

const say = (k: keyof typeof strings, v: Record<string, string> = {}) => strings[k].replace(/\{\{(\w+)\}\}/g, (_, x: string) => v[x] ?? '');
const RUNS: readonly RunningTerminal[] = [{ n: 1, shell: 'bash', cwd: '~', ssh: null }, { n: 5, shell: 'zsh', cwd: '/var/log', ssh: null }];
const given = () => ({ fresh: vi.fn((taken: readonly number[]) => Promise.resolve<number | null>(Math.max(5, ...taken) + 1)), running: vi.fn(() => Promise.resolve(RUNS)), end: vi.fn(() => Promise.resolve()) });

function Beside({ chat = 'c1', g, ran = true }: { chat?: string; g: ReturnType<typeof given>; ran?: boolean }) {
  const own = useOwnTerminals(chat, ran, true, g, 'atlas');
  return (
    <>
      <TerminalRow own={own} has label="Terminal" first={ran ? { label: 'The agent ran 3', on: own.front === undefined, onPick: () => own.pick(0) } : undefined} />
      <output data-testid="drawn">{own.drawn.join()}</output>
    </>
  );
}
const row = () => screen.getByRole('group', { name: 'Terminal' });
const names = () => [...row().querySelectorAll('[data-more-n]')].map((x) => x.getAttribute('aria-label') ?? x.textContent);
const front = () => row().querySelector('[aria-pressed="true"]')?.getAttribute('data-more-n');
const plus = (u: ReturnType<typeof userEvent.setup>) => u.click(within(row()).getByRole('button', { name: strings.add }));

beforeEach(() => { localStorage.clear(); });

describe('what is kept of a row', () => {
  const o: Own = { tabs: [{ n: 1 }, { n: 4, name: 'Docs' }], front: 4 };
  it('opening one that is there only brings it to the front', () => {
    expect(opened(o, 1)).toEqual({ ...o, front: 1 });
    expect(opened(o, 7)).toEqual({ tabs: [...o.tabs, { n: 7 }], front: 7 });
  });
  it('closing the one in front puts its neighbour there; closing another moves nothing', () => {
    expect(closed(o, 4)).toEqual({ tabs: [{ n: 1 }], front: 1 });
    expect(closed(o, 1)).toEqual({ tabs: [{ n: 4, name: 'Docs' }], front: 4 });
    expect(closed({ tabs: [{ n: 1 }], front: 1 }, 1)).toEqual({ tabs: [], front: 0 });
  });
  it('an empty name gives the number back; a broken entry counts as a new chat', () => {
    expect(renamed(o, 4, '  ')).toEqual({ tabs: [{ n: 1 }, { n: 4 }], front: 4 });
    expect(ownOf('x')).toEqual({ tabs: [{ n: 1 }], front: 0 });
    expect(ownOf({ tabs: [{ n: 2 }, { n: 2 }, { n: -1 }, {}], front: 9 })).toEqual({ tabs: [{ n: 2 }], front: 0 });
  });
});

describe('the row', () => {
  it('"+" opens another with a number the page gave, in front, and starts none before that', async () => {
    const u = userEvent.setup(), g = given();
    render(<Beside g={g} />);
    expect(screen.getByTestId('drawn').textContent).toBe('');
    await plus(u);
    await u.click(await screen.findByRole('menuitem', { name: strings['terminal.new'] }));
    await waitFor(() => expect(front()).toBe('6'));
    expect(g.fresh).toHaveBeenCalledWith([1]);
    expect(screen.getByTestId('drawn').textContent).toBe('6');
  });
  it('shows those that run and are not in the row, with what is known of them', async () => {
    const u = userEvent.setup();
    render(<Beside g={given()} />);
    await plus(u);
    const item = await screen.findByRole('menuitem', { name: /Terminal 5/ });
    expect(item.textContent).toContain(say('in', { shell: 'zsh', folder: '/var/log' }));
    expect(screen.queryByRole('menuitem', { name: /^Terminal 1/ })).toBeNull();
    await u.click(item);
    expect(front()).toBe('5');
  });
  it('the name, the order and the one in front are there again after a reload, for this chat only', async () => {
    const u = userEvent.setup(), g = given();
    const r = render(<Beside g={g} />);
    await plus(u);
    await u.click(await screen.findByRole('menuitem', { name: /Terminal 5/ }));
    await u.dblClick(within(row()).getByRole('button', { name: 'Terminal 5' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Logs' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(names()).toEqual(['The agent ran 3', 'Terminal 1', 'Logs']);
    r.unmount();
    const again = render(<Beside g={g} />);
    expect(names()).toEqual(['The agent ran 3', 'Terminal 1', 'Logs']);
    expect(front()).toBe('5');
    again.unmount();
    render(<Beside g={g} chat="c2" />);
    expect(names()).toEqual(['The agent ran 3', 'Terminal 1']);
  });
  it('closing says that it keeps running and ends nothing', async () => {
    const u = userEvent.setup(), g = given();
    render(<Beside g={g} />);
    await u.click(within(row()).getByRole('button', { name: say('close', { name: 'Terminal 1' }) }));
    expect(names()).toEqual(['The agent ran 3']);
    expect(g.end).not.toHaveBeenCalled();
  });
  it('a name left as it was is no name of its own', async () => {
    const u = userEvent.setup();
    render(<Beside g={given()} />);
    await u.dblClick(within(row()).getByRole('button', { name: 'Terminal 1' }));
    fireEvent.blur(screen.getByRole('textbox'));
    expect(names()).toEqual(['The agent ran 3', 'Terminal 1']);
    expect(localStorage.getItem('hub.v3.chat.own')).not.toContain('Terminal 1');
  });
  it('Undo brings it back with its name, also when the panel is gone by then', () => {
    const { result, unmount } = renderHook(() => useOwn('c1|terminal'));
    act(() => { result.current.open(5); result.current.rename(5, 'Logs'); result.current.close(5); });
    const { open, rename } = result.current;
    unmount();
    open(5, 1);
    rename(5, 'Logs');
    expect(renderHook(() => useOwn('c1|terminal')).result.current.tabs).toEqual([{ n: 1 }, { n: 5, name: 'Logs' }]);
  });
  it('while the commands are not read yet, another one comes beside the one that is shown', async () => {
    const u = userEvent.setup(), g = given();
    const r = render(<Beside g={g} />);
    await u.click(within(row()).getByRole('button', { name: say('close', { name: 'Terminal 1' }) }));
    r.rerender(<Beside g={g} ran={false} />);
    expect(names()).toEqual(['Terminal 1']);
    await plus(u);
    await u.click(await screen.findByRole('menuitem', { name: /Terminal 5/ }));
    r.rerender(<Beside g={g} />);
    expect(names()).toEqual(['The agent ran 3', 'Terminal 1', 'Terminal 5']);
    expect(front()).toBe('5');
  });
  it('without what the agent ran the last one stays', () => {
    render(<Beside g={given()} ran={false} />);
    expect(names()).toEqual(['Terminal 1']);
    expect(within(row()).queryByRole('button', { name: say('close', { name: 'Terminal 1' }) })).toBeNull();
  });
});

describe('really ending one', () => {
  const ask = async (g: ReturnType<typeof given>) => {
    const u = userEvent.setup();
    render(<Beside g={g} />);
    await u.click(within(row()).getByRole('button', { name: 'Terminal 1' }));
    await plus(u);
    await u.click(await screen.findByRole('menuitem', { name: say('terminal.end', { name: 'Terminal 1' }) }));
    expect(await screen.findByText(say('terminal.endTitle', { name: 'Terminal 1' }))).toBeInTheDocument();
    expect(g.end).not.toHaveBeenCalled();
    return u;
  };
  it('asks first, then ends the one in front and takes it out of the row', async () => {
    const g = given(), u = await ask(g);
    await u.click(screen.getByRole('button', { name: strings['terminal.endGo'] }));
    await waitFor(() => expect(names()).toEqual(['The agent ran 3']));
    expect(g.end).toHaveBeenCalledExactlyOnceWith(1);
  });
  it('one that could not be ended stays in the row, and the window says so', async () => {
    const g = given();
    g.end.mockRejectedValueOnce(new Error('no'));
    const u = await ask(g);
    await u.click(screen.getByRole('button', { name: strings['terminal.endGo'] }));
    expect(await screen.findByText(say('terminal.endFailed', { name: 'Terminal 1', computer: 'atlas' }))).toBeInTheDocument();
    expect(row().querySelector('[data-more-n="1"]')).not.toBeNull();
  });
  it('is not offered while what the agent ran is in front', async () => {
    const u = userEvent.setup();
    render(<Beside g={given()} />);
    await plus(u);
    await screen.findByRole('menuitem', { name: /Terminal 5/ });
    expect(screen.queryByRole('menuitem', { name: /^End / })).toBeNull();
  });
});
