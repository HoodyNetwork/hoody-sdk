// How well a text answers what somebody typed. Words are only compared, never judged: a word that stands in few of the
// texts says more than one that stands in most of them ("invoice" against "my"), so no list of small words is needed.
import { foldText } from '@kit';

export interface AnswerText {
  readonly title: string;
  readonly body: string;
}

const wordsOf = (text: string): string[] => foldText(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);

export interface AnswerIndex<T extends AnswerText> {
  readonly rows: readonly { readonly item: T; readonly title: readonly string[]; readonly body: readonly string[] }[];
}

export const indexOf = <T extends AnswerText>(items: readonly T[]): AnswerIndex<T> => ({
  rows: items.map((item) => ({ item, title: wordsOf(item.title), body: wordsOf(item.body) })),
});

/** "starts" and "start" are one word here: the typed word starts the other, or the other starts it with little left over. */
const same = (typed: string, word: string): boolean =>
  word.startsWith(typed) || (word.length > 3 && typed.startsWith(word) && typed.length - word.length <= 3);

/** Whether a text's own question is about what was typed: its title holds at least half of it (by weight). A word no text
 *  holds weighs the most, so an answer that only shares the common words is a weak one. */
export function isAbout<T extends AnswerText>(index: AnswerIndex<T>, typed: string, item: T): boolean {
  const row = index.rows.find((r) => r.item === item);
  const asked = [...new Set(wordsOf(typed))];
  if (!row || asked.length === 0) return false;
  const total = index.rows.length;
  let all = 0, met = 0;
  for (const w of asked) {
    const holding = index.rows.filter((r) => r.title.some((x) => same(w, x)) || r.body.some((x) => same(w, x))).length;
    const weight = Math.log(1 + total / Math.max(1, holding)) ** 2;
    all += weight;
    if (row.title.some((x) => same(w, x))) met += weight;
  }
  return met >= all / 2;
}

/** The texts that hold what was typed, the best first. A text counts from half of what was typed on (by weight). */
export function findAnswers<T extends AnswerText>(index: AnswerIndex<T>, typed: string, limit: number): readonly T[] {
  const asked = [...new Set(wordsOf(typed))];
  const total = index.rows.length;
  if (asked.length === 0 || total === 0) return [];
  const hits = index.rows.map((r) => asked.map((w) => (r.title.some((x) => same(w, x)) ? 2 : r.body.some((x) => same(w, x)) ? 1 : 0)));
  const weight = asked.map((_, i) => {
    const holding = hits.filter((h) => h[i]! > 0).length;
    return holding === 0 ? 0 : Math.log(1 + total / holding) ** 2;
  });
  const known = weight.reduce((a, b) => a + b, 0);
  if (known === 0) return [];
  return index.rows
    .map((r, at) => {
      const found = hits[at]!;
      const covered = found.reduce<number>((sum, h, i) => sum + (h > 0 ? weight[i]! : 0), 0);
      return { item: r.item, at, covered, score: found.reduce<number>((sum, h, i) => sum + h * weight[i]!, 0) };
    })
    .filter((x) => x.covered >= known / 2)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, limit)
    .map((x) => x.item);
}
