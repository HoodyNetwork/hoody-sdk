// Choose a time zone: the person's own on top, then every one the browser knows, by city, each with its clock now. The same in the
// terminal, where Pick draws itself.
import { useMemo } from 'react';
import { hubLocale } from '../lang';
import { useStrings } from '../strings';
import { useNow } from '../useNow';
import { Pick } from './Pick';
import type { PickRow } from './pick.pure';
import type { PickKindProps } from './things';
import { allZones, clockText, offsetText, zoneCity, zoneOffset, zoneOfDevice, zoneToday, zoneWords } from './zone.pure';
import strings from './zone.strings.en.json';

export interface ZonePickProps extends Omit<PickKindProps, 'value' | 'onChange' | 'add'> {
  /** An IANA name. One the browser does not know stays in the list as it is. */
  value: string | undefined;
  /** The name of today: "Asia/Kolkata", also where the browser says "Asia/Calcutta". */
  onChange: (zone: string) => void;
  /** The moment the clocks show. Left out, they go with the time. */
  now?: number | undefined;
}

/** Choose a time zone by city or name. */
export function ZonePick({ value, now, placeholder, ...rest }: ZonePickProps) {
  const t = useStrings(strings);
  const clock = useNow(now === undefined, 10_000, true);
  const minute = Math.floor((now ?? clock) / 60000);
  const chosen = value === undefined ? undefined : zoneToday(value);
  const rows = useMemo(() => {
    const own = zoneOfDevice();
    const row = (zone: string): PickRow => {
      const off = zoneOffset(zone, minute * 60000);
      const where = zone.includes('/') ? [{ text: zone }] : [];
      return {
        id: zone, name: zoneCity(zone), flat: true, keywords: zoneWords(zone),
        bits: [...where, ...(off === null || off === 0 ? [] : [{ text: offsetText(off) }])],
        ...(off === null ? {} : { figure: clockText(off, minute * 60000) }),
        ...(zone === own ? { group: 'own', groupLabel: t('own') } : { group: 'all', groupLabel: t('all') }),
      };
    };
    const others = new Set([...allZones(), ...(chosen === undefined ? [] : [chosen])]);
    others.delete(own);
    // The chosen one leads the others, so the list opens at its top with both in sight: far down it would open hundreds of rows below "Yours".
    const first = (r: PickRow) => (r.id === chosen ? 0 : 1);
    return [row(own), ...[...others].map(row).sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name, hubLocale()))];
  }, [chosen, minute, t]);
  return <Pick searchPlaceholder={t('search')} {...rest} plain rows={rows} value={chosen} placeholder={placeholder ?? t('pick')} />;
}
