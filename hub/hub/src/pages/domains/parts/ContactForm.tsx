// The owner's details as form fields (name, how to reach them, the address), shared by a contact's own form (Contacts) and
// the checkout's "new owner" (Checkout). Each field names its problem once Save or Buy was pressed; the first one with a
// problem takes the focus.
//
// A new owner starts with the signed-in account's email and the browser's country (the Hub knows no account country),
// only in fields still empty: what was typed or saved is never replaced. The phone is a calling code, picked from the
// countries, and the number; it is sent as the API stores it (`+<code>.<number>`).
import { hostEnv, useCore } from '@core';
import { Button, CountryFlag, FormSection, PickerPanel, Popover, Select, TextField, hubLocale, useStrings, type PickerItem } from '@kit';
import { type Dispatch, type ReactNode, type SetStateAction, useEffect, useMemo, useRef, useState } from 'react';
import {
  COUNTRY_CODES, callingCodes, composePhone, countryChoices, countryName, countryOfCode, internationalPhone, isCountryCode, mainCallingCode, phoneParts, type ContactProblem,
} from '../contactChecks';
import type { ContactField, ContactFields } from '../logic';
import strings from '../strings.en.json';
import s from './Domains.module.css';

/** What a new owner starts with: the account's email and the browser's country ('' when unknown). */
export interface OwnerPrefill {
  readonly email: string;
  readonly country: string;
}

/** The browser's country (its language's region, "en-GB" is GB; "fr" is FR), when it is one the registry takes. */
export function browserCountry(language: string | undefined = hostEnv().browserPage && typeof navigator !== 'undefined' ? navigator.language : undefined): string {
  try {
    const region = language ? new Intl.Locale(language).maximize().region ?? '' : '';
    return isCountryCode(region) ? region.toUpperCase() : '';
  } catch {
    return '';
  }
}

/** The signed-in account's email (core's identity, GET /users/auth/me) and the browser's country. */
export function useOwnerPrefill(): OwnerPrefill {
  const email = useCore().identity?.email?.trim() ?? '';
  const [country] = useState(() => browserCountry());
  return useMemo(() => ({ email: /^[^\s@]+@[^\s@]+$/.test(email) ? email : '', country }), [email, country]);
}

/** The fields with the prefill in the empty ones (email and country only). */
export const withPrefill = (f: ContactFields, p: OwnerPrefill): ContactFields =>
  f.email !== '' && f.country !== '' ? f : { ...f, email: f.email === '' ? p.email : f.email, country: f.country === '' ? p.country : f.country };

/** Puts the prefill in the empty fields while `enabled` (a new owner), and again only when the prefill itself changes
 *  (the account's email read after the form opened). */
