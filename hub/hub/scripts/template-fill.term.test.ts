// template-fill.ts, the one fill of hub:new-page and check-templates.ts: any title survives exactly, in JSON and in code.
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { fillTemplate } from './template-fill';

const TITLES = ['Data \\ Operations', 'Say "hi"', "It's `fine` ${x}", 'Tab\there\nline\u0001', 'A $& B $$ C $1 $`', '__ID__ and __PASCAL__', 'Line\u2028sep\u2029para'];

test('every template strings file parses after the fill and holds the exact title', () => {
  for (const t of fs.readdirSync(path.join(import.meta.dir, '..', 'templates'))) {
    const text = fs.readFileSync(path.join(import.meta.dir, '..', 'templates', t, 'strings.en.json'), 'utf8');
    for (const title of TITLES) {
      const s = JSON.parse(fillTemplate(text, 'strings.en.json', { id: 'my-page', title, pascal: 'MyPage' })) as Record<string, string>;
      expect(s.title, `${t}: ${title}`).toBe(title);
    }
  }
});

test('in code the title is string content of either quote kind; id and pascal fill in one pass', () => {
  for (const title of TITLES) {
    const code = fillTemplate("const a = '__TITLE__'; const b = \"__TITLE__\"; const c = `__TITLE__`;", 'x.ts', { id: 'i', title, pascal: 'P' });
    const r = new Function(`${code}; return [a, b, c];`)() as string[];
    expect(r).toEqual([title, title, title]);
  }
  expect(fillTemplate('__ID__ __PASCAL__ __TITLE__', 'x.json', { id: '$&', title: 'T', pascal: '$1' })).toBe('$& $1 T');
});

test('U+2028 and U+2029 are written as escapes, never raw, and still decode to the exact title', () => {
  const title = 'a\u2028b\u2029c';
  for (const file of ['strings.en.json', 'view.tsx']) {
    const out = fillTemplate(file.endsWith('.json') ? '{"title": "__TITLE__"}' : "export const t = '__TITLE__';", file, { id: 'i', title, pascal: 'P' });
    expect(out, file).not.toMatch(/[\u2028\u2029]/);
    expect(out, file).toContain('\\u2028');
    const back = file.endsWith('.json') ? (JSON.parse(out) as { title: string }).title : (new Function(`${out.replace('export ', '')}; return t;`)() as string);
    expect(back, file).toBe(title);
  }
});

test('the terminal template proof fills through fillTemplate, never its own replaceAll', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'term', 'template-proof.ts'), 'utf8');
  expect(src).toContain("from '../template-fill'");
  expect(src).toMatch(/fillTemplate\(t, file, /);
  expect(src).not.toMatch(/replaceAll\('__(ID|TITLE|PASCAL)__'/);
});
