// Vitest: the places a path of the chat's computer stands in besides a reply have the one menu of a path: the files a turn changed, the
// panel's changes, and an approval's own path. A path of another computer, a deleted file, one drawn with a key hidden, and a card
// that doesn't know its computer keep plain text. A path's menu in an approval answers nothing.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type * as CoreMod from '@core';
import { CoreQueryProvider } from '@core';
import { Changes } from '../chat/side/Changes';
import { CodeLines } from '../chat/side/CodeLines';
import { GateCard, type GateView } from './GateCard';
import { LinkHost, type HostComputer, type LinkHostValue } from './linkHost';
import { ResultRow } from './ResultRow';

vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return { ...real, useCore: () => ({ ...real.useCore(), realm: 'all' }), useCan: () => true, useCurrentComputer: () => null, agentHome: { ...real.agentHome, use: () => ({ isPending: false, isError: false, data: '/home/ada', error: null }) }, fileStat: { ...real.fileStat, use: () => ({ isPending: false, isError: false, data: 'file', error: null }) } };
});

const atlas: HostComputer = { id: 'b'.repeat(23) + 'f', project: 'a'.repeat(24), name: 'atlas', server: 'sg1' };
const host: LinkHostValue = { realm: 'all', lives: atlas, runs: atlas, computers: null, openHub: () => undefined };
const inChat = (node: ReactNode, value: LinkHostValue | null = host) => render(<LinkHost value={value}>{node}</LinkHost>, { wrapper: CoreQueryProvider });
const edit = (path: string, more = {}) => ({ id: path, path, verb: 'edited' as const, open: '/files?x', diff: { old: 'a', new: 'b' }, ...more });
const paths = () => screen.queryAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '').filter((n) => /^(Path )?[~/]/.test(n));

afterEach(cleanup);

describe('files a turn changed', () => {
  it('each is pressable by its name and opens the menu of its whole path; a deleted one is text', async () => {
    inChat(<ResultRow text="Done." files={2} edits={[edit('/srv/app/a.ts'), edit('/srv/app/b.ts', { verb: 'deleted' })]} />);
    expect(paths()).toEqual(['/srv/app/a.ts']);
    await userEvent.click(screen.getByRole('button', { name: '/srv/app/a.ts' }));
    expect(await screen.findByRole('menuitem', { name: /^Open$/ })).toBeInTheDocument();
  });
  it('in the panel the row keeps its own press and has the menu beside it; not for another computer', () => {
    inChat(<Changes edits={[edit('/srv/app/a.ts'), edit('/srv/app/c.ts', { computer: 'orca.1a2b' })]} more={0} folder="/srv/app" onRemark={() => undefined} onFile={() => undefined} />);
    expect(paths()).toEqual(['Path /srv/app/a.ts']);
  });
});

describe('an approval', () => {
  const card = (params: Record<string, unknown>, value: LinkHostValue | null = host) => {
    const onDecide = vi.fn();
    const gate: GateView = { kind: 'confirm', risk: '', tool: 'write_file', params: { path: '/srv/app/a.ts', content: 'x', ...params } };
    inChat(<GateCard gate={gate} pending={false} unknown={false} typing={false} onDecide={onDecide} onAnswer={() => undefined} onCheck={() => undefined} />, value);
    return onDecide;
  };
  it("its path opens the menu, and no key pressed in there decides", async () => {
    const onDecide = card({});
    await userEvent.click(screen.getByRole('button', { name: '/srv/app/a.ts' }));
    const item = await screen.findByRole('menuitem', { name: /^Open$/ });
    for (const key of ['y', 'n', 'Y', 'N']) fireEvent.keyDown(item, { key });
    await userEvent.keyboard('{Escape}');
    expect(onDecide).not.toHaveBeenCalled();
  });
  it('a call that names a computer, and a card that knows none, keep it as text', () => {
    card({ computer: 'orca.1a2b' });
    expect(screen.getByText('/srv/app/a.ts')).toBeInTheDocument();
    expect(paths()).toEqual([]);
    cleanup();
    card({}, null);
    expect(screen.getByText('/srv/app/a.ts')).toBeInTheDocument();
    expect(paths()).toEqual([]);
  });
});

describe('a file opened at a line', () => {
  it('that line is marked and brought into view', () => {
    const seen = vi.fn();
    Element.prototype.scrollIntoView = seen;
    const lines = ['a', 'b', 'c'].map((text, i) => ({ n: i + 1, text }));
    const { container } = render(<CodeLines path="a.ts" lines={lines} lang="" line={2} onRemark={() => undefined} />);
    expect([...container.querySelectorAll('[data-asked]')].map((e) => e.textContent)).toEqual([expect.stringContaining('b')]);
    expect(seen).toHaveBeenCalledOnce();
  });
});