export function usePrefillEmpty(enabled: boolean, p: OwnerPrefill, set: Dispatch<SetStateAction<ContactFields>>): void {
  useEffect(() => {
    if (!enabled) return;
    set((cur) => {
      const next = withPrefill(cur, p);
      return next.email === cur.email && next.country === cur.country ? cur : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setter is React's own
  }, [enabled, p.email, p.country]);
}

/** Every country with a calling code, as a picker row "🇨🇦 Canada +1" (the kit picker flag before the name, decorative), sorted by name. The
 *  search finds a row by its name, its code ("+44") or its two letters. */
function phoneCountryChoices(locale: string): (PickerItem & { name: string })[] {
  return COUNTRY_CODES.filter((c) => mainCallingCode(c) !== null)
    .map((c) => ({ id: c, name: countryName(c, locale), code: mainCallingCode(c)! }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .map((c) => ({ id: c.id, name: c.name, label: `${c.name} +${c.code}`, flag: c.id, keywords: [c.id] }));
}

const typedInternational = (text: string): boolean => /^\s*(\+|00)/.test(text);

/** A phone typed here and not saved yet, in a form that draws its field anew (the checkout does, when the person picks a
 *  saved owner and comes back): the country of the code the person chose themselves (picked, or typed as "+1 …"), null
 *  while the code is the address's. The stored number alone can't tell the two apart. */
export interface PhoneDraft {
  readonly country: string | null;
  readonly onCountry: (country: string | null) => void;
}

/** The phone: the calling code (a country) and the number. For a new number the code follows the address's country until
 *  the person picks one; a saved number keeps its own; one typed with its own code ("+44 …") picks that code. `value` is the stored form; `onChange` gets it. */
export function PhoneField({ value, onChange, country, draft, errorMessage, problem, focusOnError }: {
  value: string;
  onChange: (phone: string) => void;
  /** `value` was typed here and is not saved yet: a code that is the address's own then still follows the address, as
   *  while it was typed, unless the person chose it. */
  draft?: PhoneDraft | undefined;
  /** The address's country. */
  country: string;
  errorMessage: string | undefined;
  /** The problem behind `errorMessage`: a problem with the stored form is said in terms of the two fields. */
  problem?: ContactProblem | undefined;
  focusOnError: boolean;
}) {
  const t = useStrings(strings);
  const locale = hubLocale();
  const choices = useMemo(() => phoneCountryChoices(locale), [locale]);
  const address = isCountryCode(country) ? country.trim().toUpperCase() : '';
  // From a saved phone: its number and its code's country (the address's own when it has that code). It is a whole number
  // with its code: moving to another country does not change it, so its code never follows the address.
  const [first] = useState(() => {
    const parts = phoneParts(value);
    const chosen = draft?.country ?? null;
    if (!parts) return { text: value, picked: chosen, code: null as string | null };
    if (chosen !== null && callingCodes(chosen).includes(parts.code)) return { text: parts.number, picked: chosen, code: parts.code };
    const follows = draft !== undefined && callingCodes(address).includes(parts.code);
    return { text: parts.number, picked: follows ? null : countryOfCode(parts.code, address), code: parts.code };
  });
  const [text, setText] = useState(first.text);
  // The country the person picked (or a saved or typed code implies); null: the address's country.
  const [picked, setPicked] = useState<string | null>(first.picked);
  // Chosen by the person: the form keeps it too, for the next time this field is drawn.
  const choose = (c: string | null) => {
    setPicked(c);
    draft?.onCountry(c);
  };
  // The code a saved or typed number came with, kept while it is one of the country's (Kazakhstan's +997, say).
  const [codeHint, setCodeHint] = useState<string | null>(first.code);
  const phoneCountry = picked ?? (mainCallingCode(address) ? address : null);
  const codeOf = (c: string | null, hint: string | null): string | null => (c === null ? null : hint && callingCodes(c).includes(hint) ? hint : mainCallingCode(c));
  const code = codeOf(phoneCountry, codeHint);
  const dial = `+${code ?? ''}`;
  const stored = (typed: string, c: string | null): string => {
    if (typedInternational(typed)) return internationalPhone(typed)?.phone ?? typed.replace(/\s+/g, '');
    if (c === null) return typed.replace(/\s+/g, '');
    return composePhone(c, typed);
  };
  const send = (phone: string) => {
    if (phone !== value) onChange(phone);
  };
  const onText = (v: string) => {
    setText(v);
    const intl = typedInternational(v) ? internationalPhone(v) : null;
    if (intl) {
      setCodeHint(intl.code);
      // A typed code picks its country (the address's own when it has the code), so the field goes on showing the code that is
      // in the number when the address moves. A country already picked that has the code stays.
      choose(picked !== null && callingCodes(picked).includes(intl.code) ? picked : countryOfCode(intl.code, address));
    }
    send(stored(v, code));
  };
  const onPick = (c: string) => {
    choose(c);
    setCodeHint(null);
    // A number typed with a code keeps only its own part: the code is now the one picked.
    const own = typedInternational(text) ? (phoneParts(internationalPhone(text)?.phone ?? '')?.number ?? text) : text;
    setText(own);
    send(stored(own, mainCallingCode(c)));
  };
  // The address's country changed while no code was picked: the code follows it.
  const lastAddress = useRef(address);
  useEffect(() => {
    if (lastAddress.current === address) return;
    lastAddress.current = address;
    if (picked !== null || typedInternational(text) || text.trim() === '') return;
    send(stored(text, codeOf(mainCallingCode(address) ? address : null, codeHint)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of the address's country
  }, [address]);
  // Said for the two fields: a problem with the stored form, when the number was typed without its code.
  const shownError = (() => {
    if (!errorMessage || !problem || typedInternational(text)) return errorMessage;
    if (problem.key === 'contact.problem.phone') return code === null ? t('contact.problem.phonePickCode') : t('contact.problem.phoneDigits');
    if (problem.key === 'contact.problem.phoneNanp') return t('contact.problem.phoneNanpDigits');
    return errorMessage;
  })();
  // One field: the code (flag and "+1") at the start of the number's box opens the countries, named in full there.
  const shownCountry = phoneCountry ? choices.find((c) => c.id === phoneCountry) : undefined;
  const trigger = (
    <Button
      variant="ghost"
      data-bare-words=""
      size="sm"
      literal
      iconEnd="chevron-down"
      aria-label={shownCountry && code ? t('contact.f.phoneCodeName', { country: shownCountry.name, code }) : t('contact.f.phoneCode')}
    >
      {phoneCountry && code ? <CountryFlag code={phoneCountry}>{dial}</CountryFlag> : t('contact.f.phoneCodeShort')}
    </Button>
  );
  return (
    <TextField
      label={t('contact.f.phone')}
      type="tel"
      autoComplete={typedInternational(text) ? 'tel' : 'tel-national'}
      inputMode="tel"
      description={t('contact.f.phoneNumberHelp')}
      value={text}
      onChange={onText}
      errorMessage={shownError}
      focusOnError={focusOnError}
      prefix={
        <Popover trigger={trigger} label={t('contact.f.phoneCode')} width="md" phone="sheet" flush>
          {(close) => (
            <PickerPanel
              label={t('contact.f.phoneCode')}
              items={choices}
              mode="single"
              searchable
              maxRows={8}
              value={phoneCountry ? [phoneCountry] : []}
              onChange={(ids) => {
                const c = ids[0];
                if (c) onPick(c);
                close();
              }}
            />
          )}
        </Popover>
      }
    />
  );
}

/** Two short fields side by side on the web; a terminal keeps one field a line. */
export function Duo({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <div className={s.duo}>{children}</div> : <>{children}</>;
}

export function OwnerFields({ f, draft, onField, err, problem, focus }: {
  f: ContactFields;
  /** See PhoneField's `draft`. */
  draft?: PhoneDraft | undefined;
  onField: (k: ContactField) => (v: string) => void;
  err: (k: ContactField) => string | undefined;
  /** The problem a field's `err` says, when shown. */
  problem?: (k: ContactField) => ContactProblem | undefined;
  focus: ContactField | undefined;
}) {
  const t = useStrings(strings);
  const locale = hubLocale();
  const countries = useMemo(() => countryChoices(locale), [locale]);
  return (
    <>
      {/* Calm and first: nothing here is checked against the world, the owner email is (the registry's confirmation). */}
      <FormSection title={t('contact.g.owner')} description={t('contact.realDetails')}>
        <Duo>
          <TextField label={t('contact.f.firstName')} autoComplete="given-name" value={f.firstName} onChange={onField('firstName')} errorMessage={err('firstName')} focusOnError={focus === 'firstName'} />
          <TextField label={t('contact.f.lastName')} autoComplete="family-name" value={f.lastName} onChange={onField('lastName')} errorMessage={err('lastName')} focusOnError={focus === 'lastName'} />
        </Duo>
        <TextField label={t('contact.f.organization')} autoComplete="organization" value={f.organization} onChange={onField('organization')} errorMessage={err('organization')} focusOnError={focus === 'organization'} />
      </FormSection>
      <FormSection title={t('contact.g.reach')}>
        <TextField label={t('contact.f.email')} type="email" autoComplete="email" value={f.email} onChange={onField('email')} errorMessage={err('email')} focusOnError={focus === 'email'} />
        <PhoneField value={f.phone} onChange={onField('phone')} country={f.country} draft={draft} errorMessage={err('phone')} problem={problem?.('phone')} focusOnError={focus === 'phone'} />
      </FormSection>
      <FormSection title={t('contact.g.address')}>
        <TextField label={t('contact.f.address1')} autoComplete="address-line1" value={f.address1} onChange={onField('address1')} errorMessage={err('address1')} focusOnError={focus === 'address1'} />
        <TextField label={t('contact.f.address2')} autoComplete="address-line2" value={f.address2} onChange={onField('address2')} errorMessage={err('address2')} focusOnError={focus === 'address2'} />
        <Duo>
          <TextField label={t('contact.f.city')} autoComplete="address-level2" value={f.city} onChange={onField('city')} errorMessage={err('city')} focusOnError={focus === 'city'} />
          <TextField label={t('contact.f.state')} autoComplete="address-level1" value={f.state} onChange={onField('state')} errorMessage={err('state')} focusOnError={focus === 'state'} />
          <TextField label={t('contact.f.postalCode')} autoComplete="postal-code" value={f.postalCode} onChange={onField('postalCode')} errorMessage={err('postalCode')} focusOnError={focus === 'postalCode'} />
          <Select
            label={t('contact.f.country')}
            options={countries}
            maxRows={countries.length}
            value={isCountryCode(f.country) ? f.country.trim().toUpperCase() : undefined}
            onChange={onField('country')}
            errorMessage={err('country')}
          />
        </Duo>
      </FormSection>
    </>
  );
}
