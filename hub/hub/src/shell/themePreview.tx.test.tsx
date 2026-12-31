// The theme apply seam (core/themeApply.ts) and the shell's preview (themePreview.ts):
// - before registration a preview is not live and is told 'ended'; keep answers 'failed';
// - the fake (themeApply.fake.ts) records calls and ends as the shell does;
// - in the shell: a preview draws its shell at once and its end restores the one before in the same frame (the page
//   stays mounted, the route stays); a new preview ends the old ('replaced'); end() twice tells once; an account or
//   realm change ends it ('identity'); the Reset link stays in reach and ends it ('reset');
// - a preview started on a reset load draws, and its end returns to the reset view;
// - nothing is stored while a preview draws (a preference setter does nothing; a pane or Ask width stays in memory),
//   and the reset flag is never stored; a core generation move or a computer target change ends it ('identity');
// - keep: a rejection is 'unknown' (never retried), a throw before sending 'failed'; it carries the canonical document;
// - keep on a reset load goes through the seam like any keep (the theme store saves it; the next load without the
//   field draws it);
// - a body-level element outside #root is never made inert, and the preview opens no top-layer element.
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bump, setTarget } from '@core/ctx';
import { wipe } from '@core/realm';
import { openAskDock, useAskDock } from '@kit/ask';
import { readPaneWidth, writePaneWidth } from '@kit/layouts/paneWidth';
import { referencesIn, sourcesUnder } from '@core/test/noarg-scan';
import { createFakeThemeApply } from '@core/themeApply.fake';
import { keepTheme, previewTheme, registerThemeApply, themePreviewLive, type KeepDoc, type PreviewEnd } from '@core/themeApply';
import '../app/fixtures'; // the shell reads the sample data
import { definePage, type PageManifest } from '@kit/page';
import { buildSimple, FULL_SHELL } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { __resetLoadSeams, isResetLoad } from './resetLoad';
import { installThemeApply } from './themePreview';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

/** The Ask dock's controls, read through its hook. */
const askControls: { setWidth?: (w: number | undefined) => void; close?: () => void; width?: number } = {};
function AskGrab() {
  const a = useAskDock();
  askControls.setWidth = a.setWidth;
  askControls.close = a.close;
  askControls.width = a.width;
  return null;
}

/** Simple with a sidebar that starts open on tablets: Full's starts folded, so the grid says which one is drawn. */
function simpleText() {
  const doc = JSON.parse(canonicalText(buildSimple()));
  doc.layout.shell = JSON.parse(JSON.stringify(FULL_SHELL));
  doc.layout.shell.tiers.tablet.railDefault = 'expanded';
  return canonicalText(doc);
}
function simpleDoc() {
  const r = readReadyMade(simpleText());
  if (!r.ok) throw new Error(`simple refused: ${r.code}`);
  return r.value;
}
/** What keepTheme saves: the canonical document and its normalized form (core/themeApply.ts KeepDoc). */
function keepDoc(): KeepDoc {
  return { canonical: JSON.parse(simpleText()) as KeepDoc['canonical'], normalized: simpleDoc() };
}

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? w < Number(m[2]) : w >= Number(m[2])) : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}
const storageSnapshot = () => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]);

const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: titled(name) }), status: 'ready', sensitive: false, strings: { title: name } });

async function shellAt(width = 1024) {
  setViewport(width);
  const history = createMemoryHistory({ initialEntries: ['/home'] });
  const router = buildPageRouter([page('home', 'Home')], { queryClient: new QueryClient(), history }, (pages, routed) => (
    <AppShell pages={pages} dock={null}>
      {routed}
    </AppShell>
  ));
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Home' });
  return { history };
}
const shellEl = () => document.querySelector<HTMLElement>('[data-hub-shell]')!;
const cols = () => shellEl().style.gridTemplateColumns;

const offs: Array<() => void> = [];
beforeEach(() => {
  __resetLoadSeams.set(false);
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  __resetLoadSeams.set(false);
  document.querySelectorAll('[data-test-planted]').forEach((n) => n.remove());
});

