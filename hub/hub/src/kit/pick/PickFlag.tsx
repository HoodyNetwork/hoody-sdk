// A country's flag at the dropdowns' one size: 20 by 14, drawn from the Hub's own flag font, so it is the same on every system.
// The place stands in words beside it; where it does not, `place` or `computer` makes the flag say it (kit CountryFlag's rule).
import { type FlagPlace, useFlagPlace } from '../controls/useFlagPlace';
import { asCode, countryFlag } from '../format';
import s from './Pick.module.css';

export function PickFlag({ code, place, computer, id }: { code: string | undefined } & FlagPlace) {
  const glyph = countryFlag(asCode(code));
  const { on, tip } = useFlagPlace(code, { place, computer, id }, !glyph || (!place && !computer));
  return glyph ? <><span className={s.flag} {...on}><span>{glyph}</span></span>{tip}</> : null;
}
