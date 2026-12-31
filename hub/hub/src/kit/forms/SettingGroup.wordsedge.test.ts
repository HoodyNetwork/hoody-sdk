// @vitest-environment node
// A row with no value and one short action ("Working folder ... Change") put the action under the help on a phone and in a
// narrow panel, away from the name it changes, and a borderless one stood its unseen padding in from the text above it.
// Now the action keeps the name's line and wraps only when it does not fit, and a borderless button that starts or ends a
// line stands its words on the edge. jsdom has no layout, so the CSS text is the contract; the drawn result is in
// settinggroup.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { labelTrackShort } from './SettingGroup.pure';

const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const group = read('forms/SettingGroup.module.css');
const button = read('controls/Button.module.css');
const stack = read('layouts/Stack.module.css');

/** The declarations of the rule whose whole selector is `sel`. */
function rule(css: string, sel: string): string {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  if (body === undefined) throw new Error(`no rule ${sel}`);
  return body;
}

const ROW = '.noValue:not(.switchRow, .fact)';

describe('a narrow row with no value', () => {
  it.each([`.group:not(.field) ${ROW}`, `.fieldWrap:where(:not([data-sg-fold])) > .field ${ROW}`, `[data-stack] > .group ${ROW}`])('%s: a wrapping line, the action beside the name', (sel) => {
    const body = rule(group, sel);
    expect(body).toMatch(/display: flex;/);
    expect(body).toMatch(/flex-wrap: wrap;/);
    expect(body).toMatch(/align-items: first baseline;/);
  });

  it('has a name that takes the free room, never under the 200 px floor, and an outcome on a line of its own', () => {
    expect(rule(group, `${ROW} > .label`)).toMatch(/flex: 1 1 max\(200px, 60%\);/);
    expect(rule(group, `${ROW} > :is(.outcome, .reveal)`)).toMatch(/flex-basis: 100%;/);
  });
});

describe('rows of name, state and action', () => {
  const TABLE = '.wrap:not([data-stack]) > .group:not(.field):has(> .row:not(.noValue, .fact) > .action, > .row:not(.fact) [data-ip-value])';

  it('give the name a share of the group, so the states of every card start on one line', () => {
    expect(rule(group, TABLE)).toMatch(/grid-template-columns: minmax\(200px, 34%\) minmax\(var\(--setting-value-w\), 1fr\) auto;/);
  });

  it('are judged on the width a state needs, so a long language keeps the columns; a stacked group stretches no button', () => {
    expect(rule(group, TABLE.replace('.wrap:not([data-stack]) > ', ''))).toMatch(/--setting-value-w: 160px;/);
    // The Security card at 1440 (686 px inside) with the longest French, Spanish and Portuguese button.
    for (const action of [222, 229, 243]) {
      expect(labelTrackShort({ content: 686, padStart: 0, padEnd: 0, gap: 24, action, value: 160 })).toBe(false);
      expect(labelTrackShort({ content: 686, padStart: 0, padEnd: 0, gap: 24, action, value: 240 })).toBe(true);
    }
    const stretch = group.split('\n').filter((l) => l.includes(':nth-child(2):not([role=status], [data-more])'));
    expect(stretch).toHaveLength(3);
    for (const l of stretch) expect(l.trim().startsWith('.wrap:not([data-stack]) > ')).toBe(true);
  });

  it('start a plain state where a pill starts: only a group without such rows ends its values at the edge', () => {
    // An address (data-ip-value) carries its own Copy: its row counts as such a row, as in TABLE.
    expect(rule(group, '.wrap:not([data-stack]) > .group:not(.field, :has(> .row:not(.noValue, .fact) > .action, > .row:not(.fact) [data-ip-value])) .value:not(:has(*))')).toMatch(/text-align: end;/);
  });

  it.each(['.group:not(.field) > .row:not(.noValue, .switchRow, .fact)', '.wrap:not(.fieldWrap)[data-stack] > .group > .row:not(.noValue, .switchRow, .fact)'])('narrow, %s: state and action share a line', (sel) => {
    expect(rule(group, sel)).toMatch(/flex-wrap: wrap;/);
    expect(rule(group, `${sel} > :is(.label, .outcome, .reveal)`)).toMatch(/flex: 1 0 100%;/);
    expect(rule(group, `${sel} > .value`)).toMatch(/flex: 1 1 auto;/);
    // On one line or two, every button of the group stands at the row's end.
    expect(rule(group, `${sel} > :is(.action, .action > .actions)`)).toMatch(/margin-inline-start: auto;/);
  });

  it('add no room of their own at the ends of a padded surface', () => {
    expect(rule(group, '.group > .row:first-child:not(.fact)')).toMatch(/padding-block-start: var\(--sg-ends, var\(--sp-3\)\);/);
    expect(rule(group, '.group > .row:last-child:not(.fact)')).toMatch(/padding-block-end: var\(--sg-ends, var\(--sp-3\)\);/);
    for (const f of ['layouts/Layouts.module.css', 'overlays/Drawer.module.css', 'overlays/Dialog.module.css']) expect(read(f)).toContain('--sg-ends: 0px;');
    expect(rule(read('layouts/Layouts.module.css'), '.flush')).toContain('--sg-ends: var(--sp-3);');
  });
});

describe('a fact right after a spec sheet', () => {
  const FACT = '[data-spec-sheet] + .wrap > .group > .fact:only-child';

  it('reads as the next line of the sheet: quiet label, value at the end edge, hairline under it', () => {
    expect(rule(group, FACT)).toMatch(/border-block-end: var\(--bw\) solid var\(--hx-line\);/);
    expect(rule(group, `${FACT} .name`)).toMatch(/color: var\(--hx-muted\);/);
    expect(rule(group, `${FACT} > .value`)).toMatch(/margin-inline-start: auto;/);
  });

  it('is found by the mark only a spec sheet carries', () => {
    expect(read('data/Display.tsx')).toContain("data-spec-sheet={layout === 'spec' ? '' : undefined}");
  });
});

describe('a borderless button at the edge of a line', () => {
  it('moves out by its own padding, only where a place asks for it', () => {
    const body = rule(button, ":where([data-variant='ghost'][data-words])");
    expect(body).toContain('--words-pad: var(--btn-pad);');
    expect(body).toContain('calc(-1 * var(--words-start, 0) * var(--words-out, 1) * var(--words-pad))');
    expect(body).toContain('calc(-1 * var(--words-end, 0) * var(--words-out, 1) * var(--words-pad))');
  });

  it('is asked for by both ends of a setting row and by the start of a line in a Stack or in a form section', () => {
    expect(rule(group, '.actions > [data-variant=ghost][data-words]:first-child')).toMatch(/--words-start: 1;/);
    expect(rule(group, '.actions > [data-variant=ghost][data-words]:last-child')).toMatch(/--words-end: 1;/);
    expect(rule(stack, '.stack.a_start > [data-variant=ghost][data-words],\n.stack > .row.j_start > [data-variant=ghost][data-words]:first-child,\n[data-form-section] > div > .row.j_start > [data-variant=ghost][data-words]:first-child')).toMatch(/--words-start: 1;/);
  });
});
