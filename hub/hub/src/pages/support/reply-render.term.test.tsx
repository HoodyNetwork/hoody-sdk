// A support reply in a terminal at 80x24, for every text of the fixed sample set (reply-samples.fixture.ts).
// Safety: the only links (drawn with ⇗) are the http(s) addresses the reply shows; a javascript: or data: address is
// never one. Shown as written: every line is drawn in order with its Markdown marks literal, and a blank line keeps
// its row.
import { afterEach, describe, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import type { Message } from './logic';
import { MessageItem } from './parts/Message.term';
import { REPLY_SAMPLES, type ReplySample } from './reply-samples.fixture';

let t: TestTerm | null = null;
afterEach(async () => {
  await (t as unknown as { dispose?: () => Promise<void> } | null)?.dispose?.();
  t = null;
});

const reply = (body: string): Message =>
  ({ id: 'ffffffffffffffffffffffff', seq: 2, from: 'support', body, createdAt: '2026-11-02T14:00:00.000Z' }) as Message;

/** Every terminal hyperlink (OSC 8) the renderer holds, one entry per span: the renderer keeps a text's link on the
 *  span nodes under its root text node (`_link`, set from Text href), as Reply.links.term.test.tsx reads them. */
function linksOf(node: unknown, out: string[] = []): string[] {
  const spans = (x: unknown): void => {
    const sp = x as { _link?: { url?: unknown }; _children?: unknown[] } | null;
    if (!sp || typeof sp !== 'object') return;
    if (sp._link !== undefined) out.push(typeof sp._link.url === 'string' ? sp._link.url : String(sp._link.url));
    for (const c of sp._children ?? []) spans(c);
  };
  const n = node as { rootTextNode?: unknown; getChildren?: () => unknown[] };
  try {
    spans(n.rootTextNode);
  } catch {
    /* not a text */
  }
  for (const k of n.getChildren?.() ?? []) linksOf(k, out);
  return out;
}

/** The distinct link destinations in the order they first appear (a link drawn over several spans or rows is one). */
const destinations = (all: string[]): string[] => all.filter((u, i) => all.indexOf(u) === i);

async function draw(body: string): Promise<{ frame: string; links: string[] }> {
  t = await drawTest(<MessageItem m={reply(body)} />, { width: 80, height: 24 });
  const frame = await t.settle();
  return { frame, links: linksOf(t.renderer.root) };
}

/** The rows of the reply's body: the frame without the rule down its left side, without the head row and the blank rows after. */
async function bodyRows(body: string): Promise<string[]> {
  const { frame } = await draw(body);
  const rows = frame.split('\n').map((l) => l.trimEnd());
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  expect(rows[0], frame).toContain('Hoody support');
  return rows.slice(1).map((r) => {
    expect(r, frame).toMatch(/^│/);
    return r.replace(/^│ ?/, '');
  });
}

/** The reply as the terminal should draw it: each link followed by its ⇗ mark. */
const drawn = (s: ReplySample): string => s.links.reduce((text, url) => text.replace(url, `${url} ⇗`), s.body);

const fitsOneRow = (s: ReplySample): boolean => drawn(s).split('\n').every((line) => [...line].length <= 70);

describe('a support reply in a terminal: safety', () => {
  for (const s of REPLY_SAMPLES) {
    test(`${s.name}: the terminal links open exactly its own http(s) addresses`, async () => {
      const { frame, links } = await draw(s.body);
      expect(destinations(links), frame).toEqual([...s.links]);
      for (const url of links) expect(url, frame).toMatch(/^https?:\/\//i);
      expect(links.filter((u) => /^\s*(?:javascript|data|vbscript):/i.test(u)), frame).toEqual([]);
    });

    test(`${s.name}: only its own http(s) links carry the link mark`, async () => {
      const text = (await bodyRows(s.body)).join('\n');
      expect((text.match(/⇗/g) ?? []).length, text).toBe(s.links.length);
      for (const row of text.split('\n')) {
        if (/javascript:|data:/i.test(row)) expect(row, text).not.toContain('⇗');
      }
    });
  }
});

describe('a support reply in a terminal: shown as written', () => {
  for (const s of REPLY_SAMPLES) {
    test(`${s.name}: every line in order, marks literal`, async () => {
      const rows = await bodyRows(s.body);
      if (fitsOneRow(s)) {
        expect(rows).toEqual(drawn(s).split('\n'));
      } else {
        // A line wider than the pane wraps: the same characters, in the same order.
        expect(rows.join('').replace(/\s/g, '')).toBe(drawn(s).replace(/\s/g, ''));
      }
    });
  }
});
