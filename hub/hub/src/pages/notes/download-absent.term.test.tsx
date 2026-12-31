// Notes in the terminal cannot download Markdown, and says where to. A download saves a file to the device through the
// page's document (core save), which a terminal does not have (core/host-env.ts `files`): pressing it read `document`,
// which ends a live mount, and on fixtures it said "Downloaded" with nothing written. So the item is there, off, its
// reason saying to open the note outside the Hub (notesPlan DOWNLOAD_ELSEWHERE), and a press does nothing. The row menu
// and the open note's ⋯ menu are built from the same list (view.tsx actions), so both say it; the web keeps the working
// item (download.toast.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, semText, type Role, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function all(role: Role, name: string | RegExp): SemNode[] {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
}
const items = (): SemNode[] => all('menuitem' as Role, /./);
/** The Download items of the open menu: each off, none pressable. */
function offDownloads(): SemNode[] {
  const d = items().filter((n) => n.name.startsWith(strings['action.download']));
  for (const n of d) expect(n.states.disabled).toBe(true);
  return d;
}

test('row menu: Download is off and says where to download (Weekly plan has a body, so the web offers it)', async () => {
  s = await renderPage({ page: 'notes', path: '/notes', cols: 140, rows: 60 });
  await s.settle();
  const row = all('row', /Weekly plan/);
  expect(row).toHaveLength(1);
  act(queryAllByRole(row, 'button', { name: 'Row actions' })[0]!, 'press');
  await s.settle();
  // The menu is open: Open in a new tab is there (opened.term.test.tsx presses it).
  expect(items().some((n) => n.name.startsWith(strings['action.openNote']))).toBe(true);
  const d = offDownloads();
  expect(d).toHaveLength(1);
  // The reason is said in the menu (once, at its top), whole however the frame wraps it.
  expect(semText(semanticsOf({ root: (s.renderer as unknown as { root: never }).root }))).toContain(strings['action.downloadElsewhere']);
  // Pressed anyway, it reads no document and says nothing was downloaded.
  act(d[0]!, 'press', undefined, { force: true });
  const after = await s.settle();
  expect(after).not.toContain(strings['toast.downloaded']);
  expect(s.traps).toEqual([]);
  expect(s.failures).toEqual([]);
}, 180_000);

test('an open note\'s ⋯ menu: Download is off too', async () => {
  s = await renderPage({ page: 'notes', path: '/notes?sel=c0a7150000000000000000a1~a1b2c3d4e5f6a7b8c9d0e1f1', cols: 120, rows: 40 });
  expect(await s.settle()).toContain('Weekly plan');
  // The "More actions" on screen are opened from the last one back (the detail header's ⋯ comes after the list) until
  // the note's menu is found; each is closed again.
  let found = false;
  let downloads = 0;
  const count = all('button', /^More actions/).length;
  for (let i = count - 1; i >= 0 && !found; i--) {
    const b = all('button', /^More actions/)[i];
    if (!b) continue;
    act(b, 'press');
    await s.settle();
    // The note's menu holds Delete note (removeItems), which no other menu here has.
    found = items().some((n) => n.name.startsWith('Delete note'));
    if (found) downloads = offDownloads().length;
    await s.keys.press('escape');
    await s.settle();
  }
  expect(found).toBe(true);
  expect(downloads).toBe(1);
  expect(s.traps).toEqual([]);
  expect(s.failures).toEqual([]);
}, 180_000);
