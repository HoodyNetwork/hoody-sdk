// Vitest: what every server comes with, under the servers on offer. It stands still for everybody: each word once, nothing to press
// and nothing that moves.
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { FEATURES } from './features';
import { Included } from './Included';
import strings from './strings.en.json';

const WORDS = ['Linux desktop', 'Terminal', 'Files', 'Bots', 'AI', 'Web addresses', 'Email', 'Browser', 'Code editor', 'SSH', 'Schedules', 'Scripts', 'Snapshots'];
const animate = vi.fn();

beforeEach(() => {
  boot();
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
});
afterEach(() => {
  delete (HTMLElement.prototype as { animate?: unknown }).animate;
  animate.mockReset();
});

it('names the features in their order, each once, under a name that is read once', () => {
  render(<Included />);
  const row = screen.getByRole('group', { name: strings['included.label'] });
  expect(FEATURES.map((f) => strings[f.word])).toEqual(WORDS);
  expect(within(row).getAllByRole('listitem').map((e) => e.textContent)).toEqual(WORDS);
  expect(row.querySelectorAll('ul')).toHaveLength(1);
  expect(within(row).getByText(strings['included.label']).getAttribute('aria-hidden')).toBe('true');
});

it('stands still, with nothing to press', () => {
  render(<Included />);
  expect(animate).not.toHaveBeenCalled();
  expect(within(screen.getByRole('group', { name: strings['included.label'] })).queryByRole('button')).toBeNull();
});
