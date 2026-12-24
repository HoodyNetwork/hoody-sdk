// computerOpened.ts: a computer counts as opened only when one of its program pages was handed to the browser or loaded
// in a page; it is the shown account's, kept beside Home's own stored preferences, and never invented.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteComputerOpened, openedIdOf, useComputerOpened } from './computerOpened';
import { cryptIdleForTests, cryptReady } from './cryptStore';
import { setIdentity } from './ctx';
import { hostEnv, installHostEnv, resetHostEnvForTests } from './host-env';
import { programOfPortUrl, setProxyDomain } from './hosts';
import { accountPref, resetPrefs } from './prefs';
import { boot, OTHER, UID } from './test/env';

const P = '64f0ada000000000000000aa';
const C = '64f0ada000000000000000bb';
const url = (program: string, port = 1, computer = C) => `https://${P}-${computer}-${program}-${port}.node-1.proxy.example.net/`;
const doc = () => accountPref('hub_home_v1', (v) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {}));
async function show(id: string): Promise<void> { setIdentity({ id, banned: false }); await cryptReady(); await cryptIdleForTests(); }

let now: string | null = null;
function Probe() { now = useComputerOpened(); return null; }

beforeEach(async () => { boot(); resetPrefs(); setProxyDomain('proxy.example.net'); await show(UID); });
afterEach(async () => { await cryptIdleForTests(); setProxyDomain(null); resetHostEnvForTests(); vi.restoreAllMocks(); });

describe('what an address opens', () => {
  it('reads the computer and the program from the whole address, else nothing', () => {
    expect(programOfPortUrl(url('terminal'))).toEqual({ computer: C, program: 'terminal' });
    expect(programOfPortUrl(url('http', 8080))).toEqual({ computer: C, program: 'http' });
    expect(programOfPortUrl('https://example.com/')).toBeNull();
  });
});

describe('a computer was opened', () => {
  it('by its terminal, its desktop or a page on its files; not by an HTTP port, another site or a bad address', () => {
    render(<Probe />);
    for (const other of [url('http', 8080), url('agent'), 'https://example.com/', 'nope']) act(() => noteComputerOpened(other));
    expect(now).toBeNull();
    act(() => noteComputerOpened(url('terminal')));
    expect(now).toBe(C);
    const next = '64f0ada000000000000000cc';
    act(() => noteComputerOpened(url('desktop', 1, next)));
    expect(now).toBe(next);
  });

  it('through the one opener every "Open in a new tab" uses, and not when the browser refused it', () => {
    let opens = true;
    resetHostEnvForTests({ unresolved: true });
    installHostEnv({ openExternal: () => opens } as never);
    render(<Probe />);
    opens = false;
    act(() => { hostEnv().openExternal?.(url('terminal')); });
    expect(now).toBeNull();
    opens = true;
    act(() => { hostEnv().openExternal?.(url('terminal')); });
    expect(now).toBe(C);
  });

  it("is stored beside what Home keeps there, and is this account's only", async () => {
    doc().set({ order: ['home:keys'], hidden: [], welcomed: true });
    act(() => noteComputerOpened(url('terminal')));
    await cryptIdleForTests();
    expect(doc().get()).toEqual({ order: ['home:keys'], hidden: [], welcomed: true, opened: C });
    render(<Probe />);
    await act(async () => { await show(OTHER); });
    expect(now).toBeNull();
    await act(async () => { await show(UID); });
    expect(now).toBe(C);
  });

  it('a stored value that is no computer id reads as not known', () => {
    for (const bad of [null, {}, { opened: 'atlas' }, { opened: 7 }, { opened: C.toUpperCase() }]) expect(openedIdOf(bad)).toBeNull();
    expect(openedIdOf({ opened: C })).toBe(C);
  });
});
