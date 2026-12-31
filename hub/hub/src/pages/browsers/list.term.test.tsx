// Browsers in a terminal: the sample's running browsers as a list, what waits for the person first, each with Stop in one column.
// Stop asks before it stops anything, and the question names the browser.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { installTransport, transport } from '../../core/transport';
import { act, focusedNode, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import agentStrings from './agent/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const STOP = `[${strings.stopPicked}]`;
const open = async (cols: number, path = '/browsers') => {
  s = await renderPage({ page: 'browsers', path, cols, rows: 50 });
  await s.settle();
  return s;
};

const nodes = (): SemNode[] => {
  const { root, stdin } = s!.renderer as unknown as { root: never; stdin: never };
  const flat = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flat(n.children)]);
  return flat(semanticsOf({ root, stdin }));
};
/** Presses the first part of this role whose name begins so (a choice's name goes on with what it is for). */
const press = async (role: string, name: string): Promise<void> => {
  const at = nodes().find((n) => n.role === role && n.name.startsWith(name));
  expect(at, `${role} ${name}\n${s!.frame}`).toBeDefined();
  const { root, stdin } = s!.renderer as unknown as { root: never; stdin: never };
  act(getByRef(semanticsOf({ root, stdin }), at!.ref), 'press');
  await s!.settle();
};

test('120 columns: the ones that wait stand first, and every Stop starts in the same column', async () => {
  const page = await open(120);
  const rows = page.frame.split('\n').filter((l) => l.includes(STOP));
  expect(rows.length).toBeGreaterThan(3);
  expect(new Set(rows.map((l) => l.indexOf(STOP))).size).toBe(1);
  const waits = (l: string) => l.includes(strings.captcha) || l.includes(strings.approval) || l.includes(strings.person);
  expect(waits(rows[0]!)).toBe(true);
  expect(rows.findIndex((l) => !waits(l))).toBe(rows.filter(waits).length);
}, 240_000);

test('80 columns: no browser is lost and nothing is cut', async () => {
  const wide = (await open(120)).frame.split(STOP).length;
  s?.close();
  const page = await open(80);
  expect(page.frame.split(STOP).length).toBe(wide);
  expect(page.frame).not.toContain('…');
}, 240_000);

test('Stop asks first and names the browser', async () => {
  const page = await open(120);
  expect(page.frame).not.toContain(strings.whyStopMany_one);
  // Tab goes on until a row's Stop has the focus.
  const { root, stdin } = page.renderer as unknown as { root: never; stdin: never };
  const focused = () => focusedNode(semanticsOf({ root, stdin }))?.name;
  for (let i = 0; i < 80 && focused() !== strings.stopPicked; i++) await page.keys.press('tab');
  expect(focused()).toBe(strings.stopPicked);
  await page.keys.press('enter');
  await page.settle();
  expect(page.frame).toContain(strings.whyStopMany_one.slice(0, 30));
  expect(page.frame).toMatch(/browser-\d+ on \w+/);
}, 240_000);

test('New browser opens its window, and empty browsers can be started from there', async () => {
  const page = await open(120);
  await press('button', strings.start);
  expect(page.frame).toContain(strings.startManyWhy);
  expect(page.frame).toContain(strings['job.list']);
  await press('radio', strings['job.empty']);
  const start = nodes().find((n) => n.role === 'button' && n.name === strings.startN_other.replace('{{count}}', '3'));
  expect(start, page.frame).toBeDefined();
  expect(start!.states.disabled ?? false).toBe(false);
  expect(page.failures).toEqual([]);
}, 240_000);

for (const [cols, rows] of [[120, 50], [80, 24]] as const) {
  test(`${cols}x${rows}, New browser with all options: one look whether the number is free, one start, then its page`, async () => {
    const sent: string[] = [];
    const page = s = await renderPage({ page: 'browsers', path: '/browsers', cols, rows, afterBoot: () => {
      const inner = transport();
      installTransport({ ...inner, fetch: (url, init, meta) => {
        sent.push(new URL(url, 'http://hub.test').pathname);
        return inner.fetch(url, init, meta);
      } });
    } });
    await page.settle();
    await press('button', strings.start);
    await press('button', strings.oneWithOptions);
    expect(page.failures).toEqual([]);
    expect(page.frame).toContain(strings.startWhy);
    // The first control has the focus: which computer.
    const { root, stdin } = page.renderer as unknown as { root: never; stdin: never };
    expect(focusedNode(semanticsOf({ root, stdin }))?.name).toContain(strings.computer);
    sent.length = 0;
    await press('button', 'Start browser-2');
    for (let i = 0; i < 10 && !page.frame.includes(strings.toWall); i++) await page.settle();
    expect(sent.filter((path) => path.endsWith('/browser/devtools-url')).length).toBe(1);
    expect(sent.filter((path) => path.endsWith('/browser/start')).length).toBe(1);
    expect(page.frame).toContain('browser-2 on atlas');
    expect(page.failures).toEqual([]);
  }, 240_000);
}

