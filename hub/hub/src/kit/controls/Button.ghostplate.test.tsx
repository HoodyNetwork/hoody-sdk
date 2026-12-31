// Ghost actions share the same transparent resting state and the kit button focus treatment.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, IconButton, LinkButton } from './Button';

const SRC = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const button = read('kit/controls/Button.module.css');
const tokens = read('kit/tokens.css');
const topbar = read('shell/TopBar.module.css');
// The body of an @media block (the first one whose condition matches), to read the rules inside it.
function media(css: string, cond: string): string {
  const i = css.indexOf(`@media ${cond} {`);
  if (i < 0) throw new Error(`no @media ${cond}`);
  let depth = 0;
  for (let j = css.indexOf('{', i); j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}' && --depth === 0) return css.slice(css.indexOf('{', i) + 1, j);
  }
  throw new Error('unclosed @media');
}

function rule(css: string, sel: string): string {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|[}\\s])${esc}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no rule ${sel}`);
  return m[1]!;
}
const decl = (body: string, prop: string) => new RegExp(`(?:^|;|\\s)${prop.replace(/[-]/g, '\\-')}\\s*:\\s*([^;]+);`).exec(body)?.[1]?.trim();

describe('ghost actions rest on a transparent plate', () => {
  it('a ghost Button and a ghost LinkButton with words are marked data-words; icon-only ones (IconButton, or a Button or LinkButton with only an icon) are not', () => {
    render(
      <>
        <Button variant="ghost">Remove from this list</Button>
        <LinkButton variant="ghost" href="/x">Open</LinkButton>
        <IconButton icon="trash" label="Delete" />
        <Button variant="ghost" icon="x" aria-label="Remove row 1" />
        <LinkButton variant="ghost" icon="external" href="https://example.com/" aria-label="Open in a new tab" />
      </>,
    );
    for (const el of [screen.getByRole('button', { name: 'Remove from this list' }), screen.getByRole('link', { name: 'Open' })]) {
      expect(el.className).toMatch(/ghost/);
      expect(el).toHaveAttribute('data-words', '');
      expect(el).not.toHaveAttribute('data-glyph');
    }
    for (const el of [screen.getByRole('button', { name: 'Delete' }), screen.getByRole('button', { name: 'Remove row 1' }), screen.getByRole('link', { name: 'Open in a new tab' })]) {
      expect(el.className).toMatch(/ghost/);
      expect(el).not.toHaveAttribute('data-words');
      expect(el).not.toHaveAttribute('data-glyph');
      expect(el.querySelector('[data-glyph-mark]')).toBeNull();
    }
  });

  it('its CSS: a text ghost clears the base fill and frame, with hover and press steps', () => {
    const ghost = rule(button, '.ghost');
    // The --words-* properties are set on a marked surface only (the next test); without them the plate is clear.
    expect(ghost.split(';').map((d) => d.trim()).filter(Boolean)).toEqual([
      'color: var(--ghost-text, var(--press-ink, var(--hx-btn-text)))',
      '--plate: var(--words-plate, transparent)',
      '--plate-line: var(--words-line, transparent)',
    ]);
    expect(decl(rule(button, '.ghost:is([data-hovered], [data-pressed])'), '--plate')).toBe('var(--words-plate-hover, var(--hx-hover))');
    expect(decl(rule(button, '.ghost[data-pressed]'), '--plate')).toBe('var(--words-plate-press, var(--hx-press))');
    expect(button).not.toMatch(/\.ghost\[data-words\]/);
    const base = rule(button, '.button');
    expect(decl(base, '--plate')).toBe('var(--hx-btn-plate)');
    expect(decl(base, '--plate-line')).toBe('var(--hx-btn-line)');
    expect(decl(base, 'border-radius')).toBe('var(--press-r, var(--r-1))');
    expect(decl(rule(button, '.button[data-hovered]'), '--plate')).toBe('var(--hx-btn-plate-hover)');
    expect(decl(rule(button, '.button[data-pressed]'), '--plate')).toBe('var(--hx-btn-plate-press)');
  });

  // Bare words read as text, not as a button: every surface that holds actions marks itself data-acts, and the kit draws
  // the secondary plate there. One rule, so no page frames a button by hand.
  // The Studio looks leave bare words bare (their cards carry fewer frames).
  const FRAMED = ".ghost:where([data-acts] *):not(:where([data-hx-look='studio'] *)):where([data-words]:not(.toolbar, .inStrip, .iconStart[aria-expanded], [data-bare-words], [data-bare-words] *))";

  it('its CSS: on a marked surface a ghost with words takes the secondary plate, line, hover and press', () => {
    const framed = rule(button, FRAMED);
    expect(['--words-plate', '--words-line', '--words-plate-hover', '--words-line-hover', '--words-plate-press', '--words-out'].map((p) => decl(framed, p))).toEqual([
      'var(--hx-btn-plate)',
      'var(--hx-btn-line)',
      'var(--hx-btn-plate-hover)',
      'var(--hx-btn-line-hover)',
      'var(--hx-btn-plate-press)',
      '0',
    ]);
    expect(framed).not.toMatch(/background|border/);
  });

  it('every surface that holds actions is marked: cards, side panels, dialogs, notices, empty states and the browser-alert tip', () => {
    const marks = (p: string) => read(p).match(/data-acts=""/g)?.length ?? 0;
    expect({
      layouts: marks('kit/layouts/Layouts.tsx'),
      section: marks('kit/layouts/anatomy/Section.tsx'),
      detail: marks('kit/layouts/ListDetailPage.tsx'),
      dialog: marks('kit/overlays/Dialog.tsx'),
      drawer: marks('kit/overlays/Drawer.tsx'),
      band: marks('kit/states/Band.tsx'),
      states: marks('kit/states/States.tsx'),
      tip: marks('shell/notify/NotifyHint.tsx'),
    }).toEqual({ layouts: 5, section: 1, detail: 4, dialog: 1, drawer: 1, band: 1, states: 3, tip: 1 });
  });

  it('an underlined TextButton in an action slot takes the same small plate; in a sentence it stays underlined', () => {
    const link = read('kit/controls/Link.module.css');
    const slot = rule(link, '.textButton:where([data-act-slot] > *)');
    expect(decl(slot, 'border')).toBe('var(--bw) solid var(--hx-btn-line)');
    expect(decl(slot, 'background')).toBe('var(--hx-btn-plate)');
    expect(decl(slot, 'text-decoration')).toBe('none');
    expect(decl(rule(link, '.textButton'), 'text-decoration')).toBe('underline');
    const slots = (p: string) => read(p).match(/data-act-slot=""/g)?.length ?? 0;
    expect({ band: slots('kit/states/Band.tsx'), row: slots('kit/forms/SettingGroup.tsx'), states: slots('kit/states/States.tsx'), reads: slots('kit/data/ComputerReads.tsx') }).toEqual({ band: 1, row: 1, states: 3, reads: 1 });
  });

  it('an icon button that is a setting row\'s own action has the three-dot\'s frame, hover and press included', () => {
    const IN_ROW = '.iconOnly.ghost:not(.more, .toolbar, .inStrip):where([data-sg-actions] > *)';
    const plate = (sel: string) => ['--plate', '--plate-line'].map((p) => decl(rule(button, sel), p));
    expect(rule(tokens, ':root')).toContain('--hx-btn-more-line: var(--hx-field-line);');
    expect(plate(IN_ROW)).toEqual(['var(--hx-btn-plate)', 'var(--hx-btn-more-line)']);
    expect(plate(IN_ROW)).toEqual(plate('.iconOnly.more'));
    expect(plate(`${IN_ROW}[data-hovered]`)).toEqual(['var(--hx-btn-plate-hover)', 'var(--hx-btn-line-hover)']);
    expect(plate(`${IN_ROW}[data-pressed]`)).toEqual(['var(--hx-btn-plate-press)', 'var(--hx-btn-line-hover)']);
    // After the frameless rules, which weigh the same.
    expect(button.indexOf(`${IN_ROW} {`)).toBeGreaterThan(button.indexOf('.iconOnly.ghost:not(.more, .toolbar, .inStrip)[data-pressed]'));
    expect(read('kit/forms/SettingGroup.tsx')).toContain('data-sg-actions=""');
  });

  it('its CSS: an icon-only ghost has no plate, line or cut at rest; the plate\'s fill hovered, one step darker pressed; never a line', () => {
    const FRAMELESS = '.iconOnly.ghost:not(.more, .toolbar, .inStrip)';
    const rest = rule(button, FRAMELESS);
    expect([decl(rest, '--plate'), decl(rest, '--plate-line'), decl(rest, '--plate-cut')]).toEqual(['transparent', 'transparent', '0px']);
    expect(decl(rest, 'color')).toBe('var(--ghost-text, var(--hx-muted))');
    // A host can name its own hover and pressed plate (a message's Copy); else the kit's.
    const hover = rule(button, `${FRAMELESS}[data-hovered]`);
    expect([decl(hover, '--plate'), decl(hover, '--plate-line'), decl(hover, 'color')]).toEqual(['var(--words-plate-hover, var(--hx-btn-plate))', 'transparent', 'var(--ghost-text, var(--hx-ink))']);
    const press = rule(button, `${FRAMELESS}[data-pressed]`);
    expect([decl(press, '--plate'), decl(press, '--plate-line'), decl(press, 'color')]).toEqual(['var(--words-plate-press, var(--hx-btn-plate-hover))', 'transparent', 'var(--ghost-text, var(--hx-ink))']);
    // It paints through the plate properties like every button: no background or border of its own.
    for (const body of [rest, hover, press]) expect(body).not.toMatch(/background|border/);
    // A three-dot, a toolbar control and a strip button keep their plate: the frameless rules leave them out.
    expect(button.match(/\.iconOnly\.ghost[^{]*/g)!.every((sel) => sel.startsWith(FRAMELESS))).toBe(true);
    // A toggled frameless button shows the selected wash with no frame, in a rule after the frameless ones and heavier.
    const toggled = rule(button, `${FRAMELESS}.pressed`);
    expect([decl(toggled, '--plate'), decl(toggled, '--plate-line')]).toEqual(['var(--hx-selected)', 'transparent']);
    expect(button.indexOf(`${FRAMELESS}.pressed`)).toBeGreaterThan(button.indexOf(`${FRAMELESS}[data-pressed]`));
    // A toggled framed icon button takes the opaque pressed step (a see-through plate would show the frame layer).
    const framed = rule(button, '.button.iconOnly.pressed');
    expect([decl(framed, '--plate'), decl(framed, '--plate-line')]).toEqual(['var(--hx-btn-plate-press)', 'var(--hx-btn-line-hover)']);
  });

  it('the tokens: #fff plate, #878383 line, #f4f3f3 hover, #1c1a1a text in light; the dark plate set; no ghost-only plate token', () => {
    const light = rule(tokens, ':root');
    const dark = rule(tokens, ':root[data-hx-theme="dark"]');
    expect([decl(light, '--hx-btn-plate'), decl(light, '--hx-btn-line'), decl(light, '--hx-btn-plate-hover'), decl(light, '--hx-btn-text')]).toEqual(['#fff', '#878383', '#f4f3f3', '#1c1a1a']);
    expect([decl(dark, '--hx-btn-plate'), decl(dark, '--hx-btn-line'), decl(dark, '--hx-btn-plate-hover'), decl(dark, '--hx-btn-text')]).toEqual(['#383434', '#868080', '#433e3e', 'var(--hx-ink)']);
    expect(tokens).not.toMatch(/--hx-grey-plate-/);
    expect(decl(light, '--hx-ink')).toBe('#101010');
  });

  it('forced colours: a focused plate draws a Highlight outline, since the box-shadow ring is dropped (the rule every variant shares)', () => {
    const fc = media(button, '(forced-colors: active)');
    const ring = rule(fc, '.button[data-focus-visible]');
    expect(decl(ring, 'outline')).toBe('var(--bw-2) solid Highlight');
    expect(decl(ring, 'outline-offset')).toBe('var(--bw-2)');
    // The painted plate is dropped too: the border becomes a system line, so each button is still a box.
    expect(decl(rule(fc, '.button'), 'border-color')).toBe('ButtonText');
  });

  it("the top bar's Ask: open is the kit toggle (`pressed`), never a top bar rule; no top bar rule paints over a kit button", () => {
    const bar = readFileSync(join(import.meta.dirname, '..', '..', 'shell', 'TopBar.tsx'), 'utf8');
    // Both forms of the Ask control (icon below 1024 px, worded above) say open through the kit's pressed state.
    expect(bar.match(/pressed=\{ask\.isOpen\}/g)?.length).toBe(2);
    expect(topbar).not.toMatch(/askOn/);
    // A background, a border colour, a radius or a plate of its own on a kit button would erase or fake the plate.
    const onButtons = [...topbar.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\[data-words\]|\[data-variant|\[aria-pressed/.test(m[1]!));
    for (const m of onButtons) expect(m[2], m[1]!.trim()).not.toMatch(/(^|[;\s])(background(-color)?|border(-color|-radius)?|--plate(-line)?)\s*:/);
  });
});
