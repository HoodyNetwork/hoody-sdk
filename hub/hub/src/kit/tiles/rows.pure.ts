// The rows of a dashboard: which cards stand beside each other, and how wide each one gets. One rule for the page that
// draws them (TileBoard.tsx) and for the program that writes them down for an agent, so this file imports nothing.
// - A page of its own has 4, 2 or 1 columns; Home has the Hub's own steps, 3 among them, and none of the two shapes below.
// - Lead block: an `l` followed directly by two `s` stands over two rows with both `s` beside it, one above the other.
//   With fewer than 4 columns it is a row of its own and the two `s` stand side by side under it.
// - Strip: a number, state, note or actions tile at `full` is one line.
// - Shared row, on Home and on a page of its own: own tiles of size `m` that follow each other share rows of their own, two
//   by two, from two columns on (TileBoard.module.css .row). Where that would leave a number, level or state alone at the
//   end, they are shared out again: three small values take a third each, or a list or curve takes a row to itself. No tile
//   moves past another, and `l` and `full` keep their row. Which tiles share a row does not depend on the width.
// - The last card of a row takes the room that is left.

export type RowSize = 'xs' | 's' | 'm' | 'l' | 'xl' | 'full';
export interface RowCard {
  id: string;
  size: RowSize;
  /** The tile's kind; null for a card of the Hub. */
  kind: string | null;
}
/** What a card is on a page of its own, at any width: the lead, one of the two beside it, a strip, or a plain card. */
export type CardShape = 'lead' | 'beside' | 'strip' | 'card';
export interface PlacedCard {
  id: string;
  shape: CardShape;
  /** The columns it really gets: a part of one where three share a row. */
  columns: number;
  /** 2: it stands over two rows (a lead with its two beside it). */
  rows: 1 | 2;
  /** It is the only card of its row and wider than its size asks for: a small value left over. */
  leftOver: boolean;
}
export interface RowsInput {
  /** 1, 2, 3 or 4. */
  columns: number;
  /** Home: neither lead blocks nor strips. */
  home?: boolean;
  /** Later cards fill the gaps of earlier rows; without it the order of the cards is the order on the page. */
  dense?: boolean;
}

const SPAN: Readonly<Record<RowSize, number>> = { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 4 };
const STRIPS: readonly string[] = ['number', 'state', 'note', 'actions'];
/** The kinds that show one value: alone over a whole row they look empty. */
const ONE_VALUE: readonly string[] = ['number', 'meter', 'state'];

/** What each card is on a page of its own, in the order of the cards. */
export function cardShapes(cards: readonly RowCard[]): CardShape[] {
  const out: CardShape[] = cards.map((c) => (c.size === 'full' && c.kind !== null && STRIPS.includes(c.kind) ? 'strip' : 'card'));
  cards.forEach((c, i) => {
    if (c.size !== 'l' || cards[i + 1]?.size !== 's' || cards[i + 2]?.size !== 's') return;
    out[i] = 'lead';
    out[i + 1] = out[i + 2] = 'beside';
  });
  return out;
}

interface Row { cards: PlacedCard[]; used: number; closed: boolean }

/** The cards one after the other in `most` columns. `shared`: rows that are made already, each from its first card on. */
function flow(cards: readonly RowCard[], shapes: readonly CardShape[], most: number, dense: boolean, shared: ReadonlyMap<number, number>): Row[] {
  const wanted = (c: RowCard): number => (c.size === 'full' ? most : Math.min(SPAN[c.size], most));
  const rows: Row[] = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i]!;
    const together = shared.get(i);
    if (together !== undefined) {
      rows.push({ cards: cards.slice(i, i + together).map((c) => ({ id: c.id, shape: 'card', columns: most / together, rows: 1, leftOver: false })), used: most, closed: true });
      i += together - 1;
      continue;
    }
    const shape = shapes[i]!;
    const placed: PlacedCard = { id: card.id, shape, columns: wanted(card), rows: 1, leftOver: false };
    if (shape === 'lead' && most > SPAN.l) {
      rows.push({ cards: [{ ...placed, rows: 2 }], used: most, closed: true });
      continue;
    }
    if (shape === 'beside' && most > SPAN.l) {
      rows.at(-1)!.cards.push({ ...placed, columns: most - SPAN.l });
      continue;
    }
    const fits = (r: Row): boolean => !r.closed && r.used + placed.columns <= most;
    const last = rows.at(-1);
    // A lead starts a row of its own, also where it does not stand over two.
    const row = shape === 'lead' ? undefined : dense ? rows.find(fits) : last && fits(last) ? last : undefined;
    if (row) {
      row.cards.push(placed);
      row.used += placed.columns;
    } else rows.push({ cards: [placed], used: placed.columns, closed: false });
  }
  return rows;
}

