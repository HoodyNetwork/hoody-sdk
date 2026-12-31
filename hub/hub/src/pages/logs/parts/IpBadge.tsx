// Visitor addresses read left to right with their country flag when known.
import { CountryFlag } from '@kit';
import { listingRules, type GeoState } from '@core';
import s from './Logs.module.css';
import type { T } from './words';

export interface IpBadgeProps {
  t: T;
  ip: string;
  geo: GeoState;
}

/** Render a visitor IP address followed by its country flag when resolved. */
export function IpBadge({ t, ip, geo }: IpBadgeProps) {
  const country = geo.s === 'known' ? geo.country : '';
  const name = country ? listingRules.countryName(country) : '';
  return (
    <bdi dir="ltr" data-geo={geo.s}>
      <span className={s.ipText} title={geo.s === 'unknown' ? t('ip.unknown') : undefined}>{ip}</span>
      {geo.s === 'known' && <>{'\u00a0'}<span className={s.flag}><CountryFlag code={country} label={t('ip.from', { country: name })} /></span></>}
    </bdi>
  );
}
