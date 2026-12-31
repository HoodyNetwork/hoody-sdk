// Vitest: on a phone (and a narrow drawer) the structured footer's reason line takes its own row above the buttons
// (Cancel and the primary share the row under it), never a row with Cancel while the primary sits alone on top. The
// reason lives in the Outcome slot, and that slot is the part the phone block gives a whole row and orders first.
import { fireEvent, render, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Button } from '../controls/Button';
import { Drawer } from './Overlays';
import strings from './strings.en.json';

const css = readFileSync(path.join(import.meta.dirname, 'Drawer.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the first `@media (width < 600px)` block (to its matching brace). */
function phoneBlock(): string {
  const at = css.indexOf('@media (width < 600px)');
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
}

describe('Drawer footer reason row', () => {
  it('the reason sits in the Outcome slot, the footer first child, before Cancel and the primary', () => {
    render(
      <Drawer resizeKey="t-reason-row" isOpen onOpenChange={() => undefined} title="Buy" reason="Tick the box first." primary={<Button variant="primary" isDisabled>Confirm</Button>}>
        body
      </Drawer>,
    );
    const foot = document.querySelector('footer') as HTMLElement;
    const reason = within(foot).getByText('Tick the box first.');
    const slot = reason.closest('[data-drawer-reason]')!.parentElement as HTMLElement;
    expect(slot.className).toContain('outcome');
    expect(foot.firstElementChild).toBe(slot);
    // Cancel and the primary are siblings of the slot (one row of buttons under it on a phone).
    const buttons = within(foot).getAllByRole('button');
    expect(buttons.every((b) => b.parentElement === foot || !slot.contains(b))).toBe(true);
  });

  it('the phone block gives a non-empty Outcome slot a whole row, ordered above the buttons', () => {
    const phone = phoneBlock();
    expect(phone).toMatch(/\.outcome:not\(:empty\)\s*\{[^}]*flex-basis:\s*100%/);
    expect(phone).toMatch(/\.outcome,\s*\.askText\s*\{[^}]*order:\s*1/);
    expect(phone).toMatch(/\.foot\s*\{[^}]*flex-wrap:\s*wrap-reverse/);
  });

  it('a narrow drawer does the same', () => {
    expect(css).toMatch(/\.drawer\[data-narrow\] \.outcome:not\(:empty\),\s*\.drawer\[data-narrow\] \.askText\s*\{[^}]*flex-basis:\s*100%/);
  });
});

describe('Drawer: why it stays open', () => {
  it('Escape while busy puts the line between the body and the footer, as tall as its text and on the body inset', () => {
    render(
      <Drawer resizeKey="t-waits-row" isOpen onOpenChange={() => undefined} title="Buy" busy primary={<Button variant="primary">Confirm</Button>}>
        body
      </Drawer>,
    );
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.keyUp(dialog, { key: 'Escape' });
    const line = within(dialog).getByText(strings.busyHint, { selector: 'p' });
    expect(line.previousElementSibling).toHaveAttribute('data-drawer-body');
    expect(line.nextElementSibling?.tagName).toBe('FOOTER');
    expect(line.className).toContain('waits');
    const rule = /\.waits\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/flex:\s*none/);
    expect(rule).toMatch(/padding-inline:\s*var\(--surface-inset\)/);
  });
});
