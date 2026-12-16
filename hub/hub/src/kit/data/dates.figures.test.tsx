// Dates are drawn in tabular figures. In the Hub's text font (Geist) a proportional "3." in front of a "1" draws the dot
// almost closed, so a German "23.10.2026" reads "2310.2026" at small sizes; tabular figures give the dot its room (and
// make dates line up down a column). A date is drawn by a MarkCell (a table cell or a list line) or by When (a line,
// a fact, a byline): both carry the figures.
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { When } from './When';

const css = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');
/** The declarations of the first rule whose selector is exactly `.name`. */
const rule = (text: string, name: string): string => new RegExp(`(?:^|\\})\\s*\\.${name}\\s*\\{([^}]*)\\}`, 'm').exec(text)?.[1] ?? '';

describe('dates are drawn in tabular figures', () => {
  it("a MarkCell's text carries tabular-nums", () => {
    expect(rule(css('./cells.module.css'), 'markedText')).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });
  it("When's <time> carries a class with tabular-nums", () => {
    const { container } = render(<When at="2026-10-23T10:00:00Z" text="23.10.2026" />);
    const cls = container.querySelector('time')?.className ?? '';
    expect(cls).toMatch(/when/);
    expect(rule(css('./When.module.css'), 'when')).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });
});
