// With colour off the sidebar draws no plates: the focused row's words are bold and underlined, so the keys' place shows
// on any row; the current page keeps its own mark (▌, bold).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setColourTier } from '../prim';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; setColourTier('truecolor'); });

type Span = { text: string; attributes: number };
const spansOf = (p: PageSession): { spans: Span[] }[] => (p.renderer as unknown as { currentRenderBuffer: { getSpanLines(): { spans: Span[] }[] } }).currentRenderBuffer.getSpanLines();
const BOLD = 1, UNDERLINE = 8;

test('mono, notes 120x40: F6 then Tab puts a bold underline on the focused sidebar row; Notes keeps its mark', async () => {
  setColourTier('mono');
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.keys.press('F6');
  await s.keys.press('tab');
  // The sidebar rows (the left column under the top bar): which carry the focus's bold underline.
  const lines = s.frame.split('\n');
  const spans = spansOf(s);
  const marked: string[] = [];
  for (let y = 1; y < lines.length; y++) {
    const first = spans[y]?.spans.find((x) => /\w/.test(x.text));
    if (first && lines[y]!.indexOf(first.text.trim()) < 12 && (first.attributes & (BOLD | UNDERLINE)) === (BOLD | UNDERLINE)) marked.push(first.text.trim());
  }
  expect(marked.length).toBe(1);
  expect(marked[0]).not.toContain('Notes');
  expect(lines.find((l) => /^.Notes\b/.test(l))!.startsWith('▌')).toBe(true);
}, 120_000); // a whole page is built first: longer than the 5 s a test has by itself on a busy computer
