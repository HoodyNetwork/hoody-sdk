// runTerm (run.ts): the lifecycle around one renderer on given streams.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A click sent right after a resize is hit-tested on the new layout (input waits for the first frame at the new size) | 'click after resize' |
// | 2 | quit ends: the alternate screen is left and `closed` settles with reason quit | 'quit' |
// | 3 | A render error in the shell ends as a crash (reported after the restore), never a hang | 'crash' |
// | 4 | A throw while the caller builds its app (o.render) rejects the run only after the terminal is given back: the other screen is left, the run's input listener is off the given stdin | 'render throws' |
// | 5 | The Hub's colour tier is the engine's colour mode: 16-colour and mono tiers write no 24-bit or 256-palette colour; no tier leaves the engine's own choice | 'colour tier' |
// | 6 | A suspend (Ctrl+Z) overtaken by the end of the run never stops the process: the stop is skipped once the run is ending | 'suspend overtaken by the end' |
import { expect, setDefaultTimeout, test } from 'bun:test';
import { PassThrough, Writable } from 'node:stream';
import { createElement, useState } from 'react';
import { PALETTE_QUERY, askPalette, runTerm, type TermControl } from './run';
import { Box, Pressable, Text } from '../prim';
import { ansi16Slot, setColourTier } from '../prim/tokens';

setDefaultTimeout(30_000);

function streams(cols: number, rows: number) {
  const size = { cols, rows };
  let out = '';
  const stdin = new PassThrough() as unknown as NodeJS.ReadStream & PassThrough;
  Object.assign(stdin, { isTTY: true, setRawMode: () => stdin });
  const w = new Writable({ write(c, _e, done) { out += String(c); done(); } });
  Object.defineProperties(w, { isTTY: { value: true }, columns: { get: () => size.cols }, rows: { get: () => size.rows } });
  return {
    stdin, stdout: w as unknown as NodeJS.WriteStream, text: () => out,
    resize: (c: number, r: number) => { size.cols = c; size.rows = r; w.emit('resize'); },
    /** SGR mouse press + release at a 0-based cell. */
    click: (x: number, y: number) => { stdin.write(`\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`); },
  };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('click after resize', async () => {
  const s = streams(200, 30);
  const hits: string[] = [];
  // The button sits at the right edge: at 200 columns x≈190, at 100 columns x≈90.
  function App() {
    const [n] = useState(0);
    return createElement(Box, { dir: 'row', width: '100%', justify: 'end', children:
      createElement(Pressable, { onPress: () => hits.push('hit' + n), children: createElement(Text, { children: '[ Press ]' }) }) });
  }
  const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 200, height: 30, render: () => createElement(App) });
  await wait(300);
  s.resize(100, 30);
  // At once (well inside the renderer's resize debounce): the new place of the button.
  s.click(94, 0);
  await wait(800);
  expect(hits).toEqual(['hit0']);
  // The renderer did take the new size.
  expect(run.renderer.width).toBe(100);
  await run.end({ reason: 'quit', code: 0 });
});

test('quit', async () => {
  const s = streams(60, 10);
  let ctl!: TermControl;
  const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 60, height: 10, render: (c) => { ctl = c; return createElement(Text, { children: 'hello' }); } });
  await wait(200);
  ctl.quit();
  expect(await run.closed).toEqual({ reason: 'quit', code: 0 });
  expect(s.text()).toContain('\x1b[?1049l');
});

test('crash', async () => {
  const s = streams(60, 10);
  const said: string[] = [];
  function Bad(): never { throw new Error('shell broke'); }
  const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 60, height: 10, report: (t) => said.push(t), render: () => createElement(Bad) });
  const exit = await run.closed;
  expect(exit.reason).toBe('crash');
  expect(said.join('\n')).toContain('shell broke');
});

test('render throws', async () => {
  const s = streams(60, 10);
  const before = s.stdin.listenerCount('data');
  let err: unknown = null;
  try {
    await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 60, height: 10, report: () => {}, render: () => { throw new Error('app build broke'); } });
  } catch (e) { err = e; }
  expect((err as Error | null)?.message).toBe('app build broke');
  // Given back by the time the caller hears of it: nobody holds an `end` for this run.
  expect(s.text()).toContain('\x1b[?1049h');
  expect(s.text()).toContain('\x1b[?1049l');
  expect(s.stdin.listenerCount('data')).toBe(before);
});

