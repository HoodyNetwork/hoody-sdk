// The rows of a chat app's People and Chats in the terminal, at both sizes: the name stands whole, and what the row says about it
// (a person's language, role, rights and ID; a chat's kind) is on the line under it. The same for a Bot's addresses. A list row draws
// its name cell on one line: facts stacked there were cut to "Ana…", the rights with them, and an address was not shown at all.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import fixtures from './fixtures';
import shots from './shots';
import S from './strings.en.json';
import W from './parts/link/Link.strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
let s: PageSession | null = null;
let putBack = (): void => {};
afterEach(() => { s?.close(); s = null; putBack(); putBack = () => {}; });

/** Waits until a control or row is drawn: on a loaded machine the first page of a run draws its drawer well after itself. */
async function drawn(role: 'button' | 'row', name: RegExp): Promise<void> {
  const there = () => sem.queryAllByRole(sem.semanticsOf(s!.renderer as never), role, { name }).length > 0;
  for (const end = performance.now() + 60_000; !there() && performance.now() < end;) {
    await new Promise((r) => setTimeout(r, 250));
    await s!.settle();
  }
  expect(there(), `${role} ${name}`).toBe(true);
}
/** The drawer's own rows of one named state, without the page beside it and the scroll bar. */
async function rowsOf(name: string, cols: number, rows: number): Promise<string[]> {
  const shot = shots.find((x) => x.name === name)!;
  s = await renderPage({ page: 'bots', fx: shot.state ?? null, cols, rows, path: `/bots${shot.path ?? ''}` });
  await drawn('button', /Setup/);
  expect(await replay(s as never, shotSteps(shot as ActingShot), replayEnvOf(s, cols, rows, sem as never))).toBe(null);
  return (await s.settle()).split('\n').map((l) => l.slice(l.lastIndexOf('│') + 1).replace(/[█▀▄░▌]/g, ' '));
}
/** The row that starts with `name`, and the words under it up to the next row that has a menu (or an empty line). */
function rowOf(lines: string[], name: string): { head: string; under: string } {
  const i = lines.findIndex((l) => l.trim().startsWith(name) && l.includes('⋯'));
  expect(i, name).toBeGreaterThan(-1);
  const under: string[] = [];
  for (let j = i + 1; j < lines.length && lines[j]!.trim() !== '' && !lines[j]!.includes('⋯'); j++) under.push(lines[j]!.trim());
  return { head: lines[i]!.trim(), under: under.join(' ') };
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}, People: each name whole, its rights on the line under it`, async () => {
    const lines = await rowsOf('apps-people', cols, rows);
    const ana = rowOf(lines, 'Ana');
    expect(ana.head).toMatch(/^Ana\s+⋯$/);
    expect(ana.under).toContain(S['chan.person.owner']);
    const ben = rowOf(lines, 'Ben');
    expect(ben.head).toMatch(/^Ben\s+⋯$/);
    expect(ben.under).toContain(S['chan.right.chat']);
    const unnamed = rowOf(lines, S['chan.person.unnamed']);
    expect(unnamed.head).not.toContain('…');
    expect(unnamed.under).toContain(S['chan.person.langIs'].replace('{{lang}}', S['set.v.lang.fr']));
    expect(unnamed.under).toContain(S['chan.person.idOnly'].replace('{{id}}', '5151003'));
  }, 240_000);

  test(`${cols}x${rows}, Chats: the name alone on its line; under it the state first, the home chat once, the kind, and what the Bot reads there`, async () => {
    const lines = await rowsOf('apps-chats', cols, rows);
    const home = rowOf(lines, 'Support chat');
    expect(home.head).toMatch(/^Support chat\s+⋯$/);
    expect(home.under).toMatch(new RegExp(`^\\S? ?${S['chan.chat.approved']} · `));
    expect(home.under.split(S['chan.chat.home'])).toHaveLength(2);
    expect(home.under).toContain(S['chan.chat.group']);
    expect(home.under).toContain(S['flow.chat.privacyLine']);
    const ana = rowOf(lines, 'Ana');
    expect(ana.head).toMatch(/^Ana\s+⋯$/);
    expect(ana.under).toContain(S['chan.chat.approved']);
    expect(ana.under).toContain(S['chan.chat.dm']);
  }, 240_000);

  test(`${cols}x${rows}, Chats: a home chat nobody chose says that it is the automatic one`, async () => {
    // The recorded picture of the open list finds its text here too; the second one has the row on screen at 80x24.
    await rowsOf('apps-home-auto', cols, rows);
    s!.close();
    expect(rowOf(await rowsOf('apps-home-auto-row', cols, rows), 'Ana').under).toContain(S['chan.chat.homeAutoField']);
  }, 240_000);

  // The second name is about as long as a name in an address may be: at 80 columns the address does not fit on one line.
  for (const name of ['chief-shop-bot', 'a-link-name-of-sixty-characters-that-does-not-fit-on-one-row']) test(`${cols}x${rows}, a Bot's addresses (${name.length} characters): each address whole under its name, with what it works with and how to use it`, async () => {
    const link = (fixtures.states.idle.link.data as Record<string, { url: string } | null>)[CHIEF]!;
    const url = link.url;
    putBack = () => { link.url = url; };
    link.url = `https://${name}.hoody.bot`;
    s = await renderPage({ page: 'bots', fx: 'idle', cols, rows, path: `/bots?sel=${CHIEF}&tab=link` });
    await drawn('row', new RegExp(S['addr.kind.skill']));
    // The menu of the last address brings the end of the list into view; Escape closes it again.
    const last = [{ click: `role=row[name=/${S['addr.kind.skill']}/] >> role=button[name="Row actions"]` }];
    expect(await replay(s as never, shotSteps({ act: last }), replayEnvOf(s, cols, rows, sem as never))).toBe(null);
    await s.keys.press('escape');
    const lines = (await s.settle()).split('\n').map((l) => l.slice(l.lastIndexOf('│') + 1).replace(/[█▀▄░▌]/g, ' '));
    for (const [kind, end] of [['mcp', '/mcp'], ['skill', '/SKILL.md']] as const) {
      const row = rowOf(lines, S[`addr.kind.${kind}`]);
      expect(row.head).not.toContain('…');
      expect(row.under).not.toContain('…');
      // An address longer than the line goes on in the next one: read without the breaks it is whole.
      expect(row.under.replace(/\s/g, '')).toContain(`https://${name}.hoody.bot${end}·`);
      expect(row.under).toContain(S[`addr.works.${kind}`]);
      expect(row.under).toContain(W[`use.${kind}`].split('.')[0]!.split(' ').slice(0, 2).join(' '));
    }
  }, 240_000);
}
