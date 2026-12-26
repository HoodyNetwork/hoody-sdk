// ProgramDoor: a program's frame is drawn at once where nothing asks, waits where something may, and gives its place to Sign in
// where the Hub has no login. core/login-door.ts decides; here it is a stand-in.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { ProgramDoor } from './ProgramDoor';

const core = vi.hoisted(() => ({
  needed: vi.fn((_url: string) => false),
  ready: vi.fn((_url: string, _signal?: AbortSignal): Promise<'open' | 'asks'> => Promise.resolve('open')),
  opened: vi.fn(),
  saved: new Set<(has: (at: string) => boolean) => void>(),
  wanted: true,
  lapsed: false,
}));
vi.mock('@core', async (real) => ({
  ...(await real<object>()),
  doorNeeded: core.needed,
  openReady: core.ready,
  doorAt: (url: string) => (url.includes('files') ? 'c1/files-1' : 'c1/code-1'),
  loginWanted: (at: string) => (core.wanted ? { at } : null),
  loginLapsed: () => core.lapsed,
  openLogin: core.opened,
  useLoginRev: () => 0,
  onLoginSaved: (f: (has: (at: string) => boolean) => void) => { core.saved.add(f); return () => { core.saved.delete(f); }; },
}));

const FILES = 'https://files.test/', CODE = 'https://code.test/';
const door = (url: string, onAsks?: (asks: boolean) => void) => <ProgramDoor href={url} {...(onAsks ? { onAsks } : {})}><b>frame</b></ProgramDoor>;
beforeEach(() => {
  core.needed.mockReset().mockReturnValue(false);
  core.ready.mockReset().mockResolvedValue('open');
  core.opened.mockReset();
  core.wanted = true;
  core.lapsed = false;
});

it('nothing asks: the frame is there with the first drawing, and stays when the computer asks later', () => {
  const v = render(door(FILES));
  expect(screen.getByText('frame')).toBeInTheDocument();
  core.needed.mockReturnValue(true);
  v.rerender(door(FILES));
  expect(screen.getByText('frame')).toBeInTheDocument();
  expect(core.ready).not.toHaveBeenCalled();
});

it('something may ask: nothing until the browser can open it, then the frame; the page is told nothing', async () => {
  core.needed.mockReturnValue(true);
  const asks = vi.fn();
  const v = render(door(FILES, asks));
  expect(v.container).toBeEmptyDOMElement();
  expect(await screen.findByText('frame')).toBeInTheDocument();
  expect(asks).not.toHaveBeenCalled();
});

it('no login for it: its place says so with Sign in; once the login is there the frame opens', async () => {
  core.needed.mockReturnValue(true);
  core.ready.mockResolvedValueOnce('asks');
  const asks = vi.fn();
  render(door(FILES, asks));
  await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
  expect(asks.mock.calls).toEqual([[true]]);
  expect(core.opened).toHaveBeenCalledWith({ at: 'c1/files-1' });
  expect(screen.getByText('This computer asks for a user name and password.')).toBeInTheDocument();
  expect(screen.queryByText('frame')).toBeNull();
  act(() => { for (const f of [...core.saved]) f((at) => at === 'c2/files-1'); });
  expect(core.ready).toHaveBeenCalledTimes(1);
  act(() => { for (const f of [...core.saved]) f((at) => at === 'c1/files-1'); });
  expect(await screen.findByText('frame')).toBeInTheDocument();
  expect(asks.mock.calls).toEqual([[true], [false]]);
});

it('a saved login that no longer works: it says that instead', async () => {
  core.needed.mockReturnValue(true);
  core.ready.mockResolvedValueOnce('asks');
  core.lapsed = true;
  render(door(FILES));
  expect(await screen.findByText('The saved login no longer works.')).toBeInTheDocument();
  expect(screen.queryByText('This computer asks for a user name and password.')).toBeNull();
});

it('the question ended without a word to this page: it looks again, once', async () => {
  core.needed.mockReturnValue(true);
  core.ready.mockResolvedValue('asks');
  const v = render(door(FILES));
  await screen.findByRole('button', { name: 'Sign in' });
  core.wanted = false;
  v.rerender(door(FILES));
  await act(async () => { await Promise.resolve(); });
  expect(core.ready).toHaveBeenCalledTimes(2);
  expect(v.container).toBeEmptyDOMElement();
  await act(async () => { await Promise.resolve(); });
  expect(core.ready).toHaveBeenCalledTimes(2);
});

it('another address starts over,and an answer for the one before no longer counts', async () => {
  core.needed.mockReturnValue(true);
  let late: (x: 'open' | 'asks') => void = () => undefined;
  core.ready.mockImplementationOnce(() => new Promise((r) => { late = r; }));
  const v = render(door(FILES));
  const signal = core.ready.mock.calls[0]![1]!;
  core.ready.mockImplementationOnce(() => new Promise(() => undefined));
  v.rerender(door(CODE));
  expect(signal.aborted).toBe(true);
  await act(async () => { late('asks'); await Promise.resolve(); });
  expect(v.container).toBeEmptyDOMElement();
  core.needed.mockReturnValue(false);
  v.rerender(door('https://other.test/'));
  expect(screen.getByText('frame')).toBeInTheDocument();
});
