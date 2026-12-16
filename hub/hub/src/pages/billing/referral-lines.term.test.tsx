// The wallet band's Referral credit lines in a terminal (parts/ReferralLines.term.tsx): the sentence and both links are
// whole at 80 columns. On the web the links run on in the sentence; in cells that line could not wrap and lost "What
// these amounts are" at 80x24.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The text inside the wallet card (the leftmost framed card on Wallet & usage), joined across wrapped lines. */
function walletCardText(frame: string): string {
  const lines = frame.split('\n');
  const top = lines.findIndex((l) => l.includes('┌'));
  if (top < 0) return '';
  const x = lines[top]!.indexOf('┌');
  const end = lines[top]!.indexOf('┐', x);
  if (end < 0) return '';
  const out: string[] = [];
  for (let y = top + 1; y < lines.length && lines[y]![x] === '│'; y++) {
    out.push(lines[y]!.slice(x + 1, end).trim());
  }
  return out.filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

for (const fx of ['wallet-referral', 'wallet-referral-owed']) {
  for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
    test(`${fx} at ${cols}x${rows}: the credit sentence and both links are whole`, async () => {
      s = await renderPage({ page: 'billing', fx, path: '/billing?view=wallet', cols, rows });
      const frame = await s.settle();
      expect(s.failures).toEqual([]);
      const card = walletCardText(frame);
      expect(card).toContain('Referral credit $12.40 · spent first on servers');
      if (fx === 'wallet-referral-owed') expect(card).toContain('Owed $3.00 (paid from new Referral credit)');
      expect(card).toContain('Referrals');
      expect(card).toContain('What these amounts are');
      if (cols >= 120) expect(frame).toMatch(/Referrals {2}What these amounts are/);
    }, 120_000);
  }
}
