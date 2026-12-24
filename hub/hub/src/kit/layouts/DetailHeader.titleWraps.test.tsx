// DetailHeader `titleWraps`: a title that is a sentence (a notice, an email's subject) takes the lines it needs and is
// never cut; without it a name stays one line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailHeader } from './ListDetailPage';

const css = readFileSync(join(__dirname, 'ListDetailPage.module.css'), 'utf8');

describe('DetailHeader titleWraps', () => {
  it('marks the title only when it is asked for', () => {
    const { rerender } = render(<DetailHeader title="A share expires tomorrow" titleWraps />);
    const title = () => screen.getByRole('heading', { level: 2 });
    expect(title().className).toMatch(/detailTitleWraps/);
    rerender(<DetailHeader title="atlas" />);
    expect(title().className).not.toMatch(/detailTitleWraps/);
  });

  it('CSS: the marked title wraps with no ellipsis', () => {
    const at = css.indexOf('.detailTitle.detailTitleWraps {');
    expect(at).toBeGreaterThan(-1);
    const rule = css.slice(at, css.indexOf('}', at));
    expect(rule).toMatch(/white-space: normal;/);
    expect(rule).toMatch(/text-overflow: clip;/);
    expect(rule).toMatch(/overflow: visible;/);
  });
});
