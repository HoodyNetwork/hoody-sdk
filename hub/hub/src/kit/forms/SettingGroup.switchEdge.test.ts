// SettingGroup field groups that mix switch rows with value rows: a value row with no actions ends at the switches'
// right edge (its value spans the action track), only while the group lays out side by side (640 px and up, not
// stacked), so the narrow and stacked placements keep their own rules.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'SettingGroup.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('SettingGroup: switch and value rows share one right edge', () => {
  it('the rule spans the value to the end, side by side only', () => {
    const block = /@container setting-group \(width >= 640px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\.fieldWrap:not\(\[data-stack\]\) > \.field:has\(> \.switchRow\) > \.row:not\(:has\(> \.action\)\) > \.value \{[^}]*grid-column: 2 \/ -1;[^}]*justify-self: end;/);
  });

  it('a value of words alone ends there too; one that holds a field or a link keeps its own start', () => {
    const block = /@container setting-group \(width >= 640px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\.value:not\(:has\(button, input, select, textarea, a\[href\]\)\) \{\s*text-align: end;/);
  });

  it('no such span outside that container query', () => {
    const outside = css.replace(/@container setting-group \(width >= 640px\) \{[\s\S]*?\n\}/, '');
    expect(outside).not.toMatch(/:has\(> \.switchRow\) > \.row:not\(:has\(> \.action\)\) > \.value/);
  });
});
