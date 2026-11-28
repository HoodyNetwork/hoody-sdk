// shape.ts: the helpers a parser uses to tell a wire or stored answer from an array, null or a primitive, and to read a
// field as text. One helper per behaviour, named for what it accepts and its fallback (the record helpers also for their
// array rule), so a site picks the one it always meant; they are not interchangeable. Guards narrow the type; the `...Or`
// helpers return the value they accept (a record, a string) or their fallback.
//   isRecord          non-null object, arrays excluded (the common case)
//   isRecordOrArray   non-null object, arrays allowed
//   isPlainRecord     the "[object Object]" tag: a class instance passes; a Map, Date, Set, RegExp or array is refused
//   recordOrEmpty     the record (arrays excluded), else {}
//   recordOrNull      the record (arrays excluded), else null
//   recordOrUndefined the record (arrays excluded), else undefined
//   stringOrEmpty     the string itself, else '' (any other value, including a String object)
//   isoTime           an API date-time as epoch ms, else undefined (an impossible calendar date included)

export type Rec = Record<string, unknown>;

export const isRecord = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);

export const isRecordOrArray = (v: unknown): v is Rec | unknown[] => v !== null && typeof v === 'object';

export const isPlainRecord = (v: unknown): v is Rec => Object.prototype.toString.call(v) === '[object Object]';

export const recordOrEmpty = (v: unknown): Rec => (isRecord(v) ? v : {});

export const recordOrNull = (v: unknown): Rec | null => (isRecord(v) ? v : null);

export const recordOrUndefined = (v: unknown): Rec | undefined => (isRecord(v) ? v : undefined);

export const stringOrEmpty = (v: unknown): string => (typeof v === 'string' ? v : '');

// isoTime: an API date-time (ISO 8601 with a time and a zone) as epoch ms, else undefined. Date.parse rolls an
// impossible calendar date over (February 30 reads as March 2), so the fields are checked first.
const ISO_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
export function isoTime(v: unknown): number | undefined {
  const m = typeof v === 'string' ? ISO_TIME.exec(v) : null;
  if (!m) return undefined;
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map((x) => Number(x ?? '0')) as [number, number, number, number, number, number];
  const u = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  if (u.getUTCFullYear() !== y || u.getUTCMonth() !== mo - 1 || u.getUTCDate() !== d || u.getUTCHours() !== h || u.getUTCMinutes() !== mi || u.getUTCSeconds() !== sec) return undefined;
  const t = Date.parse(v as string);
  return Number.isFinite(t) ? t : undefined;
}
