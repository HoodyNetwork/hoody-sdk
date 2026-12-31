// The wallet band's Referral credit lines in a terminal (parts/ReferralLines.term.tsx): the sentence and both links are
// whole at 80 columns. On the web the links run on in the sentence; in cells that line could not wrap and lost "What
// these amounts are" at 80x24.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The text of the wallet's column on Wallet & usage, joined across wrapped lines. It has no frame of its own: it runs
 *  from its heading to the links under it, and ends before the dates beside it. */
function walletCardText(frame: string): string {
  const lines = frame.split('\n');
  const top = lines.findIndex((l) => l.includes(strings['story.wallet']));
  if (top < 0) return '';
  const x = lines[top]!.indexOf(strings['story.wallet']) - 2;
  const dates = lines[top]!.indexOf(strings['overview.timeline']);
  const end = dates < 0 ? undefined : dates - 2;
  const out: string[] = [];
  for (let y = top + 1; y < lines.length && !lines[y]!.includes(strings['story.aiLink']); y++) out.push(lines[y]!.slice(x, end).trim());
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
