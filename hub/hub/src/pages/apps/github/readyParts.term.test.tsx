// readyParts.tsx: Ready's facts and block actions, one copy for both siblings. The terminal copy had drifted: it linked
// a library program's homepage as given, where the web keeps only a plain https site (library.ts homepageOf).
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { makeT } from '@kit/strings';
import strings from '../strings.en.json';
import type { LibraryProgram } from './library';
import { readyFacts } from './readyParts';

const t = makeT(strings) as never;
const repo = { owner: 'acme', name: 'tool' } as never;
const prog = (homepage: string | null): LibraryProgram => ({ name: 'Tool', tagline: 'x', why: 'y', kind: 'web', port: 8080, stack: 'Node', license: 'MIT', tags: [], homepage } as unknown as LibraryProgram);
const site = (facts: { label: string; url?: string }[]) => facts.find((f) => f.label === strings['gh.ready.site'])?.url;

test('the project site is a plain https address only', () => {
  expect(site(readyFacts(t, repo, prog('https://tool.example/')).facts as never)).toBe('https://tool.example/');
  for (const bad of ['http://tool.example/', 'https://user:pw@tool.example/', 'javascript:alert(1)']) {
    expect(site(readyFacts(t, repo, prog(bad)).facts as never), bad).toBeUndefined();
  }
  const pasted = readyFacts(t, repo, undefined);
  expect(pasted.shownRepo).toBe('acme/tool');
  expect(pasted.facts.map((f) => f.label)).toEqual([strings['gh.ready.repository']]);
});

test('both Ready siblings take the facts and the block actions from readyParts.tsx', () => {
  for (const f of ['Ready.tsx', 'Ready.term.tsx']) {
    const src = fs.readFileSync(path.join(import.meta.dir, f), 'utf8');
    expect(src, f).toContain('readyFacts(t, repo, program)');
    expect(src, f).toContain("export { BlockActions } from './readyParts';");
    expect(src, f).not.toMatch(/program\.homepage|const opensAs|function BlockActions|BlockActions: typeof/);
  }
});
