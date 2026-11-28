// @vitest-environment node
// hub/templates (scripts/template-probe.ts lintAsPages): each template, filled in as hub:new-page fills it, is linted at
// the page path it becomes, so the page-scoped rules (restricted globals, page boundaries, retired aliases; warnings
// count) apply to it as to a scaffolded page. Here and not in a terminal test: ESLint's plugins read DOM globals the term
// fence traps (as conformance.pageboundaries.test.ts). The anatomy half is scripts/template-probe.term.test.ts.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintAsPages, probeFiles } from '../../scripts/template-probe';
import { lintMs } from './conformance/budget';

const HUB = path.resolve(__dirname, '..', '..');
const LAYOUTS = fs.readdirSync(path.join(HUB, 'templates')).filter((d) => d.startsWith('page-'));

describe('templates lint as the pages they become', () => {
  it('every template is clean', async () => {
    expect(await lintAsPages(Object.fromEntries(LAYOUTS.map((t) => [t, probeFiles(t)])))).toEqual([]);
  }, lintMs(120_000));

  it('a page-only rule fails a probe: a storage global, a retired alias (a warning counts)', async () => {
    const view = probeFiles('page-settings')['view.tsx']!;
    const leak = view.replace('export default function', "const leak = () => localStorage.getItem('x');\nexport default function");
    expect((await lintAsPages({ 'page-settings': { 'view.tsx': leak } })).some((l) => l.includes('no-restricted-globals'))).toBe(true);
    const old = view.replace('<Button tone="danger"', '<Button variant="danger"');
    expect(old).not.toBe(view);
    expect((await lintAsPages({ 'page-settings': { 'view.tsx': old } })).some((l) => l.includes('warning') && l.includes('hub/retired-alias'))).toBe(true);
  }, lintMs(120_000));

  it('the page rules run at the generated path: a new text literal in a template is refused (hub/no-text-literal)', async () => {
    const view = probeFiles('page-dashboard')['view.tsx']!;
    const literal = view.replace("header={{ title: t('title')", "header={{ title: 'Hello there'");
    expect(literal).not.toBe(view);
    expect((await lintAsPages({ 'page-dashboard': { 'view.tsx': literal } })).some((l) => l.includes('hub/no-text-literal'))).toBe(true);
    // Text in JSX is refused at the page path too.
    const jsx = view.replace('<RunningWidget />', '<RunningWidget />\n      <p>Hello there</p>');
    expect(jsx).not.toBe(view);
    expect((await lintAsPages({ 'page-dashboard': { 'view.tsx': jsx } })).some((l) => l.includes('react/jsx-no-literals'))).toBe(true);
  }, lintMs(120_000));

  it('a qualified EventSource or BroadcastChannel is refused like the bare name', async () => {
    const view = probeFiles('page-table')['view.tsx']!;
    for (const use of ["new window.EventSource('/x')", "new globalThis.BroadcastChannel('x')", "new self.EventSource('/x')"]) {
      const text = view.replace('export default function', `const leak = () => ${use};\nexport default function`);
      expect((await lintAsPages({ 'page-table': { 'view.tsx': text } })).some((l) => l.includes('no-restricted-properties')), use).toBe(true);
    }
  }, lintMs(120_000));

  it('the search rule is told as the shared e2e helpers prove it: never in the URL, a link q gone after reload', () => {
    const guide = fs.readFileSync(path.join(HUB, 'HUB-GUIDE.md'), 'utf8');
    expect(guide).not.toMatch(/keeps `\?q`|All of it lives in the URL \(`q`/);
    expect(guide).toContain('expectSearchStaysOutOfUrl');
    expect(guide).toContain('expectLinkSearchDroppedOnReload');
    for (const layout of ['page-table', 'page-list-detail']) {
      const view = fs.readFileSync(path.join(HUB, 'templates', layout, 'view.tsx'), 'utf8');
      const spec = fs.readFileSync(path.join(HUB, 'templates', layout, 'page.spec.ts'), 'utf8');
      expect(spec).toContain('expectSearchStaysOutOfUrl');
      expect(view.split('import')[0], layout).not.toMatch(/kept in the URL\s*\/*\s*\(\?q/);
      expect(view.split('import')[0], layout).toContain('the search text never');
    }
  });
});
