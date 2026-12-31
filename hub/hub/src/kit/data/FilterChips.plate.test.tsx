// A chip's plate takes the hover and the press of the buttons in it (OnPlate), each for exactly as long as the button has it.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { FilterChips } from './FilterChips';

function Chips() {
  const [value, setValue] = useState<string | undefined>('on');
  return <FilterChips filters={[{ id: 'state', label: 'State', kind: 'single', value, onChange: setValue, options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] }]} />;
}
const plate = () => document.querySelector('[data-chip]') as HTMLElement;
/** What `:has([data-hovered])` and `:has([data-pressed])` would say of it, and what it says itself. */
const asked = () => [plate().querySelector('[data-hovered]') !== null, plate().querySelector('[data-pressed]') !== null];
const says = () => [plate().hasAttribute('data-plate-hovered'), plate().hasAttribute('data-plate-pressed')];

it('says what its buttons say: at rest, pointed at, pressed, with its list open', async () => {
  const user = userEvent.setup();
  render(<Chips />);
  const chip = screen.getByRole('button', { name: /^State/ });
  expect(says()).toEqual([false, false]);
  await user.hover(chip);
  expect(asked()[0]).toBe(true);
  expect(says()).toEqual(asked());
  await user.pointer({ keys: '[MouseLeft>]', target: chip });
  expect(asked()[1]).toBe(true);
  expect(says()).toEqual(asked());
  await user.pointer({ keys: '[/MouseLeft]', target: chip });
  expect(says()).toEqual(asked());
  await user.keyboard('{Escape}');
  await user.unhover(chip);
  expect(says()).toEqual(asked());
});

it('the x that takes itself away leaves no mark behind', async () => {
  const user = userEvent.setup();
  render(<Chips />);
  const x = plate().querySelectorAll('button')[1] as HTMLElement;
  await user.hover(x);
  expect(says()).toEqual([true, false]);
  await user.click(x);
  expect(plate().querySelectorAll('button')).toHaveLength(1);
  expect(says()).toEqual(asked());
});
