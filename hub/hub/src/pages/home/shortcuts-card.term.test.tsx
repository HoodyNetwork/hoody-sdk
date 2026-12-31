// The Home Shortcuts card in the terminal: one key and its label per line. The keys take the widest key's column and
// every label starts on one column. A key is drawn without brackets (brackets are a control's face here, and the
// sidebar's key "[" inside them read as a broken box), and All shortcuts sits on the title line, away from the keys.
// Beside another card (two cards a line at 80 columns) a long label wraps; its words go on down its own column.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { showEveryCard } from './allCards.testing';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// Tall frames: Home holds every card the pages give it (page widgets) above this one, so at 80x24 or 120x40 the card is
// far below the first screen. What is checked is the card's own lines, at each width.
// "[" opens the list of pages where the sidebar has no room (under 100 columns) and folds the sidebar elsewhere.
for (const [cols, rows, bracket] of [[80, 220, 'Open the list of pages'], [120, 160, 'Expand or collapse the sidebar']] as const) {
  test(`${cols}x${rows}: every shortcut label starts on one column`, async () => {
    s = await renderPage({ page: 'home', cols, rows, afterBoot: showEveryCard });
    const frame = await s.settle();
    // The card's rows: the lines under its title line, which also holds All shortcuts (the top bar's "Search or jump
    // to…" is above it; a card beside it on the same lines names none of these labels).
    const lines = frame.split('\n');
    const top = lines.findIndex((l) => /\bShortcuts\b.*All shortcuts/.test(l));
    expect(top).toBeGreaterThan(-1);
    const card = lines.slice(top + 1, top + 14);
    const edge = (l: string, x: number): number => { const e = l.slice(x).search(/[│┃║]/); return e < 0 ? l.length : x + e; };
    // Where a label starts; its words, read from there down its column to the card's edge, are the whole label.
    const at = (label: string): number => {
      const head = label.split(' ').slice(0, 2).join(' ');
      const y = card.findIndex((l) => l.includes(head));
      expect(y).toBeGreaterThan(-1);
      const x = card[y]!.indexOf(head);
      let text = card[y]!.slice(x, edge(card[y]!, x)).trim();
      for (let i = y + 1; text.length < label.length && i < card.length; i++) text = `${text} ${card[i]!.slice(x, edge(card[i]!, x)).trim()}`;
      expect(text).toBe(label);
      return x;
    };
    const first = at('Search or jump to anything');
    for (const label of ['Show this list', bracket, 'Customize this page']) expect(at(label)).toBe(first);
    // The bracket key stands alone, and no key wears a control's brackets.
    const bracketRow = card.find((l) => l.includes(bracket.split(' ').slice(0, 2).join(' '))) ?? '';
    expect(bracketRow.slice(0, first).trimEnd()).toMatch(/(?:^|[│┃║\s])\[$/);
    expect(card.find((l) => l.includes('Search or'))).toMatch(/(?:^|[│┃║\s])Ctrl\+K +Search or/);
    expect(card.join('\n')).not.toContain('All shortcuts');
    expect(s.failures).toEqual([]);
  }, 180_000);
}
