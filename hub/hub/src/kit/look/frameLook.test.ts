// @vitest-environment node
// The look a program in a frame gets: from the real stylesheets, in every look, light and dark, all seven values stand
// and what the program writes with them reads.
import { describe, expect, it } from 'vitest';
import { LOOK_NAMES, tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { colourOf, ratio } from '../theme/colour';
import { frameLook, frameLookWord, withFrameLook, type FrameLook } from './frameLook';

const MODES: readonly Mode[] = ['light', 'dark'];
/** A token as the browser hands it out: every var() in it followed. */
function reader(look: string, mode: Mode, change: Record<string, string> = {}) {
  const map = new Map([...tokenMap(look, mode), ...Object.entries(change)]);
  const read = (token: string): string => {
    let value = map.get(token) ?? '';
    for (let i = 0; i < 20 && value.includes('var('); i++) value = value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => map.get(name) ?? '');
    return value;
  };
  return read;
}
const rgb = (hex: string) => colourOf(new Map(), hex, hex);

describe('the look for a frame', () => {
  it.each(LOOK_NAMES.flatMap((look) => MODES.map((mode) => [look, mode] as const)))('%s, %s: seven whole values that read', (name, mode) => {
    const look = frameLook(reader(name, mode), mode);
    expect(look).not.toBeNull();
    const { corner, ...colours } = look as FrameLook;
    for (const [what, value] of Object.entries(colours)) expect(value, what).toMatch(/^#[0-9a-f]{6}$/);
    expect(Number.isInteger(corner) && corner >= 0 && corner <= 24).toBe(true);
    for (const ground of [colours.ground, colours.card]) {
      expect(ratio(rgb(colours.text), rgb(ground))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(rgb(colours.accent), rgb(ground))).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(rgb(colours.onAccent), rgb(colours.accent))).toBeGreaterThanOrEqual(4.5);
  });

  it('a see-through line is worked out as it is seen on the card', () => {
    expect(frameLook(reader('studio', 'light', { '--hx-card': '#ffffff', '--hx-line': 'rgb(0 0 0 / 20%)' }), 'light')?.line).toBe('#cccccc');
  });

  it('a stylesheet without the space behind a var(), where the browser writes a comment: the value is the same', () => {
    // The corner is set in both, so the case does not hang on the look's own corner.
    const source = frameLook(reader('objects', 'dark', { '--hx-line': 'color-mix(in srgb, #e5e7ea 12%, transparent)', '--r-1': '9px' }), 'dark');
    expect(source).not.toBeNull();
    expect(frameLook(reader('objects', 'dark', { '--hx-line': 'color-mix(in srgb,#e5e7ea/**/12%,transparent)', '--r-1': '/**/9px' }), 'dark')).toEqual(source);
  });

  it('one value that cannot be read, or a see-through ground: none at all', () => {
    expect(frameLook(reader('studio', 'light', { '--hx-link': 'linear-gradient(red, blue)' }), 'light')).toBeNull();
    expect(frameLook(reader('studio', 'light', { '--hx-bg': 'rgb(0 0 0 / 50%)' }), 'light')).toBeNull();
    expect(frameLook(reader('studio', 'light', { '--r-1': '50%' }), 'light')).toBeNull();
    expect(frameLook(() => '', 'light')).toBeNull();
  });

  it('stands in an address as one word; without a look the address stays as it was', () => {
    const look: FrameLook = { ground: '#f4f7f8', card: '#ffffff', text: '#141413', line: '#e3e3e3', accent: '#0f5f6e', onAccent: '#ffffff', corner: 9 };
    expect(frameLookWord(look)).toBe('f4f7f8.ffffff.141413.e3e3e3.0f5f6e.ffffff.9');
    expect(withFrameLook('https://a.test/n?head=outside', look, 'light')).toBe('https://a.test/n?head=outside&colorScheme=light&look=f4f7f8.ffffff.141413.e3e3e3.0f5f6e.ffffff.9');
    expect(withFrameLook('https://a.test/n', null, 'light')).toBe('https://a.test/n');
  });
});
