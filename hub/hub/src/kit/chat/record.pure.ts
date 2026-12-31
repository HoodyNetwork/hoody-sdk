// A running chat that was opened again holds its last turn twice: in the saved record, and as this visit hears it. Drawn once here.
import type { ConvBlock } from '../agent/source';

/** The saved record and this visit as one talk: their headings are no words for the person, and a part the record holds already (word for
 *  word the same answer, the same steps) stands once, where this visit has it. Steps this visit only carries on (it begins with all the
 *  saved ones) stay where the record has them, and the visit keeps the ones after. */
export function oneRecord<T extends { readonly k: string; readonly key: string }>(items: readonly T[]): T[] {
  const blocks = items as readonly (T & ConvBlock)[];
  const said = (b: ConvBlock) => (b.k === 'reply' ? `r${b.text}` : b.k === 'steps' ? `s${b.rows.map((r) => r.summary).join('\n')}` : null);
  const visit = blocks.findIndex((b) => b.k === 'line' && b.key === 'ask.visit');
  const saved = blocks.findIndex((b) => b.k === 'line' && b.key === 'ask.savedProgress');
  const later = new Set(visit < 0 ? [] : blocks.slice(visit).map(said));
  const before = saved < 0 || visit < 0 ? [] : blocks.slice(saved, visit).flatMap((b) => (b.k === 'steps' ? b.rows.map((r) => r.summary) : []));
  const goesOn = blocks.findIndex((b, i) => i > visit && b.k === 'steps');
  const first = blocks[goesOn];
  const carried = before.length > 0 && first?.k === 'steps' && first.rows.length > before.length && before.every((x, i) => first.rows[i]?.summary === x);
  const all = carried ? blocks.map((b, i) => (i === goesOn && b.k === 'steps' ? { ...b, rows: b.rows.slice(before.length) } : b)) : blocks;
  return all.filter((b, i) => {
    if (b.k === 'line' && (b.heading || b.key.startsWith('ask.visit'))) return false;
    const words = said(b);
    return !(words !== null && saved >= 0 && i > saved && i < visit && later.has(words));
  });
}
