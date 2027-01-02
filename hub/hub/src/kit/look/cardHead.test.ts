// A card's title stands on a shade of its own (--card-head): seen beside the card, calm, and everything in it still reads.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tokenMap } from '../../app/conformance/lookTokens';
import { type Channels, colour, deltaE, ratio } from '../theme/colour';

const css = (file: string) => readFileSync(join(import.meta.dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Everything the sheet says for exactly this selector; a selector that is gone is a fault, not an empty text. */
const rule = (sheet: string, selector: string) => {
  const found = sheet.split(`\n${selector} {`).slice(1).map((r) => r.split('}')[0] ?? '');
  if (found.length === 0) throw new Error(`no rule for ${selector}`);
  return found.join('\n');
};
/** How far a colour is from a plain gray, in steps of 255. */
const tint = ([r, g, b]: Channels) => Math.max(r, g, b) - Math.min(r, g, b);

describe.each(['light', 'dark'] as const)('the title of a card in the default look, %s', (mode) => {
  const tokens = tokenMap('objects', mode);
  const head = colour(tokens, '--card-head');

  it('is a shade beside the card, not a color of its own', () => {
    const step = deltaE(head, colour(tokens, '--hx-card'));
    expect(step).toBeGreaterThan(0.015);
    expect(step).toBeLessThan(0.08);
    expect(tint(head)).toBeLessThan(16);
  });

  it.each(['--hx-ink', '--hx-muted-text', '--hx-link'])('%s reads on it', (text) => {
    expect(ratio(colour(tokens, text), head)).toBeGreaterThanOrEqual(4.5);
  });

  it('a quiet sign is seen on it', () => {
    expect(ratio(colour(tokens, '--hx-muted-fill'), head)).toBeGreaterThanOrEqual(3);
  });
});

it('an Area draws the shade behind its head, along the upper corners, and never cuts what stands in it', () => {
  const sheet = css('look.module.css');
  expect(rule(sheet, '.areaHead')).not.toMatch(/clip-path|overflow/);
  expect(rule(sheet, '.areaHead')).toMatch(/position: relative/);
  expect(rule(sheet, '.surface')).toMatch(/isolation: isolate/);
  for (const line of ['position: absolute', 'z-index: var(--z-thumb)', 'pointer-events: none']) expect(rule(sheet, '.areaHead::after')).toContain(line);
  expect(rule(sheet, '.areaHead::after')).toMatch(/background: var\(--pro-title, none\);[\s\S]*clip-path: var\(--pro-head\);/);
  expect(css('../pro/pro.css')).toMatch(/--pro-title: var\(--card-head\);/);
});

it('a look without that shade (Studio) gets no line and no room under its titles either', () => {
  const sheet = css('look.module.css');
  expect(rule(sheet, '.areaHead::after')).toMatch(/border-block-end: var\(--bw\) solid var\(--pro-title-line, transparent\);/);
  expect(sheet).toMatch(/margin-block-end: var\(--pro-title-room, 0\);/);
  expect(sheet).toContain('--list-bar-pad: var(--pro-title-room, var(--sp-1));');
  const [looks] = css('../pro/pro.css').split('}');
  expect(looks).toMatch(/:not\(\[data-hx-look="studio"\]\)/);
  for (const own of ['--pro-title', '--pro-title-line', '--pro-title-room']) expect(looks).toContain(`${own}: `);
  // A card whose frame its page draws: every rule for its title leaves Studio alone.
  const own = css('../pro/pro.css').split('\n').filter((line) => line.includes('data-own-title'));
  expect(own.length).toBeGreaterThan(3);
  for (const line of own) expect(line.trim()).toMatch(/^:root:is\(:not\(\[data-hx-look="studio"\]\), \[data-hx-skin\]\) /);
});

it('a long title wraps beside its sign, and a sign alone at the end ("!", the "i") never takes a line of its own', () => {
  const sheet = css('look.module.css');
  // Sign, title and number are one part of the head, which does not wrap inside; all begin with the title's first line.
  expect(rule(sheet, '.headName')).toMatch(/display: flex; align-items: flex-start;/);
  expect(rule(sheet, '.headName')).not.toMatch(/flex-wrap/);
  expect(rule(sheet, '.headMark')).toMatch(/block-size: 24px/);
  expect(rule(sheet, '.areaTitle')).toMatch(/min-inline-size: 0;[^}]*16px\/24px/);
  const alone = sheet.split('\n').filter((line) => line.includes(':is(svg, button[aria-label]') && line.includes(':only-child'));
  expect(alone).toHaveLength(2);
  for (const line of alone) expect(line).toMatch(/^\.areaHead:not\(\[data-both\]\)/);
  expect(alone[0]).toMatch(/display: grid; grid-template-columns: minmax\(0, 1fr\) auto; align-content: center; align-items: start;/);
  // A button is higher than that line: only without wrapping is it centred on it, else it hangs down from it.
  expect(alone[1]).toMatch(/flex-wrap: nowrap; align-items: center; block-size: 24px; margin-block: 0;/);
});

it('the four Billing cards whose sentence is the heading hide the head itself, however deep its title lies', () => {
  for (const [file, card] of [['codes/codes', '.first'], ['usage/usage', '.first'], ['movements/Movements', '.sheet'], ['parts/Statement', '.sheet']] as const) {
    expect(rule(css(`../../pages/billing/${file}.module.css`), `${card} > div:first-of-type`)).toMatch(/clip-path: inset\(50%\)/);
  }
});

it('a card with nothing under its head follows the lower corners too', () => {
  expect(css('look.module.css')).toMatch(/\.areaHead:has\(\+ \.areaBody:empty:last-child\)::after \{[^}]*clip-path: var\(--steps\);/);
});
