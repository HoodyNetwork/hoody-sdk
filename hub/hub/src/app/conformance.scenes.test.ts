// The rule for scenes (HUB-GUIDE.md "Drawings and scenes"): at most 16 KB each and 256 KB together, in their page's folder,
// imported by that page only, and loaded after its words with their place kept free. The scan is conformance/sceneScan.ts;
// the places in the finished build are scripts/build-drawings.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENE_MAX, SCENES_MAX, sceneProblems } from './conformance/sceneScan';

const SRC = join(import.meta.dirname, '..');

/** A small Hub whose page `bots` shows one scene as the rule wants it. */
const GOOD: Readonly<Record<string, string>> = {
  'pages/bots/page.ts': "export const page = definePage({\n  load: () => import('./view'),\n});",
  'pages/bots/view.tsx': "import { lazyPanel } from '@kit';\nconst Ready = lazyPanel(() => import('./ready/Ready'), 'Ready', { fallback: <Space /> });\nexport default function View() { return <Ready />; }",
  'pages/bots/ready/Ready.tsx': "import { ROOMS } from './rooms.scene';\nexport function Ready() { return ROOMS; }",
  'pages/bots/ready/rooms.scene.ts': 'export const ROOMS = [];',
  'pages/home/page.ts': "export const page = definePage({\n  load: () => import('./view'),\n});",
  'pages/home/view.tsx': 'export default function View() { return null; }',
};
const problems = (change: Readonly<Record<string, string>> = {}) => sceneProblems(new Map(Object.entries({ ...GOOD, ...change })));

describe('scenes', () => {
  it('every scene of the Hub keeps the rule', () => {
    const sources = new Map(
      readdirSync(SRC, { recursive: true, encoding: 'utf8' })
        .map((f) => f.split(sep).join('/'))
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => [f, readFileSync(join(SRC, f), 'utf8')] as const),
    );
    expect(sources.has('pages/home/page.ts')).toBe(true);
    expect(sceneProblems(sources)).toEqual([]);
  });

  it('the sample keeps it', () => {
    expect(problems()).toEqual([]);
  });

  it('a scene over 16 KB, and more than 256 KB of them together', () => {
    const full = (n: number) => 'x'.repeat(n);
    expect(problems({ 'pages/bots/ready/rooms.scene.ts': full(SCENE_MAX) })).toEqual([]);
    expect(problems({ 'pages/bots/ready/rooms.scene.ts': full(SCENE_MAX + 1) })).toEqual([`pages/bots/ready/rooms.scene.ts: ${SCENE_MAX + 1} characters, over ${SCENE_MAX}`]);
    const many = Object.fromEntries(Array.from({ length: SCENES_MAX / SCENE_MAX }, (_, i) => [`pages/bots/ready/more${i}.scene.ts`, full(SCENE_MAX)]));
    expect(problems(many)).toEqual([expect.stringMatching(/^all scenes together: /)]);
  });

  it('a scene outside a page, and one that another page or the shell imports, at once or on demand', () => {
    expect(problems({ 'kit/drawings/big.scene.ts': '' })).toEqual(['kit/drawings/big.scene.ts: a scene stands in the folder of its page']);
    for (const from of ['pages/home/view.tsx', 'shell/AppShell.tsx']) {
      const up = from.startsWith('pages/') ? '../bots' : '../pages/bots';
      const line = `${from} imports pages/bots/ready/rooms.scene.ts: only its own page does`;
      expect(problems({ [from]: `import { ROOMS } from '${up}/ready/rooms.scene';` })).toContain(line);
      expect(problems({ [from]: `export { ROOMS } from '${up}/ready/rooms.scene';` })).toContain(line);
      expect(problems({ [from]: `const Rooms = lazyPanel(() => import('${up}/ready/rooms.scene'), 'Rooms', { fallback: <i /> });` })).toContain(line);
      expect(problems({ [from]: `import type { Room } from '${up}/ready/rooms.scene';` })).toEqual([]);
    }
  });

  it('a page that brings a scene with its own view, also through another file', () => {
    const line = 'pages/bots/page.ts opens with pages/bots/view.tsx, which brings a scene along: load it with a lazyPanel, the words first';
    expect(problems({ 'pages/bots/view.tsx': "import { ROOMS } from './ready/rooms.scene';" })).toEqual([line]);
    expect(problems({ 'pages/bots/view.tsx': "import { Ready } from './ready/Ready';" })).toEqual([line]);
  });

  it('a scene without a place kept for it', () => {
    const line = 'pages/bots/view.tsx loads pages/bots/ready/Ready.tsx, which brings a scene, without a lazyPanel whose `fallback` keeps its place';
    expect(problems({ 'pages/bots/view.tsx': "const Ready = lazyPanel(() => import('./ready/Ready'), 'Ready');" })).toEqual([line]);
    expect(problems({ 'pages/bots/view.tsx': "const Ready = lazyPanel(() => import('./ready/Ready'), 'Ready', { fallback: null });" })).toEqual([line]);
    expect(problems({ 'pages/bots/view.tsx': "const Ready = lazy(() => import('./ready/Ready'));" })).toEqual([line]);
  });
});