test('colour tier: the engine writes colours in the Hub tier (ansi16: SGR 30-37/90-97 only; mono: none); no tier = the engine decides', async () => {
  const draw = async (tier: 'truecolor' | 'ansi256' | 'ansi16' | 'mono' | undefined) => {
    const s = streams(40, 6);
    let ctl: TermControl | null = null;
    const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 40, height: 6, ...(tier ? { colourTier: tier } : {}), render: (c) => { ctl = c; return createElement(Text, { colour: 'danger', children: 'tinted words' }); } });
    await wait(300);
    const mode = (run.renderer as unknown as { colorMode: string }).colorMode;
    ctl!.quit();
    await run.closed;
    return { mode, out: s.text() };
  };
  const rich = /\x1b\[[0-9;]*[34]8;[25];/;
  const a16 = await draw('ansi16');
  expect(a16.mode).toBe('ansi16');
  expect(a16.out).toContain('tinted words');
  expect(a16.out).not.toMatch(rich);
  expect(a16.out).toMatch(/\x1b\[[0-9;]*(3[0-7]|9[0-7])[;m]/);
  // 256 colours: palette entries (38;5;n), never 24-bit values.
  const a256 = await draw('ansi256');
  expect(a256.mode).toBe('ansi256');
  expect(a256.out).toMatch(/\x1b\[[0-9;]*38;5;\d+[;m]/);
  expect(a256.out).not.toMatch(/\x1b\[[0-9;]*[34]8;2;/);
  const mono = await draw('mono');
  expect(mono.mode).toBe('mono');
  expect(mono.out).not.toMatch(rich);
  expect((await draw('truecolor')).mode).toBe('truecolor');
  // The engine's own rule when nothing is asked: mono under NO_COLOR, else its detection.
  expect((await draw(undefined)).mode).toBe((process.env.NO_COLOR ?? '') !== '' ? 'mono' : 'auto');
});

// A terminal as the palette question sees it: `answers` says which questions it replies to.
const XTERM = ['000000', 'cd0000', '00cd00', 'cdcd00', '0000ee', 'cd00cd', '00cdcd', 'e5e5e5', '7f7f7f', 'ff0000', '00ff00', 'ffff00', '5c5cff', 'ff00ff', '00ffff', 'ffffff'];
const SOLARIZED = ['073642', 'dc322f', '859900', 'b58900', '268bd2', 'd33682', '2aa198', 'eee8d5', '002b36', 'cb4b16', '586e75', '657b83', '839496', '6c71c4', '93a1a1', 'fdf6e3'];
const rgb16 = (h: string) => `rgb:${h.slice(0, 2)}${h.slice(0, 2)}/${h.slice(2, 4)}${h.slice(2, 4)}/${h.slice(4, 6)}${h.slice(4, 6)}`;
type Answers = { slots?: string[]; fg?: string; bg?: string; da?: boolean; only?: (slot: number) => boolean };
/** The replies a terminal with these answers gives to the bytes written to it, in the order asked. */
function replies(written: string, t: Answers): string {
  let out = '';
  for (const m of written.matchAll(/\x1b\](\d+);(?:(\d+);)?\?\x07|\x1b\[c/g)) {
    if (m[0] === '\x1b[c') { if (t.da !== false) out += '\x1b[?1;2c'; }
    else if (m[1] === '4') { const i = Number(m[2]); if (t.slots && (t.only?.(i) ?? true)) out += `\x1b]4;${i};${rgb16(t.slots[i]!)}\x07`; }
    else if (m[1] === '10') { if (t.fg) out += `\x1b]10;${rgb16(t.fg)}\x07`; }
    else if (m[1] === '11') { if (t.bg) out += `\x1b]11;${rgb16(t.bg)}\x1b\\`; }
    // OSC 12-19 (cursor, pointer, Tektronix, highlight): most terminals answer few of them; this one answers none.
  }
  return out;
}
function fakeTerminal(t: Answers, o: { stale?: string; chunk?: number } = {}) {
  let seen: (bytes: string) => void = () => {};
  const asked: string[] = [];
  return {
    asked,
    io: {
      tap: (f: (bytes: string) => void) => { seen = f; if (o.stale) queueMicrotask(() => { seen(o.stale!); }); return () => { seen = () => {}; }; },
      write: (q: string) => {
        asked.push(q);
        const r = replies(q, t);
        const n = o.chunk ?? r.length;
        for (let i = 0; i < r.length; i += Math.max(1, n)) { const part = r.slice(i, i + Math.max(1, n)); setTimeout(() => { seen(part); }, 1 + i / Math.max(1, n)); }
      },
    },
  };
}
const timed = async <T,>(f: () => Promise<T>): Promise<{ value: T; ms: number }> => { const t0 = performance.now(); const value = await f(); return { value, ms: performance.now() - t0 }; };

test('the palette question asks for 16 entries, the text and the ground, and never for the colours it has no use for', () => {
  expect(PALETTE_QUERY.match(/\x1b\]4;\d+;\?\x07/g)?.length).toBe(16);
  expect(PALETTE_QUERY).toContain('\x1b]10;?\x07\x1b]11;?\x07');
  expect(PALETTE_QUERY).not.toMatch(/\x1b\]1[2-9];/);
  expect(PALETTE_QUERY.endsWith('\x1b[c\x1b[c')).toBe(true);
});

