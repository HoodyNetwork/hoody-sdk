// A name, a question or a path in a page that reads from right to left: it keeps the direction of its own letters.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Rows, ThingRow, ThingTiles } from './parts';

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

it('a tile does the same', () => {
  render(<ThingTiles items={[{ id: 'a', sign: 'folder', name: PATH, onPress: () => {} }]} />);
  expect(screen.getByRole('button', { name: PATH }).querySelector('bdi')?.textContent).toBe(PATH);
});