describe('the seam (core/themeApply.ts)', () => {
  it('before registration: not live, told "ended"; keep answers "failed"', async () => {
    const ended: PreviewEnd[] = [];
    const h = previewTheme(simpleDoc(), { onEnded: (w) => ended.push(w) });
    expect(h.live).toBe(false);
    expect(ended).toEqual(['ended']);
    h.end();
    expect(ended).toEqual(['ended']);
    expect(await keepTheme(keepDoc())).toBe('failed');
  });
  it('the fake: records calls, one preview at a time ("replaced"), end() twice tells once, keep "kept" ends it', async () => {
    const fake = createFakeThemeApply();
    offs.push(registerThemeApply(fake.impl));
    const a: PreviewEnd[] = [];
    const b: PreviewEnd[] = [];
    const ha = previewTheme(simpleDoc(), { onEnded: (w) => a.push(w) });
    expect(ha.live).toBe(true);
    const hb = previewTheme(simpleDoc(), { onEnded: (w) => b.push(w) });
    expect(a).toEqual(['replaced']);
    expect(ha.live).toBe(false);
    expect(await keepTheme(keepDoc())).toBe('kept');
    expect(b).toEqual(['kept']);
    hb.end();
    hb.end();
    expect(b).toEqual(['kept']);
    expect(fake.calls.map((c) => c.kind)).toEqual(['preview', 'preview', 'ended', 'keep', 'ended']);
  });
  it('a rejected keep (the save may have happened) is "unknown"; a throw before anything is sent is "failed"', async () => {
    const off = registerThemeApply({ preview: () => ({ end() {}, live: false }), keep: () => Promise.reject(new Error('x')) });
    expect(await keepTheme(keepDoc())).toBe('unknown');
    off();
    offs.push(registerThemeApply({ preview: () => ({ end() {}, live: false }), keep: () => { throw new Error('before send'); } }));
    expect(await keepTheme(keepDoc())).toBe('failed');
  });
  it('the keep carries the canonical document (what is stored) beside the normalized one', async () => {
    const fake = createFakeThemeApply();
    offs.push(registerThemeApply(fake.impl));
    const d = keepDoc();
    await keepTheme(d);
    const call = fake.calls.find((c) => c.kind === 'keep');
    expect(call && call.kind === 'keep' && canonicalText(call.doc.canonical)).toBe(simpleText());
  });
  it('only the shell registers an implementation (core/themeApply.ts declares it, shell/themePreview.ts calls it)', () => {
    const src = join(import.meta.dirname, '..');
    const OWNERS = new Set(['core/themeApply.ts', 'shell/themePreview.ts']);
    const named = sourcesUnder(src)
      .map((f) => relative(src, f).split(sep).join('/'))
      .filter((rel) => !OWNERS.has(rel) && referencesIn(readFileSync(join(src, rel), 'utf8'), 'registerThemeApply', rel) > 0);
    expect(named).toEqual([]);
  }, 120_000);
});

