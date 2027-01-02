// Vitest: a computer on one line of a list. One that runs has its dot, and its word for a screen reader; every other state is a word too.
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { OneLine } from './OneLine';
import { splitHeight } from './pick.pure';
import css from './OneLine.module.css';

const PLACE = { text: 'Singapore', flag: 'SG' };

it('a running one: the word is there to be read out, not to be seen', () => {
  render(<OneLine name="atlas" bits={[{ text: 'Running', tone: 'ok' }, PLACE]} />);
  expect(screen.getByText('Running')).toHaveClass(css.srOnly!);
  expect(document.querySelector('[data-tip="Running"]')).not.toBeNull();
  expect(document.querySelector('[data-tip="Singapore"]')).not.toBeNull();
});

it.each([['Stopped', 'off'], ['Starting', 'soon'], ['Failed', 'bad'], ['State not known', 'wait']] as const)('%s is seen as a word', (text, tone) => {
  render(<OneLine name="cedar" bits={[{ text, tone }, PLACE]} />);
  expect(screen.getByText(text)).not.toHaveClass(css.srOnly!);
});

it('name, state and place are words of their own for a reader', () => {
  const { container } = render(<OneLine name="cedar" tag="Current" bits={[{ text: 'Stopped', tone: 'off' }, { text: 'Helsinki' }]} />);
  expect(container.textContent?.replace(/\s+/g, ' ').trim()).toBe('cedar Current Stopped Helsinki');
});

it('a list of such rows is reckoned with 40 px each', () => {
  const rows = (flat: boolean) => Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: 'atlas', bits: [PLACE], ...(flat ? { flat } : {}) }));
  expect(splitHeight(rows(false)) - splitHeight(rows(true))).toBe(8 * 8);
});

it('a figure that is kept stands outside the part that gives way, so a long name is never under it', () => {
  const { container } = render(<OneLine name="customer-database-replica-two" bits={[{ text: 'Running', tone: 'ok' }, { text: '190 ms', keep: true }, PLACE]} />);
  const ends = container.querySelector(`.${css.ends}`)!;
  expect(ends).not.toHaveTextContent('190 ms');
  expect(ends).toHaveTextContent('Singapore');
  expect(screen.getByText('190 ms').parentElement).toHaveClass(css.keep!, css.kept!);
  expect(container.textContent?.replace(/\s+/g, ' ').trim()).toMatch(/^customer-database-replica-two Running 190 ms .*Singapore$/u);
});
