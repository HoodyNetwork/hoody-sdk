// "New version" in a terminal: after the question is confirmed the window says of every computer how far its restart is, and what
// to do about one that didn't come back. The terminal draws the same file as the web, so it is made of kit parts alone.
// drawn: whether the terminal can draw this window, and what it says after each answer, only shows once it is drawn there.
import { readFileSync } from 'node:fs';
import { afterEach, expect, test } from 'bun:test';
import { RESTART_ASK_MS } from '@core';
import { crashShown } from '../../../scripts/term/crash-shown';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { computers } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
const timeout = globalThis.setTimeout;
afterEach(() => { s?.close(); s = null; globalThis.setTimeout = timeout; });

const find = (role: Role, name: string | RegExp): SemNode | undefined => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name })[0];
};
async function press(role: Role, name: string | RegExp): Promise<string> {
  for (let i = 0; i < 8 && !find(role, name); i++) await s!.settle();
  expect(find(role, name), `${String(name)}\n${s!.frame}`).toBeDefined();
  act(find(role, name)!, 'press');
  return s!.settle();
}
/** The words inside the window as one line, without the page beside it. */
const words = (): string => {
  const lines = s!.frame.split('\n');
  const top = lines.find((l) => /┌─+┐/.test(l)) ?? '';
  return lines.map((l) => l.slice(top.indexOf('┌') + 1, top.indexOf('┐'))).join(' ').replace(/[│┃█▀▄]/g, ' ').replace(/\s+/g, ' ');
};
const has = async (text: string): Promise<void> => {
  const end = performance.now() + 40_000;
  while (!words().includes(text) && performance.now() < end) { await new Promise((done) => { timeout(done, 100); }); await s!.settle(); }
  expect(words(), s!.frame).toContain(text);
};

const OLD = '20261224-101112';
const NEW = '20261228-124500';
const idOf = (name: string): string => computers.find((c) => c.name === name)!.id;

/** Four computers can take a new version. atlas's restart gets no answer and never happens, granite waits behind it on the same
 *  server, borealis refuses, harbor restarts. */
function world(sent: string[]) {
  const four = ['atlas', 'borealis', 'granite', 'harbor'].map(idOf);
  const programs = (id: string) => {
    const ready = !(id === idOf('harbor') && sent.includes(id));
    return { hoody_programs: { running_version: ready ? OLD : NEW, available_version: NEW, update_ready: ready } };
  };
  return (inner: (...a: unknown[]) => Promise<unknown>) => async (method: string, url: string, ...rest: unknown[]): Promise<unknown> => {
    const restart = /\/computers\/([0-9a-f]{24})\/restart(\?|$)/.exec(url)?.[1];
    if (restart) {
      sent.push(restart);
      (rest[1] as { onSend?: () => void } | undefined)?.onSend?.();
      if (restart === idOf('harbor')) return { data: {} };
      throw Object.assign(new Error('no restart'), restart === idOf('borealis') ? { status: 403, code: 'FORBIDDEN' } : { status: 502, code: 'BAD_GATEWAY' });
    }
    const got = await inner(method, url, ...rest) as { data?: { stats?: { id: string }[]; computers?: { id: string }[] } };
    // Each in a realm of its own: computers of one realm would wait for each other, whatever their servers.
    if (got?.data?.computers) return { ...got, data: { ...got.data, computers: got.data.computers.map((x) => (four.includes(x.id) ? { ...x, realm_ids: [x.id] } : x)) } };
    if (/\/projects\/[0-9a-f]{24}\/stats(\?|$)/.test(url)) {
      return { ...got, data: { ...got.data, stats: (got.data?.stats ?? []).map((x) => (four.includes(x.id) ? { ...x, ...programs(x.id) } : x)) } };
    }
    const one = /\/computers\/([0-9a-f]{24})\/stats(\?|$)/.exec(url)?.[1];
    return one && four.includes(one) ? { ...got, data: { ...got.data, id: one, ...programs(one) } } : got;
  };
}

test('the window has no element and no stylesheet of the web alone', () => {
  const source = readFileSync(new URL('./parts/VersionUpdates.tsx', import.meta.url), 'utf8');
  // A tag stands after a space or a bracket, a type argument after a name. A span is text in both.
  expect(source.match(/(?<!\w)<(?!span\b)[a-z][\w-]*|['"][^'"\n]*\.css['"]/g) ?? []).toEqual([]);
});

for (const [cols, rows] of [[120, 50], [80, 50]] as const) {
  test(`${cols} columns: every computer's step is in the window, from the press to one that didn't come back`, async () => {
    const sent: string[] = [];
    // The looks at a restarting computer follow each other quickly once its first step was seen.
    let quick = false;
    s = await renderPage({ page: 'computers', path: '/computers', cols, rows, wrapHoody: world(sent) as never });
    const kept = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void, ms?: number, ...a: unknown[]) => kept(fn, quick && ms === RESTART_ASK_MS ? 20 : ms, ...a)) as typeof setTimeout;
    try {
      await s.settle();
      await press('button', strings['version.ask']);
      expect(words(), s.frame).toContain(strings['version.title']);
      await press('button', strings['version.go_other'].replace('{{count}}', '4'));
      expect(s.failures).toEqual([]);
      expect(crashShown(s.frame), s.frame).toBeFalsy();
      await has(strings['version.refused']);
      expect(words(), s.frame).toContain(strings['version.restarting']);
      expect(words(), s.frame).toContain(strings['version.waiting']);
      expect(words(), s.frame).toContain(strings['version.closeWarning']);
      quick = true;
      await has(strings['version.slow']);
      await has(strings['version.current']);
      await has(strings['version.afterSlow'].replace('{{name}}', 'atlas'));
      for (const name of ['atlas', 'borealis', 'granite', 'harbor']) expect(words(), s.frame).toContain(name);
      expect(find('link', strings['version.look'].replace('{{name}}', 'atlas')), s.frame).toBeDefined();
      expect(find('button', strings['version.anyway']), s.frame).toBeDefined();
      expect(sent.sort()).toEqual(['atlas', 'borealis', 'harbor'].map(idOf).sort());
      expect(s.failures).toEqual([]);
      expect(s.dom.unknownTags).toEqual({});
    } finally { globalThis.setTimeout = kept; }
  }, 240_000);
}
