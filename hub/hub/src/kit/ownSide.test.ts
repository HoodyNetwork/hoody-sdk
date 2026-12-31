// @vitest-environment node
// A <bdi> that is a block of its own (a clamped title, a flex item) stands on the page's side, not on the side of its own letters:
// in an Arabic page an English title would else stand at the left, under the row's button. One rule in base.css says so for all.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { expect, it } from 'vitest';

it('base.css puts every <bdi> on the side of what it stands in, the prefixed value first', () => {
  const values: string[] = [];
  postcss.parse(readFileSync(join(import.meta.dirname, 'base.css'), 'utf8')).walkRules('bdi', (r) => r.walkDecls('text-align', (d) => { values.push(d.value); }));
  expect(values).toEqual(['-webkit-match-parent', 'match-parent']);
});

it('no other sheet of the kit sets the side of a <bdi> again', () => {
  const again = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css') && f !== 'base.css').filter((f) => {
    let sets = false;
    postcss.parse(readFileSync(join(import.meta.dirname, f), 'utf8')).walkRules(/(^|[\s>+~,])bdi\b/, (r) => r.walkDecls('text-align', () => { sets = true; }));
    return sets;
  });
  expect(again).toEqual([]);
});
