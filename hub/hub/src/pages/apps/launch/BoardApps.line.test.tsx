// Vitest: the apps of an empty Board (BoardAppsLine) and a coding agent that is not on the computer. Its button reads the same before
// and after that is known, keeps its place, and a press only opens "Add a tile" on it: nothing is installed by a press on the
// Board. There the agent asked for is said to be missing, and Install is a press of its own.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGENTS } from '../agents';
import { TURNED_MS } from '../shelf/installs';
import strings from '../shelf/strings.en.json';
import { BoardAppsCards, BoardAppsLine } from './BoardApps';

const claude = AGENTS[0]!;
const agentIs = vi.hoisted(() => ({ gone: false, answer: (_: unknown): void => {}, asked: 0 }));
const installByAgent = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ current: {} as object }));
vi.mock('../shelf/installs', async (orig) => ({ ...(await orig<object>()), installByAgent }));
vi.mock('@kit', async (orig) => ({ ...(await orig<object>()), askOn: () => true }));
vi.mock('./useApps', () => ({ useApps: () => api.current }));
vi.mock('../data', async (orig) => ({
  ...(await orig<object>()),
  LIVE: true,
  useCatalog: () => ({ data: [], isPending: false, error: null, refetch: vi.fn() }),
  useAgentSearch: (names: readonly string[]) => names.map(() => ({ data: agentIs.gone ? { rows: [] } : undefined, error: null, isFetching: false, refetch: () => { agentIs.asked++; return new Promise((r) => { agentIs.answer = r; }); } })),
}));
vi.mock('../shelf/things', async (orig) => ({
  ...(await orig<object>()),
  shelfOf: () => [
    { key: 'agent:claude', name: 'Claude Code', agent: claude, item: { id: 'claude', name: 'Claude Code', type: 'row' } },
    { key: 'gimp', name: 'GIMP', item: { id: 'gimp', name: 'GIMP', type: 'display', ready: true } },
  ],
}));

type Cards = ComponentProps<typeof BoardAppsCards>;
const target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n1' } } as Cards['target'];
const launch = vi.fn(async () => {});
const a = { live: { m: {}, target }, opened: { isPending: false }, rows: [], cid: 'c1', pressed: () => false, t: (k: string) => k, latest: { current: { open: vi.fn(), act: vi.fn(), launch } } } as unknown as Cards['a'];
const onOpen = vi.fn();
const line = () => <BoardAppsLine target={target} computer="atlas" onPlaced={vi.fn()} onOpen={onOpen} onAll={vi.fn()} />;
const buttons = () => screen.getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.textContent]);
beforeEach(() => { api.current = a; agentIs.gone = false; agentIs.asked = 0; onOpen.mockClear(); installByAgent.mockClear(); launch.mockClear(); });
afterEach(cleanup);

it('order, words and places stay the same once an agent turns out to be missing', () => {
  const { rerender } = render(line());
  const before = buttons();
  expect(before).toHaveLength(3);
  agentIs.gone = true;
  rerender(line());
  expect(buttons()).toEqual(before);
  expect(screen.queryByText(strings.install)).toBeNull();
});

it('a press on a missing agent opens "Add a tile" on it and installs nothing', async () => {
  agentIs.gone = true;
  render(line());
  await userEvent.setup().click(screen.getByRole('button', { name: /Claude Code/ }));
  expect(onOpen).toHaveBeenCalledWith('agent:claude', 'Claude Code');
  expect(installByAgent).not.toHaveBeenCalled();
});

it('there the agent asked for is said to be missing; Install waits for a press', async () => {
  agentIs.gone = true;
  const asked = { current: 'agent:claude' as string | undefined };
  render(<BoardAppsCards a={a} target={target} computer="atlas" grid="" onPlaced={vi.fn()} asked={asked} />);
  await waitFor(() => expect(agentIs.asked).toBe(1));
  await act(async () => agentIs.answer({ data: { rows: [] } }));
  expect(await screen.findByText(new RegExp(strings['view.missing'].replace('{{name}}', 'Claude Code').replace('{{computer}}', 'atlas')))).toBeVisible();
  expect(installByAgent).not.toHaveBeenCalled();
  expect(launch).not.toHaveBeenCalled();
  // Read first, then pressed: right after the tile changed a press would still mean Open (BoardApps.agent.test.tsx).
  const later = Date.now() + TURNED_MS;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => later);
  await userEvent.setup().click(screen.getByRole('row', { name: strings.installName.replace('{{name}}', 'Claude Code') }));
  clock.mockRestore();
  expect(installByAgent).toHaveBeenCalledTimes(1);
  // For the computer of this window, whichever one the top bar shows.
  expect(installByAgent).toHaveBeenCalledWith(expect.objectContaining({ agent: 'claude', target }));
});
