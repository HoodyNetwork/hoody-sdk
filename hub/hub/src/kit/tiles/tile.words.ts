// The words of a dashboard tile, shared by the web card (Tile.tsx) and its terminal sibling (Tile.term.tsx).
import rowStrings from '../data/ComputerRow.strings.en.json';
import trackStrings from '../data/Track.strings.en.json';
import { formatDate, formatDateTime, formatTime } from '../format';
import { byLocale } from '../lang';
import { makeT, useStrings } from '../strings';
import type { ActionId, StateWord } from '../theme/v3/tiles';
import { figure, figureInFull, type FigureForm } from '../widgets/figures.pure';
import { toChoose, type Body, type Cell, type ComputerLine, type Draw, type DrawnButton, type HubButton, type SameWord, type Trouble } from './tile.read';
import strings from './Tile.strings.en.json';
import { todayRows } from './today.pure';

/** What a person asks of a tile: read its sources again, choose what answers an entry, let the agent make it, or press one
 *  of its buttons (`do`: the only way a tile ever changes anything; the host asks first where the Hub does). For a button
 *  whose change is held: `check` reads whether it went through, `forget` stops tracking `hold` (the host warns first). */
export type TileAct =
  | { act: 'again'; own: readonly string[] }
  | { act: 'choose' | 'ask'; own: string }
  | { act: 'do' | 'check'; own: string; do: ActionId }
  | { act: 'forget'; own: string; do: ActionId; hold: string };
export type OnTileAct = (act: TileAct) => void;

/** The form of a tile's own value: a count that was not read to its end is drawn as "99+". Its full length and its change keep the plain one. */
export const valueForm = (body: Extract<Body, { b: 'number' | 'meter' }>): FigureForm => (body.atLeast ? { ...body.form, atLeast: true } : body.form);

export const useTileStrings = () => useStrings(strings);
export type TileT = ReturnType<typeof useTileStrings>;

export const STATE_TONE: Record<StateWord, 'ok' | 'warn' | 'danger'> = { fine: 'ok', look: 'warn', down: 'danger' };
export const STATE_WORD = { fine: 'state.fine', look: 'state.look', down: 'state.down' } as const;

/** The Hub's word for exactly what a script said, from the parts that have it already. */
function sameSays(w: SameWord): string {
  switch (w) {
    case 'waiting': return makeT(trackStrings)('track.state.wait');
    case 'done': return makeT(trackStrings)('track.state.done');
    default: return makeT(rowStrings)(`state.${w}`);
  }
}
/** The word of a state as every surface draws it: the one that came with it (the Hub's own, or one no list knows), else the Hub's
 *  for exactly what the script said, else the Hub's for fine, look and down. */
export function stateSays(t: TileT, tone: StateWord | null | undefined, s: { word?: string; same?: SameWord }): string {
  return s.word || (s.same ? sameSays(s.same) : tone ? t(STATE_WORD[tone]) : '');
}

/** Today a clock time, else the date with it. */
export function moment(at: number): string {
  return formatDate(at) === formatDate(Date.now()) ? formatTime(at) : formatDateTime(at);
}

// Made at the first use: a kit module does nothing when it is loaded.
let dayFmt: (() => Intl.DateTimeFormat) | undefined;
let listFmt: (() => Intl.ListFormat) | undefined;
const day = (at: number): string => (dayFmt ??= byLocale((l) => new Intl.DateTimeFormat(l, { weekday: 'short', month: 'short', day: 'numeric' })))().format(at);
const listed = (words: readonly string[]): string => (listFmt ??= byLocale((l) => new Intl.ListFormat(l, { type: 'unit', style: 'short' })))().format(words);

/** A cell's moment: as `moment` says it. A day alone has no clock time: its weekday tells more than its year, which only
 *  another year's day carries. */
export const cellTime = (c: Extract<Cell, { as: 'time' }>): string =>
  c.day === undefined ? moment(c.at) : new Date(c.at).getFullYear() === new Date().getFullYear() ? day(c.at) : formatDate(c.at);

