// Vitest: a coding agent pressed among the apps of "Add a tile". Its program is asked for after the press: the tile says so,
// and words typed meanwhile (the tiles go) neither end the opening nor hide that it is not there.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGENTS } from '../agents';
import strings from '../shelf/strings.en.json';
import { BoardAppsCards } from './BoardApps';

const claude = AGENTS[0]!;
const ask = vi.hoisted(() => ({ answer: (_: unknown): void => {}, asked: 0 }));
const gone = vi.hoisted(() => ({ now: false }));
const installByAgent = vi.hoisted(() => vi.fn());
vi.mock('../shelf/installs', async (orig) => ({ ...(await orig<object>()), installByAgent }));
vi.mock('@kit', async (orig) => ({ ...(await orig<object>()), askOn: () => true }));
vi.mock('../data', async (orig) => ({
  ...(await orig<object>()),
  LIVE: true,
  useCatalog: () => ({ data: [], isPending: false, error: null, refetch: vi.fn() }),
  useAgentSearch: (names: readonly string[]) => names.map(() => ({ data: gone.now ? { rows: [] } : undefined, error: null, isFetching: false, refetch: () => { ask.asked++; return new Promise((r) => { ask.answer = r; }); } })),
}));
vi.mock('../shelf/things', async (orig) => ({ ...(await orig<object>()), shelfOf: () => [{ key: 'claude', name: 'Claude Code', agent: claude, item: { id: 'claude', name: 'Claude Code', type: 'row' } }] }));

type Props = ComponentProps<typeof BoardAppsCards>;
const target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n1' } } as Props['target'];
const installName = strings.installName.replace('{{name}}', 'Claude Code');
const launch = vi.fn(async () => {});
const latest = { current: { open: vi.fn(), act: vi.fn(), launch } };
const a = { live: { m: {}, target }, opened: { isPending: false }, rows: [], cid: 'c1', t: (k: string) => k, latest } as unknown as Props['a'];
const cards = (hidden: boolean) => <BoardAppsCards a={a} target={target} computer="atlas" grid="" onPlaced={vi.fn()} hidden={hidden} />;
beforeEach(() => { gone.now = false; ask.asked = 0; launch.mockClear(); });
afterEach(cleanup);

it('says that it is on its way, asks once, and opens although words were typed', async () => {
  const user = userEvent.setup();
  const { rerender } = render(cards(false));
  await user.click(screen.getByRole('row', { name: /Claude Code/ }));
  expect(await screen.findByText(strings.opening)).toBeVisible();
  await user.click(screen.getByRole('row', { name: /Claude Code/ }));
  expect(ask.asked).toBe(1);
  rerender(cards(true));
  expect(screen.queryByRole('row')).toBeNull();
  await act(async () => ask.answer({ data: { rows: [{ provider: 'system', title: claude.exe, candidateId: 'x', version: '1', path: '/usr/bin/claude', source: 's', setId: 't' }] } }));
  await waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
});

it('asked for by a link while it is not there: said, never installed or opened', async () => {
  gone.now = true;
  const asked = { current: 'claude' as string | undefined };
  render(<BoardAppsCards a={a} target={target} computer="atlas" grid="" onPlaced={vi.fn()} asked={asked} />);
  await waitFor(() => expect(ask.asked).toBe(1));
  await act(async () => ask.answer({ data: { rows: [] } }));
  expect(await screen.findByText(new RegExp(strings['view.missing'].replace('{{name}}', 'Claude Code').replace('{{computer}}', 'atlas')))).toBeVisible();
  expect(installByAgent).not.toHaveBeenCalled();
  expect(launch).not.toHaveBeenCalled();
});

it('pressed in the moment it is found missing: the press meant Open, so it asks and installs nothing', async () => {
  installByAgent.mockClear();
  const { rerender } = render(cards(false));
  gone.now = true;
  rerender(cards(false));
  fireEvent.click(screen.getByRole('row', { name: installName }));
  expect(installByAgent).not.toHaveBeenCalled();
  expect(ask.asked).toBe(1);
});

it('Install, once it could be read, gives it to the agent, and the window is told only when that started', async () => {
  installByAgent.mockClear();
  gone.now = true;
  const onInstall = vi.fn();
  render(<BoardAppsCards a={a} target={target} computer="atlas" grid="" onPlaced={vi.fn()} onInstall={onInstall} />);
  installByAgent.mockReturnValueOnce(false);
  fireEvent.click(screen.getByRole('row', { name: installName }));
  expect(installByAgent).toHaveBeenCalledTimes(1);
  expect(onInstall).not.toHaveBeenCalled();
  installByAgent.mockReturnValueOnce(true);
  fireEvent.click(screen.getByRole('row', { name: installName }));
  expect(onInstall).toHaveBeenCalledTimes(1);
});

it('is said to be missing also while words stand in the field', async () => {
  const { rerender } = render(cards(false));
  await userEvent.setup().click(screen.getByRole('row', { name: /Claude Code/ }));
  rerender(cards(true));
  await act(async () => ask.answer({ data: { rows: [] } }));
  expect(await screen.findByText(new RegExp(strings['view.missing'].replace('{{name}}', 'Claude Code').replace('{{computer}}', 'atlas')))).toBeVisible();
  expect(launch).not.toHaveBeenCalled();
});
