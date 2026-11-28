// Reply.term: a script or local address the reply leaves without a mark (streaming, no host, Prose asking for none) is its
// words only, never a terminal hyperlink (OSC 8): opening it would run the script, or open the person's own machine. The
// web's rule (Reply.tsx Inlines). An outside link keeps its hyperlink.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { setProxyDomain } from '../../core/hosts';
import { LinkHost, type HostComputer, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const PROXY = 'computers.cloud.test';
const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const OTHER = 'c'.repeat(24);
const exec = `https://${P}-${C}-exec-1.sg1.${PROXY}`;
const atlas: HostComputer = { id: C, project: P, name: 'atlas' };
const host: LinkHostValue = { realm: 'global', lives: atlas, runs: atlas, computers: { rows: [{ id: C, project_id: P, name: 'atlas', status: 'running' }], complete: true, failed: false }, openHub: () => undefined };

beforeEach(() => setProxyDomain(PROXY));
afterEach(() => setProxyDomain(null));

/** Every OSC 8 link the renderer holds (Reply.links.term.test.tsx's reader). */
function linksOf(node: unknown, out: string[] = []): string[] {
  const spans = (x: unknown): void => {
    const s = x as { _link?: { url?: unknown }; _children?: unknown[] } | null;
    if (!s || typeof s !== 'object') return;
    if (typeof s._link?.url === 'string') out.push(s._link.url);
    for (const c of s._children ?? []) spans(c);
  };
  const n = node as { rootTextNode?: unknown; getChildren?: () => unknown[] };
  try { spans(n.rootTextNode); } catch { /* not a text */ }
  for (const k of n.getChildren?.() ?? []) linksOf(k, out);
  return out;
}

async function drawn(text: string, h: LinkHostValue | null, p: { caret?: boolean; marks?: boolean }): Promise<{ links: string[]; screen: string }> {
  const t = await drawTest(<FocusRoot><LinkHost value={h}><Box width={120}><Prose text={text} caret={p.caret} marks={p.marks ?? true} /></Box></LinkHost></FocusRoot>, { width: 120, height: 20 });
  const screen = await t.settle();
  const links = linksOf(t.renderer.root);
  t.renderer.destroy();
  return { links, screen };
}

const TEXT = `Run ${exec}/wipe, read [the report](${exec}/report), see http://localhost:8080/x and [my app](http://127.0.0.1:8080/y), docs at [the docs](https://example.com/docs).`;

test('unmarked script and local links are words only; an outside link keeps its hyperlink', async () => {
  for (const [h, p] of [[host, { caret: true }], [null, {}], [host, { marks: false }]] as const) {
    const { links, screen } = await drawn(TEXT, h, p);
    expect([...new Set(links)]).toEqual(['https://example.com/docs']);
    expect(screen).not.toContain(C);
    expect(screen).toContain('the report');
    expect(screen).toContain('localhost:8080/x');
    expect(screen).toContain('my app');
  }
}, 60_000);

test('a marked script on another computer, or one not proven yours, carries no hyperlink to its address', async () => {
  const other = `https://${P}-${OTHER}-exec-1.sg1.${PROXY}/wipe`;
  const failed: LinkHostValue = { ...host, computers: { rows: [], complete: false, failed: true } };
  for (const h of [host, failed, { ...host, computers: null }]) {
    const { links, screen } = await drawn(`Run ${other} and see [the docs](https://example.com/docs).`, h, {});
    expect(screen).toContain('Another computer');
    expect(screen).not.toContain(OTHER);
    expect([...new Set(links)]).toEqual(['https://example.com/docs']);
  }
}, 60_000);
