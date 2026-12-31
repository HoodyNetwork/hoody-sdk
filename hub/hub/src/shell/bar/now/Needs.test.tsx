// "Needs you" while it stays open: each row says what its Bot asks now. The order holds, and an open question never gives way to nothing.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Need, Work } from './useNow';

vi.mock('../../../pages/bots/parts/BotAsk.tsx', () => ({ BotAsk: ({ asks }: { asks: readonly { gate: string }[] }) => <button type="button">{`allow ${asks[0]?.gate}`}</button> }));
vi.mock('../../context', async (load) => ({ ...(await load<object>()), useShellData: () => ({ computers: [], counting: false }) }));
const read = vi.hoisted(() => ({ now: false }));
vi.mock('./Chat', () => ({ ChatAnswer: () => (read.now ? <button type="button">allow</button> : null), ChatStop: () => null }));
vi.mock('./Restart', () => ({ RestartHere: () => null }));
import { Needs, Works } from './Lists';

const bot = (id: string, note: string, gate?: string): Need => ({ key: `bot:${id}`, kind: 'bot', bot: id, name: id, note, href: '#/bots', ...(gate ? { gate } : { why: 'tasks' }) });
const list = (rows: readonly Need[]) => <Needs rows={rows} close={() => {}} />;
const row = (name: string) => screen.getByText(name).closest('li')!;
const card = (gate: string) => screen.findByRole('button', { name: `allow ${gate}` }, { timeout: 5000 });
const settled = () => act(() => new Promise((done) => { setTimeout(done, 1200); }));
const openRows = () => screen.getAllByRole('listitem').filter((x) => x.hasAttribute('data-open')).map((x) => x.querySelector('bdi')?.textContent);

describe('the first question', () => {
  it('is open from the first moment, also while it is still being read', () => {
    render(list([bot('Ada', 'waits for a task'), bot('Bo', 'one', 'g1'), bot('Cy', 'two', 'g2')]));
    expect(openRows()).toEqual(['Bo']);
  });

  it('is the first one of the lists that arrive in the first moment, and stays that one afterwards', async () => {
    const { rerender } = render(list([bot('Bo', 'one', 'g1')]));
    rerender(list([bot('Ada', 'zero', 'g0'), bot('Bo', 'one', 'g1')]));
    expect(openRows()).toEqual(['Ada']);
    await settled();
    rerender(list([bot('New', 'later', 'g3'), bot('Ada', 'zero', 'g0'), bot('Bo', 'one', 'g1')]));
    expect(openRows()).toEqual(['Ada']);
  });

  it('opens also when it comes late, as long as nobody is in the list', async () => {
    const { rerender } = render(list([bot('Ada', 'waits for a task')]));
    await settled();
    rerender(list([bot('Ada', 'waits for a task'), bot('Bo', 'one', 'g1')]));
    expect(openRows()).toEqual(['Bo']);
  });

  it('changes nothing once the person is in the list', async () => {
    const { rerender } = render(list([bot('Bo', 'one', 'g1')]));
    fireEvent.pointerMove(screen.getByRole('list'));
    rerender(list([bot('Ada', 'zero', 'g0'), bot('Bo', 'one', 'g1')]));
    expect(openRows()).toEqual(['Bo']);
    expect(screen.getAllByRole('listitem').map((x) => x.querySelector('bdi')?.textContent)).toEqual(['Bo', 'Ada']);
    await userEvent.click(screen.getByRole('button', { name: 'Close the question of Bo' }));
    rerender(list([bot('Ada', 'zero', 'g0'), bot('Bo', 'one', 'g1'), bot('Cy', 'two', 'g2')]));
    expect(openRows()).toEqual([]);
  });

  it('keeps its room while it is read, and stays as tall as before once somebody is in the list', async () => {
    const chat: Need = { key: 'chat:1', kind: 'chat', name: 'Fix it', note: 'waits', href: '#/ai', chat: { ref: { computer: 'c', realm: 'r', sid: 's' }, at: { project: 'p', id: 'c', name: 'atlas' } } };
    const { rerender, container } = render(list([chat]));
    const room = () => container.querySelector('[data-room]')?.getAttribute('data-room');
    expect(room()).toBe('waits');
    fireEvent.pointerMove(screen.getByRole('list'));
    read.now = true;
    rerender(list([{ ...chat }]));
    await waitFor(() => expect(room()).toBe('held'));
    read.now = false;
  });
});

