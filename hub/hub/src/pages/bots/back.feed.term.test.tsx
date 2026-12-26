// Terminal: a Bot the Feed opened has "Back to the Feed" over its header, beside its approval; one opened any other way has not,
// and none has it while the Hub serves no Feed page (the web's twin: back.feed.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import type { PageManifest } from '@kit/page';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import S from './strings.en.json';

// Each test says whether the Hub serves a Feed page: the pages of this load, with one at /feed (the Schedules page's manifest
// under that id; nothing here opens it) or with none.
const without = (pages: readonly PageManifest[]): PageManifest[] => pages.filter((p) => p.id !== 'feed');
const withFeed = (pages: readonly PageManifest[]): PageManifest[] => {
  const like = pages.find((p) => p.id === 'schedules')!;
  return [...without(pages), { ...like, id: 'feed', path: '/feed' } as PageManifest];
};

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const links = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'link', { name: S['bot.backToFeed'] }); };

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the way back stands over the Bot, with its approval on the same screen`, async () => {
    s =await renderPage({ page: 'bots', fx: 'waitingApprove', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&from=feed&feed=card-7', cols, rows, pages: withFeed });
    const f = await s.settle();
    expect(f, f).toContain(S['bot.backToFeed']);
    expect(f, f).toContain('npm run build');
    expect(links()).toHaveLength(1);
    expect(s.failures).toEqual([]);
  }, 180_000);
}

test('120x40: a Bot opened any other way has none', async () => {
  s = await renderPage({ page: 'bots', fx: 'waitingApprove', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', cols: 120, rows: 40, pages: withFeed });
  const f = await s.settle();
  expect(f, f).not.toContain(S['bot.backToFeed']);
  expect(links()).toHaveLength(0);
}, 180_000);

test('120x40: with no Feed page served, the screen is the one without the two words', async () => {
  const at = async (extra: string) => {
    s = await renderPage({ page: 'bots', fx: 'waitingApprove', path: `/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief${extra}`, cols: 120, rows: 40, pages: without });
    const f = await s.settle();
    const n = links().length;
    s.close(); s = null;
    return { f, n };
  };
  const plain = await at('');
  const opened = await at('&from=feed&feed=card-7');
  expect(plain.f).toContain('npm run build');
  expect(opened.f).toBe(plain.f);
  expect(opened.n).toBe(0);
}, 180_000);
