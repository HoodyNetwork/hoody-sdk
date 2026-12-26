// A theme's own look on the page, for the whole Hub (ownLook.ts) and in one page's box (kit/theme/look/OwnLook.tsx):
// - the default Hub, Simple and a build with the designer's flag off add no sheet and leave data-hx-look alone;
// - a look with colours is drawn under its own name and leaves nothing behind; a Style picked meanwhile is drawn after;
// - a new look replaces the old in one step, under a new name (what redraws on a change of look does);
// - the page's box leaves <html> alone and shows its content only once its colours are there.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Activity } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OwnLook } from '@kit/theme/look/OwnLook';
import { HOODY_SEEDS } from '@kit/theme/derive';
import { buildFull } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { lookFromV1 } from '@kit/theme/v3/seeds';
import type { Json } from '@kit/theme/v3/walk';
import { useOwnLook } from './ownLook';
import { setOwnLook } from './prefs';
import { simpleShellTheme } from './readyTheme';
import { shellThemeOf } from './shellTheme';

const html = document.documentElement;
const look = (ground: string): Json => {
  const l = structuredClone(lookFromV1(HOODY_SEEDS)) as { colours: { light: { ground: string } } };
  l.colours.light.ground = ground;
  return l as unknown as Json;
};
const BLUE = look('#e8f0ff');
const PINK = look('#ffe8f0');

let sheets: { text: string }[] = [];
class Sheet {
  text = '';
  replaceSync(css: string) {
    this.text = css;
  }
}
beforeEach(() => {
  sheets = [];
  vi.stubGlobal('CSSStyleSheet', Sheet);
  vi.stubGlobal('__HUB_DESIGNER__', true);
  Object.defineProperty(document, 'adoptedStyleSheets', { configurable: true, get: () => sheets, set: (v: { text: string }[]) => (sheets = v) });
  setOwnLook(null);
});
afterEach(() => {
  cleanup();
  delete (document as unknown as Record<string, unknown>).adoptedStyleSheets;
  vi.unstubAllGlobals();
});

function Hub({ own }: { own: Json | null }) {
  useOwnLook(own);
  return null;
}

it("Simple keeps the person's Style; a document that writes its colours or names Hoody draws them", () => {
  expect(simpleShellTheme().look).toBeUndefined();
  const r = readReadyMade(canonicalText(buildFull()));
  if (!r.ok) throw new Error(r.code);
  expect(shellThemeOf({ ...r.value, look: 'account' }, true).look).toBeUndefined();
  expect(shellThemeOf({ ...r.value, look: BLUE }, true).look).toEqual(BLUE);
  expect(shellThemeOf(r.value, true).look).toEqual({ builtin: 'hoody' });
});

it('no look, or the flag off: no sheet, the same name on <html>', async () => {
  const before = html.getAttribute('data-hx-look');
  const { rerender } = render(<Hub own={null} />);
  vi.stubGlobal('__HUB_DESIGNER__', false);
  rerender(<Hub own={BLUE} />);
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(sheets).toEqual([]);
  expect(html.getAttribute('data-hx-look')).toBe(before);
});

it('the whole Hub: drawn, replaced in one step, gone without a trace', async () => {
  const before = html.getAttribute('data-hx-look');
  const { rerender, unmount } = render(<Hub own={BLUE} />);
  await waitFor(() => expect(sheets).toHaveLength(1));
  const first = html.getAttribute('data-hx-look');
  expect(first).toMatch(/^own-\d+$/);
  expect(sheets[0]!.text).toContain('--hx-bg: #e8f0ff;');
  rerender(<Hub own={PINK} />);
  expect(sheets.map((x) => x.text.includes('--hx-bg: #ffe8f0;'))).toEqual([true]);
  expect(html.getAttribute('data-hx-look')).toMatch(/^own-\d+$/);
  expect(html.getAttribute('data-hx-look')).not.toBe(first);
  unmount();
  expect(sheets).toEqual([]);
  expect(html.getAttribute('data-hx-look')).toBe(before);
});

it('one page: its box alone, and the content comes with its colours', async () => {
  const before = html.getAttribute('data-hx-look');
  const { unmount } = render(<OwnLook look={BLUE}><p>tiles</p></OwnLook>);
  const p = await screen.findByText('tiles');
  const box = p.closest('[data-hx-own-look]')!;
  expect(sheets).toHaveLength(1);
  expect(sheets[0]!.text).toContain(`[data-hx-own-look="${box.getAttribute('data-hx-own-look')}"]`);
  expect(html.getAttribute('data-hx-look')).toBe(before);
  unmount();
  expect(sheets).toEqual([]);
});

it('one page without colours of its own, or the flag off, is a plain box and adds no rule', () => {
  const { rerender } = render(<OwnLook look="account"><p>tiles</p></OwnLook>);
  for (const [flag, own] of [[true, 'account'], [true, undefined], [false, BLUE]] as const) {
    vi.stubGlobal('__HUB_DESIGNER__', flag);
    rerender(<OwnLook look={own}><p>tiles</p></OwnLook>);
    expect(screen.getByText('tiles').closest('[data-hx-own-look]')).toBeNull();
    expect(sheets).toEqual([]);
  }
});

it('a page kept behind another one takes its sheet along, and brings it back', async () => {
  const kept = (mode: 'visible' | 'hidden') => <Activity mode={mode}><OwnLook look={BLUE}><p>tiles</p></OwnLook></Activity>;
  const { rerender } = render(kept('visible'));
  await waitFor(() => expect(sheets).toHaveLength(1));
  rerender(kept('hidden'));
  await waitFor(() => expect(sheets).toEqual([]));
  rerender(kept('visible'));
  await waitFor(() => expect(sheets).toHaveLength(1));
});

it('a browser that cannot take the sheet shows the content in the usual look', async () => {
  vi.stubGlobal('CSSStyleSheet', undefined);
  render(<OwnLook look={BLUE}><p>tiles</p></OwnLook>);
  expect(await screen.findByText('tiles')).toBeTruthy();
});
