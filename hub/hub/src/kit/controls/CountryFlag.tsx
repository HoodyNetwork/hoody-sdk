// A country flag: the regional-indicator glyph of an ISO 3166 alpha-2 code. Nothing for an unknown code. The glyph is only
// ever built by `countryFlag` (std.flag).
// Alone it says its place, in the kit's tip while a mouse rests on it and as its name for a screen reader: `place`
// ("Ashburn, US East"), or where the Hub's list places the `computer`, else the country. It is no tab stop: inside a link
// or a button the tip shows with that element's keyboard focus, and `id` lets it describe itself by the flag.
// With children it is the Hub's one flag-beside-text: the flag, the standard gap (--gap-dot, as wide as the en space
// `flagged` writes into string labels) and the text in a <bdi>, centred on one line; inline-flex, so an RTL Hub puts the
// flag on the right. The flag reads that text and says what it leaves out: "US East" beside "Ashburn", "Germany" beside
// "Frankfurt" or a server's name, and nothing beside "Singapore", where it is decorative. A caller that knows more (the
// city of a server named beside it) gives `place` or `computer`. The text keeps its place's own font and size; the flag
// is drawn a step larger (1.15em) everywhere.
import { type ReactNode, isValidElement } from 'react';
import { asCode, countryFlag } from '../format';
import { placeBeside } from '../purchase/placeWords';
import { type FlagPlace, useFlagPlace } from './useFlagPlace';
import s from './CountryFlag.module.css';

export interface CountryFlagProps extends FlagPlace {
  /** An alpha-2 code in any case, or a flag already drawn; anything else renders nothing (with children: the text alone). */
  code: string | null | undefined;
  /** What it says instead of its place ("From Germany"). */
  label?: string;
  /** Drawn only: the place stands elsewhere beside it, or the card or the tip of its row says it. */
  quiet?: boolean;
  /** The text the flag stands in front of (a country, city or server name). */
  children?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** The words of the text beside the flag, piece by piece. Words a part writes by itself, not from its children, are not seen. */
function wordsOf(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(wordsOf);
  return isValidElement<{ children?: ReactNode }>(node) ? wordsOf(node.props.children) : [];
}

/** Display the flag for a country code, with its place in words where nothing beside it says that. */
export function CountryFlag({ code, label, quiet = false, children, className, place, computer, id }: CountryFlagProps) {
  const glyph = countryFlag(asCode(code));
  const beside = children !== undefined && children !== null && children !== false && children !== '';
  const says = place ?? (beside && !computer ? placeBeside(wordsOf(children).join(' · '), code) : undefined);
  const { on, tip } = useFlagPlace(code, { place: says, computer, id }, !glyph || quiet, label);
  const flag = glyph ? <><span className={beside || !className ? s.flag : `${s.flag} ${className}`} {...on}>{glyph}</span>{tip}</> : null;
  if (!beside) return flag;
  return (
    <span className={className ? `${s.label} ${className}` : s.label}>
      {flag}
      <bdi className={s.text}>{children}</bdi>
    </span>
  );
}
