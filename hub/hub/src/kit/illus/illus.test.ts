// Vitest: every illustration stands by its numbers. The width and height beside the files (frames.ts) are what the files hold, so none is
// squeezed; light and dark are in the one file, in the Hub's own colours, and nothing in it is fetched, runs or can be read.
import { describe, expect, it } from 'vitest';
import { FRAMES } from './frames';

const files = import.meta.glob('./*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const nameOf = (path: string) => path.replace(/^.*\/|\.svg$/g, '');

describe('the illustrations', () => {
  it('have their numbers, and no other', () => {
    expect(Object.keys(files).map(nameOf).sort()).toEqual(Object.keys(FRAMES).sort());
  });

  it.each(Object.entries(files))('%s: its frame, both themes, nothing foreign, under 40 KB', (path, svg) => {
    const [w, h] = FRAMES[nameOf(path) as keyof typeof FRAMES];
    const box = /viewBox='[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)'/.exec(svg)!;
    expect(Math.abs(Number(box[1]) - w)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(Number(box[2]) - h)).toBeLessThanOrEqual(0.5);
    expect(svg).toContain('@media(prefers-color-scheme:dark)');
    // A drawing may repeat a part of its own (`<use href='#…'>`), never point outside its file.
    expect(svg).not.toMatch(/<(script|text|image|foreignObject|title)|href(?!='#)|url\((?!#)|\{c\d/);
    expect(svg.length).toBeLessThan(40 * 1024);
  });

  it('no two are the same drawing', () => {
    expect(new Set(Object.values(files)).size).toBe(Object.keys(files).length);
  });
});
