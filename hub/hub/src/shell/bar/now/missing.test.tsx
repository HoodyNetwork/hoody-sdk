// A file of the bar's windows that does not arrive (a moment offline, a deploy): the window says so where the part would stand, and
// everything around it stays. Without a catch of its own the error went up to the frame and took the whole Hub down.
import { render, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const GONE = 'Failed to fetch dynamically imported module: /x.js';
const lists = vi.hoisted(() => ({ gone: true }));
vi.mock('./Lists', async (load) => { if (lists.gone) throw new Error(GONE); return load<object>(); });
vi.mock('../../../pages/home/away/Since.tsx', () => { throw new Error(GONE); });
vi.mock('../../../pages/bots/parts/BotAsk.tsx', () => { throw new Error(GONE); });
vi.mock('../../context', async (load) => ({ ...(await load<object>()), useShellData: () => ({ computers: [], counting: false }) }));
vi.mock('../money', () => ({ Money: ({ children }: { children: (now: { due: undefined }) => ReactNode }) => children({ due: undefined }) }));
vi.mock('./Chat', () => ({ ChatAnswer: () => null, ChatStop: () => null }));
vi.mock('./Restart', () => ({ RestartHere: () => null }));

class Hub extends Component<{ children: ReactNode }, { down: boolean }> {
  override state = { down: false };
  static getDerivedStateFromError() { return { down: true }; }
  override render() { return this.state.down ? <p>the Hub is down</p> : <><p>the Hub</p>{this.props.children}</>; }
}
const FAILED = "This didn't load";

describe('a file of the bar that does not arrive', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => { vi.restoreAllMocks(); vi.resetModules(); });

  it('the lists: said once in the window, with Try again; the parts beside them stay', async () => {
    lists.gone = true;
    const { NowBody } = await import('./NowBody');
    render(<Hub><NowBody needs={[]} works={[]} close={() => {}} note="a note"><p>new notifications</p></NowBody></Hub>);
    expect(await screen.findAllByText(FAILED)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    for (const x of ['the Hub', 'new notifications', 'a note']) expect(screen.getByText(x)).toBeInTheDocument();
  });

  it("a Bot's question: said in its row, and the row keeps its name", async () => {
    lists.gone = false;
    const { NowLists } = await import('./Lists');
    const row = { key: 'b', kind: 'bot', name: 'Chief', note: 'wants to run a command', bot: 'b', gate: {}, href: undefined } as never;
    render(<Hub><NowLists needs={[row]} works={undefined} close={() => {}} /></Hub>);
    expect(await screen.findByText(FAILED, undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('the Hub')).toBeInTheDocument();
    expect(screen.getByText('Chief')).toBeInTheDocument();
  });
});
