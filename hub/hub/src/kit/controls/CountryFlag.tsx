// A country flag: the regional-indicator glyph of an ISO 3166 alpha-2 code, with its name for assistive tech
// and the tooltip. Nothing for an unknown code. The glyph is only ever built by `countryFlag` (std.flag).
// With children it is the Hub's one flag-beside-text: the flag (decorative, the text names the place), the standard
// gap (--gap-dot, as wide as the en space `flagged` writes into string labels) and the text in a <bdi>, centred on
// one line; inline-flex, so an RTL Hub puts the flag on the right. The text keeps the place's own font and size; the
// flag is drawn a step larger (1.15em) everywhere.
import type { ReactNode } from 'react';
import { asCode, countryFlag } from '../format';
import s from './CountryFlag.module.css';

export interface CountryFlagProps {
  /** An alpha-2 code in any case, or a flag already drawn; anything else renders nothing (with children: the text alone). */
  code: string | null | undefined;
  /** The accessible name (default the upper-case code). Unused with children: the flag is decorative there. */
  label?: string;
  /** The text the flag stands in front of (a country, city or server name). */
  children?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** Display the flag for a country code with an optional accessible name. */
export function CountryFlag({ code, label, children, className }: CountryFlagProps) {
  const glyph = countryFlag(asCode(code));
  if (children !== undefined && children !== null && children !== false && children !== '') {
    return (
      <span className={className ? `${s.label} ${className}` : s.label}>
        {glyph ? (
          <span className={s.flag} aria-hidden="true">
            {glyph}
          </span>
        ) : null}
        <bdi className={s.text}>{children}</bdi>
      </span>
    );
  }
  if (!glyph) return null;
  const name = label ?? String(asCode(code)).toUpperCase();
  return (
    <span role="img" aria-label={name} title={name} className={className ? `${s.flag} ${className}` : s.flag}>
      {glyph}
    </span>
  );
}
