// What the last press led to, as the note above the question says it. The agent says it twice: `said` is one finished English
// sentence that names everything the press led to, and `led` are its parts as data. In English the agent's own sentence
// stands there, never a second one of the page beside or instead of it; the other languages get the page's sentences for
// the same parts. The page's own first words (before the agent answered) are the same as the agent's, so no word changes
// under the eye when its answer comes: more is only added behind them.
import type { Translate } from '@kit';
import type { Press } from './deck';
import type { Card, Item, Led } from './types';
import { lineKey, oneStop, type Key } from './words';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export interface Pressed {
  press: Press;
  cardKind: Card['kind'];
  items: readonly Item[];
  /** Empty: not said, or nothing this page knows. */
  led: readonly Led[];
  /** The topic whose answers are only suggested from now on; '' for none. */
  onlySuggested: string;
  said: string;
  /** The answer's words, short. */
  value: string;
}

/** `strong` is the answer itself, `text` what it led to; both are whole sentences. */
export interface LineText { strong: string; text: string }

const PLAIN: Partial<Record<Led['what'], Key>> = { on_map: 'led.onMap', draft: 'led.draft', nothing: 'led.nothing' };
const ONLY: Record<string, Key> = { look: 'led.onlyLook', words: 'led.onlyWords', order: 'led.onlyOrder' };

/** The page's own sentence for a part; '' when its short line says all of it (answered for you). */
function sentenceOf({ what, title, count }: Led, t: T): string {
  if (what === 'started') return title ? t('led.started', { title }) : t('led.startedPlain');
  if (what === 'waits') return title && count <= 1 ? t('led.waits', { title }) : t('led.waitsMany', { count: Math.max(1, count) });
  if (what === 'fell_away') return count > 0 ? t('led.fellAway', { count }) : '';
  if (what === 'out_of_date') return title ? t('led.outOfDate', { title }) : t('led.outOfDateMany', { count: Math.max(1, count) });
  const key = PLAIN[what];
  return key ? t(key) : '';
}

/** All of them, in the agent's order. */
function sentencesOf({ press, items, led, onlySuggested }: Pressed, t: T): string {
  const out: string[] = [];
  // Several answers are on the Map whatever else they led to; the parts do not say it beside something else.
  const many = press.kind === 'take_all' && led.length > 0;
  if (many) out.push(items.length === 3 ? t('led.onMapThree') : t('led.onMapMany', { count: items.length }));
  // The short line of a skip says what stays (words.ts).
  if (press.kind !== 'skip') out.push(...led.filter((x) => !(many && x.what === 'on_map')).map((x) => sentenceOf(x, t)));
  if (onlySuggested !== '') out.push(t(ONLY[onlySuggested] ?? 'led.onlyOther'));
  return out.filter(Boolean).join(' ');
}

/** What the agent says behind the answer; null when its sentence does not begin with one of these words. It closes an answer
 *  with one full stop, and cuts a long one at a word with "…". */
export function behindAnswer(said: string, words: readonly (string | undefined)[]): string | null {
  for (const w of words) {
    const core = (w ?? '').replace(/\s+/gu, ' ').trim().replace(/[. ]+$/u, '');
    if (core === '') continue;
    const rest = said.slice(core.length);
    if (said.startsWith(core) && (/[?!]$/u.test(core) || /^[.…]/u.test(rest) || rest === '')) return rest.replace(/^[.…]+/u, '').trim();
    const cut = said.indexOf('…');
    if (cut > 0 && core.startsWith(said.slice(0, cut))) return said.slice(cut + 1).trim();
  }
  return null;
}

export function ledLine(p: Pressed, t: T, english: boolean): LineText {
  const { press, cardKind, items, said, value } = p;
  // In a row of several each one loses its own full stop.
  const own = oneStop(t(lineKey(press, cardKind), { value, values: items.map((i) => i.value.replace(/[.。।۔]$/u, '')).join('; ') }));
  const answer = press.kind === 'choice' || press.kind === 'own';
  if (english && said !== '') {
    if (!answer) return { strong: '', text: said };
    // Its first words are the answer again: they are the bold ones here, whole, and nothing stands twice.
    const rest = behindAnswer(said, [press.value, press.text, value]);
    return rest === null ? { strong: '', text: said } : { strong: own, text: rest };
  }
  const text = sentencesOf(p, t);
  return answer ? { strong: own, text } : { strong: '', text: text ? `${own} ${text}` : own };
}
