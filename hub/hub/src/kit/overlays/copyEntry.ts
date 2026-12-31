// One row "Copy" for the "..." of every thing that has an id or a name the command line, the SDK or the API takes: it opens a
// small list, each entry with its value shortened, and a press copies the whole value. One rule for all things: what a thing
// does not have now is left out, the entries keep one order (the caller's), and "Copy all as JSON" ends the list with the names
// the API uses. An id is part of the addresses that open a computer, so it shows masked here as everywhere (Ids.tsx maskId).
import { useCallback } from 'react';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import idStrings from '../data/Ids.strings.en.json';
import strings from './copyEntry.strings.en.json';
import type { PlainAction } from './Menu.model';

/** The id of the row, the same in every menu. */
export const COPY_ENTRY = 'copy-values';
/** How many characters of a long value stand under its entry, on the one line it has: of its start and of its end. */
const START = 28, END = 7;
/** From this many values a list has its small groups: with fewer, a line would stand between single rows. */
const GROUPS_FROM = 6;

export type CopyKind = Exclude<keyof typeof strings, 'json' | 'idTip' | `group.${string}`>;
export interface CopyThing {
  kind: CopyKind;
  /** Left out of the list when it is not known. */
  value: string | null | undefined;
  /** The API's name of the value: it is then part of "Copy all as JSON". */
  field?: string;
  /** Without a value its entry stays, off with this reason, and right below it the way to get it, if there is one. */
  missing?: { reason: string; way?: { label: string; onAction: () => void } | undefined };
}

const IDS = /[0-9a-f]{24}(?:-[0-9a-f]{24})*/gi, UUIDS = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi;
const bare = (value: string) => value.replace(/^https:\/\//, '');
const masked = (value: string) => {
  const ends = (m: string) => `${m.slice(0, 4)}…${m.slice(-4)}`;
  return bare(value).replace(IDS, ends).replace(UUIDS, ends);
};

/** A value as it shows under its entry, on one line (the terminal): every id in it masked (the two that begin an address as one),
 *  an address without its https://, and a long value cut in the middle, behind the part of an address that says which program it opens. */
export function copyShown(value: string): string {
  const short = masked(value);
  const all = [...short];
  return all.length <= START + 1 + END ? short : `${all.slice(0, START).join('')}…${all.slice(-END).join('')}`;
}

/** A value as it shows at the end of its row, cut in the middle once at most: an id masked; an address of a program from its program
 *  and its server to the end of its domain ("terminal-1.fra-7…hoody.com"), since the ids before that have rows of their own; anything
 *  else that holds an id up to that id. */
export function copyValue(value: string): string {
  const text = bare(value);
  const address = /^(?:[0-9a-f]{24}-)+([^./]+)\.([^./]+)\.([^/:?#]+)/i.exec(text);
  if (address) {
    const [, program = '', server = '', domain = ''] = address;
    const two = domain.split('.').slice(-2).join('.');
    // The pattern with both its blanks is long by itself: it goes without the server.
    return `${program.includes('{') ? program : `${program}.${server}`}…${two.length <= END + 2 ? two : domain.split('.').at(-1) ?? ''}`;
  }
  const first = text.search(/[0-9a-f]{24}|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/i);
  return first > 0 ? `${text.slice(0, first)}…` : masked(value);
}

const groupOf = (kind: CopyKind) => (/Name$|Label$/.test(kind) ? 'names' as const : /^(?:ssh|terminal|address)/.test(kind) ? 'connect' as const : 'ids' as const);

/** The entries that copy `things`, for a menu's `list`; none when nothing is known. `spoken`: "Copy …" for an entry's label. */
export function copyList(things: readonly CopyThing[], word: (key: keyof typeof strings) => string, spoken: (label: string) => string): PlainAction[] {
  const grouped = things.filter((x) => !!x.value || x.missing).length >= GROUPS_FROM;
  const out = things.flatMap((x): PlainAction[] => {
    const group = groupOf(x.kind);
    const row = { id: `copy-${x.kind}`, label: word(x.kind), icon: 'copy', spoken: spoken(word(x.kind)), part: grouped ? { id: group, name: word(`group.${group}`) } : { id: 'values' }, onAction: () => undefined } as const;
    if (x.value) {
      const value = copyValue(x.value);
      // An id alone stays masked, in the hover too.
      const alone = value === masked(x.value) && value !== bare(x.value);
      return [{ ...row, description: copyShown(x.value), oneLine: true, value, ...(alone ? {} : { valueTip: x.value }), copy: x.value }];
    }
    if (!x.missing) return [];
    const { reason, way } = x.missing;
    return [{ ...row, isDisabled: true, disabledReason: reason, value: reason }, ...(way ? [{ id: `${row.id}-way`, label: way.label, icon: 'plus' as const, wayOf: row.id, onAction: way.onAction }] : [])];
  });
  const fields = things.filter((x) => x.field !== undefined && !!x.value);
  if (fields.length > 1) {
    out.push({ id: 'copy-json', label: word('json'), icon: 'copy', part: { id: 'json' }, copy: JSON.stringify(Object.fromEntries(fields.map((x) => [x.field, x.value])), null, 2), onAction: () => undefined }); // reason: for the clipboard only, the menu never shows it
  }
  return out;
}

/** The row "Copy" of a thing's menu: an empty list when there is nothing to copy, so a menu spreads it in. */
export function useCopyEntry(): (things: readonly CopyThing[]) => PlainAction[] {
  const t = useStrings(strings);
  const tk = useStrings(kitStrings);
  const ti = useStrings(idStrings);
  // One function for as long as the words stay: a list that keeps its rows' menus can name it among what they depend on.
  return useCallback((things) => {
    const list = copyList(things, (key) => t(key), (label) => ti('copy.value', { label }));
    return list.length ? [{ id: COPY_ENTRY, label: tk('action.copy'), icon: 'copy', inPlace: true, list, onAction: () => undefined }] : [];
  }, [t, tk, ti]);
}
