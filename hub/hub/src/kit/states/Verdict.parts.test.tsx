// Vitest: a Verdict's count given as parts. It reads as one line with a middot between two parts; each part is a box of its
// own, so a narrow plate breaks only between them, and the dot before a line's first part is cut off by the line.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Verdict } from './Verdict';

afterEach(cleanup);
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Verdict.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('Verdict count as parts', () => {
  it('reads as one line, each part in a box of its own with the dot that comes before it', () => {
    render(<Verdict label="Setup" count={['3 of 3 done', '2 addresses', 'Last check: today']} segments={['done']}>It works.</Verdict>);
    const line = within(screen.getByRole('group', { name: 'Setup' })).getByText('3 of 3 done').parentElement!;
    expect(line.textContent).toBe('3 of 3 done · 2 addresses · Last check: today');
    expect([...line.children].map((x) => x.textContent)).toEqual(['3 of 3 done', ' · 2 addresses', ' · Last check: today']);
  });

  it('a count in one string stays one text', () => {
    render(<Verdict label="Setup" count="3 of 5 · 2 optional left" segments={['done']}>It works.</Verdict>);
    expect(screen.getByText('3 of 5 · 2 optional left').children).toHaveLength(0);
  });

  it('the line wraps and cuts what hangs before it', () => {
    const parts = /\.parts\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(parts).toMatch(/flex-wrap:\s*wrap;/);
    expect(parts).toMatch(/overflow-x:\s*clip;/);
  });
});
