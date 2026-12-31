// The drawn object before a page's title comes from one place (kit/layouts/PageArt.tsx, `art` in the page's manifest).
// So every page names one or stands in NOT_DRAWN with the reason, one object belongs to one page, what a head shows instead
// of it stands in OWN_MARK with the reason, and every file has the size PageArt.tsx says. That the files have no empty
// margin and stand on the middle of the title is measured in a real browser: kit/layouts/headart.spec.ts.
// The head of kit/look (PageLead) shows a sign that its page names there; the object is for PageHeader, also while a page loads.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART } from '@kit/layouts/PageArt';
import { discoverPages } from './pages';

const SRC = join(import.meta.dirname, '..');
const PAGES = join(SRC, 'pages');

/** Pages without an object: not drawn yet, or without a head for one. A row goes when its page gets one; none comes new. */
const NOT_DRAWN: Readonly<Record<string, string>> = {
  apps: 'only moves to Programs',
  billing: 'not drawn yet',
  board: 'no title, one strip of controls over the tiles',
  browsers: 'its head shows the window sign; the computer is the object of Computers',
  dashboards: 'not drawn yet',
  demo: 'the kit on show',
  feed: 'not drawn yet, and it draws its own head',
  guide: 'not drawn yet',
  home: 'the overview of AI & Bots; its head shows the Bot sign',
  keys: 'not drawn yet',
  logs: 'not drawn yet',
  market: 'only moves to Plans & Billing',
  notes: 'not drawn yet',
  notifications: 'not drawn yet',
  onboarding: 'the welcome is a scene of its own',
  plans: 'on purpose: the plans of Billing under an address of their own, with its head',
  realms: 'not drawn yet',
  referrals: 'not drawn yet',
  schedules: 'not drawn yet',
  scripts: 'not drawn yet',
  support: 'not drawn yet',
  tools: 'on purpose: its head shows the Hub sign',
  tunnels: 'not drawn yet',
  vault: 'not drawn yet',
  vms: 'not drawn yet',
};

/** What stands before a name instead of the page's object, in each file, with the reason: the one thing the page or pane is
 *  about, the sign of a place inside a page, or a way back. A sign with a fixed name is listed by that name, so another sign,
 *  or a second one in the same file, is a new row too. */
const OWN_MARK: Readonly<Record<string, readonly [mark: string, why: string]>> = {
  // The one thing it is about.
  'api/view.tsx': ['Tag', 'the method of the one operation'],
  'apps/parts/Inspector.tsx': ['AppMark', 'the one app'],
  'billing/servers/View.tsx': ['PixelSign server', 'the one server or reservation in the pane'],
  'bots/parts/BotPane.tsx': ['BotMark', 'the one Bot'],
  'notifications/parts/Inbox.tsx': ['Icon', 'the kind of the one notice open in the pane'],
  'programs/parts/Detail.tsx': ['PixelSign', 'the kind of the one program'],
  'schedules/parts/Detail.tsx': ['PixelSign', 'the kind of the one schedule'],
  'scripts/parts/Detail.tsx': ['PixelSign scripts', 'the one script'],
  'support/parts/Thread.tsx': ['CategoryMark', 'the subject of the one ticket'],
  'tunnels/parts/Detail.tsx': ['PixelSign', 'whether the one address is open to the web or private'],
  // A place inside a page: its sign, not the object of the whole page.
  'ai/agents/AgentsView.tsx': ['PixelSign ai', 'Agents'],
  'ai/auto/loops/List.tsx': ['PixelSign loop', 'Loops'],
  'ai/auto/todos/List.tsx': ['PixelSign todo', 'To-dos'],
  'ai/auto/workflows/List.tsx': ['PixelSign steps', 'Workflows'],
  'ai/auto/workflows/Runs.tsx': ['PixelSign list', 'the runs of the workflows'],
  'ai/knowledge/instructions/InstructionsView.tsx': ['PixelSign instructions', 'Instructions'],
  'ai/knowledge/memory/Memory.tsx': ['PixelSign memory', 'Memory'],
  'ai/knowledge/skills/List.tsx': ['PixelSign skills', 'Skills'],
  'logs/view.tsx': ['PixelSign logs', 'the logs of the computer a link names; the page itself shows the same sign'],
  // A button that leads back, no picture.
  'mail/parts/PhoneBack.tsx': ['PhoneBack', 'back, on a phone'],
  'notes/parts/NoteDetail.tsx': ['IconButton', 'back, or to all notes'],
  'notes/parts/NoteRead.tsx': ['IconButton', 'to all notes'],
  'vms/parts/VmScreen.tsx': ['IconButton', 'back to the list'],
};

