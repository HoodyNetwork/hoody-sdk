// The terminal Hub too: a page that waits for a starting computer says that it opens by itself, and does
// (startingWatch.ts, mounted by LiveShellData in both Hubs). The web's own cases are live.starting.test.tsx.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { startingPoll } from '../core/starting-poll';
import programs from '../pages/programs/strings.en.json';
import strings from './strings.en.json';

setDefaultTimeout(120_000);

let s: PageSession | null = null;
const was = { ...startingPoll };
afterEach(() => { s?.close(); s = null; Object.assign(startingPoll, was); });

const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
async function until(ok: () => boolean, tries = 20): Promise<void> { for (let i = 0; i < tries && !ok(); i++) { await wait(50); await s!.settle(); } }
const main = (): string => s!.frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1).replace(/[│┃║└┘┌┐─╭╮╰╯]/g, ' ')).join(' ').replace(/\s+/g, ' ');

/** The fixture world's list, with atlas in the status the test says. */
function wrap(w: { status: string; reads: number }) {
  return (inner: (...a: never[]) => Promise<unknown>) => async (method: string, url: string, ...rest: unknown[]): Promise<unknown> => {
    const got = await (inner as unknown as (...a: unknown[]) => Promise<unknown>)(method, url, ...rest);
    if (method.toUpperCase() !== 'GET' || !/\/computers(\?|$)/.test(url)) return got;
    w.reads += 1;
    const body = got as { data?: { computers?: { name?: string; status?: string }[] } };
    return { ...body, data: { ...body.data, computers: (body.data?.computers ?? []).map((c) => (c.name === 'atlas' ? { ...c, status: w.status } : c)) } };
  };
}

// The world's atlas is days old: being made for that long is a long wait, and the page says why.
test.each([
  ['starting', 'cr.starting.title', 'cr.starting.bodyOpens'],
  ['creating', 'cr.making.title', 'cr.making.long'],
] as const)('Programs: %s, then running: the page opens by itself', async (status, title, body) => {
  // Slow enough that the screen goes quiet between two checks (settle waits for that).
  Object.assign(startingPoll, { ms: 400, slowMs: 800 });
  const w: { status: string; reads: number } = { status, reads: 0 };
  s = await renderPage({ page: 'programs', cols: 120, rows: 40, settleMs: 1500, wrapHoody: wrap(w) as never });
  await until(() => main().includes(strings[body]));
  expect(main()).toContain(strings[title].replace('{{name}}', 'atlas'));
  expect(main()).toContain(strings[body]);
  w.status = 'running';
  await until(() => !main().includes(strings[body]));
  expect(main()).not.toContain(strings[title].replace('{{name}}', 'atlas'));
  expect(main()).toContain(programs.title);
  // It runs: nothing asks any more.
  const then = w.reads;
  await wait(1_500);
  expect(w.reads).toBe(then);
});
