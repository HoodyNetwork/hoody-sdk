// Where a PageHeader has no room for its actions beside the title (data-crowded, headSlot.tsx measures it) they stand on a line of
// their own under it: on the end side, as the buttons beside a title do, and in as many rows as they need.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(`${sel} {`);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

describe('PageHeader actions line of a crowded head', () => {
  it('stands after the title line', () => {
    expect(rule('.row[data-crowded] > :is(.actions, .meta)')).toMatch(/order: 1;/);
  });

  it('keeps the end side', () => {
    expect(rule('.row > :is(.tools:not(:empty), .actions, .questions, .menuEnd, .primary)')).toMatch(/margin-inline-start: auto;/);
  });

  it('wraps inside the head', () => {
    const line = rule('.row[data-crowded] > .actions');
    expect(line).toMatch(/flex-wrap: wrap;/);
    expect(line).toMatch(/max-inline-size: 100%;/);
  });
});