/** The elements given as `leading` in a source, by name, a PixelSign with the name of its sign when that is fixed (a list
 *  row's `leading: 'file'` is a word, no element). */
export function leadingElements(text: string): string[] {
  return [...text.matchAll(/\bleading(?::|=\{)([^\n]*)/g)].flatMap((m) =>
    [...(m[1] as string).matchAll(/<([A-Z]\w*)(?: name="([\w-]+)")?/g)].slice(0, 1).map((x) => (x[1] === 'PixelSign' && x[2] ? `PixelSign ${x[2]}` : (x[1] as string))));
}

/** Width and height of a WebP file, from its header (VP8X, VP8L or VP8). */
function webpSize(b: Buffer): [number, number] {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('the drawn object in a page head', () => {
  const { pages } = discoverPages();
  const sources = readdirSync(PAGES, { recursive: true, encoding: 'utf8' })
    .map((f) => f.split(sep).join('/'))
    .filter((f) => f.endsWith('.tsx') && !/\.(test|spec|term)\.tsx$/.test(f))
    .map((f) => [f, readFileSync(join(PAGES, f), 'utf8')] as const);

  it('every page names one, or is listed with the reason', () => {
    expect(pages.length).toBeGreaterThan(25);
    expect(pages.filter((p) => !p.art && !(p.id in NOT_DRAWN)).map((p) => p.id), 'give page.ts an `art`, or list the page').toEqual([]);
    expect(pages.filter((p) => p.art && p.id in NOT_DRAWN).map((p) => p.id), 'it has one now: take its row out').toEqual([]);
  });

  it('one object says one page', () => {
    const used = pages.flatMap((p) => (p.art ? [p.art] : []));
    expect(used.filter((a, i) => used.indexOf(a) !== i)).toEqual([]);
    expect(Object.keys(ART).filter((a) => !used.includes(a as keyof typeof ART)), 'a file nothing shows').toEqual([]);
  });

  it('a head brings its own mark only for a listed reason', () => {
    const found = sources.flatMap(([f, text]) => [...new Set(leadingElements(text))].map((el) => `${f}: ${el}`));
    expect(found.sort()).toEqual(Object.entries(OWN_MARK).map(([f, [mark]]) => `${f}: ${mark}`).sort());
  });

  it('one sign says one place', () => {
    const signs = Object.values(OWN_MARK).flatMap(([mark]) => (mark.startsWith('PixelSign ') ? [mark] : []));
    expect(signs.filter((x, i) => signs.indexOf(x) !== i)).toEqual([]);
  });

  it('reads what a source gives as its leading element', () => {
    expect(leadingElements("header={{ title, leading: <Icon name=\"page-domains\" /> }}")).toEqual(['Icon']);
    expect(leadingElements("header={{ leading: <PixelSign name=\"loop\" size={32} /> }}")).toEqual(['PixelSign loop']);
    expect(leadingElements("leading={<PixelSign name={sign} />}")).toEqual(['PixelSign']);
    expect(leadingElements("{ id: 'a', leading: 'file', title: t('a') }")).toEqual([]);
  });

  it('every file is there, as large as PageArt.tsx says, and small to load', () => {
    const dir = join(SRC, 'kit/layouts/pageart');
    const files = readdirSync(dir).sort();
    // A black object has a second file with a light edge for the dark ground, and the sheet shows it there.
    const dark = files.filter((f) => f.endsWith('.dark.webp'));
    expect(files.filter((f) => !dark.includes(f))).toEqual(Object.keys(ART).map((a) => `${a}.webp`).sort());
    for (const f of files) {
      const name = f.split('.')[0] as keyof typeof ART;
      const file = readFileSync(join(dir, f));
      expect(webpSize(file), f).toEqual([...ART[name]]);
      expect(file.length, `${f}: bytes`).toBeLessThan(16_000);
    }
    const css = readFileSync(join(SRC, 'kit/layouts/PageArt.module.css'), 'utf8');
    const shown = [...css.matchAll(/:root\[data-hx-theme=dark\] \.(\w+)\s*\{\s*background-image: url\("\.\/pageart\/([\w.]+)"\)/g)].map((m) => [`${m[1] as string}.dark.webp`, m[2]]);
    expect(shown).toEqual(dark.map((f) => [f, f]));
  });
});
