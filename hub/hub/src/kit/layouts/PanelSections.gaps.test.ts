// Vitest: in the list beside a panel, an entry's name and its small line stand closer to each other than to the next
// entry, entries do not touch, and the rule outweighs the look's own row padding.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const plain = (file: string) => readFileSync(join(import.meta.dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const panel = plain('PanelSections.module.css');
const menu = plain('SectionMenu.module.css');
const tokens = plain('../tokens.css');

/** The value of one property in the first rule with exactly this selector. */
function value(css: string, selector: string, property: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  const found = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+);`).exec(body)?.[1];
  expect(found, `${property} of ${selector}`).toBeDefined();
  return found!.trim();
}

/** Pixels of the spacing tokens named in a value, added up; a leading -1 turns the sum round. */
function px(text: string): number {
  const sum = [...text.matchAll(/var\((--sp-[a-z0-9]+)\)/g)]
    .reduce((n, m) => n + Number(new RegExp(`${m[1]!}:\\s*(\\d+)px`).exec(tokens)?.[1]), 0);
  return text.includes('-1 *') ? -sum : sum;
}

const LIST = '.layout:not(.grid) .rail .menu';

describe('PanelSections: the room between entries', () => {
  it('keeps a pair together and the next entry apart', () => {
    const pair = px(value(menu, '.words', 'gap')) + px(value(panel, '.rail .menu > button [data-summary]', 'margin-block-start'));
    const between = px(value(panel, LIST, 'gap'));
    // Above and under the words together.
    const inside = px(value(panel, `${LIST} > button`, 'padding'));
    expect(pair).toBeGreaterThan(0);
    expect(between).toBeGreaterThanOrEqual(6);
    expect(inside + between).toBeGreaterThanOrEqual(6 * pair);
  });

  it('gives the wider room up in a low window, never the room itself', () => {
    const low = panel.slice(panel.indexOf('@media (height < 700px)'));
    expect(panel).toContain('@media (height < 700px)');
    const between = px(value(low, LIST, 'gap'));
    expect(between).toBeGreaterThan(0);
    expect(between).toBeLessThan(px(value(panel, LIST, 'gap')));
  });

  it('starts the entries on the inset of the window, less their own', () => {
    expect(value(panel, LIST, 'padding-inline')).toBe('calc(var(--surface-inset) - var(--entry-inset))');
  });
});
