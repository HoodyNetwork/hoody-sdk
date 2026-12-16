// Vitest: the realm colour swatches on a web page draw the drawn theme's own palette token (--hx-r-<colour>,
// kit/tokens.css): pink is #c2298a in the light theme and #f062a0 in the dark one. jsdom loads no stylesheet, so the
// test sets the two themes' pink on the root and switches the theme attribute.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@app/testing';
import { ColourPicker } from './parts/ColourPicker';

const swatch = (name: string) => screen.getByRole('button', { name }).querySelector('[data-computer-color]')?.getAttribute('data-computer-color');
const root = document.documentElement;

describe('ColourPicker swatches', () => {
  afterEach(() => { cleanup(); root.removeAttribute('data-hx-theme'); root.style.removeProperty('--hx-r-pink'); });

  it('pink follows the theme token: the light value in light, the dark value in dark', async () => {
    root.setAttribute('data-hx-theme', 'light');
    root.style.setProperty('--hx-r-pink', '#c2298a');
    render(<ColourPicker label="Colour" value="pink" onChange={() => {}} labelOf={(c) => c} />);
    expect(swatch('pink')).toBe('#C2298A');
    await act(async () => {
      root.style.setProperty('--hx-r-pink', '#f062a0');
      root.setAttribute('data-hx-theme', 'dark');
    });
    expect(swatch('pink')).toBe('#F062A0');
    expect(screen.getByRole('button', { name: 'pink' })).toHaveAttribute('aria-pressed', 'true');
  });
});