test('the palette question: a full answer is taken at once', async () => {
  const t = fakeTerminal({ slots: XTERM, fg: 'e5e5e5', bg: '000000', da: false });
  const r = await timed(() => askPalette(t.io, 400));
  expect(r.value).toEqual({ slots: XTERM.map((h) => '#' + h), fg: '#e5e5e5', bg: '#000000' });
  expect(r.ms).toBeLessThan(200);
  expect(t.asked).toEqual([PALETTE_QUERY]);
});

test('the palette question: a partial answer is used, with no wait for what is not coming', async () => {
  // Half the entries and no text colour: the second "what are you" reply ends the wait.
  const t = fakeTerminal({ slots: XTERM, bg: '000000', only: (i) => i < 8 });
  const r = await timed(() => askPalette(t.io, 400));
  expect(r.ms).toBeLessThan(200);
  expect(r.value).toEqual({ slots: [...XTERM.slice(0, 8).map((h) => '#' + h), ...Array<null>(8).fill(null)], fg: null, bg: '#000000' });
});

test('the palette question: the reply to an earlier "what are you" does not end it before the colours', async () => {
  const t = fakeTerminal({ slots: XTERM, fg: 'e5e5e5', bg: '000000', only: (i) => i !== 15 }, { stale: '\x1b[?62;4c', chunk: 7 });
  const r = await askPalette(t.io, 400);
  expect(r?.slots.filter((x) => x !== null).length).toBe(15);
  expect(r?.fg).toBe('#e5e5e5');
});

test('the palette question: a terminal that only says what it is gives no palette, at once; one that says nothing, after the bound', async () => {
  const quiet = await timed(() => askPalette(fakeTerminal({}).io, 400));
  expect(quiet.value).toBeNull();
  expect(quiet.ms).toBeLessThan(200);
  // The ground is what everything is measured against: entries without it are no palette.
  expect(await askPalette(fakeTerminal({ slots: XTERM, fg: 'e5e5e5' }).io, 400)).toBeNull();
  const silent = await timed(() => askPalette(fakeTerminal({ da: false }).io, 120));
  expect(silent.value).toBeNull();
  expect(silent.ms).toBeGreaterThanOrEqual(100);
  expect(silent.ms).toBeLessThan(400);
  // A writer that throws is no terminal to ask.
  expect(await askPalette({ tap: () => () => {}, write: () => { throw new Error('closed'); } }, 400)).toBeNull();
});

test('the palette question reads every reply form: 8 and 16 bit channels, #rrggbb, BEL and ST', async () => {
  let seen: (b: string) => void = () => {};
  const p = askPalette({ tap: (f) => { seen = f; return () => {}; }, write: () => {} }, 300);
  seen('\x1b]4;1;rgb:cd/00/00\x07\x1b]4;2;rgb:0000/cdcd/0000\x1b\\\x1b]4;3;#CDCD00\x07\x1b]4;99;rgb:ff/ff/ff\x07\x1b]10;rgb:f/f/f\x07');
  seen('\x1b]11;rgb:0000/2b2b/3636\x07\x1b[?1;2c\x1b[?1;2c');
  const r = await p;
  expect(r?.slots.slice(0, 4)).toEqual([null, '#cd0000', '#00cd00', '#cdcd00']);
  expect([r?.fg, r?.bg]).toEqual(['#ffffff', '#002b36']);
});

