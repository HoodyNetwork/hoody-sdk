// The button "Look": it opens the looks by name, a press draws one at once and keeps it while the choice stays open, the
// way back returns to what was there.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OFFERED } from '../../shell/looks';
import { LookButton, LookChoice } from './LookRow';

const html = document.documentElement;
const looks = () => within(screen.getByRole('radiogroup', { name: 'Look of the Hub' }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  const back = screen.queryByRole('button', { name: /^Back to/ });
  if (back) fireEvent.click(back);
  cleanup();
});

describe('the button Look', () => {
  it('opens the first looks by name, the drawn one chosen; More looks unfolds the rest', () => {
    render(<LookButton />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Look' }));
    expect(looks().getAllByRole('radio')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'More looks' }));
    expect(looks().getAllByRole('radio')).toHaveLength(OFFERED.length);
    expect(looks().getAllByRole('radio').every((r) => r.textContent !== '')).toBe(true);
    expect(looks().getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('a press draws the look and keeps it, and the choice stays open; the way back returns to the one before', () => {
    render(<LookButton />);
    const was = html.getAttribute('data-hx-look');
    fireEvent.click(screen.getByRole('button', { name: 'Look' }));
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
    fireEvent.click(looks().getByRole('radio', { name: 'Ink' }));
    fireEvent.click(screen.getByRole('button', { name: 'More looks' }));
    fireEvent.click(looks().getByRole('radio', { name: 'Paper' }));
    expect(html.getAttribute('data-hx-look')).toBe('paper');
    expect(localStorage.getItem('hub_look_v1')).toBe('paper');
    fireEvent.click(screen.getByRole('button', { name: /^Back to/ }));
    expect(looks().getByRole('radio', { name: 'Paper' })).not.toBeChecked();
    expect(html.getAttribute('data-hx-look') === 'paper').toBe(false);
    expect(was === 'paper').toBe(false);
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
  });

  it('closed and opened again: the way back starts from the look of now, not from an older one', async () => {
    render(<LookButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Look' }));
    fireEvent.click(looks().getByRole('radio', { name: 'Ink' }));
    expect(screen.getByRole('button', { name: /^Back to/ })).toBeInTheDocument();
    fireEvent.keyDown(looks().getByRole('radio', { name: 'Ink' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('radiogroup', { name: 'Look of the Hub' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Look' }));
    expect(looks().getByRole('radio', { name: 'Ink' })).toBeChecked();
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
  });
});

it('a look out of the rest is chosen: all of them stand there from the start', () => {
  const first = render(<LookChoice />);
  fireEvent.click(screen.getByRole('button', { name: 'More looks' }));
  fireEvent.click(looks().getByRole('radio', { name: 'Swiss' }));
  const second = render(<LookChoice />);
  expect(within(second.container).getByRole('radio', { name: 'Swiss' })).toBeChecked();
  second.unmount();
  expect(within(first.container).getByRole('button', { name: /^Back to/ })).toBeInTheDocument();
});

it('Objects has ready colors, the default first and chosen; one is kept, the default leaves nothing kept; another look has none', () => {
  localStorage.setItem('hub_look_v1', 'objects');
  render(<LookChoice />);
  fireEvent.click(looks().getByRole('radio', { name: 'Objects' }));
  const colors = () => within(screen.getByRole('radiogroup', { name: 'Ready colors' }));
  const kept = () => localStorage.getItem('hub_look_colors_v1');
  expect(colors().getAllByRole('radio')[0]).toHaveAccessibleName('Default');
  expect(colors().getByRole('radio', { name: 'Default' })).toBeChecked();
  fireEvent.click(colors().getByRole('radio', { name: 'Cobalt' }));
  expect(colors().getByRole('radio', { name: 'Cobalt' })).toBeChecked();
  expect(kept()).not.toBeNull();
  fireEvent.click(colors().getByRole('radio', { name: 'Default' }));
  expect(kept()).toBeNull();
  fireEvent.click(looks().getByRole('radio', { name: 'Ink' }));
  expect(screen.queryByRole('radiogroup', { name: 'Ready colors' })).toBeNull();
});

it('light or dark leaves the look as it is', () => {
  render(<LookChoice />);
  const was = html.getAttribute('data-hx-look');
  fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
  expect(html.getAttribute('data-hx-theme')).toBe('dark');
  expect(html.getAttribute('data-hx-look')).toBe(was);
});
