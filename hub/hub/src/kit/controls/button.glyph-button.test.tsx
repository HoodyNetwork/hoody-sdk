// The button label and trailing glyph share one hit area on both themes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { line } from '../pro/signs/hand/line';
import { Button, LinkButton } from './Button';

const read = (f: string) => readFileSync(join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = read('Button.module.css');
const tokens = read('../tokens.css');
/** The first rule whose selector list starts a line as `sel`, from its selector to its closing brace. */
function block(src: string, sel: string): string {
  const i = src.indexOf(`\n${sel} {`);
  expect(i, sel).toBeGreaterThanOrEqual(0);
  return src.slice(i, src.indexOf('}', i));
}
/** The :root block of the light theme, and of the dark one. */
const light = tokens.slice(tokens.indexOf(':root {'), tokens.indexOf(':root[data-hx-theme="dark"] {'));
const dark = block(tokens, ':root[data-hx-theme="dark"]');
const glyph = (el: HTMLElement) => el.querySelector(':scope > [data-glyph-mark] path')?.getAttribute('d');
/** The plus of the Hub's own hand: one line, so its glyph has one path. */
const PLUS = line.plus!.slice(line.plus!.indexOf(':') + 1);

describe('the glyph button', () => {
  it('a small secondary and a small primary carry the glyph; the label is still the name', () => {
    render(
      <>
        <Button size="sm">Open</Button>
        <Button size="sm" variant="primary">Add funds</Button>
      </>,
    );
    for (const name of ['Open', 'Add funds']) {
      const b = screen.getByRole('button', { name });
      expect(b).toHaveAttribute('data-glyph', '');
      expect(b.querySelector(':scope > [data-glyph-mark]')).toHaveAttribute('aria-hidden', 'true');
      // The glyph comes after the label, inside the same plate.
      expect(b.lastElementChild).toBe(b.querySelector('[data-glyph-mark]'));
      expect(b.firstElementChild).toBe(b.querySelector('[data-btn-label]'));
    }
  });

  it('icon="plus" gets the plus whatever the label says, every other the arrow; the start icon is gone', () => {
    render(
      <>
        <Button variant="primary" icon="plus">New note</Button>
        <Button size="sm" icon="upload">New folder</Button>
        <Button variant="primary" icon="plus">Get a computer</Button>
        <Button>New value</Button>
        <LinkButton href="#/bots" icon="plus">Add a Bot</LinkButton>
      </>,
    );
    const note = screen.getByRole('button', { name: 'New note' });
    const get = screen.getByRole('button', { name: 'Get a computer' });
    const bot = screen.getByRole('link', { name: 'Add a Bot' });
    for (const b of [note, get, bot]) expect(glyph(b)).toBe(PLUS);
    const arrow = glyph(screen.getByRole('button', { name: 'New value' }));
    expect(arrow).not.toBe(PLUS);
    expect(glyph(screen.getByRole('button', { name: 'New folder' }))).toBe(arrow);
    // The glyph is the one mark: no start icon before the label or inside it.
    for (const b of [note, get, bot]) {
      expect(b.querySelector('[data-btn-label] svg')).toBeNull();
      expect(b.querySelectorAll('svg')).toHaveLength(1);
      expect(b.firstElementChild).toBe(b.querySelector('[data-btn-label]'));
    }
  });

  it('one label in twelve languages: the same glyph in each', () => {
    const words = import.meta.glob<Record<string, string>>('../agent/states/AgentStates.strings.*.json', { eager: true, import: 'default' });
    const labels = Object.values(words).map((w) => w['st.newChat']!);
    expect(labels).toHaveLength(12);
    expect(new Set(labels).size, 'they are translations, not twelve times the English').toBeGreaterThan(8);
    const { container } = render(<>{labels.map((l, i) => <Button key={i} icon="plus">{l}</Button>)}{labels.map((l, i) => <Button key={`n${i}`}>{l}</Button>)}</>);
    const drawn = [...container.querySelectorAll('button')].map((b) => glyph(b));
    expect(drawn.slice(0, 12)).toEqual(labels.map(() => PLUS));
    expect(new Set(drawn.slice(12)).size, 'without the icon each has the arrow').toBe(1);
    expect(drawn[12]).not.toBe(PLUS);
  });

  it('a page-chosen glyph and an end icon twin still win over the arrow', () => {
    render(
      <>
        <Button chipIcon="plus">Add</Button>
        <LinkButton href="https://example.invalid/" iconEnd="external">Docs</LinkButton>
        <LinkButton href="https://example.invalid/new" icon="plus" iconEnd="external">New app</LinkButton>
        <LinkButton href="https://example.invalid/tab" iconEnd="external">New tab</LinkButton>
        <Button icon="plus" chipIcon="down">New export</Button>
      </>,
    );
    expect(glyph(screen.getByRole('button', { name: 'New export' })), 'a glyph set by the page comes before the plus').not.toBe(PLUS);
    expect(glyph(screen.getByRole('button', { name: 'Add' }))).toBe(PLUS);
    expect(glyph(screen.getByRole('link', { name: 'New app' })), 'the plus comes before an end icon twin').toBe(PLUS);
    expect(glyph(screen.getByRole('link', { name: 'New tab' })), 'the words "New …" do not ask for it').toBe(glyph(screen.getByRole('link', { name: 'Docs' })));
    expect(glyph(screen.getByRole('link', { name: 'Docs' }))).not.toBe(glyph(screen.getByRole('button', { name: 'Add' })));
  });

  it('secondary uses the shared plate, frame and state colours', () => {
    // It restates only its ink: the plate, its line and its states are the family's base rules.
    const b = block(css, '.secondary,\n.row');
    expect(b).toMatch(/color:\s*var\(--hx-btn-text\);/);
    expect(b).not.toMatch(/--plate|background|border/);
    expect(css).not.toMatch(/\.secondary\[data-(hovered|pressed)\]/);
    const base = block(css, '.button');
    expect(base).toMatch(/--plate:\s*var\(--hx-btn-plate\);/);
    expect(base).toMatch(/--plate-line:\s*var\(--hx-btn-line\);/);
    const hover = block(css, '.button[data-hovered]');
    expect(hover).toMatch(/--plate:\s*var\(--hx-btn-plate-hover\);/);
    expect(hover).toMatch(/--plate-line:\s*var\(--hx-btn-line-hover\);/);
    for (const [name, value] of [['plate', '#fff'], ['plate-hover', '#f4f3f3'], ['plate-press', '#e9e8e8'], ['line', '#878383'], ['line-hover', '#101010'], ['text', '#1c1a1a']] as const)
      expect(light, name).toMatch(new RegExp(`--hx-btn-${name}:\\s*${value};`));
    for (const [name, value] of [['plate', '#383434'], ['plate-hover', '#433e3e'], ['plate-press', '#4b4545'], ['line', '#868080'], ['line-hover', '#b7b1b1'], ['text', 'var\\(--hx-ink\\)']] as const)
      expect(dark, name).toMatch(new RegExp(`--hx-btn-${name}:\\s*${value};`));
  });

  it('every md and sm button pads 14 px each side; the glyph sits 8 px after the label in a 12 px box', () => {
    expect(tokens).toMatch(/--btn-pad:\s*calc\(var\(--sp-3\) \+ var\(--sp-half\)\);/);
    expect(block(css, '.button')).toMatch(/padding-inline:\s*var\(--btn-pad\);/);
    // sm keeps the family's padding: only its height and cut differ. There is no smaller padding token.
    expect(block(css, '.sm')).not.toMatch(/padding/);
    expect(tokens).not.toMatch(/--btn-pad-sm\b/);
    expect(tokens).toMatch(/--btn-glyph-gap:\s*var\(--sp-2\);/);
    expect(tokens).toMatch(/--btn-glyph:\s*12px;/);
    expect(tokens).toMatch(/--btn-gap:\s*var\(--gap-dot\);/);
    expect(block(css, '.glyph')).toMatch(/margin-inline-start:\s*calc\(var\(--btn-glyph-gap\) - var\(--btn-gap\)\);/);
    expect(block(css, '.glyph')).toMatch(/inline-size:\s*var\(--btn-glyph\);/);
  });

  it('the label: 13 px body type with normal tracking on every button', () => {
    expect(tokens).toMatch(/--btn-tracking:\s*normal;/);
    const base = block(css, '.button');
    expect(base).toMatch(/letter-spacing:\s*var\(--btn-tracking\);/);
    expect(base).toMatch(/font-family:\s*var\(--font-text\);/);
    expect(base).toMatch(/font-size:\s*var\(--fs-md\);/);
    expect(base).toMatch(/text-transform:\s*none;/);
    expect(tokens).toMatch(/--fs-md:\s*13px;/);
  });
});
