// Vitest: a pending outcome's own recovery actions (`actions`: a page's warned Stop tracking) sit in the outcome's row,
// after Check again and the outcome's own Stop tracking, never on another kind; the block wraps, so a narrow dialog puts
// the actions under the text instead of squeezing it.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Outcome } from './Outcome';

const extra = <button type="button">Stop tracking this change</button>;

describe('Outcome actions', () => {
  it('pending: drawn after Check again, in the outcome itself', () => {
    const { container } = render(<Outcome variant="block" outcome={{ kind: 'pending', message: 'Check again to see which term is set.' }} onCheck={async () => false} actions={extra} />);
    const names = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(names.indexOf('Stop tracking this change')).toBeGreaterThan(names.findIndex((n) => /Check again/.test(n)));
    expect(container.querySelector('.extra')).toContainElement(screen.getByRole('button', { name: 'Stop tracking this change' }));
  });

  it('any other kind: not drawn', () => {
    render(<Outcome variant="block" outcome={{ kind: 'failed', message: 'Nothing changed.' }} actions={extra} />);
    expect(screen.queryByRole('button', { name: 'Stop tracking this change' })).toBeNull();
  });

  it('the block wraps, its text keeps a 13rem basis, and the first action goes to the end', () => {
    const css = readFileSync(join(import.meta.dirname, 'Outcome.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(/\.block\s*\{[^}]*\}/.exec(css)?.[0]).toMatch(/flex-wrap:\s*wrap;/);
    expect(/\.block \.text\s*\{[^}]*\}/.exec(css)?.[0]).toMatch(/flex:\s*1 1 13rem;/);
    expect(css).toMatch(/\.block \.text \+ \.action\s*\{\s*margin-inline-start:\s*auto;\s*\}/);
    expect(/\.extra\s*\{[^}]*\}/.exec(css)?.[0]).toMatch(/flex-wrap:\s*wrap;/);
  });
});