/** A mount on streams that behave as a terminal with these answers; returns what was written and how long the start took. */
async function mount16(t: Answers | null, role: 'muted' | 'line') {
  const s = streams(40, 6);
  let seen = 0;
  const poll = setInterval(() => {
    const out = s.text();
    if (t) { const r = replies(out.slice(seen), t); if (r) s.stdin.write(r); }
    seen = out.length;
  }, 2);
  let ctl: TermControl | null = null;
  const t0 = performance.now();
  const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 40, height: 6, colourTier: 'ansi16', render: (c) => { ctl = c; return createElement(Text, { colour: role, children: 'tinted words' }); } });
  const ms = performance.now() - t0;
  await wait(200);
  clearInterval(poll);
  ctl!.quit();
  await run.closed;
  return { out: s.text(), ms };
}
const sgrOf = (out: string): string | undefined => /\x1b\[(\d+)m\x1b\[49mtinted words/.exec(out)?.[1];

test('16 colours: a terminal that answers OSC 4, 10 and 11 only starts without a wait and gets its own slots', async () => {
  // The mount sets the tier the components draw in (app/lifecycle.ts); here the test does.
  setColourTier('ansi16');
  try {
    // xterm's palette: muted words are its grey (slot 8, SGR 90), where the no-answer table has the light grey (37).
    const known = await mount16({ slots: XTERM, fg: 'e5e5e5', bg: '000000' }, 'muted');
    expect(sgrOf(known.out)).toBe('90');
    expect(known.ms).toBeLessThan(350);
    // The mount's end forgets the palette: the next terminal is asked again.
    expect(ansi16Slot('muted')).toBe(7);
    // A terminal that only says what it is (a multiplexer): the no-answer table, and no wait for colours.
    const mux = await mount16({}, 'muted');
    expect(sgrOf(mux.out)).toBe('37');
    expect(mux.ms).toBeLessThan(350);
    // One that says nothing at all still starts, after the bound, on the no-answer table.
    const silent = await mount16(null, 'muted');
    expect(sgrOf(silent.out)).toBe('37');
    expect(silent.out).not.toMatch(/\x1b\[[0-9;]*[34]8;[25];/);
  } finally { setColourTier('truecolor'); }
});

test('16 colours on Solarized Dark: borders stay visible (its slot 8 is its own ground)', async () => {
  setColourTier('ansi16');
  try {
    const sol = await mount16({ slots: SOLARIZED, fg: '839496', bg: '002b36' }, 'line');
    // Never slot 8 (SGR 90: 1.00:1 on this ground); the palette's light grey reads.
    expect(sgrOf(sol.out)).toBe('37');
    expect(sol.ms).toBeLessThan(350);
  } finally { setColourTier('truecolor'); }
});

test('suspend overtaken by the end', async () => {
  const s = streams(60, 10);
  let ctl!: TermControl;
  const p = process as unknown as { kill: (pid: number, sig?: string) => boolean };
  const realKill = p.kill;
  const stops: string[] = [];
  // Never a real stop of the test process: the stop signal is recorded, anything else goes through.
  p.kill = (pid, sig) => { if (sig === 'SIGSTOP') { stops.push(sig); return true; } return realKill.call(process, pid, sig); };
  try {
    const run = await runTerm({ stdin: s.stdin, stdout: s.stdout, width: 60, height: 10, process: true, report: () => {}, render: (c) => { ctl = c; return createElement(Text, { children: 'hello' }); } });
    await wait(200);
    // The renderer's suspend takes a while: the run ends meanwhile.
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const r = run.renderer as unknown as { suspend: () => Promise<void> };
    r.suspend = async () => { await gate; };
    expect(ctl.suspend).toBeDefined();
    ctl.suspend!();
    await wait(20);
    ctl.quit();
    expect(await run.closed).toEqual({ reason: 'quit', code: 0 });
    release();
    await wait(50);
    expect(stops).toEqual([]);
  } finally {
    p.kill = realKill;
  }
});
