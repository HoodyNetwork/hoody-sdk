// Check the segmented track, selected thumb and radio semantics in both themes.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

const KIT = path.join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(path.join(KIT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector list is exactly `sel`. */
function rule(file: string, sel: string): Map<string, string> | null {
  for (const m of read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if ((m[1] ?? '').replace(/\s+/g, ' ').trim() !== sel) continue;
    const out = new Map<string, string>();
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
    }
    return out;
  }
  return null;
}
const SEG = 'controls/SegmentedControl.module.css';
const root = rule('tokens.css', ':root');
const dark = rule('tokens.css', ':root[data-hx-theme="dark"]');

describe('toggle tokens', () => {
  it('light uses a grey track with a raised white thumb', () => {
    expect(root?.get('--hx-input-bg')).toBe('#fff');
    expect(root?.get('--hx-field-bg')).toBe('var(--hx-input-bg)');
    expect(root?.get('--hx-field-line')).toBe('#787575');
    expect(root?.get('--hx-tog-track')).toBe('#e8e6e6');
    expect(root?.get('--hx-tog-line')).toBe('var(--hx-panel-line)');
    expect(root?.get('--hx-tog-thumb')).toBe('#fff');
    expect(root?.get('--hx-frame')).toBe('#101010');
    expect(root?.get('--hx-tog-ink')).toBe('var(--hx-ink)');
    expect(root?.get('--hx-dim')).toBe('var(--hx-muted)');
    expect(root?.get('--hx-tog-text')).toBe('var(--hx-dim)');
    expect([root?.get('--tog-h-default'), root?.get('--tog-pad'), root?.get('--tog-gap')]).toEqual(['calc(var(--ctl-h) - 2 * (var(--tog-pad) + var(--bw)))', '3px', '7px']);
    expect(root?.get('--sh-tog')).toBe('0 1px 0 rgb(16 16 16 / 12%)');
  });
  it('dark: a sunken track, a raised thumb, ink and muted text', () => {
    expect(dark?.get('--hx-tog-track')).toBe('var(--hx-bg)');
    expect(dark?.get('--hx-tog-line')).toBe('var(--hx-panel-line)');
    expect(dark?.get('--hx-input-bg')).toBe('#201d1d');
    expect(dark?.get('--hx-tog-thumb')).toBe('#403c3c');
    expect(dark?.get('--hx-tog-ink')).toBe('var(--hx-ink)');
    expect(dark?.get('--hx-dim')).toBe('var(--hx-muted-text)');
    expect(dark?.get('--hx-tog-text')).toBe('var(--hx-dim)');
  });
});

describe('the look', () => {
  it('the track: 3 px padding, 2 px gap, 1 px frame, neutral fill, no fixed height at any size', () => {
    const t = rule(SEG, '.track');
    expect(t?.get('padding-inline')).toBe('var(--tog-pad)');
    expect(t?.get('gap')).toBe('var(--sp-half)');
    expect(t?.get('border')).toBe('var(--bw) solid var(--hx-tog-line)');
    expect(t?.get('background')).toBe('var(--hx-tog-track)');
    expect(t?.get('border-radius')).toBe('var(--tog-radius)');
    expect(t?.has('height')).toBe(false);
    expect(rule(SEG, '.md')).toBeNull();
    expect(rule(SEG, '.lg')).toBeNull();
  });
  it('an option: toolbar height, 12 px sides, 7 px icon gap, no fill or frame, the text grey, body labels', () => {
    const o = rule(SEG, '.segment');
    expect(o?.get('height')).toBe('var(--tb-ctl-h)');
    expect(o?.get('padding-inline')).toBe('var(--seg-pad-inline)');
    expect(o?.get('gap')).toBe('var(--tog-gap)');
    expect(o?.get('border')).toBe('var(--bw) solid transparent');
    expect(o?.get('background')).toBe('transparent');
    // The track's corner less the inset (the track's --segment-inner-r): square in the default look, concentric in a
    // look that rounds the track (kit/corners.conformance.test.tsx).
    expect(o?.get('border-radius')).toBe('var(--segment-inner-r)');
    expect(o?.get('color')).toBe('var(--hx-tog-text)');
    expect(o?.get('font-family')).toBe('var(--font-text)');
    expect(o?.get('font-size')).toBe('var(--fs-md)');
    expect(o?.get('font-weight')).toBe('var(--fw-medium)');
    expect(o?.get('letter-spacing')).toBe('normal');
    expect(root?.get('--tracking-label')).toBe('0.06em');
    expect(o?.get('text-transform')).toBe('none');
  });
  it('hover turns the text ink (never on an option that is off); the current option is the thumb with a strong frame and a shadow', () => {
    expect(rule(SEG, '.segment[data-hovered]:not([data-disabled]), .segment[data-pressed]:not([data-disabled])')?.get('color')).toBe('var(--hx-tog-ink)');
    const c = rule(SEG, '.segment[data-selected]');
    expect(c?.get('background')).toBe('var(--hx-tog-thumb)');
    expect(c?.get('border-color')).toBe('var(--hx-tog-on-line)');
    expect(c?.get('color')).toBe('var(--hx-tog-ink)');
    expect(c?.get('box-shadow')).toBe('var(--sh-tog)');
  });
  it('a count is part of its label: the option\'s colour (idle, hovered, current) and its body text', () => {
    const k = rule(SEG, '.count');
    expect(k?.get('color')).toBe('inherit');
    expect(k?.get('font')).toBe('inherit');
  });
  it('focus: the kit ring, no outline', () => {
    const f = rule(SEG, '.segment[data-focus-visible]');
    expect(f?.get('box-shadow')).toBe('var(--focus-ring)');
    expect(f?.get('outline')).toBe('none');
  });
});

describe('a11y unchanged', () => {
  it('a radiogroup named by its label, radios named by their labels, the current one checked', () => {
    render(<SegmentedControl label="View" items={[{ id: 'a', label: 'Cards' }, { id: 'b', label: 'List', count: 3 }]} value="b" onChange={() => undefined} />);
    const g = screen.getByRole('radiogroup', { name: 'View' });
    expect(g).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Cards' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true');
  });
});
