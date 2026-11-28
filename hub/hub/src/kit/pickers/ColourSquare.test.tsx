// ColourSquare normalises its own colour (a sink never trusts its caller): a hex colour through computerColor, or a kit
// realm colour variable, reaches the style as backgroundColor; anything else (a url() that would load an image, a
// gradient, a shorthand list) draws no square and puts nothing in a style.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ColourSquare } from './ComputerPicker';

const square = (color: string | undefined) => render(<ColourSquare color={color} />).container;

describe('ColourSquare', () => {
  it.each([
    ['#3b82f6', '#3B82F6'],
    ['#abc', '#AABBCC'],
    ['226688', '#226688'],
  ])('%s draws as backgroundColor', (color, drawn) => {
    const el = square(color).querySelector<HTMLElement>('span');
    expect(el).not.toBeNull();
    expect(el!.style.backgroundColor).toBe(drawn);
    expect(el!.style.backgroundImage).toBe('');
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });

  it('a kit realm colour variable draws as given', () => {
    const el = square('var(--hx-r-teal)').querySelector<HTMLElement>('span');
    expect(el!.style.backgroundColor).toBe('var(--hx-r-teal)');
  });

  it.each([
    'url("https://attacker.example/b")',
    'url(https://attacker.example/b) #fff',
    '#fff url(https://attacker.example/b)',
    'linear-gradient(red, blue)',
    'red',
    'var(--other)',
    'var(--hx-r-teal), url(x)',
    '',
    undefined,
  ])('%j draws nothing', (color) => {
    const c = square(color);
    expect(c.innerHTML).toBe('');
  });
});
