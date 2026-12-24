// --shell-main-pad-end (the BottomNav overlap): the strip the shell's
// chrome covers at the viewport's end. On :root (portalled overlays read it too): 0 by default, the
// bottom bar plus the safe area below 768, 0 again in focus mode, where no bar is drawn. main keeps it
// (plus the action button's room on phones while a page draws one, none on a canvas page or in focus mode) below the content,
// and main (plus the same button room) and the viewport scroll-pad by it so scrollIntoView and keyboard focus stop above the bar.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, 'AppShell.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (from: string, sel: string) => {
  const i = from.indexOf(`${sel} {`);
  expect(i, sel).toBeGreaterThanOrEqual(0);
  return from.slice(i, from.indexOf('}', i));
};
const phone = css.slice(css.indexOf('@media (width < 768px)'));
const lastPhone = phone.slice(phone.indexOf('  .canvas {'));

describe('--shell-main-pad-end', () => {
  it('is a :root variable, 0 by default; the bottom bar plus the safe area on phones', () => {
    expect(rule(css, ':root')).toMatch(/--shell-main-pad-end:\s*0px;/);
    expect(rule(css, ':root')).toMatch(/scroll-padding-block-end:\s*var\(--shell-main-pad-end\);/);
    expect(rule(phone, '  :root')).toMatch(/--shell-main-pad-end:\s*calc\(var\(--bottom-nav-h\) \+ var\(--safe-bottom\)\);/);
  });

  it('main pads and scroll-pads its end by it plus the button room', () => {
    const main = rule(css, '.main');
    expect(main).toMatch(/padding-block-end:\s*calc\(var\(--shell-main-pad-end\) \+ var\(--shell-fab-room\)\);/);
    // A control scrolled to or focused stops above the floating button too, not under it.
    expect(main).toMatch(/scroll-padding-block-end:\s*calc\(var\(--shell-main-pad-end\) \+ var\(--shell-fab-room\) \+ var\(--detail-scroll-foot, 0px\)\);/);
    expect(main).toMatch(/--shell-fab-room:\s*0px;/);
    // The room is reserved only while a floating action button is drawn (shell/fabroom.shell.spec.ts at 390).
    expect(rule(phone, '  .main')).toMatch(/--shell-fab-room:\s*var\(--shell-fab-reserve, 0px\);/);
    // The button's height, its lift above the bar (--sp-2, kit/layouts/PageHeader.module.css .fab) and as much above it.
    expect(rule(phone, '  :root:has([data-hub-fab])')).toMatch(/--shell-fab-reserve:\s*calc\(var\(--fab-h\) \+ var\(--sp-4\)\);/);
  });

  it('a canvas page keeps the bar strip only; focus mode keeps nothing', () => {
    expect(rule(lastPhone, '  .canvas')).toMatch(/--shell-fab-room:\s*0px;/);
    // A wizard has no action button either: the bar strip only, on phones only.
    expect(rule(lastPhone, '  .wizard')).toMatch(/--shell-fab-room:\s*0px;/);
    expect(css.slice(0, css.indexOf('@media (width < 768px)'))).not.toMatch(/\.wizard\b/);
    expect(rule(lastPhone, '  :root:has(.focus)')).toMatch(/--shell-main-pad-end:\s*0px;/);
    expect(rule(lastPhone, '  .focus .main')).toMatch(/--shell-fab-room:\s*0px;/);
  });

  it('a floating action moves the reserve to the margin and keeps focused controls above detail footers', () => {
    const fab = rule(phone, '  :root:has([data-hub-fab]) .shell:not(.focus) .main:not(.canvas, .wizard)');
    expect(fab).toContain('margin-block-end: calc(var(--shell-main-pad-end) + var(--shell-fab-room));');
    expect(fab).toContain('padding-block-end: 0;');
    expect(fab).toContain('scroll-padding-block-end: calc(var(--sp-2) + var(--detail-scroll-foot, 0px));');
    expect(css.match(/(?<!scroll-)padding-block-end:/g)?.length).toBe(2);
    expect(css.match(/scroll-padding-block-end:/g)?.length).toBe(3);
  });
});
