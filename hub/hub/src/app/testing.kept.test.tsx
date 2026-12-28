// Vitest: a step away from a half-typed form (app/testing.kept.ts) comes to its end when the question that opens takes the
// focus. user-event owes the typed field a `change` until the focus leaves it, and Testing Library sends that in an act() of
// its own. Sent while the step's act() still works off React's queue, it takes that queue away: React then asks its scheduler,
// which says "pause" for good, and the same task goes round without end. So `step` leaves the field once before it goes.
// drawn: the loop comes from React's own act queue and a real focus change, so only a drawn form can show it
import { startTransition, useLayoutEffect, useRef, useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { formOf, step, typed } from './testing.kept';

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

/** React reads the clock in every round: far above what a step needs (some dozen reads), far below what a loop makes at once. */
const READS = 5_000;

it('the question takes the focus from the typed field: the step ends, and later work is drawn', async () => {
  let ask!: () => void;
  let drawLate!: () => void;
  function Question() {
    const stay = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => stay.current?.focus(), []);
    return <button ref={stay}>Keep editing</button>;
  }
  function Form() {
    const [asked, setAsked] = useState(false);
    ask = () => setAsked(true);
    return <div role="dialog" aria-label="New key"><label>Name <input /></label>{asked && <Question />}</div>;
  }
  // A part of its own root: its background work is in React's queue already when the question takes the focus.
  function Part() {
    const [late, setLate] = useState(false);
    drawLate = () => startTransition(() => setLate(true));
    return <p>{late ? 'drawn' : 'waits'}</p>;
  }
  render(<Form />);
  render(<Part />);
  const words = typed('Name');
  await words.fill(await formOf('New key'));

  const clock = performance.now.bind(performance);
  let reads = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => {
    if (++reads > READS) throw new Error(`the step goes round without end: ${READS} reads of the clock`);
    return clock();
  });
  const navigate = () => {
    ask();
    drawLate();
  };
  await step({ router: { navigate } } as unknown as Parameters<typeof step>[0], '/keys');
  vi.restoreAllMocks();

  expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();
  expect(screen.getByText('drawn')).toBeInTheDocument();
  await words.holds(await formOf('New key'));
});