describe('rows that change while the window is open', () => {
  it('a Bot that starts to ask gets its Answer button, in its old place', async () => {
    const { rerender } = render(list([bot('Ada', 'waits for a task'), bot('Bo', 'waits for a task')]));
    await settled();
    fireEvent.pointerMove(screen.getByRole('list'));
    rerender(list([bot('Bo', 'waits for a task'), bot('Ada', 'wants to run a command', 'g1')]));
    expect(within(row('Ada')).getByText('wants to run a command')).toBeInTheDocument();
    expect(within(row('Ada')).getByRole('button', { name: 'Answer Ada here' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((x) => !!x.textContent?.includes('Ada'))).toEqual([true, false]);
  });

  it('the next request of the same Bot reaches its open card, and is the one that stays', async () => {
    const { rerender } = render(list([bot('Ada', 'one', 'g1')]));
    await card('g1');
    rerender(list([bot('Ada', 'two', 'g2')]));
    expect(screen.getByRole('button', { name: 'allow g2' })).toBeInTheDocument();
    rerender(list([]));
    expect(screen.getByRole('button', { name: 'allow g2' })).toBeInTheDocument();
  });

  it('says one number: an answered question that is still open is counted neither in the head nor in "Show all"', async () => {
    const others = ['Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus'].map((n) => bot(n, 'waits for a task'));
    const { rerender } = render(list([bot('Ada', 'one', 'g1'), ...others]));
    await card('g1');
    await settled();
    rerender(list(others));
    expect(openRows()).toEqual(['Ada']);
    expect(screen.getByRole('heading', { name: 'Needs you' }).parentElement).toHaveTextContent(/^Needs you6$/);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    await userEvent.click(screen.getByRole('button', { name: 'Show all 6' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
  });

  it('the only question, answered and closed: no head is left, the sentence stands there', async () => {
    const { rerender } = render(list([bot('Ada', 'one', 'g1')]));
    await card('g1');
    await settled();
    rerender(list([]));
    expect(screen.getByRole('heading', { name: 'Needs you' }).parentElement).toHaveTextContent(/^Needs you$/);
    await userEvent.click(screen.getByRole('button', { name: 'Close the question of Ada' }));
    expect(screen.queryByRole('heading', { name: 'Needs you' })).toBeNull();
    expect(screen.getByText('Nothing needs you that we know of.')).toBeInTheDocument();
  });

  it('one that is being stopped keeps its row beside five others, and is not counted once it has left', async () => {
    const works = ['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus'].map((n): Work => ({ key: `chat:${n}`, kind: 'chat', name: n, note: 'Agent on atlas', href: '#/ai', chat: { ref: { computer: 'c', realm: 'r', sid: n }, at: { project: 'p', id: 'c', name: 'atlas' } } }));
    const { rerender } = render(<Works rows={works} close={() => {}} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    await userEvent.click(screen.getByRole('button', { name: 'Stop Ada' }));
    rerender(<Works rows={works.slice(1)} close={() => {}} />);
    expect(screen.getAllByRole('listitem').map((x) => x.querySelector('bdi')?.textContent)).toEqual(['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo']);
    expect(screen.getByRole('heading', { name: 'Working now' }).parentElement).toHaveTextContent(/^Working now6$/);
    expect(screen.getByRole('button', { name: 'Show all 6' })).toBeInTheDocument();
  });

  it('an open question stays when its Bot asks nothing any more, until it is closed', async () => {
    const { rerender } = render(list([bot('Ada', 'one', 'g1')]));
    await card('g1');
    rerender(list([bot('Ada', 'waits for a task')]));
    expect(screen.getByRole('button', { name: 'allow g1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close the question of Ada' }));
    expect(screen.queryByRole('button', { name: 'allow g1' })).toBeNull();
    expect(within(row('Ada')).queryByRole('button', { name: 'Answer Ada here' })).toBeNull();
    expect(within(row('Ada')).getByText('waits for a task')).toBeInTheDocument();
  });
});
