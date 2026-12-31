// Where Free is offered: one line that always stands there, and the whole list on a press (core/freeCountries.ts). While it could not
// be read nothing is said about countries. No country is marked: Hoody does not know here where the person lives.
import { CountryFlag, Icon, PixelSign, hubLocale, useStrings } from '@kit';
import { useFreeCountries } from '@core';
import { useId, useMemo, useState } from 'react';
import { countryGroups, moreThanBig } from './free.pure';
import strings from './strings.en.json';
import s from './free.module.css';

function namer(locale: string): (code: string) => string {
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([locale], { type: 'region' }); } catch { /* the code stands for itself */ }
  return (code) => { try { return names?.of(code) ?? code; } catch { return code; } };
}

export interface CountriesView {
  /** The line with its "See full list". */
  line: React.ReactNode;
  /** The opened list, for the place the card gives it; null while it is closed. */
  list: React.ReactNode;
}

/** The line's words, the groups under it and each country's name; null while the list is not read. The terminal draws them itself. */
export function useCountryWords(bare = false) {
  const t = useStrings(strings);
  const { codes } = useFreeCountries();
  const locale = hubLocale();
  const name = useMemo(() => namer(locale), [locale]);
  const groups = useMemo(() => (codes ? countryGroups(codes, name, locale) : []), [codes, name, locale]);
  if (!codes) return null;
  const more = moreThanBig(codes);
  const words = more === null ? t(bare ? 'places.notCount' : 'places.count', { count: codes.length }) : t(bare ? 'places.not' : 'places', { count: more });
  return { words, groups, name };
}

/** Null while the list is not read. `bare`: a whole sentence without the sign, for the card where Free is closed. */
export function useCountries({ bare = false }: { bare?: boolean } = {}): CountriesView | null {
  const t = useStrings(strings);
  const id = useId();
  const [open, setOpen] = useState(false);
  const read = useCountryWords(bare);
  if (!read) return null;
  const { words, groups, name } = read;
  return {
    line: (
      <button type="button" id="free-countries" className={s.places} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {!bare && <PixelSign name="map" size={16} />}
        <span>{words} <span className={s.all}>{t(open ? 'places.less' : 'places.all')}<Icon name={open ? 'chevron-up' : 'chevron-down'} size="sm" /></span></span>
      </button>
    ),
    list: !open ? null : (
      <div id={id} className={s.groups}>
        {groups.map((g) => (
          <section key={g.id} data-group={g.id}>
            <h3>{t(`group.${g.id}`)}</h3>
            <ul>{g.codes.map((c) => <li key={c}><CountryFlag code={c} quiet>{name(c)}</CountryFlag></li>)}</ul>
          </section>
        ))}
      </div>
    ),
  };
}
