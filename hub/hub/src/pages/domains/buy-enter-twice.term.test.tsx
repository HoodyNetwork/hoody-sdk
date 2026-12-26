// Terminal Hub, Find a domain: Enter on a name's Buy opens its checkout, and more Enters never buy. The checkout opens on its
// first field, the choice of years; the order goes out only after the agreement is accepted and its own Buy is pressed.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, shotSteps } from '../../../scripts/term/shot-replay';
import { focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const NAME = 'ada-studio.com';
const stdin = (p: PageSession): { emit(e: 'data', b: Buffer): void } => (p.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): void } }).stdin;
const tree = (): ReturnType<typeof semanticsOf> => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const dialogs = (): number => queryAllByRole(tree(), 'dialog', { name: strings['buy.title'].replace('{{name}}', NAME) }).length;

const focused = (): string => focusedNode(tree())?.name ?? '';
/** Tab until the control whose name starts so has the focus. */
const tabTo = async (p: PageSession, name: string): Promise<void> => {
  for (let i = 0; i < 40 && !focused().startsWith(name); i++) await p.keys.press('tab');
  expect(focused()).toStartWith(name);
};

const WAYS: Record<string, (p: PageSession) => Promise<void>> = {
  'both in one read': async (p) => { stdin(p).emit('data', Buffer.from('\r\r')); },
  'the second in the next read': async (p) => {
    stdin(p).emit('data', Buffer.from('\r'));
    await new Promise<void>((r) => setTimeout(r, 0));
    stdin(p).emit('data', Buffer.from('\r'));
  },
  'the second once the checkout stands': async (p) => { await p.keys.press('enter'); expect(dialogs()).toBe(1); await p.keys.press('enter'); },
};

for (const [cols, rows] of [[120, 40], [80, 24]] as const) for (const [way, twice] of Object.entries(WAYS)) {
  test(`${cols}x${rows}: Enter twice on Buy, ${way}: the checkout opens and nothing is sent`, async () => {
    const sent: string[] = [];
    s = await renderPage({
      page: 'domains', path: '/domains/new', cols, rows,
      wrapHoody: (inner) => async (method, url, body, opts, meta) => {
        if (method !== 'GET') sent.push(`${method} ${url}`);
        return inner(method, url, body, opts, meta);
      },
    });
    await s.settle();
    const act = async (...steps: Parameters<typeof shotSteps>[0]['act'] & object) => expect(await replay(s!, shotSteps({ act: steps }), { tree: tree as never, cols, rows })).toBeNull();
    await act({ fill: `role=textbox[name="${strings['find.names']}"s]`, text: NAME }, { click: `role=button[name="${strings['find.check']}"s]` }, { waitFor: `text=${strings['check.status.available']}` });
    await tabTo(s, strings['buy.ctaNoPrice']);

    await twice(s);
    await s.settle();
    expect(dialogs()).toBe(1);
    expect(sent).toEqual([]);
    // Pressed four more times: still nothing.
    for (let i = 0; i < 4; i++) await s.keys.press('enter');
    expect(sent).toEqual([]);

    // The watch does see an order: the agreement accepted, then the checkout's own Buy.
    if (queryAllByRole(tree(), 'listbox').length > 0) await s.keys.press('escape');
    await tabTo(s, strings['buy.agree'].slice(0, 43));
    await s.keys.press('space');
    await tabTo(s, `Buy ${NAME} for `);
    expect(sent).toEqual([]);
    await s.keys.press('enter');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^POST .*\/domains$/);
  }, 240_000);
}
