// Names in an answer as a person meets them: what is pressable, what a press opens, and what stays plain.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LinkHost, type LinkHostValue } from '../linkHost';
import { Prose } from '../Reply';
import { ResultRow } from '../ResultRow';
import type { ConvBlock, StepView } from '../source';
import { Things } from './Things';

const atlas = { id: 'c0a7150000000000000000a1', project: 'p1', name: 'atlas' };
/** Anything one can press: a name in the words is no <button>. */
const PRESSED = 'button, [role="button"]';
const N = 'a1b2c3d4e5f6a7b8c9d0e1f1';
const rows: StepView[] = [{ id: 's1', state: 'ok', verb: 'Run', notes: [{ id: N, notebook: 'nb01', did: 'changed', added: ['First', 'Second'] }] }];
const TURNS: ConvBlock[][] = [[{ k: 'steps', key: 'k', label: '', state: 'ok', rows }]];
const hostOf = (o: Partial<LinkHostValue> = {}): LinkHostValue => ({
  realm: 'global', lives: atlas, runs: atlas, computers: null, openHub: vi.fn(), beside: vi.fn(), noteName: vi.fn(async () => 'Welcome'), ...o,
});
const show = async (host: LinkHostValue, text = 'I changed **Welcome**.', live = false) => {
  const view = (turns = TURNS) => <LinkHost value={host}><Things turns={turns}><Prose text={text} marks caret={live} /><ResultRow text={text} steps={rows} /></Things></LinkHost>;
  const r = render(view());
  await act(async () => { await Promise.resolve(); });
  return { ...r, again: () => r.rerender(view([...TURNS])) };
};
// happy-dom has an observer that never reports: without one every answer counts as near (Things.tsx). 'a long chat' brings its own.
beforeEach(() => { vi.stubGlobal('IntersectionObserver', undefined); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('a note in an answer', () => {
  it('opens beside the chat with its exact ids, once per press, and nothing opens by itself', async () => {
    const host = hostOf();
    await show(host);
    expect(host.beside).not.toHaveBeenCalled();
    expect(host.openHub).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Welcome' })[0]!);
    expect(host.beside).toHaveBeenCalledTimes(1);
    expect(host.beside).toHaveBeenCalledWith({ note: { computer: atlas, notebook: 'nb01', id: N, name: 'Welcome', page: `/notes?sel=${encodeURIComponent(`${atlas.id}~${N}`)}` } });
  });
  it('without a place beside the chat it opens its own page', async () => {
    const { beside: _, ...none } = hostOf();
    await show(none);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Welcome' })[0]!);
    expect(none.openHub).toHaveBeenCalledWith(`/notes?sel=${encodeURIComponent(`${atlas.id}~${N}`)}`);
  });
  it('is asked for once, however often the chat is drawn', async () => {
    const host = hostOf(), r = await show(host);
    r.again(); r.again();
    await act(async () => { await Promise.resolve(); });
    expect(host.noteName).toHaveBeenCalledTimes(1);
    expect(host.noteName).toHaveBeenCalledWith(atlas, 'nb01', N);
  });
  it('read without its computer and changed with it: one note, asked once, and the change is in the card', async () => {
    const host = hostOf();
    const two: StepView[] = [{ id: 'a', state: 'ok', verb: 'Run', notes: [{ id: N, did: 'read' }] }, { id: 'b', state: 'ok', verb: 'Run', notes: [{ on: atlas.id, id: N, did: 'changed', added: ['One'] }] }];
    const r = render(<LinkHost value={host}><Things turns={[[{ k: 'steps', key: 'k', label: '', state: 'ok', rows: two }]]}><ResultRow text="" steps={two} /></Things></LinkHost>);
    await act(async () => { await Promise.resolve(); });
    expect(host.noteName).toHaveBeenCalledTimes(1);
    expect(r.container.querySelector('[data-thing-row]')?.textContent).toContain('+1');
  });
  const work = (...notes: NonNullable<StepView['notes']>[number][]): ConvBlock[][] => notes.map((x, i) => [{ k: 'steps', key: `w${i}`, label: '', state: 'ok', rows: [{ id: `w${i}`, state: 'ok', verb: 'Run', notes: [x] }] }]);
  const talk = (host: LinkHostValue, turns: ConvBlock[][], text: string) => <LinkHost value={host}><Things turns={turns}><Prose text={text} marks /></Things></LinkHost>;
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  it('renamed by the agent in the open chat: asked again, and pressable under the new name', async () => {
    let name = 'Welcome';
    const host = hostOf({ noteName: vi.fn(async () => name) }), text = '**Welcome** is now **Start here**.';
    const r = render(talk(host, work({ id: N, did: 'read' }), text));
    await settle();
    expect(screen.getByRole('button', { name: 'Open Welcome' })).toBeTruthy();
    name = 'Start here';
    r.rerender(talk(host, work({ id: N, did: 'read' }, { id: N, did: 'changed' }), text));
    await settle();
    expect(host.noteName).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Open Start here' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open Welcome' })).toBeNull();
  });
  it('a late answer to the earlier question does not bring the old name back', async () => {
    const say: ((x: string) => void)[] = [];
    const host = hostOf({ noteName: vi.fn(() => new Promise<string | null>((r) => { say.push(r); })) }), text = '**Welcome** is now **Start here**.';
    const r = render(talk(host, work({ id: N, did: 'read' }), text));
    r.rerender(talk(host, work({ id: N, did: 'read' }, { id: N, did: 'changed' }), text));
    say[1]!('Start here'); await settle();
    say[0]!('Welcome'); await settle();
    expect(screen.getByRole('button', { name: 'Open Start here' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open Welcome' })).toBeNull();
  });
  it('not answered, then worked on again: asked again; one that was answered is not', async () => {
    const noteName = vi.fn(async () => 'Welcome').mockRejectedValueOnce(new Error('x')), host = hostOf({ noteName });
    const r = render(talk(host, work({ id: N, did: 'read' }), '**Welcome**'));
    await settle();
    expect(screen.queryByRole('button', { name: 'Open Welcome' })).toBeNull();
    r.rerender(talk(host, work({ id: N, did: 'read' }, { id: N, did: 'read' }), '**Welcome**'));
    await settle();
    expect(screen.getByRole('button', { name: 'Open Welcome' })).toBeTruthy();
    r.rerender(talk(host, work({ id: N, did: 'read' }, { id: N, did: 'read' }, { id: N, did: 'read' }), '**Welcome**'));
    await settle();
    expect(noteName).toHaveBeenCalledTimes(2);
  });
  it('a computer that does not run is not asked, and its name still counts as one of two', async () => {
    const row = (id: string, status: string) => ({ id, project_id: 'p1', name: 'nova', status });
    const ask = async (...rows: ReturnType<typeof row>[]) => {
      const host = hostOf({ computers: { rows, complete: true, failed: false } });
      render(talk(host, work({ on: 'nova', id: N, did: 'read' }), '**Welcome**'));
      await settle(); cleanup();
      return vi.mocked(host.noteName!).mock.calls.length;
    };
    expect(await ask(row('c0a7150000000000000000a2', 'stopped'))).toBe(0);
    expect(await ask(row('c0a7150000000000000000a2', 'running'))).toBe(1);
    expect(await ask(row('c0a7150000000000000000a2', 'running'), row('c0a7150000000000000000a3', 'stopped'))).toBe(0);
  });
  it('deleted, without access or not reached: the word stays, no button, and the card says only that a note was changed', async () => {
    for (const noteName of [vi.fn(async () => null), vi.fn(async () => { throw new Error('x'); })]) {
      const r = await show(hostOf({ noteName }));
      expect(r.container.textContent).toContain('Welcome');
      expect(screen.queryByRole('button', { name: /Welcome/ })).toBeNull();
      expect(r.container.querySelector('[data-thing-row]')).toBeNull();
      expect(r.container.querySelector('[data-result-row]')!.textContent).toBe('A note was changed');
      cleanup();
    }
  });
  it('a host that asks no Notes, and an answer still being written: no button in the words', async () => {
    const { noteName: _, ...none } = hostOf();
    await show(none);
    expect(screen.queryByRole('button', { name: 'Open Welcome' })).toBeNull();
    cleanup();
    const r = await show(hostOf(), undefined, true);
    expect(r.container.querySelector('[data-prose]')!.querySelector(PRESSED)).toBeNull();
  });
  it('is pressed with the keyboard too, and breaks over two lines like the words it stands for', async () => {
    const host = hostOf();
    await show(host);
    const name = screen.getAllByRole('button', { name: 'Open Welcome' })[0]!;
    // (A browser never breaks a <button>.)
    expect([name.tagName, name.tabIndex]).toEqual(['SPAN', 0]);
    for (const key of ['Enter', ' ']) { fireEvent.keyDown(name, { key }); fireEvent.keyUp(name, { key }); }
    expect(host.beside).toHaveBeenCalledTimes(2);
  });
  it('a link the answer wrote itself is never dressed as ours', async () => {
    const r = await show(hostOf(), 'See [Welcome](https://example.com/auth/home#/notes).');
    expect(r.container.querySelector('[data-prose]')!.querySelector(PRESSED)).toBeNull();
  });
});

describe('a long chat', () => {
  /** What waits for an idle browser; `idle` is one such moment. */
  let waits: (() => void)[] = [];
  const idle = () => act(() => { const now = waits; waits = []; for (const f of now) f(); });
  beforeEach(() => { waits = []; vi.stubGlobal('requestIdleCallback', (f: () => void) => waits.push(f)); });
  it('an answer far from the screen keeps its plain words, and its row its name and room; near it both are pressable', async () => {
    const seen = new Set<Element>();
    let come: (el: Element) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(tell: (e: unknown[]) => void) { come = (target) => { tell([{ target, isIntersecting: true }]); }; }
      observe(el: Element) { seen.add(el); } unobserve(el: Element) { seen.delete(el); } disconnect() { seen.clear(); }
    });
    const r = await show(hostOf());
    const prose = r.container.querySelector('[data-prose]')!, room = r.container.querySelector('[data-thing-room]')!;
    expect(prose.textContent).toBe('I changed Welcome.');
    expect(room.childNodes).toHaveLength(0);
    expect(r.container.querySelector(PRESSED)).toBeNull();
    act(() => { come(prose); });
    // Only when the browser is idle.
    expect(prose.querySelector(PRESSED)).toBeNull();
    idle();
    expect(prose.querySelectorAll(PRESSED)).toHaveLength(1);
    expect(prose.textContent).toBe('I changed Welcome.');
    expect(r.container.querySelector('[data-thing-row]')).toBeNull();
    act(() => { come(room); });
    idle();
    expect(r.container.querySelector('[data-thing-room], [data-thing-waits]')).toBeNull();
    expect(r.container.querySelector('[data-thing-row]')!.textContent).toContain('Welcome+2');
    expect(r.container.querySelectorAll('[data-thing-row] button').length).toBeGreaterThan(1);
    // Reached once is enough: nobody looks at them any more, and gone they leave nothing behind.
    expect(seen.has(prose) || seen.has(room)).toBe(false);
    r.unmount();
    expect(seen.size).toBe(0);
  });
  it('comes to two answers in one idle moment, the last ones first', async () => {
    let all: (els: Element[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(tell: (e: unknown[]) => void) { all = (els) => { tell(els.map((target) => ({ target, isIntersecting: true }))); }; }
      observe() {} unobserve() {} disconnect() {}
    });
    const r = render(<LinkHost value={hostOf()}><Things turns={TURNS}>{[0, 1, 2, 3, 4].map((i) => <Prose key={i} text={`${i}: **Welcome**.`} marks />)}</Things></LinkHost>);
    await act(async () => { await Promise.resolve(); });
    const answers = [...r.container.querySelectorAll('[data-prose]')], named = () => answers.map((x) => x.querySelectorAll(PRESSED).length);
    act(() => { all(answers); });
    const steps = [named()];
    for (let i = 0; i < 3; i += 1) { idle(); steps.push(named()); }
    expect(steps).toEqual([[0, 0, 0, 0, 0], [0, 0, 0, 1, 1], [0, 1, 1, 1, 1], [1, 1, 1, 1, 1]]);
  });
  it('one that was only scrolled past is off the list: the answer one stops at comes first', async () => {
    let tell: (els: Element[], near: boolean) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(say: (e: unknown[]) => void) { tell = (els, isIntersecting) => { say(els.map((target) => ({ target, isIntersecting }))); }; }
      observe() {} unobserve() {} disconnect() {}
    });
    const r = render(<LinkHost value={hostOf()}><Things turns={TURNS}>{[0, 1, 2, 3, 4].map((i) => <Prose key={i} text={`${i}: **Welcome**.`} marks />)}</Things></LinkHost>);
    await act(async () => { await Promise.resolve(); });
    const answers = [...r.container.querySelectorAll('[data-prose]')], named = () => answers.map((x) => x.querySelectorAll(PRESSED).length);
    act(() => { tell(answers.slice(1), true); tell(answers.slice(1), false); tell(answers.slice(0, 1), true); });
    idle();
    expect(named()).toEqual([1, 0, 0, 0, 0]);
    // Scrolled back to, it has its turn.
    act(() => { tell([answers[3]!], true); });
    idle();
    expect(named()).toEqual([1, 0, 0, 1, 0]);
  });
  it('a note renamed while its answer is near: the new name can be pressed, the old one no more', async () => {
    let come: (el: Element) => void = () => undefined, name = 'Welcome';
    vi.stubGlobal('IntersectionObserver', class {
      constructor(tell: (e: unknown[]) => void) { come = (target) => { tell([{ target, isIntersecting: true }]); }; }
      observe() {} unobserve() {} disconnect() {}
    });
    const host = hostOf({ noteName: vi.fn(async () => name) });
    const turns = (n: number): ConvBlock[][] => Array.from({ length: n }, (_, i) => [{ k: 'steps', key: `k${i}`, label: '', state: 'ok', rows: [{ ...rows[0]!, id: `s${i}` }] }]);
    const view = (n: number) => <LinkHost value={host}><Things turns={turns(n)}><Prose text="**Welcome** is now **Start here**." marks /></Things></LinkHost>;
    const r = render(view(1));
    await act(async () => { await Promise.resolve(); });
    act(() => { come(r.container.querySelector('[data-prose]')!); });
    idle();
    expect(screen.getByRole('button', { name: 'Open Welcome' })).toBeTruthy();
    name = 'Start here';
    r.rerender(view(2));
    await act(async () => { await Promise.resolve(); });
    idle();
    expect(screen.getByRole('button', { name: 'Open Start here' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open Welcome' })).toBeNull();
  });
  it('the row of a changed note stands from the first drawing, and stays without a name when none comes', async () => {
    for (const [name, waiting, after] of [['Welcome', 0, 1], [null, 1, 0]] as const) {
      let say: (x: string | null) => void = () => undefined;
      const host = hostOf({ noteName: vi.fn(() => new Promise<string | null>((r) => { say = r; })) });
      const r = await show(host);
      const count = (x: string) => r.container.querySelectorAll(x).length;
      expect([count('[data-thing-waits]'), count('[data-thing-row]')]).toEqual([1, 0]);
      await act(async () => { say(name); await Promise.resolve(); });
      expect([count('[data-thing-waits]'), count('[data-thing-row]')]).toEqual([waiting, after]);
      cleanup();
    }
    // Nobody is asked: no room is kept.
    const { noteName: _, ...none } = hostOf();
    expect((await show(none)).container.querySelector('[data-thing-room], [data-thing-waits]')).toBeNull();
  });
  it('an answer that was near and is drawn anew has its names at once', async () => {
    let come: (el: Element) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(tell: (e: unknown[]) => void) { come = (target) => { tell([{ target, isIntersecting: true }]); }; }
      observe() {} unobserve() {} disconnect() {}
    });
    const host = hostOf();
    const drawn: number[] = [];
    const Seen = () => { const at = useRef<HTMLDivElement>(null); useLayoutEffect(() => { drawn.push(at.current!.querySelectorAll(PRESSED).length); }, []); return <div ref={at}><Prose text="I changed **Welcome**." marks /></div>; };
    const view = (on: boolean) => <LinkHost value={host}><Things turns={TURNS}>{on && <Seen />}</Things></LinkHost>;
    const r = render(view(true));
    await act(async () => { await Promise.resolve(); });
    act(() => { come(r.container.querySelector('[data-prose]')!); });
    idle();
    r.rerender(view(false));
    r.rerender(view(true));
    expect(drawn).toEqual([0, 1]);
  });
  it('a chat without a thing watches nothing', async () => {
    const observe = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { observe = observe; unobserve() {} disconnect() {} });
    render(<LinkHost value={hostOf({ runs: null })}><Things turns={[]}><Prose text="**Welcome**" marks /></Things></LinkHost>);
    await act(async () => { await Promise.resolve(); });
    expect(observe).not.toHaveBeenCalled();
  });
});

describe('the card under the answer', () => {
  it('names the changed note, says how much was added and shows it on a press', async () => {
    const r = await show(hostOf());
    const row = r.container.querySelector('[data-thing-row]') as HTMLElement;
    expect(row.textContent).toContain('Welcome');
    expect(row.textContent).toContain('+2');
    expect(row.textContent).not.toContain('First');
    fireEvent.click(screen.getByRole('button', { name: 'What changed' }));
    expect(row.textContent).toContain('First');
    expect(row.textContent).toContain('Second');
  });
  it('its menu opens the own page', async () => {
    const host = hostOf();
    await show(host);
    fireEvent.click(screen.getByRole('button', { name: 'More for Welcome' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Open on its own page' }));
    expect(host.openHub).toHaveBeenCalledWith(`/notes?sel=${encodeURIComponent(`${atlas.id}~${N}`)}`);
  });
});