/** The names behind a count of what is broken ("worker, api"); more than `most` of them are counted. */
export const namesWords = (t: TileT, names: readonly string[], most: number): string =>
  listed(names.length > most ? [...names.slice(0, most), t('more', { count: names.length - most })] : names);

/** What a count of broken things says in a cell with room for `most` names: the names alone where they are all there ("1 worker"
 *  read as a count of workers), else the count before the first of them. */
export const flaggedWords = (t: TileT, c: Extract<Cell, { as: 'figure' }>, most: number): { count: string; names: string } => {
  const names = c.names?.length ? namesWords(t, c.names, most) : '';
  return { count: names && c.names!.length === c.v && c.v <= most ? '' : figure(c.v, c.form), names };
};

/** The numbers of the rows that are today's (today.pure.ts), of a table or a list. */
export function todayOf(body: Extract<Body, { b: 'table' | 'list' }>): ReadonlySet<number> {
  if (body.b === 'list') return todayRows(body.rows.map((r) => [r.name, r.small]));
  return todayRows(body.rows.map((r) => r.map((c) => (c.as === 'text' ? c.text : c.as === 'time' ? c.day : undefined))));
}

/** A trouble in a few words, and the sentence that says what to do. */
export function troubleWords(t: TileT, why: Trouble): { title: string; body: string } {
  switch (why.w) {
    case 'connect': return { title: t('why.connect', { says: why.says }), body: t(`why.connect.${why.shape}`) };
    case 'asleep': return { title: t('why.asleep', { computer: why.computer }), body: t('why.asleep.body') };
    case 'notOn': return { title: t('why.notOn', { computer: why.computer, word: makeT(rowStrings)(`state.${why.state}`) }), body: t('why.notOn.body') };
    case 'refused': return { title: t('why.refused'), body: t('why.refused.body', { status: why.status }) };
    case 'field': return { title: t('why.field', { field: why.field }), body: t('why.field.body') };
    case 'kind': return { title: t('why.kind', { field: why.field }), body: t(`why.kind.${why.wants}`) };
    default: return { title: t(`why.${why.w}`), body: t(`why.${why.w}.body`) };
  }
}

/** From when values are that a newer read did not renew, and why it did not. */
export function lateWords(t: TileT, at: number | undefined, late: Trouble): string {
  const why = troubleWords(t, late).title;
  return at !== undefined ? t('late', { time: moment(at), why }) : why;
}

/** The line under values that are old or not whole. */
export function footWords(t: TileT, draw: Extract<Draw, { s: 'draw' }>): string {
  if (draw.late) return lateWords(t, draw.at, draw.late);
  return draw.also ? troubleWords(t, draw.also).title : '';
}

/** What a computer's row says in place of its values, and the way on: `choose`, the words of the button that asks for the
 *  computer; `again`, a read is worth another try. */
export interface RowNeed { words: string; choose?: string; again?: boolean }
const PASSES: readonly Trouble['w'][] = ['unreachable', 'slow', 'unread'];
/** `acts`: something can be pressed here. Rows of one computer ask for it once, in the first of them, and only when no tile
 *  before this one does (`waitsFor`). Null for a row that has its values or waits for them. */
export function rowNeed(t: TileT, row: ComputerLine, rows: readonly ComputerLine[], acts: boolean, waitsFor?: (own: string) => string | undefined): RowNeed | null {
  if (!('why' in row)) return null;
  const title = row.why.w === 'connect' ? row.why.says : troubleWords(t, row.why).title;
  // A preview asks for nothing: it says which computer will stand here.
  const ask = acts ? toChoose(row.why) : null;
  if (!ask) return { words: title, again: PASSES.includes(row.why.w) };
  const first = rows.find((r) => r.own === row.own);
  const other = waitsFor?.(ask.id) ?? (first && first.id !== row.id ? first.name : undefined);
  if (other !== undefined) return { words: t('why.same', { title: other }) };
  return { words: title, choose: t(`choose.${ask.shape}`) };
}

/** "12 more". */
export function changeWords(t: TileT, body: Extract<Body, { b: 'number' }>): string {
  const by = body.change?.by ?? 0;
  return by === 0 ? t('change.same') : t(by > 0 ? 'change.up' : 'change.down', { by: figure(Math.abs(by), body.form) });
}

