// Tabs keyboardActivation="manual" (the Feed's Map, Made, Learned, Earlier): each opens a drawer that takes the keyboard, so with the
// default the first arrow opened the Map and the tabs behind it could not be reached by keyboard at all (29 December).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';

const ITEMS = [{ id: 'now', label: 'Now' }, { id: 'map', label: 'Map' }, { id: 'earlier', label: 'Earlier' }] as const;
const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

describe('the arrow keys on tabs', () => {
  it('manual: they only move, and Enter opens the one the keyboard is on', async () => {
    const onChange = vi.fn();
    render(<Tabs label="Feed" items={ITEMS} value="now" onChange={onChange} keyboardActivation="manual" />);
    await userEvent.tab();
    expect(tab('Now')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(tab('Earlier')).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onChange.mock.calls).toEqual([['earlier']]);
  });
  it('without it they open as they go, as everywhere else', async () => {
    const onChange = vi.fn();
    render(<Tabs label="Feed" items={ITEMS} value="now" onChange={onChange} />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange.mock.calls).toEqual([['map']]);
  });
});
