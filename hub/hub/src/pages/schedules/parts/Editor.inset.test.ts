// Vitest (source): the New schedule chooser adds no padding to the drawer body's own inset, so its choices line up with
// the drawer's title as every other drawer's content does.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it('the chooser keeps the drawer body inset: no padding of its own', () => {
  const editor = readFileSync(path.join(__dirname, 'Editor.tsx'), 'utf8');
  const picker = /const picker\s*=\s*\(\s*<Stack\b([^>]*)>([\s\S]*?)<\/Stack>/.exec(editor);
  expect(picker?.[1]?.trim()).toMatch(/^gap=\{2\}$/);
  expect(picker?.[2]).toContain('<PickCard');
  expect(picker?.[2]).not.toMatch(/\bpadding\b/);
});