test('no computer runs: the window of New browser says what it needs, and starts nothing', async () => {
  const page = s = await renderPage({ page: 'browsers', path: '/browsers?win=start', fx: 'stopped', cols: 120, rows: 50 });
  await page.settle();
  expect(page.frame).toContain(strings.startWhy);
  expect(page.frame).toContain(strings.needsComputer);
  expect(nodes().filter((n) => n.role === 'button' && n.name.startsWith('Start browser-'))).toEqual([]);
  expect(page.failures).toEqual([]);
}, 240_000);

// A window that is never opened in a test hides a read of the web page's own elements until a person opens it.
for (const win of ['start', 'number', 'address', 'captcha', 'clear', 'close', 'console', 'copy', 'files', 'history', 'identity', 'logs', 'network', 'restart', 'save', 'signins', 'speed', 'startwith', 'stop']) {
  test(`the window "${win}" opens in a terminal`, async () => {
    const own = win === 'start' || win === 'number';
    const page = await open(120, own ? `/browsers?win=${win}` : `/browsers?sel=atlas.0000000000a1:1&win=${win}`);
    expect(page.failures).toEqual([]);
    expect(nodes().some((n) => n.role === 'dialog' || n.role === 'alertdialog'), page.frame).toBe(true);
    if (win === 'address') {
      // The web marks the whole address when its field gets the focus.
      const { root, stdin } = page.renderer as unknown as { root: never; stdin: never };
      const focused = () => focusedNode(semanticsOf({ root, stdin }))?.name;
      for (let i = 0; i < 30 && focused() !== strings.url; i++) await page.keys.press('tab');
      expect(focused(), page.frame).toBe(strings.url);
      await page.settle();
      expect(page.failures).toEqual([]);
    }
    if (win !== 'start') return;
    for (const job of [strings['job.signin'], strings['job.empty'], 'Let an agent']) {
      await press('radio', job);
      expect(page.failures, job).toEqual([]);
    }
  }, 240_000);
}

test('Hand back on a private page opens that page again, so that its agent can read it', async () => {
  const sent: string[] = [];
  s = await renderPage({ page: 'browsers', path: '/browsers', cols: 120, rows: 50, afterBoot: () => {
    const inner = transport();
    installTransport({ ...inner, fetch: (url, init, meta) => {
      sent.push(new URL(url, 'http://hub.test').pathname);
      return inner.fetch(url, init, meta);
    } });
  } });
  await s.settle();
  // Its pages are kept from everybody, so it is called by what it waits for.
  await press('button', strings.captcha);
  expect(s.frame).toContain(strings.private.slice(0, 40));
  const visits = () => sent.filter((path) => path.endsWith('/browser/browse')).length;
  expect(visits()).toBe(0);
  await press('button', agentStrings.give);
  for (let i = 0; i < 10 && !visits(); i++) await s.settle();
  expect(sent.filter((path) => path.endsWith('/handoff/complete')).length).toBe(1);
  expect(visits()).toBe(1);
  // Handed back: taking a browser over needs its picture, so the terminal does not offer it.
  expect(nodes().filter((n) => n.role === 'button' && [agentStrings.give, agentStrings.take].includes(n.name))).toEqual([]);
  expect(s.frame).not.toContain(agentStrings.take);
  expect(s.failures).toEqual([]);
}, 240_000);

test('a browser opened by its name shows what it does, its address and one way to the web', async () => {
  const page = await open(120);
  await press('button', 'github.com');
  expect(page.frame).toContain('Copy address');
  expect(page.frame).toContain(strings.stop);
  expect(page.frame).toContain(strings.toWall);
  expect(page.frame.split(strings.terminalHelp).length).toBe(2);
  await press('button', strings.toWall);
  expect(page.frame).toContain(strings.wall);
  expect(page.failures).toEqual([]);
}, 240_000);
