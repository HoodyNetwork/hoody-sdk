// Vitest: while more of the dialog's body is below the fold (a ledger's total), the footer carries `data-more-below`
// (its top line darkens: Dialog.module.css), the twin of the header's hairline once scrolled; scrolled to the end, or
// a body that fits, carries none. jsdom has no layout: the scroll box's heights are stubbed.
import { act, fireEvent, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfirmDialog } from './Dialog';

const box = { scroll: 600, client: 400 };
const scrollBox = (el: HTMLElement) => el.hasAttribute('data-dialog-scroll');
beforeEach(() => {
  box.scroll = 600;
  box.client = 400;
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get(this: HTMLElement) { return scrollBox(this) ? box.scroll : 0; } });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return scrollBox(this) ? box.client : 0; } });
});
afterEach(() => {
  delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
});

const dialog = () => <ConfirmDialog isOpen onOpenChange={() => undefined} title="Change billing term" confirmLabel="Schedule switch" onConfirm={() => undefined} />;
const foot = () => document.querySelector('[data-more-below]');

describe('Dialog more-below cue', () => {
  it('a body taller than its box: the footer says more is below; scrolled to the end it does not', () => {
    render(dialog());
    expect(foot()).not.toBeNull();
    const scroll = document.querySelector<HTMLElement>('[data-dialog-scroll]')!;
    act(() => {
      scroll.scrollTop = 200;
      fireEvent.scroll(scroll);
    });
    expect(foot()).toBeNull();
  });

  it('a body that fits: no cue', () => {
    box.scroll = 400;
    render(dialog());
    expect(foot()).toBeNull();
  });

  it('the cue is the footer line darkened, in Dialog.module.css', () => {
    const css = readFileSync(join(import.meta.dirname, 'Dialog.module.css'), 'utf8');
    expect(css).toMatch(/\.buttons\[data-more-below\]\s*\{\s*border-block-start-color:\s*var\(--hx-faint\);\s*\}/);
  });
});
