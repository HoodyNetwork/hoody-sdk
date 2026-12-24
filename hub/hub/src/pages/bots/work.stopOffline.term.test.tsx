// A task's Stop in the terminal while its host says offline: the open task's Stop and an open confirm wait and say why, and
// work again once the host is back online. A terminal session reports no such event by itself today (online.web.term.ts), so the
// test gives it: this checks what is drawn and held, not that a terminal notices a lost connection.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { hostEnv } from '@core';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import S from './strings.en.json';

const env = hostEnv() as unknown as { onLifecycle: (type: string, cb: (e: unknown) => void) => () => void };
const real = env.onLifecycle;
const heard = new Map<string, Set<(e: unknown) => void>>();
const host = (type: 'online' | 'offline') => { for (const cb of heard.get(type) ?? []) cb({ type }); };

let s: PageSession | null = null;
beforeEach(() => {
  heard.clear();
  env.onLifecycle = (type, cb) => {
    const off = real(type, cb);
    const set = heard.get(type) ?? new Set();
    heard.set(type, set.add(cb));
    return () => { set.delete(cb); off(); };
  };
});
afterEach(() => { s?.close(); s = null; env.onLifecycle = real; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string): SemNode[] => queryAllByRole(tree(), role, { name });
async function find(role: Role, name: string): Promise<SemNode> {
  for (let i = 0; i < 20 && all(role, name).length === 0; i++) await s!.settle();
  const n = all(role, name)[0];
  expect(n, `${role} "${name}" not on screen:\n${s!.frame}`).toBeDefined();
  return n!;
}
const isOff = (n: SemNode): boolean => n.states.disabled === true;

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`offline, the open task's Stop and its confirm wait and say why (${cols}x${rows})`, async () => {
    s = await renderPage({ page: 'bots', fx: 'working', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=work&wsel=sess-a1', cols, rows, settleMs: 3000 });
    expect(isOff(await find('button', S['work.stopMenu']))).toBe(false);

    host('offline');
    await s.settle();
    const off = await find('button', S['work.stopMenu']);
    expect(isOff(off)).toBe(true);
    expect(off.description ?? '').toContain(S['line.offline']);

    host('online');
    await s.settle();
    act(await find('button', S['work.stopMenu']), 'press');
    await s.settle();
    expect(isOff(await find('button', S['work.stopGo']))).toBe(false);
    host('offline');
    await s.settle();
    const go = await find('button', S['work.stopGo']);
    expect(isOff(go)).toBe(true);
    // A held button draws its reason while it has the focus (kit Dialog.term), and Enter on it sends nothing.
    act(go, 'focus');
    await s.settle();
    expect(s.frame).toContain(S['line.offline']);
    await s.keys.press('enter');
    await s.settle();
    expect(isOff(await find('button', S['work.stopGo'])), 'the confirm stays open and held').toBe(true);
    expect(s.errors.filter((e) => e.includes('without a reason'))).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
