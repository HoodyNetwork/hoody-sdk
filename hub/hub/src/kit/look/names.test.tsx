// A name, a question or a path in a page that reads from right to left: it keeps the direction of its own letters.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Area, Rows, ThingRow, ThingTiles } from './parts';

afterEach(cleanup);

const PATH = '/home/user/my-cli';
const QUESTION = 'Which install command goes first?';

it('a row keeps its name and a plain second line apart from the direction of the page', () => {
  render(<div dir="rtl"><Rows><ThingRow sign="folder" name={PATH} line={QUESTION} onPress={() => {}} /><ThingRow sign="bolt" name="plain" /></Rows></div>);
  expect(screen.getByRole('button', { name: PATH }).querySelector('bdi')?.textContent).toBe(PATH);
  expect(screen.getByText(QUESTION).tagName).toBe('BDI');
  expect(screen.getByText('plain').tagName).toBe('BDI');
});

it('a second line that is more than words stays as the page made it', () => {
  render(<Rows><ThingRow sign="folder" name="x" line={<em>made here</em>} /></Rows>);
  expect(screen.getByText('made here').closest('bdi')).toBeNull();
});

it('the head of a card holds its sign, title and number in one part, which comes first, and its action beside it', () => {
  render(<Area title="Restart keen-jade-ferret to update it" sign="computer" count={3} action={<button type="button">Later</button>}>x</Area>);
  const title = screen.getByRole('heading', { level: 2 });
  const name = title.parentElement!, head = name.parentElement!;
  expect(name.children).toHaveLength(3);
  expect(name.children[1]).toBe(title);
  expect(name.textContent).toBe('Restart keen-jade-ferret to update it3');
  expect(head.firstElementChild).toBe(name);
  expect(head.lastElementChild).toContainElement(screen.getByRole('button', { name: 'Later' }));
  expect(head).not.toHaveAttribute('data-both');
  cleanup();
  render(<Area title="Chats" tools={<input aria-label="Search" />} action={<button type="button">Later</button>}>x</Area>);
  expect(screen.getByRole('heading', { level: 2 }).parentElement!.parentElement).toHaveAttribute('data-both');
});

it('a page reaches the head as the first div of the card', () => {
  render(<Area title="Chats">x</Area>);
  const head = screen.getByRole('heading', { level: 2 }).parentElement!.parentElement!;
  // Pages reach the head as the first div of the card.
  expect(head.parentElement!.querySelector(':scope > div')).toBe(head);
});

it('a tile does the same', () => {
  render(<ThingTiles items={[{ id: 'a', sign: 'folder', name: PATH, onPress: () => {} }]} />);
  expect(screen.getByRole('button', { name: PATH }).querySelector('bdi')?.textContent).toBe(PATH);
});
