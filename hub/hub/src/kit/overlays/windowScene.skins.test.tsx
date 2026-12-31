// drawn: the picture of a window reads the skin from <html> and an effect finds out whether the window stands alone.
// Every look keeps the picture in the head of an ordinary window: no style sheet hides it for a look, and in a skin a
// question, a danger question and a side window each draw the planet and the thing in the skin's own signs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import postcss from 'postcss';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { SKINS } from '../../shell/looks';
import { ConfirmDialog, Dialog } from './Dialog';
import { Drawer } from './Drawer';

const SRC = join(import.meta.dirname, '../..');
/** The picture's parts by their marks, and by the classes of their own two sheets. A Bot's figure (chat/Figure) keeps its hands and feet too. */
const PICTURE = /\[data-window-(?:art|land|thing|figure)\b/;
const OWN_CLASS = /\.(?:scene|planet|thing|own|figure|stand|hand)\b/;
const OWN_SHEET = /(?:Window(?:Scene|Heading)|chat\/Figure)\.module\.css$/;
const LOOK = /data-hx-(?:skin|look)\b/;
/** Only a skin draws its own sign, so a rule on that sign is a rule for a look; one that leaves it out is not. */
const OWN_SIGN = /\[data-window-thing=["']?own["']?\]/;
const SPARED = /:not\(:has\(\[data-window-thing=["']?own["']?\]\)\)/g;
const ZERO = /^0(?:px|%)?$/;

/** Whether a declaration leaves nothing to see of what it is set on. */
const gone = (prop: string, value: string): boolean =>
  ((prop === 'display' || prop === 'background' || prop === 'background-image') && value === 'none')
  || ((prop === 'visibility' || prop === 'content-visibility') && value === 'hidden')
  || (/^(?:opacity|scale|inline-size|block-size|width|height|max-inline-size|max-block-size)$/.test(prop) && ZERO.test(value))
  || (prop === 'transform' && /scale\(0\)/.test(value))
  || (prop === 'clip-path' && /inset\((?:50|100)%\)/.test(value));

/** A rule's selectors with those of the rules it is nested in. */
function whole(rule: postcss.Rule): string[] {
  let up: postcss.Node | undefined = rule.parent;
  while (up && up.type !== 'rule') up = up.parent;
  return up ? whole(up as postcss.Rule).flatMap((outer) => rule.selectors.map((sel) => `${outer} ${sel}`)) : rule.selectors;
}

/** The rules that take a window's picture away in one look only. */
function hiding(css: string, file = ''): string[] {
  const found: string[] = [];
  const picture = (sel: string) => PICTURE.test(sel) || (OWN_SHEET.test(file) && OWN_CLASS.test(sel));
  const forLook = (sel: string) => LOOK.test(sel) || OWN_SIGN.test(sel.replace(SPARED, '')) || (OWN_SHEET.test(file) && /\.own\b/.test(sel));
  postcss.parse(css).walkRules((rule) => {
    if (rule.nodes.some((d) => d.type === 'decl' && gone(d.prop, d.value.trim()))) found.push(...whole(rule).filter((sel) => forLook(sel) && picture(sel)));
  });
  return found;
}

const noop = () => undefined;
beforeEach(() => { boot(); });
afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-hx-skin'); });

describe('the picture of a window in every look', () => {
  it('finds a rule that hides it for a look, and leaves one that hides it by size', () => {
    expect(hiding(':root[data-hx-skin] [data-window-head] [data-window-art]:not(:has(b)), .x { display: none !important; }')).toHaveLength(1);
    expect(hiding('@media (height > 1px) { :root[data-hx-look="a"] [data-window-land] { opacity: 0; } }')).toHaveLength(1);
    expect(hiding(':root[data-hx-skin] { [data-window-art] { display: none; } }')).toHaveLength(1);
    expect(hiding(':global(:root[data-hx-skin="ink"]) .planet { background-image: none; }', 'kit/overlays/WindowScene.module.css')).toHaveLength(1);
    expect(hiding('[data-window-art]:has([data-window-thing="own"]) { display: none; }')).toHaveLength(1);
    expect(hiding(':global(:root[data-hx-skin]) .figure > path:not(:last-child) { display: none; }', 'kit/chat/Figure.module.css')).toHaveLength(1);
    expect(hiding(':global(:root[data-hx-skin]) .hand { display: none; }', 'kit/chat/Figure.module.css')).toHaveLength(1);
    expect(hiding('.own { display: none; }', 'kit/overlays/WindowScene.module.css')).toHaveLength(1);
    expect(hiding("[data-window-art='wide']:not(:has([data-window-thing='own'])) { display: none; }")).toEqual([]);
    expect(hiding('@media (height <= 650px) { [data-window-art] { display: none; } }')).toEqual([]);
  });

  it('no style sheet hides it for a look', () => {
    const sheets = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css')).map((file) => file.replaceAll('\\', '/'));
    expect(sheets.length).toBeGreaterThan(50);
    expect(sheets.flatMap((file) => hiding(readFileSync(join(SRC, file), 'utf8'), file).map((sel) => `${file}: ${sel}`))).toEqual([]);
  });

  const WINDOWS = {
    ordinary: <Dialog isOpen onOpenChange={noop} title="Window">One</Dialog>,
    danger: <ConfirmDialog isOpen onOpenChange={noop} title="Window" tone="danger" confirmLabel="Delete" onConfirm={noop} />,
    side: <Drawer resizeKey="skins-test" isOpen onOpenChange={noop} title="Window">One</Drawer>,
  };
  it.each(SKINS.flatMap((skin) => Object.keys(WINDOWS).map((kind) => [skin, kind] as const)))('%s, %s: the planet and the thing in its sign', async (skin, kind) => {
    document.documentElement.setAttribute('data-hx-skin', skin);
    render(WINDOWS[kind as keyof typeof WINDOWS]);
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    const head = screen.getByRole('heading', { name: 'Window' }).closest('[data-window-head]')!;
    expect(head.querySelector('[data-window-land]')).not.toBeNull();
    expect(head.querySelector('[data-window-thing] [data-sign] path')).not.toBeNull();
  });
});
