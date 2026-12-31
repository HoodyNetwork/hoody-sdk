// Vitest: a coding agent's tile on the shelf. Missing from the start: Install gives it to the computer's agent in one press. Found
// missing just before the press: the press meant Open, so it leads to the app's own view and installs nothing.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGENTS } from '../agents';
import { TURNED_MS } from './installs';
import strings from './strings.en.json';
import { Tile } from './Tile';
import { appHref } from './things';

const go = vi.hoisted(() => vi.fn());
const installByAgent = vi.hoisted(() => vi.fn());
vi.mock('./installs', async (orig) => ({ ...(await orig<object>()), installByAgent }));
vi.mock('@kit', async (orig) => ({ ...(await orig<object>()), askOn: () => true, useGo: () => go }));

type Props = ComponentProps<typeof Tile>;
const claude = AGENTS[0]!;
const x = { key: 'claude', name: 'Claude Code', kind: 'agent', agent: claude, item: undefined } as unknown as Props['x'];
const a = { rows: [], cid: 'c1', t: (k: string) => k, pressed: () => false } as unknown as Props['a'];
const tile = (state: 'missing' | null) => <ul><Tile a={a} x={x} cid="c1" computer="atlas" openAgent={vi.fn()} badges={{ [claude.id]: state } as Props['badges']} /></ul>;
const press = () => fireEvent.click(screen.getByRole('button', { name: strings.installName.replace('{{name}}', 'Claude Code') }));

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); go.mockClear(); installByAgent.mockClear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('missing from the start: one press installs', () => {
  render(tile('missing'));
  press();
  expect(installByAgent).toHaveBeenCalledTimes(1);
  expect(go).not.toHaveBeenCalled();
});

it('found missing in the moment of the press: its own view, no install; a moment later Install is Install', () => {
  const { rerender } = render(tile(null));
  rerender(tile('missing'));
  press();
  expect(installByAgent).not.toHaveBeenCalled();
  expect(go).toHaveBeenCalledWith(appHref.thing(x));
  vi.setSystemTime(Date.now() + TURNED_MS);
  press();
  expect(installByAgent).toHaveBeenCalledTimes(1);
});
