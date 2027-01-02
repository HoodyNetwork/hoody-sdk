// The star button: one link with one name, its number only while it is known, and the number's room kept until then.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StarButton } from './StarButton';

const HREF = 'https://github.com/HoodyNetwork/hoody-sdk';

// A followed link opens nothing here, or each run would load the real repository page. Set, not spied on: only an assignment
// reaches the simulated browser's own window, through which its links open.
const { open } = window;
beforeEach(() => { window.open = () => null; });
afterEach(() => { window.open = open; });

it('shows the words and the number, and reads as one name', () => {
  render(<StarButton href={HREF} label="Give a star" count="1,024" name="Give a star on GitHub, 1,024 stars" />);
  const link = screen.getByRole('link', { name: 'Give a star on GitHub, 1,024 stars' });
  expect(link.textContent).toBe('Give a star1,024');
  expect(link.getAttribute('href')).toBe(HREF);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel') ?? '').toContain('noopener');
  expect(link.getAttribute('data-variant')).toBe('secondary');
  expect(link.querySelectorAll('svg').length).toBe(1);
  expect(document.querySelector('[data-star-button]')!.children.length).toBe(1);
});

it('primary: the page\'s highlighted button, with the same words and number', () => {
  render(<StarButton primary href={HREF} label="Give a star" count="1,024" name="Give a star on GitHub, 1,024 stars" />);
  const link = screen.getByRole('link', { name: 'Give a star on GitHub, 1,024 stars' });
  expect(link.getAttribute('data-variant')).toBe('primary');
  expect(link.textContent).toBe('Give a star1,024');
});

it('without a number it is the words alone, with the unseen room beside the link', () => {
  render(<StarButton href={HREF} label="Give a star" name="Give a star on GitHub" />);
  const link = screen.getByRole('link', { name: 'Give a star on GitHub' });
  expect(link.textContent).toBe('Give a star');
  const room = link.nextElementSibling!;
  expect(room.getAttribute('aria-hidden')).toBe('true');
  expect(room.textContent).toBe('1,000');
});

// Enter opens the new tab as the key goes down; the key then comes up in that tab and never here.
it.each([
  ['a mouse click', async (link: HTMLElement) => { await userEvent.click(link); }],
  ['a whole Enter', async (link: HTMLElement) => { act(() => link.focus()); await userEvent.keyboard('{Enter}'); }],
  ['an Enter whose key-up never arrives', async (link: HTMLElement) => { act(() => link.focus()); await userEvent.keyboard('{Enter>}'); }],
  ['a middle click', async (link: HTMLElement) => { await userEvent.pointer({ keys: '[MouseMiddle]', target: link }); }],
])('says once that it was followed, after the click is over: %s', async (_name, follow) => {
  const order: string[] = [];
  const onPress = vi.fn(() => { order.push('followed'); });
  render(<StarButton href={HREF} label="Give a star" name="Give a star on GitHub" onPress={onPress} />);
  // The last one to hear the click.
  const last = () => { order.push('click'); };
  window.addEventListener('click', last);
  window.addEventListener('auxclick', last);
  try {
    await follow(screen.getByRole('link', { name: 'Give a star on GitHub' }));
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    window.removeEventListener('click', last);
    window.removeEventListener('auxclick', last);
  }
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(order.at(-1)).toBe('followed');
});

it('the right mouse button follows nothing', async () => {
  const onPress = vi.fn();
  render(<StarButton href={HREF} label="Give a star" name="Give a star on GitHub" onPress={onPress} />);
  await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByRole('link', { name: 'Give a star on GitHub' }) });
  await new Promise((r) => setTimeout(r, 50));
  expect(onPress).not.toHaveBeenCalled();
});
