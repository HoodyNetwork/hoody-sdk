// Connections and Rules in the terminal: their rows are one press on the web, drawn with the browser's own button (Press.tsx). The terminal
// has to draw the same rows with its own.
import { expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';

async function frameOf(path: string) {
  const s = await renderPage({ page: 'ai', path, cols: 120, rows: 60, settleMs: 5000 });
  try {
    await s.settle();
    expect(s.failures).toEqual([]);
    expect(s.placeholders.unsupported).toEqual([]);
    return s.frame;
  } finally { s.close(); }
}

test('Connections draws the accounts and the tool servers', async () => {
  const frame = await frameOf('/ai/connections');
  for (const words of ['ada-work', 'linear', 'Use this account']) expect(frame).toContain(words);
}, 60_000);

test('Rules draws the rules and the hooks', async () => {
  const frame = await frameOf('/ai/rules');
  for (const words of ['Never push to main', 'Answer in British English.', 'After a tool runs (Write)']) expect(frame).toContain(words);
}, 60_000);
