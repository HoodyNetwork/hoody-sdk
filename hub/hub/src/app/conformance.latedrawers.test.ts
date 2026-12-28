// A drawer or dialog whose code comes with the first press goes through the kit's lazyPanel, never through React's own `lazy`:
// that one shows the finished part 300 ms after its placeholder at the earliest, even when the file is already there. Read from
// the sources (app/conformance/lateDrawers.ts), by what each late part draws, so a new one needs no entry anywhere.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lateDrawers } from './conformance/lateDrawers';
import { webDrawn } from './conformance/termFiles';

const SRC = join(import.meta.dirname, '..');
const scan = (files: Record<string, string>): string[] => lateDrawers(new Map(Object.entries(files))).map((d) => `${d.at} ${d.brings} ${d.frame}`);
const PANEL = "import { Drawer } from '@kit';\nexport function Panel() {\n  return <Drawer isOpen title=\"x\" />;\n}\n";

describe('the scan finds a late drawer', () => {
  it('taken by its name out of the file', () => {
    expect(scan({ 'pages/x/Panel.tsx': PANEL, 'pages/x/view.tsx': "import { lazy } from 'react';\nconst Panel = lazy(() => import('./Panel').then((m) => ({ default: m.Panel })));\n" })).toEqual(['pages/x/view.tsx:2 pages/x/Panel.tsx Panel Drawer']);
  });

  it("as the file's default, under another name of `lazy`, and as React.lazy", () => {
    const file = "import { Dialog } from '@kit';\nexport default function P() {\n  if (!open) return null;\n  return <Dialog isOpen />;\n}\n";
    expect(scan({ 'pages/x/P.tsx': file, 'pages/x/a.tsx': "import { lazy as later } from 'react';\nconst P = later(() => import('./P'));\n", 'pages/x/b.tsx': "import React from 'react';\nconst P = React.lazy(() => import('./P'));\n" })).toEqual(['pages/x/a.tsx:2 pages/x/P.tsx default Dialog', 'pages/x/b.tsx:2 pages/x/P.tsx default Dialog']);
  });

  it('behind a load function, a re-export, memo, a provider and a frame of the page', () => {
    expect(scan({
      'pages/x/Frame.tsx': "import { Drawer } from '@kit';\nexport const Frame = (p: object) => <Drawer {...p} />;\n",
      'pages/x/Panel.tsx': "import { memo } from 'react';\nimport { Frame } from './Frame';\nfunction Inner() {\n  return a ? <Ctx.Provider value={1}><Frame /></Ctx.Provider> : null;\n}\nexport const Panel = memo(Inner);\n",
      'pages/x/index.ts': "export { Panel } from './Panel';\n",
      'pages/x/load.ts': "export const loadPanel = () => import('./index');\n",
      'pages/x/view.tsx': "import { lazy } from 'react';\nimport { loadPanel } from './load';\nconst Panel = lazy(() => loadPanel().then((m) => ({ default: m.Panel })));\n",
    })).toEqual(['pages/x/view.tsx:3 pages/x/index.ts Panel Drawer']);
  });

  it('beside its own question in a fragment, as the Vault export is, but not in a tab that has a dialog beside its table', () => {
    const view = "import { lazy } from 'react';\nconst P = lazy(() => import('./P'));\n";
    const part = (drawn: string): string => `import { ConfirmDialog, Drawer } from '@kit';\nexport default function P() {\n  return (\n    <>\n      ${drawn}\n    </>\n  );\n}\n`;
    expect(scan({ 'pages/x/P.tsx': part('{asks && <ConfirmDialog isOpen />}\n      <Drawer isOpen={!asks}><p>x</p></Drawer>'), 'pages/x/view.tsx': view })).toEqual(['pages/x/view.tsx:2 pages/x/P.tsx default ConfirmDialog']);
    expect(scan({ 'pages/x/P.tsx': part('<table />\n      <Drawer isOpen={open} />'), 'pages/x/view.tsx': view })).toEqual([]);
    // Home's tiles: they come with the page and draw nothing until one of them asks.
    expect(scan({ 'pages/x/P.tsx': part('{a && <Drawer isOpen />}\n      {b && <ConfirmDialog isOpen />}'), 'pages/x/view.tsx': view })).toEqual([]);
  });

  it('when the load function itself takes it by its name out of the file', () => {
    expect(scan({
      'pages/x/Panel.tsx': PANEL,
      'pages/x/view.tsx': "import { lazy } from 'react';\nconst loadPanel = () => import('./Panel').then((m) => ({ default: m.Panel }));\nconst Panel = lazy(loadPanel);\n",
    })).toEqual(['pages/x/view.tsx:3 pages/x/Panel.tsx Panel Drawer']);
  });

  it('but none in a part that stands in the page, nor one that goes through lazyPanel', () => {
    expect(scan({
      'pages/x/Panel.tsx': PANEL,
      'pages/x/Tab.tsx': "import { Panel } from './Panel';\nexport function Tab() {\n  return <section><h2>x</h2><Panel /></section>;\n}\n",
      'pages/x/view.tsx': "import { lazy } from 'react';\nimport { lazyPanel } from '@kit';\nconst Tab = lazy(() => import('./Tab').then((m) => ({ default: m.Tab })));\nconst Panel = lazyPanel(() => import('./Panel'), 'Panel');\n",
    })).toEqual([]);
  });
});

it('every drawer and dialog that comes with the first press goes through lazyPanel', () => {
  const web = webDrawn('lateDrawers', 'the terminal draws no overlay with React Aria and has no code that comes later');
  const files = new Map<string, string>();
  for (const f of readdirSync(SRC, { recursive: true }) as string[]) {
    const p = f.split(sep).join('/');
    if (/\.tsx?$/.test(p) && !/\.(?:test|spec|scenario|fixture|d)\.tsx?$/.test(p) && web(p)) files.set(p, readFileSync(join(SRC, p), 'utf8'));
  }
  expect(files.size).toBeGreaterThan(1000);
  expect(lateDrawers(files).map((d) => `${d.at}: ${d.brings} (${d.frame})`), "bring it with lazyPanel(() => import('./File'), 'Name') of the kit: it opens as soon as the code is there").toEqual([]);
}, 120_000);