describe('the shell preview (shell/themePreview.ts)', () => {
  it('draws at once; its end restores the shell before in the same frame; the page stays mounted and the route stays', async () => {
    offs.push(installThemeApply());
    const { history } = await shellAt(1024);
    const before = cols();
    const heading = screen.getByRole('heading', { level: 1, name: 'Home' });
    const ended: PreviewEnd[] = [];
    let h!: ReturnType<typeof previewTheme>;
    act(() => {
      h = previewTheme(simpleDoc(), { onEnded: (w) => ended.push(w) });
    });
    expect(h.live).toBe(true);
    expect(shellEl().hasAttribute('data-hub-preview')).toBe(true);
    expect(document.documentElement.hasAttribute('data-shell-preview')).toBe(true);
    // simple keeps the sidebar expanded on a tablet; FULL draws the rail there
    expect(cols()).toBe('var(--sidebar-w, 242px) minmax(0, 1fr) 0');
    expect(cols()).not.toBe(before);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBe(heading);
    expect(history.location.pathname).toBe('/home');
    act(() => {
      h.end();
      h.end();
    });
    expect(ended).toEqual(['ended']);
    expect(cols()).toBe(before);
    expect(shellEl().hasAttribute('data-hub-preview')).toBe(false);
    expect(document.documentElement.hasAttribute('data-shell-preview')).toBe(false);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBe(heading);
    expect(history.location.pathname).toBe('/home');
  });
  it('a new preview ends the old ("replaced"); an account or realm change ends it ("identity")', async () => {
    offs.push(installThemeApply());
    await shellAt(1024);
    const a: PreviewEnd[] = [];
    const b: PreviewEnd[] = [];
    act(() => {
      previewTheme(simpleDoc(), { onEnded: (w) => a.push(w) });
      previewTheme(simpleDoc(), { onEnded: (w) => b.push(w) });
    });
    expect(a).toEqual(['replaced']);
    expect(themePreviewLive()).toBe(true);
    act(() => wipe('switch'));
    expect(b).toEqual(['identity']);
    expect(themePreviewLive()).toBe(false);
    expect(shellEl().hasAttribute('data-hub-preview')).toBe(false);
    expect(document.documentElement.hasAttribute('data-shell-preview')).toBe(false);
  });
  it('the Reset link stays in reach while a preview draws, and ends it ("reset")', async () => {
    offs.push(installThemeApply());
    await shellAt(1024);
    expect(screen.queryByRole('link', { name: strings['reset.defaultHub'] })).toBeNull();
    const ended: PreviewEnd[] = [];
    act(() => {
      previewTheme(simpleDoc(), { onEnded: (w) => ended.push(w) });
    });
    const reset = screen.getByRole('link', { name: strings['reset.defaultHub'] });
    expect(new URL(reset.getAttribute('href')!, location.origin).searchParams.get('hub-theme')).toBe('default');
    reset.addEventListener('click', (e) => e.preventDefault()); // jsdom: no navigation
    act(() => {
      fireEvent.click(reset);
    });
    expect(ended).toEqual(['reset']);
  });
  it('on a reset load a preview started after load draws, and its end returns to the reset view', async () => {
    __resetLoadSeams.set(true);
    offs.push(installThemeApply());
    await shellAt(1024);
    const resetView = cols();
    let h!: ReturnType<typeof previewTheme>;
    act(() => {
      h = previewTheme(simpleDoc());
    });
    expect(h.live).toBe(true);
    expect(cols()).toBe('var(--sidebar-w, 242px) minmax(0, 1fr) 0');
    act(() => h.end());
    expect(cols()).toBe(resetView);
    expect(isResetLoad()).toBe(true);
  });
  it('nothing is stored while a preview draws: a preference setter does nothing; the reset flag is never stored', async () => {
    __resetLoadSeams.set(true);
    offs.push(installThemeApply());
    await shellAt(1440);
    const before = storageSnapshot();
    act(() => {
      previewTheme(simpleDoc());
    });
    const collapse = screen.queryByRole('button', { name: strings['nav.collapse'] });
    if (collapse) {
      act(() => {
        fireEvent.click(collapse);
      });
    }
    expect(storageSnapshot()).toBe(before);
    expect(storageSnapshot()).not.toContain('hub-theme');
  });
  it('a pane width or the Ask width set during a preview stays in memory only; after it, a width is stored again', async () => {
    offs.push(installThemeApply());
    await shellAt(1440);
    writePaneWidth('sidebar', 'w', 300);
    const before = storageSnapshot();
    let h!: ReturnType<typeof previewTheme>;
    act(() => {
      h = previewTheme(simpleDoc());
    });
    writePaneWidth('sidebar', 'w', 320);
    render(<AskGrab />);
    act(() => void openAskDock());
    const stored = () => (JSON.parse(localStorage.getItem('hub.v3.ask') ?? '{}') as { width?: number }).width;
    const askBefore = stored();
    act(() => askControls.setWidth?.(500));
    expect(askControls.width).toBe(500);
    expect(readPaneWidth('sidebar', 'w', { min: 200, max: 400, def: 260 })).toBe(300);
    expect(stored()).toBe(askBefore);
    act(() => h.end());
    act(() => askControls.setWidth?.(480));
    expect(stored()).toBe(480);
    writePaneWidth('sidebar', 'w', 330);
    expect(readPaneWidth('sidebar', 'w', { min: 200, max: 400, def: 260 })).toBe(330);
    expect(before).toContain('300');
    act(() => askControls.close?.());
  });
  it('a core generation move (a realm fallback) or a computer target change ends it ("identity"); the same computer does not', async () => {
    // No shell drawn: the live shell would take an unknown test computer back out of the target.
    offs.push(installThemeApply());
    const target = (c: string) => ({ project: { id: 'p1' }, container: { id: c } });
    act(() => setTarget(target('c1')));
    const a: PreviewEnd[] = [];
    act(() => void previewTheme(simpleDoc(), { onEnded: (w) => a.push(w) }));
    act(() => setTarget(target('c1')));
    expect(a).toEqual([]);
    act(() => setTarget(target('c2')));
    expect(a).toEqual(['identity']);
    const b: PreviewEnd[] = [];
    act(() => void previewTheme(simpleDoc(), { onEnded: (w) => b.push(w) }));
    act(() => void bump('fallback'));
    expect(b).toEqual(['identity']);
    act(() => setTarget(null));
  });
  it('a body-level element outside #root is never made inert; no top-layer element opens', async () => {
    offs.push(installThemeApply());
    const planted = document.createElement('div');
    planted.setAttribute('data-test-planted', '');
    document.body.appendChild(planted);
    await shellAt(1024);
    act(() => {
      previewTheme(simpleDoc());
    });
    expect(planted.inert).toBeFalsy();
    expect(planted.hasAttribute('inert')).toBe(false);
    expect(planted.getAttribute('aria-hidden')).toBeNull();
    expect(document.querySelector('dialog[open], [popover]')).toBeNull();
  });
});

describe('keep on a reset load', () => {
  it('goes through the seam like any keep (the reset flag gates nothing there); the flag is never stored', async () => {
    __resetLoadSeams.set(true);
    const fake = createFakeThemeApply();
    offs.push(registerThemeApply(fake.impl));
    const before = storageSnapshot();
    expect(await keepTheme(keepDoc())).toBe('kept');
    expect(fake.calls.map((c) => c.kind)).toEqual(['keep']);
    expect(storageSnapshot()).toBe(before);
  });
  it('the shell\'s own keep answers "failed" until the theme store exists', async () => {
    offs.push(installThemeApply());
    expect(await keepTheme(keepDoc())).toBe('failed');
  });
});
