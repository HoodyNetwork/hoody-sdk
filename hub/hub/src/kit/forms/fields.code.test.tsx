// Vitest: a field for code (`mono`: a timer, a command, a path) reads from the left in every language. On a right-to-left
// page a typed "0 2 * * *" was drawn as "* * * 2 0". Somebody's own words in a large box keep their own direction.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TextField } from './fields';

const box = (name: string): HTMLElement => screen.getByRole('textbox', { name });

describe('TextField: the direction of what is typed', () => {
  it('code reads from the left, on one line and on several, typed and as its example', () => {
    render(
      <>
        <TextField label="Timer" mono value="0 2 * * *" onChange={() => {}} />
        <TextField label="Empty timer" mono value="" placeholder="0 8 * * *" onChange={() => {}} />
        <TextField label="Commit" mono value={'git commit -m "إصلاح"'} onChange={() => {}} />
        <TextField label="Script" mono multiline value="# مرحبا" onChange={() => {}} />
      </>,
    );
    for (const name of ['Timer', 'Empty timer', 'Commit', 'Script']) expect(box(name), name).toHaveAttribute('dir', 'ltr');
  });
  it('an empty field keeps the page’s direction for an example that is a sentence of the page, until something is typed', () => {
    const field = (value: string) => <TextField label="Command" mono value={value} placeholder="مثال: /usr/local/bin/backup.sh" onChange={() => {}} />;
    const { rerender } = render(field(''));
    expect(box('Command')).not.toHaveAttribute('dir');
    rerender(field('/usr'));
    expect(box('Command')).toHaveAttribute('dir', 'ltr');
  });
  it('words before the value stay beside it: the box reads from the left with it, and as the page does while it is empty', () => {
    const field = (value: string) => <TextField label="Command" mono prefix="/" value={value} placeholder="مثال: نشر" onChange={() => {}} />;
    const { rerender } = render(field(''));
    expect(screen.getByText('/').parentElement).not.toHaveAttribute('dir');
    rerender(field('release-check'));
    expect(screen.getByText('/').parentElement).toHaveAttribute('dir', 'ltr');
  });
  it('words are not code: a line keeps the page’s direction, a filled large box its own', () => {
    render(<><TextField label="Name" value="atlas" onChange={() => {}} /><TextField label="Note" multiline value="مرحبا" onChange={() => {}} /><TextField label="Empty note" multiline value="" onChange={() => {}} /></>);
    expect(box('Name')).not.toHaveAttribute('dir');
    expect(box('Note')).toHaveAttribute('dir', 'auto');
    expect(box('Empty note')).not.toHaveAttribute('dir');
  });
});
