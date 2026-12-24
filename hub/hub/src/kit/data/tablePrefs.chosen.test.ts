// The shared table-prefs decoder carries the "person chose this" mark (the decoder and the terminal merge keep it, so it
// survives reloads and the other surface's writes), and tableDensity is the one order both read.
import { describe, expect, it } from 'vitest';
import { decodeTablePrefs, mergeTablePrefs, tableDensity } from './tablePrefs';

describe('chosen in the decoder', () => {
  it('keeps true marks only', () => {
    expect(decodeTablePrefs(JSON.stringify({ chosen: { density: true, columns: true } })).chosen).toEqual({ density: true, columns: true });
    expect(decodeTablePrefs(JSON.stringify({ chosen: { density: 'yes', columns: 1 } })).chosen).toBeUndefined();
    expect(decodeTablePrefs(JSON.stringify({ chosen: [true] })).chosen).toBeUndefined();
    expect(decodeTablePrefs(JSON.stringify({ chosen: null })).chosen).toBeUndefined();
    expect(decodeTablePrefs(JSON.stringify({ chosen: { density: true, other: true } })).chosen).toEqual({ density: true });
  });
  it('an entry written before the mark existed has none', () => {
    expect(decodeTablePrefs(JSON.stringify({ density: 'compact', hidden: [] })).chosen).toBeUndefined();
  });
});

describe('the merge adds marks and never drops one', () => {
  it('a columns write keeps a density mark', () => {
    const raw = JSON.stringify({ density: 'compact', chosen: { density: true } });
    expect(JSON.parse(mergeTablePrefs(raw, { hidden: ['x'], chosen: { columns: true } }))).toEqual({ density: 'compact', hidden: ['x'], chosen: { density: true, columns: true } });
  });
  it("the terminal's unmarked write keeps the web's marks", () => {
    const raw = JSON.stringify({ density: 'compact', chosen: { density: true } });
    expect(JSON.parse(mergeTablePrefs(raw, { hidden: [], shown: [], collapsed: [] })).chosen).toEqual({ density: true });
  });
  it('no mark anywhere: no chosen key', () => {
    expect('chosen' in JSON.parse(mergeTablePrefs(null, { hidden: [] }))).toBe(false);
  });
});

describe('tableDensity order', () => {
  const rows: [name: string, stored: Parameters<typeof tableDensity>[0], own: 'normal' | 'compact' | undefined, theme: 'normal' | 'compact' | undefined, page: 'normal' | 'compact' | undefined, want: string][] = [
    ['own choice beats all', { density: 'normal', chosen: { density: true } }, 'compact', 'normal', 'normal', 'compact'],
    ['marked stored beats the theme', { density: 'compact', chosen: { density: true } }, undefined, 'normal', undefined, 'compact'],
    ['the theme beats an unmarked stored', { density: 'compact' }, undefined, 'normal', undefined, 'normal'],
    ['the theme beats the page', {}, undefined, 'compact', 'normal', 'compact'],
    ['no theme: an unmarked stored beats the page (today)', { density: 'compact' }, undefined, undefined, 'normal', 'compact'],
    ['no theme, nothing stored: the page', {}, undefined, undefined, 'compact', 'compact'],
    ['nothing: normal', {}, undefined, undefined, undefined, 'normal'],
    ['a mark without a density is no choice', { chosen: { density: true } }, undefined, 'compact', undefined, 'compact'],
  ];
  for (const [name, stored, own, theme, page, want] of rows) it(name, () => expect(tableDensity(stored, own, theme, page)).toBe(want));
});
