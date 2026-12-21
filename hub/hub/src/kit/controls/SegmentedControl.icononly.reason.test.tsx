// Vitest: a segment that turns soft-disabled under the focus stays the same button and keeps the focus, icon-only or
// not. An icon-only segment keeps its Tooltip wrapper in both states (turned off while the reason shows); a segment with
// words sits in an unkeyed fragment that reconciles in place.
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

afterEach(cleanup);

let setHeld: (held: boolean) => void = () => {};
function P({ iconOnly }: { iconOnly: boolean }) {
  const [held, h] = useState(false);
  setHeld = h;
  const items = [
    { id: 'one', label: 'One pane', icon: 'menu' as const },
    { id: 'two', label: 'Two panes', icon: 'apps' as const, ...(held ? { isDisabled: true, disabledReason: 'Too narrow for two panes.' } : {}) },
  ];
  return <SegmentedControl label="Panes" iconOnly={iconOnly} items={items} value="one" onChange={() => {}} />;
}

it.each([true, false])('iconOnly %s: the focused segment keeps its element and the focus when its reason comes and goes', (iconOnly) => {
  render(<P iconOnly={iconOnly} />);
  const two = screen.getByRole('radio', { name: 'Two panes' });
  act(() => two.focus());
  expect(document.activeElement).toBe(two);
  act(() => setHeld(true));
  expect(screen.getByRole('radio', { name: 'Two panes' })).toBe(two);
  expect(document.activeElement).toBe(two);
  act(() => setHeld(false));
  expect(screen.getByRole('radio', { name: 'Two panes' })).toBe(two);
  expect(document.activeElement).toBe(two);
});
