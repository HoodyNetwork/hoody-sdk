// What a mount lends its pages when the host names no clipboard (host-io.ts): the terminal the Hub is drawn on.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The mount every host gets (no `copy`, no `openExternal`), "Open terminal" pressed: the whole address reaches the terminal's clipboard, once, only by the press; the toast says copied and shows the address masked; the computer counts as opened (Home's step) | 'a press copies the whole address' |
// | 2 | The copy is one unbroken sequence between frames: written by the renderer itself, never into the middle of an escape sequence | 'a press copies the whole address' |
// | 3 | A terminal that said it takes no copies, and no terminal mounted: nothing is copied, and the toast does not say so | 'a terminal that takes no copies' |
// | 4 | A host with a clipboard of its own is asked, and only it | 'the host\'s own clipboard' |
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { createElement } from 'react';
import { portAddress, useComputerOpened } from '@core';
import type { PageManifest } from '@kit/page';
import { LinkButton } from '@kit';
import { discoverPages, visiblePages } from '../../app/pages';
import { openOutside } from '../../kit/states/openOutside';
import { closeToast, toastQueue } from '../../kit/states/Toast.store';
import { fixtureClient, mountFixtureHub } from '../entry.fixture';
import { beginTermSession, type TermSession } from '../env/session';
import type { HubTermOptions } from '../host-types';
import { Box, Text } from '../prim';
import { ClipboardHost } from '../prim/clipboard';
import { copiesOf, drawTest } from '../prim/testing';
import { hostServicesOf } from './host-io';
import { UNSTYLED_FOR_TESTS } from './styles';

setDefaultTimeout(60_000);

const PROJECT = 'a1a1a1a1a1a1a1a1a1a1a1a1', COMPUTER = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const PLAIN = 'https://docs.example.com/a?b=1';
let session: TermSession | null = null;
const closeAll = () => { for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); };
const shown = () => toastQueue().visibleToasts.map((x) => ({ title: x.content.title, body: x.content.body }));
afterEach(() => { session?.end(); session = null; closeAll(); });

/** What a host lends that names neither a clipboard nor a browser, as the `hoody hub` command does. */
function plainIo() {
  const chunks: string[] = [];
  let feed: ((s: string) => void) | null = null;
  const io: HubTermOptions['io'] = {
    cells: { write: (s) => { chunks.push(s); } },
    input: { onData: (cb) => { feed = cb; return () => { feed = null; }; } },
    size: () => ({ cols: 100, rows: 30 }),
    colourTier: 'mono',
  };
  return { io, chunks, type: (s: string) => feed?.(s) };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean): Promise<boolean> {
  for (let i = 0; i < 400 && !ok(); i++) await wait(50);
  return ok();
}
// Every whole escape sequence and every printable run; what is left over is a sequence that was cut open.
const WHOLE = /\x1b\[[0-9;:?<>=$]*[ -/]*[@-~]|\x1b[\]P_^][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[ -/]*[0-Z\\^-~]/g;
const plain = (s: string) => s.replace(WHOLE, '');
const COPY = /\x1b\]52;c;([A-Za-z0-9+/=]+)(?:\x07|\x1b\\)/g;
const copiesIn = (s: string) => [...s.matchAll(COPY)].map((m) => Buffer.from(m[1]!, 'base64').toString('utf8'));

let address = '', opened: string | null = null;
function ComputerPage() {
  opened = useComputerOpened();
  address = portAddress({ id: PROJECT }, { id: COMPUTER, server_name: 'node-1' }, 1, 'terminal');
  return createElement(Box, { dir: 'column' },
    createElement(Text, null, 'PAGE-READY'),
    address ? createElement(LinkButton, { href: address, autoFocus: true, children: 'Open terminal' } as never) : null);
}

test('a press copies the whole address', async () => {
  const pages: PageManifest[] = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false })
    .map((p) => (p.id === 'schedules' ? { ...p, load: async () => ({ default: ComputerPage }) } : p));
  const f = plainIo();
  const ac = new AbortController();
  const done = mountFixtureHub({
    styles: UNSTYLED_FOR_TESTS, client: fixtureClient(), context: { profile: 'test', realmId: 'all' }, pages,
    route: { page: 'schedules', path: '/schedules' }, io: f.io, onSetDefault: async () => {}, signal: ac.signal,
  });
  const out = () => f.chunks.join('');
  try {
    expect(await until(() => plain(out()).includes('Open terminal') && address !== '')).toBe(true);
    await wait(400);
    // Drawing it copies nothing.
    expect(copiesIn(out())).toEqual([]);
    expect(opened).toBeNull();
    f.type('\r');
    await until(() => shown().length > 0 && copiesIn(out()).length > 0);
    await wait(300);
    expect(shown()[0]?.title).toBe('Copied the address: open it in your browser');
    expect(copiesIn(out())).toEqual([address]);
    // What is drawn keeps the ids masked.
    const body = String(shown()[0]?.body);
    expect(body).not.toContain(PROJECT);
    expect(body).not.toContain(COMPUTER);
    // Home's step "Open your computer" reads this.
    expect(opened).toBe(COMPUTER);
    // The copy left in one piece, and nothing before or after it was cut open: no escape character is left over.
    expect(f.chunks.filter((c) => copiesIn(c).length === 1)).toHaveLength(1);
    expect(plain(out())).not.toContain('\x1b');
  } finally {
    ac.abort();
    await done;
  }
});

test('a terminal that takes no copies', async () => {
  session = beginTermSession(hostServicesOf(plainIo().io));
  // No terminal mounted.
  openOutside(PLAIN);
  expect(shown()).toEqual([{ title: 'Open this address in your browser', body: PLAIN }]);
  closeAll();
  const t = await drawTest(createElement(ClipboardHost), { width: 20, height: 3 });
  try {
    const r = t.renderer as unknown as { copyToClipboardOSC52(text: string): boolean };
    r.copyToClipboardOSC52 = () => false;
    openOutside(PLAIN);
    expect(shown()).toEqual([{ title: 'Open this address in your browser', body: PLAIN }]);
    closeAll();
    // The positive control: the same press where the terminal takes it.
    r.copyToClipboardOSC52 = () => true;
    openOutside(PLAIN);
    expect(shown()).toEqual([{ title: 'Copied the address: open it in your browser', body: PLAIN }]);
  } finally { t.renderer.destroy(); }
});

test('the host\'s own clipboard', async () => {
  const copied: string[] = [];
  session = beginTermSession(hostServicesOf({ ...plainIo().io, copy: (x) => { copied.push(x); } }));
  const t = await drawTest(createElement(ClipboardHost), { width: 20, height: 3 });
  try {
    const sent = copiesOf(t.renderer);
    openOutside(PLAIN);
    expect(copied).toEqual([PLAIN]);
    expect(sent).toEqual([]);
    expect(shown()[0]?.title).toBe('Copied the address: open it in your browser');
  } finally { t.renderer.destroy(); }
});
