// Vitest: the search for an element with either of two roles (app/testing.either.ts): it takes what is there without waiting
// out the first role, prefers the first when both are there, waits for one that comes later, and fails when none comes.
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { findByEitherRole, findDialog, findTable } from './testing.either';

let late: ReturnType<typeof setTimeout> | undefined;
afterEach(() => clearTimeout(late));

describe('findByEitherRole', () => {
  it('finds the second role at once: the time limit of the first is not waited out', async () => {
    render(<table aria-label="Documents" />);
    const t0 = performance.now();
    expect(await findTable({ name: 'Documents' }, { timeout: 20_000 })).toBe(screen.getByRole('table'));
    expect(performance.now() - t0).toBeLessThan(5_000);
  });

  it('takes the first role when both are there, and the name decides which element', async () => {
    render(<><div role="dialog" aria-label="Files" /><div role="alertdialog" aria-label="Delete?" /></>);
    expect(await findDialog()).toBe(screen.getByRole('alertdialog'));
    expect(await findDialog({ name: 'Files' })).toBe(screen.getByRole('dialog'));
  });

  it('waits for one that comes later', async () => {
    render(<div data-testid="box" />);
    late = setTimeout(() => {
      const d = document.createElement('div');
      d.setAttribute('role', 'tab');
      screen.getByTestId('box').append(d);
    }, 100);
    expect(await findByEitherRole(['radio', 'tab'], undefined, { timeout: 5_000 })).toBe(screen.getByRole('tab'));
  });

  it('fails when neither comes in time, and when two fit', async () => {
    render(<><div role="dialog" aria-label="A" /><div role="dialog" aria-label="B" /></>);
    await expect(findTable(undefined, { timeout: 60 })).rejects.toThrow(/role="table"/);
    await expect(findDialog(undefined, { timeout: 60 })).rejects.toThrow(/multiple elements/i);
  });
});
