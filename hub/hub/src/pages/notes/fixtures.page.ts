// The sample page of a note for fixture builds only (fixtures.ts installs it): no computer answers there, so the frame would stay
// blank. It draws only what the Notes program leaves with `head=outside`, the text, and answers the same way.
import { PANEL_LOOK, openComments, samplePanels } from './fixtures.panels';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const done = (s: string): string => `<li class="t d"><i></i><span>${s}</span></li>`;
const open = (s: string): string => `<li class="t"><i></i><span>${s}</span></li>`;

const BODIES: Record<string, string> = {
  Welcome: `<p>This is your notebook. A page can hold text, lists, tables and files, and it stays on your own computer.</p><h2>First steps</h2><p>Press the plus sign to make a page. Type a slash in a line to choose what it becomes.</p><h2>Sample Text &amp; Examples</h2><p>This is a sample paragraph with <b>bold</b>, <i>italic</i> and <code>inline code</code>.</p><ul class="b"><li>First point</li><li>Second point</li><li>Third point</li></ul>`,
  'Weekly plan': `<p>What this week is for: the new start page goes live on Thursday, and the backup of the database is tried once for real.</p>
<h2>Until Wednesday</h2><ul>${done('Merge the start page branch')}${done('Ask Atlas Bot for the list of slow requests')}${open('Fix the two slowest API routes')}${open('Look at the page at 390 px, light and dark')}</ul>
<h2>Thursday</h2><ul>${open('Deploy to staging, then live')}${open('Restore last night’s backup into a copy and compare')}</ul>
<h2>Notes</h2><p>The slow routes are <code>/api/search</code> and <code>/api/feed</code>. Both read the whole table. An index on <code>changed_at</code> should be enough; measure before and after.</p>
<blockquote>Keep the old start page one more week, in case we have to go back.</blockquote>`,
  'Deploy checklist': `<h2>Before</h2><ul>${done('Tests are green')}${done('Snapshot of the computer')}${open('Tell the others in the channel')}</ul><h2>Deploy</h2><pre>git pull
bun install --frozen-lockfile
bun run build
systemctl restart my-app</pre><h2>After</h2><ul>${open('Open the start page and sign in once')}${open('Watch the logs for ten minutes')}</ul>`,
};
Object.assign(BODIES, {
  'Meeting notes on the start page': `<p>The new start page has one search field and three rows. The backup page keeps its place in the menu.</p><h2>Decided</h2><ul class="b"><li>Go live on Thursday, after the restore was tried</li><li>The old page stays reachable for one week</li></ul>`,
  'Backup schedule': `<p>Every night at 02:00 a snapshot, kept for fourteen days. Every Sunday a full copy on borealis.</p><h2>Restore</h2><p>Stop my-app, restore the snapshot into a copy, compare the row counts, then switch over. The last try took nine minutes.</p>`,
  'Staging release notes': `<h2>Changed</h2><ul class="b"><li>The deploy script now makes a snapshot first</li><li>The feed loads twenty rows at a time</li></ul><h2>Known</h2><p>A restore on staging needs the newer database client.</p>`,
  'User feedback': `<ul class="b"><li>Three people asked for a dark start page</li><li>The search should also look inside a page, not only at its title</li><li>Restore was hard to find</li></ul>`,
  'Launch timeline': `<p>Staging on Monday, the restore test on Wednesday, live on Thursday at 10:00.</p>`,
});
const other = `<p>Short notes, written down while working. Everything here can be changed at any time.</p><h2>Points</h2><ul class="b"><li>What was decided, and why</li><li>What is still open</li><li>Who looks at it next</li></ul><p>Add a heading, a list or a table with <code>/</code>.</p>`;

