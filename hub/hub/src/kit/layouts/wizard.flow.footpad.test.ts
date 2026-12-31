// WizardPage variant="flow": the footer is a tinted band as wide as the step's card, so its line and buttons start
// and end where the card's content does (the card's line plus its padding), never on the band's own edges.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'Layouts.module.css'), 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(`\n${sel} {`);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

describe('wizard flow: the footer band is padded as the step card', () => {
  it('pads the band inline by the card line plus the card padding', () => {
    const foot = rule('.wizardFooter.flowFooter');
    expect(foot).toMatch(/padding-inline: calc\(var\(--pad-card\) \+ var\(--bw\)\);/);
    expect(foot).not.toMatch(/padding-inline: 0;/);
  });

  it('the band stays in the main column (no bleed into the page padding)', () => {
    expect(rule('.wizardFooter.flowFooter')).toMatch(/margin-inline: 0;/);
  });

  it('the card it matches is padded by the same token behind a line of the same width', () => {
    expect(rule('.panelHead')).toMatch(/padding: [^;]*var\(--panel-inset, var\(--pad-card\)\);/);
    expect(rule('.panelBody')).toMatch(/padding: var\(--sp-4\) var\(--panel-inset, var\(--pad-card\)\) var\(--pad-card\);/);
    // No card has an inset of its own unless a look gives it one.
    expect(css).toMatch(/\n\.panel,\n[^{]*\{[^}]*--panel-inset: initial;/);
  });

  // The step's card and the footer are one frame in a look that rounds its cards: the card is square where the footer
  // goes on, and the footer carries the lower corners.
  it('the footer has the card corners below, and the card above it none there', () => {
    const foot = rule('.wizardFooter.flowFooter');
    const above = rule('.wizardBody:has(+ .flowFooter) > .panel:last-child,\n.wizardBody:has(+ .flowFooter) > :last-child > .panel:last-child');
    for (const end of ['start', 'end']) expect(foot).toContain(`border-end-${end}-radius: var(--r-card);`);
    expect(above).toContain('border-radius: var(--r-card) var(--r-card) 0 0;');
    // The edge line draws one radius for all corners: this card shows its own border instead, in the same colour.
    expect(above).toContain('border-color: var(--card-edge);');
    expect(rule('.wizardBody:has(+ .flowFooter) > .panel:last-child > [data-card-edge],\n.wizardBody:has(+ .flowFooter) > :last-child > .panel:last-child > [data-card-edge]')).toContain('display: none;');
    // A table that ends the card: its last row rounds by --flush-end-r, which is none here either.
    expect(rule('.wizardBody:has(+ .flowFooter) > .panel:last-child > .flush:last-child,\n.wizardBody:has(+ .flowFooter) > :last-child > .panel:last-child > .flush:last-child')).toContain('--flush-end-r: 0px;');
  });

  it('on a phone the word of Back takes no room, so its arrow stands in the middle of a full touch target', () => {
    expect(rule('  .wizardFooter .wizardBack > :has(> .wizardBackLabel)')).toMatch(/min-inline-size: 0;/);
    expect(rule('  .wizardFooter .wizardBack')).toMatch(/min-inline-size: var\(--touch-min\);/);
  });
});