/** How a run of own `m` tiles is cut into rows: 1, 2 or 3 tiles each. Two by two; a run with an odd number has one tile
 *  over, at its end where that is a list or a curve, else three small values share a row, else a list or curve before it
 *  stands alone. */
function cut(run: readonly RowCard[]): number[] {
  const small = (i: number): boolean => ONE_VALUE.includes(run[i]!.kind ?? '');
  const n = run.length;
  const pairs = (count: number): number[] => Array.from({ length: count / 2 }, () => 2);
  if (n % 2 === 0) return pairs(n);
  if (!small(n - 1)) return [...pairs(n - 1), 1];
  const even = Array.from({ length: Math.ceil(n / 2) }, (_, i) => 2 * i);
  const three = even.find((i) => i + 2 < n && small(i) && small(i + 1) && small(i + 2));
  if (three !== undefined) return [...pairs(three), 3, ...pairs(n - three - 3)];
  const alone = even.find((i) => !small(i)) ?? 0;
  return [...pairs(alone), 1, ...pairs(n - alone - 1)];
}

/** The rows that own tiles share, each as the place of its first card and how many stand in it. One answer for every width,
 *  made for four columns: rows that are full with other cards among them stay as they are. */
function sharedFrom(cards: readonly RowCard[], home: boolean): ReadonlyMap<number, number> {
  const out = new Map<number, number>();
  const own = (c: RowCard | undefined): boolean => c?.size === 'm' && c.kind !== null;
  const shapes = home ? cards.map((): CardShape => 'card') : cardShapes(cards);
  const plain = flow(cards, shapes, SPAN.full, false, out);
  for (let from = 0; from < cards.length; from++) {
    if (!own(cards[from])) continue;
    let end = from + 1;
    while (own(cards[end])) end++;
    const run = cards.slice(from, end);
    const rows = plain.filter((r) => r.cards.some((c) => run.some((x) => x.id === c.id)));
    const mixed = rows.some((r) => r.cards.some((c) => !run.some((x) => x.id === c.id)));
    if (run.length > 1) {
      if (mixed && rows.every((r) => r.used === SPAN.full)) {
        // Nothing is left over: only the rows that hold two of them and nothing else are shared.
        for (const r of rows) if (r.cards.length === 2 && r.cards.every((c) => run.some((x) => x.id === c.id))) out.set(cards.findIndex((c) => c.id === r.cards[0]!.id), 2);
      } else {
        let at = from;
        for (const n of cut(run)) {
          if (n > 1) out.set(at, n);
          at += n;
        }
      }
    }
    from = end - 1;
  }
  return out;
}

/** The tiles that share a row of their own, by their ids, the first of each row first. */
export function sharedIds(cards: readonly RowCard[], home = false): string[][] {
  return [...sharedFrom(cards, home)].map(([at, n]) => cards.slice(at, at + n).map((c) => c.id));
}

/** Whether a card is the first of a shared row, or one that stands beside it. */
export function homePair(cards: readonly RowCard[], home = true): ('first' | 'second' | undefined)[] {
  const out: ('first' | 'second' | undefined)[] = cards.map(() => undefined);
  for (const [at, n] of sharedFrom(cards, home)) for (let i = at; i < at + n; i++) out[i] = i === at ? 'first' : 'second';
  return out;
}

/** The rows, top to bottom. A lead over two rows and the two cards beside it are ONE row. */
export function dashboardRows(cards: readonly RowCard[], { columns, home = false, dense = false }: RowsInput): PlacedCard[][] {
  const asked = Math.max(1, Math.floor(columns));
  const shared = asked === 1 ? new Map<number, number>() : sharedFrom(cards, home);
  // Three columns cannot be halved, so four are taken where a shared row stands among the cards.
  const most = shared.size > 0 && asked === 3 ? SPAN.full : asked;
  const shapes = home ? cards.map((): CardShape => 'card') : cardShapes(cards);
  return flow(cards, shapes, most, dense, shared).map((r) => {
    const last = r.cards.at(-1)!;
    const room = most - r.used;
    if (room <= 0) return r.cards;
    return [...r.cards.slice(0, -1), { ...last, columns: last.columns + room, leftOver: r.cards.length === 1 }];
  });
}
