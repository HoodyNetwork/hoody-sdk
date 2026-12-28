// A restore refused because the computer shares a folder (409 COMPUTER_SHARES_FOLDERS), in a terminal: the whole sentence
// is drawn, wrapped and never cut to one line, the general "it changed in the meantime" is not there, and nothing is
// held (the row's Restore stays on).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../../term/prim/semantics';
import states from '@kit/states/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function find(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 8 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n, `${role} ${String(name)}`).toBeDefined();
  return n!;
}
/** A row's Restore, by its short word or its full name; never the question's "Restore computer". */
const ROW = new RegExp(`^${strings['snap.row.restore']}(?! computer$)`);
/** The page's own column as one line: the menu beside it, borders and wrapping dropped, so the sentence reads whole. */
const words = (frame: string): string => frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1)).join(' ').replace(/[│┃┌┐└┘─█▀▄]/g, ' ').replace(/\s+/g, ' ');
/** The words inside the question's own box as one line, without the page that shows beside it. */
const question = (frame: string): string => {
  const lines = frame.split('\n');
  const top = lines.find((l) => /┌─+┐/.test(l)) ?? '';
  return lines.map((l) => l.slice(top.indexOf('┌') + 1, top.indexOf('┐'))).join(' ').replace(/\s+/g, ' ');
};

for (const [cols, rows] of [[120, 60], [80, 60]] as const) {
  test(`${cols}x${rows}: a restore refused for a shared folder shows the whole sentence and holds nothing`, async () => {
    let sent = 0;
    s = await renderPage({
      page: 'computers', path: '/computers?sel=atlas.00a1&tab=backups', cols, rows,
      wrapHoody: (inner) => async (method, url, body, opts, meta) => {
        if (method.toUpperCase() === 'PATCH' && /\/snapshots\/[^/?]+(\?|$)/.test(url)) {
          sent += 1;
          if (typeof opts.onSend === 'function') opts.onSend(); // it reached the API, which refused it
          throw Object.assign(new Error('refused'), { status: 409, code: 'COMPUTER_SHARES_FOLDERS' });
        }
        return inner(method, url, body, opts, meta);
      },
    });
    await s.settle();
    act(await find('button', ROW), 'press');
    const asked = await s.settle();
    await find('button', strings['restore.go']);
    // The question about a running computer says what the restore stops, whole at both widths.
    expect(question(asked), asked).toContain(strings['restore.restarts']);
    act(await find('button', strings['restore.go']), 'press');
    let frame = await s.settle();
    for (let i = 0; i < 8 && !frame.includes('Nothing was restored'); i++) frame = await s.settle();
    const text = words(frame);
    expect(text, frame).not.toContain(states['err.conflict']);
    // The whole sentence, to its last word: a line cut at the screen's edge would lose the ways on.
    expect(text, frame).toContain((states as Record<string, string>)['err.computerSharesFolders'] ?? 'the words of COMPUTER_SHARES_FOLDERS');
    expect(text, frame).not.toContain('may already have gone through');
    expect((await find('button', ROW)).states.disabled ?? false).toBe(false);
    // Both ways on are there by keyboard; the first opens the new computer's form for the refused snapshot.
    await find('button', strings['restore.openShares']);
    act(await find('button', strings['snap.row.new']), 'press');
    frame = await s.settle();
    const form = strings['from.title'].replace('{{snap}}', 'before-upgrade');
    for (let i = 0; i < 8 && !frame.includes(form); i++) frame = await s.settle();
    expect(frame).toContain(form);
    expect(sent).toBe(1);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
