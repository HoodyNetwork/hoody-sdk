// The Hub's frame of 2560 px (hubFrame.ts): one number, and everything that stands at the window's edge stands at the frame's.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { frameEdge, frameIn, HUB_MAX, hubFrame } from './hubFrame';

const SRC = join(import.meta.dirname, '..');
const files = (dir: string, end: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (
  f.isDirectory() ? files(join(dir, f.name), end) : end.test(f.name) ? [join(dir, f.name)] : []));
const at = (file: string) => relative(SRC, file).replaceAll('\\', '/');

/** Fixed to the window and right so: `selector` in the file, and why. */
const WHOLE: Record<string, string> = {
  // Dark covers and what stands in the middle of one: they cover the whole window, and its middle is the frame's.
  'kit/overlays/Dialog.module.css .scrim': 'cover', 'kit/overlays/Drawer.module.css .scrim': 'cover', 'kit/overlays/Popover.module.css .sheetScrim': 'cover',
  'kit/overlays/Menu.module.css .trayScrim': 'cover', 'kit/pick/Pick.module.css .scrim': 'cover', 'kit/qr/Qr.module.css .scrim': 'cover',
  'kit/person/PersonButton.module.css .scrim': 'cover', 'shell/Switchers.module.css .sheetScrim': 'cover', 'shell/CommandPalette.module.css .overlay': 'cover',
  'shell/bar/find/frame.module.css .overlay': 'cover',
  'shell/AppShell.module.css .moreOpen .scrim': 'cover', 'kit/agent/slim/slim.module.css .away': 'takes a press beside the card',
  'shell/LockScreen.module.css .screen': 'the lock hides everything', 'shell/firstLook.css #hub-chunk-rescue': 'the program does not run',
  'kit/live/live.module.css .live[data-full]': 'full screen',
  // In the middle of the window, which is the middle of the frame.
  'shell/LockScreen.module.css .notice': 'middle', 'kit/lazyPanel.waits.module.css .waits': 'middle', 'pages/board/broadcast/broadcast.module.css .away': 'middle',
  'app/DevToolbar.module.css .bar': 'middle; ours alone', 'app/DevToolbar.module.css .fab': 'ours alone',
  // Only in a window far narrower than the frame.
  'kit/overlays/Popover.module.css .sheet': 'phone', 'kit/overlays/Menu.module.css .tray': 'phone', 'kit/pick/Pick.module.css .sheet': 'phone',
  'kit/pickers/FileChooser.module.css div.dialog': 'phone', 'kit/layouts/PageHeader.module.css .fab': 'phone', 'shell/BottomNav.module.css .bar': 'phone',
  'shell/AppShell.module.css .sidebar': 'phone', 'shell/AppShell.module.css .dock_sheet .dock': 'phone', 'shell/AppShell.module.css .dock_overlay .dock': 'under 1280',
  // The phone's whole sheet; from 768 px its side is .sheetSide, which follows.
  'shell/Switchers.module.css .sheet': 'phone',
  // Placed by a script, beside what they belong to (hubFrame() there).
  'kit/overlays/HoverCard.module.css .pop': 'script', 'kit/overlays/Menu.module.css .bubble': 'script', 'kit/overlays/BoxList.module.css .list[popover]': 'script',
  'kit/drop/ChatDrop.module.css .layer': 'script',
  'kit/layouts/anatomy/anatomy.module.css .reason': 'script', 'kit/data/DataTable.module.css .dropHint': 'script', 'kit/data/DataTable.module.css .dragGhost': 'the browser draws it at the pointer',
  // Never seen: only measured.
  'kit/base.css [data-bar-probe]': 'measured', 'pages/feed/feed.module.css .measure': 'measured',
};

const fixed = files(SRC, /\.css$/).flatMap((file) => {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{};]*)\{([^{}]*)\}/g)].filter((m) => /position:\s*fixed/.test(m[2]!))
    .map((m) => ({ key: `${at(file)} ${m[1]!.trim().replace(/\s+/g, ' ')}`, follows: m[2]!.includes('--hub-side') }));
});

const was = window.innerWidth;
afterEach(() => { window.innerWidth = was; document.body.replaceChildren(); });

describe('the frame of the Hub', () => {
  it('has one number, in the styles and in the scripts', () => {
    const base = readFileSync(join(SRC, 'kit/base.css'), 'utf8');
    expect(base.match(/--hub-max: (\d+)px/)?.[1]).toBe(String(HUB_MAX));
    expect(base).toMatch(/#root \{[^}]*max-inline-size: var\(--hub-max\);[^}]*margin-inline-start: var\(--hub-side\);/);
  });

  it('is the window up to 2560 px, and stands in the middle of a wider one, on whole pixels', () => {
    for (const w of [390, 1440, 2560]) expect(frameIn(w)).toEqual({ left: 0, right: w, width: w });
    expect(frameIn(2561)).toEqual({ left: 0, right: 2560, width: 2560 });
    expect(frameIn(3440)).toEqual({ left: 440, right: 3000, width: 2560 });
    expect(frameIn(5120)).toEqual({ left: 1280, right: 3840, width: 2560 });
    window.innerWidth = 3840;
    expect(hubFrame()).toEqual({ left: 640, right: 3200, width: 2560 });
  });

  it('keeps a popover inside, and leaves React Aria its own way where the window is no wider', () => {
    const root = Object.assign(document.createElement('div'), { id: 'root' });
    document.body.append(root);
    window.innerWidth = 2560;
    expect(frameEdge()).toEqual({});
    window.innerWidth = 3440;
    expect(frameEdge()).toEqual({ boundaryElement: root });
  });

  it('keeps a popover off the top bar in the shell, at every width', () => {
    const room = document.createElement('div');
    room.setAttribute('data-hub-room', '');
    document.body.append(Object.assign(document.createElement('div'), { id: 'root' }), room);
    for (const w of [390, 1440, 3440]) { window.innerWidth = w; expect(frameEdge().boundaryElement).toBe(room); }
    expect(readFileSync(join(SRC, 'kit/base.css'), 'utf8')).toMatch(/\[data-hub-room\] \{[^}]*inset: calc\(var\(--shell-notice-h, 0px\) \+ var\(--topbar-h\)\) var\(--hub-side\) 0;/);
    // Always there: an open menu keeps the element it was given, and one that has gone measures nothing.
    expect(readFileSync(join(SRC, 'shell/AppShell.tsx'), 'utf8')).toContain('\n        <HubRoom bar={!ctl.focus} />');
  });

  it('catches nothing that is fixed by accident: no transform, filter or containment on #root, body or html', () => {
    const base = readFileSync(join(SRC, 'kit/base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const own = [...base.matchAll(/([^{};]*)\{([^{}]*)\}/g)].filter((m) => /^\s*(#root|html,\s*body|html|body)\s*$/.test(m[1]!)).map((m) => m[2]!).join('\n');
    expect(own).not.toMatch(/(^|\s)(transform|filter|backdrop-filter|perspective|contain|container|container-type|will-change|translate|scale|rotate)\s*:/);
  });

  it('is followed by everything fixed to the side of the window', () => {
    const missed = fixed.filter((x) => !x.follows && !(x.key in WHOLE)).map((x) => x.key);
    expect(missed, 'add --hub-side to its inset, or a line to WHOLE that says why it stands by the window').toEqual([]);
    const keys = new Set(fixed.map((x) => x.key));
    expect(Object.keys(WHOLE).filter((k) => !keys.has(k)), 'gone: take the line out of WHOLE').toEqual([]);
  });
});
