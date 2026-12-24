// The Overview's SSH row in a terminal: the address with "Add SSH key" on the same line, or the ready command and the
// key's state with "Manage key"; the button opens the SSH key window.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const line = (p: PageSession, what: string): string => p.frame.split('\n').find((l) => l.includes(what)) ?? '';

for (const [cols, rows] of [[80, 40], [120, 40]] as const) {
  test(`${cols}x${rows}: no key: the address, its copy sign and "Add SSH key" on one line; it opens the window`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=borealis.00b2', fx: null, cols, rows });
    await s.settle();
    expect(line(s, 'SSH address'), s.frame).toMatch(/SSH address +borealis\.ssh\.cloud\.example.*copy.*Add SSH key/);
    const y = s.frame.split('\n').findIndex((l) => l.includes('Add SSH key'));
    await s.click(s.frame.split('\n')[y]!.indexOf('Add SSH key') + 2, y);
    await s.settle();
    expect(s.frame).toContain('SSH key for borealis');
  }, 180_000);

  test(`${cols}x${rows}: a key: the ready command, then the key is set and "Manage key"`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', fx: null, cols, rows });
    await s.settle();
    expect(line(s, 'SSH command'), s.frame).toMatch(/SSH command +ssh atlas\.ssh\.cloud\.example.*copy/);
    expect(line(s, 'Manage key'), s.frame).toMatch(/SSH key +Set.*Manage key/);
    expect(s.frame).not.toContain('Add SSH key');
  }, 180_000);
}
