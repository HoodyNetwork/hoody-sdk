// The terminal's own way to AI & Bots: its address is the list of chats there, never an empty page.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

test('AI & Bots shows the chats, and a way to begin one', async () => {
  const s = await renderPage({ page: 'ai', path: '/ai', cols: 120, rows: 40 });
  close = () => s.close();
  const lines = s.frame.split('\n').map((l) => l.trim()).filter(Boolean);
  expect(s.failures).toEqual([]);
  expect(lines.length, lines.slice(0, 14).join(' / ')).toBeGreaterThan(12);
  // The list is the whole screen at this width: the "ask" link over it leads to a new chat's message box.
  expect(lines.join(' '), lines.slice(0, 14).join(' / ')).toContain('Ask anything, or describe a task…');
}, 240_000);
