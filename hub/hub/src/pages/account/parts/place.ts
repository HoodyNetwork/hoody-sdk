// Shared IP + country text formatting for Sign-in sessions and Security history.
// On the web, a known country code renders as a flag beside its localized country name using kit `flagged` with no
// dangling separator dot before the flag; on the terminal, the compact "IP · CC" string is preserved for narrow tables.
import { hostEnv } from '@core';
import { byLocale, countryFlag, flagged } from '@kit';
import { cleanLabel } from '../logic';

const regionNames = byLocale((l) =>
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([l], { type: 'region' }) : null,
);

/** Localized country name for an alpha-2 code (for example "PT" -> "Portugal"); non-codes keep their cleaned text. */
export function countryName(code: string | null | undefined): string {
  if (!code) return '';
  const trimmed = code.trim();
  const upper = trimmed.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    try {
      const named = regionNames()?.of(upper);
      if (named) return named;
    } catch {
      // Fall back to the uppercase code when the runtime lacks display names for a region.
    }
    return upper;
  }
  return cleanLabel(trimmed, 24);
}

/** Formatted location text for table cells and column width measurement. */
export function placeText(
  ip: string | null | undefined,
  country: string | null | undefined,
  fallback?: string,
  web = hostEnv().browserPage === true,
): string {
  const addr = cleanLabel(ip, 45);
  if (!web) {
    return [addr, country ? countryFlag(country) || cleanLabel(country, 8) : fallback].filter(Boolean).join(' · ');
  }
  return country ? flagged(country, countryName(country), addr) : [addr, fallback].filter(Boolean).join(' ');
}