const LOOK = `:root{color-scheme:light;--ink:#141413;--mute:#605f5a;--line:#dcdbd5;--fill:#f1f0eb;--blue:#2450e8}:root.dark{color-scheme:dark;--ink:#f2f2ee;--mute:#b4b3ac;--line:#3a3a36;--fill:#282825;--blue:#89b5ff}
body{margin:0;background:transparent;color:var(--ink);font:400 16px/1.65 Geist,Inter,system-ui,sans-serif}
main{max-width:68ch;padding:28px 40px 60px 68px;outline:0}@media(min-width:1024px){main{padding-left:92px}}h2{font-size:19px;line-height:1.3;margin:26px 0 8px;letter-spacing:-.02em}h2:first-child{margin-top:0}p{margin:0 0 12px}ul{margin:0;padding:0;list-style:none}ul.b{list-style:disc;padding-left:22px}
.t{display:flex;gap:11px;padding:3px 0}.t i{flex:none;width:16px;height:16px;margin-top:5px;border:1.5px solid var(--mute);border-radius:3px;box-sizing:border-box}.t.d i{position:relative;background:var(--blue);border-color:var(--blue)}.t.d i::after{content:'';position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}.dark .t.d i::after{border-color:#141413}.t.d span{color:var(--mute);text-decoration:line-through}
code,pre{font:14px/1.6 "Geist Mono",ui-monospace,monospace;background:var(--fill);border-radius:4px}code{padding:1px 5px}pre{padding:12px 14px;overflow:auto}blockquote{margin:16px 0;padding-left:14px;border-left:3px solid var(--line);color:var(--mute)}@media(max-width:500px){main{padding:18px 18px 40px}}
.older body{background:#fff}.older.dark body{background:#111}header.own{position:sticky;top:0;z-index:1;box-sizing:border-box;height:53px;display:flex;align-items:center;gap:9px;padding:0 20px 0 24px;border-bottom:1px solid var(--line);background:#fafafa;font:500 15px/1 Geist,Inter,system-ui,sans-serif}.dark header.own{background:#18181a;border-color:#2c2c2e}
header.own b{flex:none;display:grid;place-items:center;width:20px;height:20px;background:#a1a1aa;color:#fff;font-size:12px}header.own span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}header.own button{padding:0;width:28px;height:28px;font-size:17px}nav.own{display:flex;gap:4px;padding:32px 0 0 82px}nav.own button{opacity:.7;font-size:14px}nav.own~main{padding-top:14px}@media(max-width:1023px){nav.own{padding-left:58px}}@media(max-width:500px){nav.own{padding:14px 0 0 8px}}`;

// The Notes people have on their computers today, in the samples borealis: its own bar with the title and a gear, Versions and Comments
// over the text, its own black, and not a word to the Hub. Heights and colours are taken from the owner's picture of 30 December.
const OLDER = new Set(['Staging release notes', 'User feedback', 'Launch timeline', 'Open questions']);
const OLD_BAR = (title: string): string =>
  `<header class="own"><b>${title.slice(0, 1)}</b><span>${title}</span><button type="button" data-door="settings" aria-label="Page settings">⚙</button></header><nav class="own"><button type="button" data-door="versions">Versions</button><button type="button" data-door="comments">Comments</button></nav>`;

/** A sample note's text without its markup, block by block, for the sample search. */
export const sampleText = (title: string): string[] =>
  (BODIES[title] ?? '').split(/<\/(?:p|h2|li|pre|blockquote)>/).map((x) => x.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);

/** The words alone: a served Hub's policy lets neither a style nor a script count that is written into a frame. */
export const samplePage = (title: string): string =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}</title>${OLDER.has(title) ? OLD_BAR(esc(title)) : ''}<main contenteditable="true" aria-label="${esc(title)}">${BODIES[title] ?? other}</main></html>`;

/** The Hub's own fonts, so the sample reads like the page around it. */
function fontsOf(page: Window & typeof globalThis): string {
  let out = '';
  for (const sheet of page.document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule instanceof page.CSSFontFaceRule && /geist/i.test(rule.cssText)) out += rule.cssText.replace(/url\("([^"]+)"\)/g, (_, u: string) => `url("${new URL(u, sheet.href ?? page.location.href).href}")`);
      }
    } catch { /* a sheet of another origin */ }
  }
  return out;
}

/** Gives the sample its look and answers for it, as the Notes program does with `head=outside`: what it can open for the note. */
export function dressSample(frame: HTMLIFrameElement, dark: boolean): void {
  const win = frame.contentWindow as (Window & typeof globalThis) | null;
  const doc = frame.contentDocument;
  const page = frame.ownerDocument.defaultView;
  if (!win || !doc || !page) return;
  if (!doc.adoptedStyleSheets.length) {
    const sheet = new win.CSSStyleSheet();
    const old = OLDER.has(doc.title);
    sheet.replaceSync(fontsOf(page) + LOOK + PANEL_LOOK);
    doc.adoptedStyleSheets = [sheet];
    if (old) {
      const door = samplePanels(win, doc, doc.title, () => undefined);
      for (const b of doc.querySelectorAll<HTMLElement>('[data-door]')) b.addEventListener('click', () => door(b.dataset.door ?? ''));
      doc.documentElement.classList.add('older');
      doc.documentElement.classList.toggle('dark', dark);
      return;
    }
    const origin = page.location.origin;
    const say = (comments: number) => page.dispatchEvent(new MessageEvent('message', { source: win, origin, data: { type: 'hoody.notes.head', v: 1, can: [], nodeId: null, kind: 'page', doors: ['comments', 'versions', 'share', 'export', 'settings'], comments, named: 0 } }));
    const open = samplePanels(win, doc, doc.title, say);
    win.addEventListener('message', (e: MessageEvent<{ type?: unknown; door?: unknown } | null>) => {
      if (e.origin === origin && e.data?.type === 'hoody.notes.open' && typeof e.data.door === 'string') open(e.data.door);
    });
    say(openComments(doc.title));
  }
  doc.documentElement.classList.toggle('dark', dark);
}
