// `body:has(…) .x` (or html, :root): the browser asks <body> again at every change in the page, and with something under it hanging on the
// answer it styles the whole page anew. One such rule for an opened computer made that happen four times for one press on "Change the
// color" (4,900 elements in place of 1,300). Let code set a mark where the answer is known, or ask a smaller box.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const ROOT_ASKED = /(?:^|[\s,(])(?:body|html|:root|:global\((?:body|html|:root)\))(?:\[[^\]]*\]|\.[\w-]+)*:has\(/;

/** The selectors of a stylesheet that ask the page's root; those for print do not count. */
export function rootAsks(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const open: string[] = [], hits: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '}') { open.pop(); from = i + 1; }
    if (text[i] !== '{') continue;
    const head = text.slice(from, i).split(';').pop()?.trim() ?? '';
    open.push(head);
    from = i + 1;
    if (!head.startsWith('@') && !open.some((x) => /^@media\b.*\bprint/.test(x)) && ROOT_ASKED.test(head)) hits.push(head.replace(/\s+/g, ' '));
  }
  return hits;
}

describe('no rule asks the whole page', () => {
  it('finds one, on its own or inside another rule, and leaves the others', () => {
    expect(rootAsks(':global(body):has(.menu) .x { color: red }')).toHaveLength(1);
    expect(rootAsks('.y { color: red } @media (width > 1px) { .y, html[data-a]:has(.menu) .x { color: red } }')).toHaveLength(1);
    expect(rootAsks(':root:has([data-a] [data-b]) .x { color: red }')).toHaveLength(1);
    expect(rootAsks('.tbody:has(.x) .y { color: red } [data-page-body]:has(.x) { color: red } body .x:has(.y) { color: red }')).toEqual([]);
    expect(rootAsks('@media print { body:has(.paper) > .x { display: none } }')).toEqual([]);
  });

  it('no stylesheet of the Hub has one', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'));
    expect(files.length).toBeGreaterThan(100);
    const hits = files.flatMap((f) => rootAsks(readFileSync(join(SRC, f), 'utf8')).map((sel) => `${f.replaceAll('\\', '/')}: ${sel}`));
    // The note in the corner that steps aside for a window saying the same: measured, taking it out changed nothing.
    expect(hits.filter((x) => !x.startsWith('kit/states/Toast.module.css: :root:has('))).toEqual([]);
  });
});
