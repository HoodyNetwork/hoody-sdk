import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { safeName } from './names.js';
import en from './export.strings.en.json';

it('has exactly 54 nonempty strings per language and safe localized fallback names', () => {
  const folder = import.meta.dirname;
  const files = readdirSync(folder).filter(name => name.startsWith('export.strings.')).sort();
  expect(files).toEqual('ar de en es fr id it ja ko pt-BR tr zh-Hans'.split(' ').map(tag => 'export.strings.' + tag + '.json'));
  expect(Object.keys(en)).toHaveLength(54);
  for (const file of files) {
    const words: typeof en = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'));
    expect(Object.keys(words).sort(), file).toEqual(Object.keys(en).sort());
    for (const text of Object.values(words)) expect(text.trim(), file).not.toBe('');
    expect(words.utc).toBe('UTC');
    expect(words.large).toContain('ZIP');
    expect(safeName('../:*?', 80, words)).toBe(words.untitled);
    expect(safeName(words.untitled, 80)).toBe(words.untitled);
    const long = safeName('../' + words.untitled.repeat(100), 80, words);
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(80);
    expect(long).not.toMatch(/[\/\\\uFFFD]/);
  }
});
