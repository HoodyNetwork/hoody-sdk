// A file of the bar's windows that does not arrive (a moment offline, a deploy): the window says so where the part would stand, and
// everything around it stays. Without a catch of its own the error went up to the frame and took the whole Hub down.
import { act, render, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as LazyPanel from '@kit/lazyPanel';

const GONE = 'Failed to fetch dynamically imported module: /x.js';
const lists = vi.hoisted(() => ({ gone: true }));
// At the loader, not at the file: the test tool keeps a file that failed once, so no second try would ever bring it.
vi.mock('@kit/lazyPanel', async (load) => {
  const real = await load<typeof LazyPanel>();
  const lazyPanel: typeof real.lazyPanel = (from, name, options) => real.lazyPanel(() => (lists.gone && name === 'NowLists' ? Promise.reject(new Error(GONE)) : from()), name, options);
  return { ...real, lazyPanel };
});
vi.mock('../../../pages/home/away/Since.tsx', () => { throw new Error(GONE); });
vi.mock('../../../pages/bots/parts/BotAsk.tsx', () => { throw new Error(GONE); });
vi.mock('../../context', async (load) => ({ ...(await load<object>()), useShellData: () => ({ computers: [], counting: false }) }));
vi.mock('../money', () => ({ Money: ({ children }: { children: (now: { due: undefined }) => ReactNode }) => children({ due: undefined }) }));
vi.mock('./Chat', () => ({ ChatAnswer: () => null, ChatStop: () => null }));
// Pause and Stop everything reads the account's computers, which this frame does not have.
vi.mock('./Control', () => ({ NowControl: () => null }));
vi.mock('./Restart', () => ({ RestartHere: () => null }));

class Hub extends Component<{ children: ReactNode }, { down: boolean; why: string }> {
  override state = { down: false, why: '' };
  static getDerivedStateFromError(e: unknown) { return { down: true, why: String(e) }; }
  override render() { return this.state.down ? <p>the Hub is down: {this.state.why}</p> : <><p>the Hub</p>{this.props.children}</>; }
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

  it('the bell on a phone: two lists of that file with the Bots between them, said once, and one Try again brings both', async () => {
    lists.gone = true;
    const { NowBody } = await import('./NowBody');
    const need = { key: 'n', kind: 'pay', name: 'Payment due', href: '/billing' } as never;
    const work = { key: 'w', kind: 'chat', name: 'Digest', href: '/ai' } as never;
    render(<Hub><NowBody bots={{ rows: 1, body: <p>from the Bots</p> }} needs={[need]} works={[work]} close={() => {}} /></Hub>);
    expect(await screen.findAllByText(FAILED)).toHaveLength(1);
    expect(screen.getByText('from the Bots')).toBeInTheDocument();
    lists.gone = false;
    act(() => screen.getByRole('button', { name: 'Try again' }).click());
    // Says what stands there instead.
    await vi.waitFor(() => { if (!screen.queryByText('Payment due')) throw new Error(`the window says: ${document.body.textContent}`); }, { timeout: 15000, interval: 100 });
    const first = screen.getByText('Payment due'), last = await screen.findByText('Digest');
    expect(screen.queryByText(FAILED)).toBeNull();
    const bots = screen.getByText('from the Bots');
    expect(first.compareDocumentPosition(bots) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bots.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 30000);

  it('nothing needs the person: said alone in the window, not straight above what the Bots wrote', async () => {
    lists.gone = false;
    const { NowBody } = await import('./NowBody');
    const body = (rows: number) => <Hub><NowBody bots={{ rows, body: rows ? <p>from the Bots</p> : null }} needs={[]} close={() => {}} /></Hub>;
    const { rerender } = render(body(0));
    expect(await screen.findByText(/^Nothing needs you/, undefined, { timeout: 4000 })).toBeInTheDocument();
    rerender(body(1));
    expect(screen.getByText('from the Bots')).toBeInTheDocument();
    expect(screen.queryByText(/^Nothing needs you/)).toBeNull();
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
