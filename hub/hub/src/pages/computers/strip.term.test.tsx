// The Your computer card on the terminal Home (this page's widget.tsx, its strip in parts/ProgramStrip.term.tsx): each
// program is one line, its name then its actions, and every actions row is whole and starts at the same column. The
// web's five cells side by side cut "[copy] [QR] [Put Agent on Board]" at both ends at 120 and 200 columns, and its
// narrow rows (80 columns) put each row's actions after its own name: Agent's at another column than Terminal's.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import type * as Logic from './logic';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// The program names, read once renderPage has installed the terminal loader: a static import of './logic' is
// resolved by Bun before any loader runs, and its '@kit' barrel reaches files Bun 1.4 resolves by the wrong case
// (src/kit/agent/displayShot.ts beside DisplayShot.tsx: "ENOENT reading .../displayShot.tsx").
const namesOf = async (): Promise<string[]> => ((await import('./logic')) as typeof Logic).PROGRAMS.map((p) => strings[`program.${p}` as const]);

/** Settles until `ok` holds (page cards load after the first frame), at most 20 s; returns the last frame. */
async function until(p: PageSession, ok: (frame: string) => boolean): Promise<string> {
  const end = performance.now() + 20_000;
  let frame = await p.settle();
  while (!ok(frame) && performance.now() < end) {
    await new Promise((r) => setTimeout(r, 250));
    frame = await p.settle();
  }
  return frame;
}

for (const cols of [80, 120, 200] as const) {
  test(`${cols} columns: one line a program, every actions row whole and at one column`, async () => {
    s = await renderPage({ page: 'home', cols, rows: 60, settleMs: 3000 });
    const NAMES = await namesOf();
    const FOOT = strings['widget.programs_other'].split('{{count}}')[0]!.trim();
    const frame = await until(s, (f) => f.includes(strings['widget.title']) && f.includes(FOOT));
    const lines = frame.split('\n');
    // The card's lines: from its title to its foot (the programs line; the header's "View all" is the card's one link
    // to Computers, so the foot repeats none).
    const top = lines.findIndex((l) => l.includes(strings['widget.title']));
    const foot = lines.findIndex((l, i) => i > top && l.includes(FOOT));
    expect(frame).not.toContain(strings['widget.all']);
    // The first line's facts are set apart; the "need a look" pill is not under the programs link's underline.
    expect(lines.slice(top, foot + 1).join('\n')).toMatch(/atlas .*Running · SG Swift Otter · Up /);
    // The foot: the link is the programs count only; "need a look" stands after it, outside the link.
    const r = s.renderer as unknown as { root: never; stdin: never };
    const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
    const links = flat(semanticsOf({ root: r.root, stdin: r.stdin })).filter((n) => n.role === 'link' && n.name.startsWith(FOOT));
    expect(links.map((n) => n.name)).toEqual([strings['widget.programs_other'].replace('{{count}}', '11')]);
    expect(lines[foot]).toMatch(/Programs: 11 running +! 4 need a look/);
    expect(top).toBeGreaterThan(-1);
    expect(foot).toBeGreaterThan(top);
    const card = lines.slice(top, foot);
    const xs = NAMES.map((name) => {
      const line = card.find((l) => l.includes(`[Put ${name} on Board]`)) ?? '';
      expect(line).toContain(`[copy] [QR] [Put ${name} on Board]`);
      // Its name is on the same line, before its actions: the actions are the first copy after the name (a card
      // beside this one may hold a copy button of its own on the same line).
      const at = line.indexOf(`${name} ⇗`);
      expect(at).toBeGreaterThan(-1);
      const x = line.indexOf('[copy]', at);
      expect(x).toBeGreaterThan(at);
      return x;
    });
    expect(new Set(xs).size).toBe(1);
    expect(s.trapsAt).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 240_000);
}

// The desktop's tile is the display that desktop 1 is shown on (1601), as Connect adds it; the terminal's is its first.
for (const [program, tile] of [['screen', 'display-1601'], ['terminal', 'terminal-1']] as const) {
  test(`Put ${program} on Board adds the tile ${tile}`, async () => {
    s = await renderPage({ page: 'home', cols: 120, rows: 60, settleMs: 3000 });
    const label = `Put ${strings[`program.${program}`]} on Board`;
    await until(s, (f) => f.includes(`[${label}]`));
    const r = s.renderer as unknown as { root: never; stdin: never };
    const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
    const tree = semanticsOf({ root: r.root, stdin: r.stdin });
    const put = flat(tree).find((n) => n.role === 'button' && n.name === label);
    expect(put, s.frame).toBeDefined();
    act(getByRef(tree, put!.ref), 'press');
    // The Board's terminal view hands off to the web Board, with the Add link kept.
    const link = () => flat(semanticsOf({ root: r.root, stdin: r.stdin })).map((n) => n.name).find((n) => n.startsWith('https://') && n.includes('#/board?add='));
    await until(s, () => link() !== undefined);
    expect(link(), s.frame).toContain(`#/board?add=${tile}&`);
    expect(s.failures).toEqual([]);
  }, 240_000);
}

// A computer whose server has no name: its facts line has no dot left hanging ("Running ·", "· ·"). The card looks the name up
// by the server's id (parts/useServerName.ts), so the id is either gone or one the servers list does not hold.
for (const [what, server_id] of [['no server id', undefined], ['an id no list holds', 'e'.repeat(24)]] as const) test(`no server name, ${what}: no dot stands alone on the facts line`, async () => {
  s = await renderPage({
    page: 'home', cols: 120, rows: 60, settleMs: 3000,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      const answer = await inner(method, url, body, opts, meta);
      const list = (answer as { data?: { computers?: Record<string, unknown>[] } } | undefined)?.data?.computers;
      if (method.toUpperCase() === 'GET' && /\/computers(\?|$)/.test(url) && Array.isArray(list)) {
        return { ...(answer as object), data: { ...(answer as { data: object }).data, computers: list.map((c) => ({ ...c, server_id, server_name: undefined, server_display_name: undefined, server: undefined })) } };
      }
      return answer;
    },
  });
  // The line under the card's title. Other cards of the page may say "Terminal" before this one has its computer.
  const factsOf = (f: string) => { const lines = f.split('\n'), top = lines.findIndex((l) => l.includes(strings['widget.title'])); return top < 0 ? '' : lines[top + 1] ?? ''; };
  // It runs, but without its server's name it has no address to be asked at: the state says so (useComputerLight).
  const facts = factsOf(await until(s, (f) => factsOf(f).includes('No answer')));
  expect(facts).toContain('atlas');
  expect(facts).toContain('No answer');
  expect(facts).not.toMatch(/·\s*·/);
  expect(facts).not.toMatch(/·\s*(│|$)/);
  expect(facts).not.toContain('n12');
  expect(facts).not.toContain('Swift Otter');
  expect(s.failures).toEqual([]);
}, 240_000);
