// @vitest-environment node
// A switch with no label drawn beside it is 34 px wide in a 44 px place to press on a touch screen, centred in it. At the
// end of a setting row that put it 5 px short of the edge every button and value of the card ends on.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('a switch at the end of a setting row, on a touch screen', () => {
  const css = read('fields.module.css');
  const touch = css.slice(css.indexOf('@media (pointer: coarse)'));

  it('ends on the row\'s edge and keeps its room to press', () => {
    expect(touch).toMatch(/\.switch:not\(:has\(> \.switchLabel\)\),[^{]*\{\s*min-inline-size: var\(--touch-min\);\s*justify-content: center;/);
    expect(touch).toMatch(/\[data-sg-control\] > \.switchRow > \.switch:not\(:has\(> \.switchLabel\)\) \{\s*justify-content: flex-end;\s*\}/);
  });

  it('the row marks the place the rule names', () => {
    expect(read('SettingGroup.tsx')).toContain('data-sg-control=""');
  });
});
