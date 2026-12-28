// Focus mode: what Esc ends, in order, and the slim line's presses.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEscBeforeFocusEnds, useFocusMode } from '../../shell/focusMode';
import { FocusLine } from './FocusLine';

function Talk({ on, end }: { on: boolean; end: () => void }) {
  useEscBeforeFocusEnds(on, end);
  return null;
}
function Page({ focus = true, talking = false, end = () => undefined, leave }: { focus?: boolean; talking?: boolean; end?: () => void; leave: () => void }) {
  useFocusMode(focus, leave);
  return <><Talk on={talking} end={end} /><textarea aria-label="Message" defaultValue="half a thought" /></>;
}
const esc = (el: Element = document.body, init: KeyboardEventInit = {}) => fireEvent.keyDown(el, { key: 'Escape', ...init });

afterEach(() => {
  cleanup();
  document.getSelection()?.removeAllRanges();
});

describe('Esc in Focus mode', () => {
  it('ends a voice conversation first and stays; then it leaves, and what is written stays', () => {
    const leave = vi.fn();
    const end = vi.fn();
    const page = render(<Page talking end={end} leave={leave} />);
    const box = screen.getByRole('textbox', { name: 'Message' });
    esc(box);
    expect([end.mock.calls.length, leave.mock.calls.length]).toEqual([1, 0]);
    page.rerender(<Page talking={false} end={end} leave={leave} />);
    esc(box);
    expect([end.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
    expect(box).toHaveValue('half a thought');
  });

  it('takes away marked text first and stays, after Talk; the next one leaves', () => {
    const leave = vi.fn();
    const end = vi.fn();
    const page = render(<><p>an answer</p><Page talking end={end} leave={leave} /></>);
    const marked = document.getSelection()!;
    marked.selectAllChildren(screen.getByText('an answer'));
    expect(marked.toString()).toBe('an answer');
    esc();
    expect([end.mock.calls.length, leave.mock.calls.length, marked.toString()]).toEqual([1, 0, 'an answer']);
    page.rerender(<><p>an answer</p><Page end={end} leave={leave} /></>);
    esc();
    expect([leave.mock.calls.length, marked.toString()]).toEqual([0, '']);
    esc();
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it.each(['dialog', 'menu'])('leaves an open %s its own Esc: neither Talk nor Focus mode ends', (role) => {
    const leave = vi.fn();
    const end = vi.fn();
    const page = render(<><div role={role} /><Page talking end={end} leave={leave} /></>);
    esc();
    expect([end.mock.calls.length, leave.mock.calls.length]).toEqual([0, 0]);
    page.rerender(<><div role={role} /><Page end={end} leave={leave} /></>);
    esc();
    expect(leave).not.toHaveBeenCalled();
    page.rerender(<>{null}<Page end={end} leave={leave} /></>);
    esc();
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('never reaches a page key that would stop the one who answers', () => {
    const stop = vi.fn();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) stop(); };
    render(<Page talking leave={vi.fn()} />);
    window.addEventListener('keydown', onKey);
    esc();
    window.removeEventListener('keydown', onKey);
    expect(stop).not.toHaveBeenCalled();
  });

  it('does nothing while an input method composes, and nothing outside Focus mode', () => {
    const leave = vi.fn();
    const end = vi.fn();
    const page = render(<Page leave={leave} />);
    esc(screen.getByRole('textbox'), { isComposing: true });
    page.rerender(<Page focus={false} talking end={end} leave={leave} />);
    esc();
    expect([end.mock.calls.length, leave.mock.calls.length]).toEqual([0, 0]);
  });
});

describe('the slim line', () => {
  it('names who waits, and goes there and back at one press each', () => {
    const go = vi.fn();
    const back = vi.fn();
    render(<FocusLine title="Chief" waitingLabel="Ledger needs you" waitingName="Ledger" onWaiting={go} backLabel="Back to Scout" backName="Scout" onBack={back} leaveLabel="Leave Focus mode" onLeave={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ledger needs you' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Scout' }));
    expect([go.mock.calls.length, back.mock.calls.length]).toEqual([1, 1]);
    expect(screen.getByRole('button', { name: /Leave Focus mode/ })).toBeVisible();
  });
});
