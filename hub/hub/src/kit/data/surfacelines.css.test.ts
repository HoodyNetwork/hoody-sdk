// @vitest-environment node
// The open step of a guided setup drew an edge of its own inside a card or a panel (its body 16 px in from its own title,
// and in the form variant its title on another edge than the steps before it). A small fact table is the exception that
// stays framed. jsdom has no layout, so the CSS text is the contract.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(join(import.meta.dirname, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const display = read('Display.module.css');
const track = read('Track.module.css');

/** The declarations of the first rule whose whole selector is `sel`. */
function rule(css: string, sel: string): string {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  if (body === undefined) throw new Error(`no rule ${sel}`);
  return body;
}

describe('one left edge inside a surface', () => {
  it('a small fact table keeps its frame on a surface too: facts without one read as a draft', () => {
    expect(rule(display, '.cells')).toMatch(/border-inline-start: var\(--bw\) solid var\(--hx-panel-line\);/);
    expect(display).not.toMatch(/\[data-parts\][^{]*\.cells/);
  });

  it('an open step\'s body stands on its title\'s edge, and the title on the node\'s line', () => {
    expect(rule(track, '.body')).toMatch(/padding: 0 0 var\(--sp-4\);/);
    expect(rule(track, '.headLine')).toMatch(/min-block-size: var\(--track-node\);/);
  });

  it('a narrow form track keeps the node beside every step, the open one too', () => {
    expect(rule(track, '.track:not(.flat) > .open > .node')).toMatch(/display: none;/);
    expect(track).not.toMatch(/(^|[{}])\s*\.open > \.node\s*\{/);
  });

  it('a narrow open step\'s head starts on the edge of the closed rows: centring its line is for a row, not a column', () => {
    expect(rule(track, '.headLine')).toMatch(/align-content: center;/);
    expect(rule(track, '.open .headLine')).toMatch(/flex-direction: column-reverse;\s*align-content: flex-start;/);
  });
});
