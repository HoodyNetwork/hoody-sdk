// Time zones without drawing: which there are, what each is called today, and what its clock shows.
import { byLocale } from '../lang';

/** Names that browsers still give and the time zone data has renamed since: a computer may have no file for them any more. */
const TODAY: Readonly<Record<string, string>> = {
  'Africa/Asmera': 'Africa/Asmara',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Etc/UTC': 'UTC',
  'Etc/GMT': 'UTC',
  GMT: 'UTC',
};
// Made on first use, as the clock's format below: a kit module does nothing at load (kitpure.conformance.test.ts).
let old: ReadonlyMap<string, string> | undefined;
/** The former name of a zone, if it has one. */
const formerName = (zone: string): string | undefined => (old ??= new Map(Object.entries(TODAY).map(([was, now]) => [now, was]))).get(zone);

export const zoneToday = (name: string): string => (Object.hasOwn(TODAY, name) ? TODAY[name]! : name);

/** The zone of this device. */
export const zoneOfDevice = (): string => zoneToday(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');

/** Every zone this browser knows under its name of today, UTC too, which no browser lists. An old browser lists none. */
export function allZones(): string[] {
  const listed = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return [...new Set(['UTC', ...listed.map(zoneToday)])];
}

const clocks = new Map<string, Intl.DateTimeFormat | null>();
function clockOf(zone: string): Intl.DateTimeFormat | null {
  let f = clocks.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: zone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch {
      f = null;
    }
    clocks.set(zone, f);
  }
  return f;
}

/** Seconds the zone is ahead of UTC at that moment; null for a zone unknown here. */
export function zoneOffset(zone: string, at: number): number | null {
  const f = clockOf(zone) ?? clockOf(formerName(zone) ?? '');
  if (!f) return null;
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at / 1000) * 1000) / 1000);
}

/** "UTC+5:30" */
export function offsetText(seconds: number): string {
  const min = Math.round(Math.abs(seconds) / 60);
  if (min === 0) return 'UTC';
  return `UTC${seconds < 0 ? '-' : '+'}${Math.floor(min / 60)}${min % 60 ? `:${String(min % 60).padStart(2, '0')}` : ''}`;
}

let timeFmt: (() => Intl.DateTimeFormat) | undefined;
/** What a clock shows that is so many seconds ahead of UTC. */
export const clockText = (seconds: number, at: number): string =>
  (timeFmt ??= byLocale((l) => new Intl.DateTimeFormat(l, { timeStyle: 'short', timeZone: 'UTC' })))().format(at + seconds * 1000);

/** "Ho Chi Minh" of "Asia/Ho_Chi_Minh". */
export const zoneCity = (zone: string): string => zone.slice(zone.lastIndexOf('/') + 1).replaceAll('_', ' ');

/** Words the search finds beside the name: the whole name as it is and as it is read, and the former one. */
export function zoneWords(zone: string): string[] {
  const former = formerName(zone);
  return [zone, zone.replaceAll(/[/_]/g, ' '), ...(former === undefined ? [] : [former])];
}