/** A meter's share in words, with its level ("8%, very low"). */
export function levelWords(t: TileT, body: Extract<Body, { b: 'meter' }>): string {
  const pct = figure(Math.round(body.pct * 10) / 10, { as: 'percent', unit: '' });
  if (body.tone === 'neutral') return pct;
  return t(body.tone === 'warn' ? (body.low ? 'meter.low' : 'meter.high') : body.low ? 'meter.veryLow' : 'meter.veryHigh', { pct });
}

/** The small line under a level: its share and how high that is, only the latter where the value is the share itself ("High"),
 *  nothing where that is not worth a word. `whole`: the full length is not said elsewhere ("of 8 GB · 83.8%, high"). */
export function shareWords(t: TileT, body: Extract<Body, { b: 'meter' }>, whole = false): string {
  if (body.form.as === 'percent') {
    if (body.tone === 'neutral') return '';
    return t(body.tone === 'warn' ? (body.low ? 'level.low' : 'level.high') : body.low ? 'level.veryLow' : 'level.veryHigh');
  }
  const share = levelWords(t, body);
  return whole ? `${t('meter.of', { most: figureInFull(body.most, body.form) })} · ${share}` : share;
}

/** A button's words: the Hub's own, with the name of what the person chose. */
export function buttonWords(t: TileT, act: ActionId, is: HubButton): string {
  const words = t(`do.${act}`, { name: is.name });
  return is.computer ? t('do.on', { what: words, computer: is.computer }) : words;
}

/** One button of an `actions` tile as both surfaces draw it: what it needs, or itself with what stands beside it. */
export type ButtonLine = { id: string } & (
  | { needs: string; choose?: { own: string; words: string } }
  | { b: Extract<DrawnButton, { is: HubButton }>; words: string; off: boolean; beside: string; bad: boolean; settle?: Extract<NonNullable<HubButton['held']>, { here: true }> }
);
/** The lines of an `actions` tile. What several buttons share is said once: a choice they all wait for, a change that holds
 *  them all (at the button that sent it, where it is one of them). `waitsFor`: Tile.tsx. */
export function buttonLines(t: TileT, buttons: readonly DrawnButton[], acts: boolean, waitsFor?: (own: string) => string | undefined): ButtonLine[] {
  const asked = new Set<string>();
  const holds = new Map<string, string>();
  for (const b of buttons) {
    if (!('is' in b) || !b.is.held) continue;
    const { held } = b.is;
    if (!holds.has(held.id) || (held.here && b.act.endsWith(`.${held.was}`))) holds.set(held.id, b.id);
  }
  return buttons.flatMap((b): ButtonLine[] => {
    if ('why' in b) {
      const ask = toChoose(b.why);
      if (!ask) return [{ id: b.id, needs: troubleWords(t, b.why).title }];
      if (asked.has(ask.id)) return [];
      asked.add(ask.id);
      // A preview asks for nothing: it says what the button will be for.
      if (!acts) return [{ id: b.id, needs: b.why.w === 'connect' ? b.why.says : troubleWords(t, b.why).title }];
      const other = waitsFor?.(ask.id);
      return [other !== undefined ? { id: b.id, needs: t('why.same', { title: other }) } : { id: b.id, needs: troubleWords(t, b.why).title, choose: { own: ask.id, words: t(`choose.${ask.shape}`) } }];
    }
    const { held, last, can } = b.is;
    const line = { id: b.id, b, words: buttonWords(t, b.act, b.is), off: !acts || !can || last === 'busy' || held !== undefined };
    if (!held || last === 'busy') return [{ ...line, beside: last ? t(`last.${last}`) : '', bad: last === 'failed' }];
    if (holds.get(held.id) !== b.id) return [{ ...line, beside: '', bad: false }];
    return [{ ...line, bad: false, ...(held.here ? { beside: t(`held.${held.was}`), settle: held } : { beside: t('held.elsewhere', { name: b.is.name }) }) }];
  });
}
