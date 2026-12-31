// A pressed tab is drawn as chosen before the page it changes: the choice is handed on only after the strip has been drawn with it.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';
import { useAnswerFirst } from './answerFirst';

const ITEMS = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }] as const;
type Id = (typeof ITEMS)[number]['id'];
const chosen = (): string | null => screen.getByRole('tab', { selected: true }).textContent;

afterEach(() => vi.useRealTimers());

describe('the choice first, then the page', () => {
  it('the tab stands as chosen when the change is handed on', async () => {
    const seen: (string | null)[] = [];
    function Page() {
      const [tab, setTab] = useState<Id>('a');
      return <Tabs label="Views" items={ITEMS} value={tab} onChange={(id) => { seen.push(chosen()); setTab(id); }} />;
    }
    render(<Page />);
    await userEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(seen).toEqual(['B']);
    expect(chosen()).toBe('B');
    await userEvent.click(screen.getByRole('tab', { name: 'A' }));
    expect(seen).toEqual(['B', 'A']);
    expect(chosen()).toBe('A');
  });

  it('a refused change goes back to the tab that is open', () => {
    vi.useFakeTimers();
    const asked = vi.fn();
    render(<Tabs label="Views" items={ITEMS} value="a" onChange={asked} />);
    act(() => screen.getByRole('tab', { name: 'B' }).click());
    expect(asked.mock.calls).toEqual([['b']]);
    expect(chosen()).toBe('B');
    act(() => { vi.advanceTimersByTime(400); });
    expect(chosen()).toBe('A');
  });

  it('a value that changes elsewhere is shown', () => {
    const { rerender } = render(<Tabs label="Views" items={ITEMS} value="a" onChange={() => undefined} />);
    rerender(<Tabs label="Views" items={ITEMS} value="c" onChange={() => undefined} />);
    expect(chosen()).toBe('C');
  });

  it('a strip that draws its own panels changes in one step', async () => {
    const asked = vi.fn();
    render(<Tabs label="Views" items={ITEMS} value="a" onChange={asked}><p>Body</p></Tabs>);
    await userEvent.click(screen.getByRole('tab', { name: 'B' }));
    expect(asked.mock.calls).toEqual([['b']]);
    expect(chosen()).toBe('A');
  });

  it('back to the open one before anything was handed on: nothing is called', () => {
    const asked = vi.fn();
    let choose: (v: string) => void = () => undefined;
    function One() {
      const [shown, press] = useAnswerFirst<string>('a', asked);
      choose = press;
      return <p>{shown}</p>;
    }
    render(<One />);
    act(() => { choose('b'); choose('a'); });
    expect(asked).not.toHaveBeenCalled();
    expect(screen.getByText('a')).toBeTruthy();
    act(() => { choose('b'); });
    expect(asked.mock.calls).toEqual([['b']]);
  });

  it('back to the open one while the change is on its way: that is a change too', () => {
    const asked = vi.fn();
    let choose: (v: string) => void = () => undefined;
    function One() {
      const [shown, press] = useAnswerFirst<string>('a', asked);
      choose = press;
      return <p>{shown}</p>;
    }
    render(<One />);
    act(() => { choose('b'); });
    act(() => { choose('a'); });
    expect(asked.mock.calls).toEqual([['b'], ['a']]);
    expect(screen.getByText('a')).toBeTruthy();
  });

  it('a value that comes later than the control waits for it is shown when it comes', () => {
    vi.useFakeTimers();
    const asked = vi.fn();
    const { rerender } = render(<Tabs label="Views" items={ITEMS} value="a" onChange={asked} />);
    act(() => screen.getByRole('tab', { name: 'B' }).click());
    act(() => { vi.advanceTimersByTime(400); });
    expect(chosen()).toBe('A');
    rerender(<Tabs label="Views" items={ITEMS} value="b" onChange={asked} />);
    expect(chosen()).toBe('B');
    expect(asked.mock.calls).toEqual([['b']]);
  });

  it('two choices in one go: only the last is handed on', () => {
    const asked = vi.fn();
    let choose: (v: string) => void = () => undefined;
    function One() {
      const [shown, press] = useAnswerFirst<string>('a', asked);
      choose = press;
      return <p>{shown}</p>;
    }
    render(<One />);
    act(() => { choose('b'); choose('c'); });
    expect(asked.mock.calls).toEqual([['c']]);
    expect(screen.getByText('c')).toBeTruthy();
  });
});
