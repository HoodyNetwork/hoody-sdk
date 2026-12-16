// The API's own contact checks, so a contact it would refuse is named
// field by field before Save: the longest value per field, the phone's shape (a calling code that never starts with 0, at
// most 15 digits), the email's shape and an assigned country code. The country list and its names are here too.
// The API checks again and has the last word.
import { flagged } from '@kit';
import type { ContactField, ContactFields } from './logic';

/** The officially assigned ISO 3166-1 alpha-2 codes the registry takes: the API's list without MF (Saint Martin), which
 *  the registry refuses (a paid order would be refused and refunded). */
export const COUNTRY_CODES: readonly string[] = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL ' +
  'BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV ' +
  'CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD ' +
  'GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM ' +
  'IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK ' +
  'LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW ' +
  'MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR ' +
  'PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ' +
  'ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY ' +
  'UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');
const CODES: ReadonlySet<string> = new Set(COUNTRY_CODES);

/** True for an assigned code, in any case. */
export const isCountryCode = (code: string): boolean => CODES.has(code.trim().toUpperCase());

const names = new Map<string, Intl.DisplayNames | null>();
/** A country's name in the given language ("Kanada" in German), else its code; '' for no code. */
export function countryName(code: string | null | undefined, locale: string): string {
  const c = (code ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return c;
  if (!names.has(locale)) {
    try {
      names.set(locale, new Intl.DisplayNames([locale], { type: 'region' }));
    } catch {
      names.set(locale, null);
    }
  }
  try {
    return names.get(locale)?.of(c) ?? c;
  } catch {
    return c;
  }
}

/** Every assigned country as a choice, named "Canada (CA)" in the given language, sorted by that name, its flag in front
 *  (the kit's `flagged`, as every server and location pick shows one: the flag, an en space, the name; typing still finds
 *  the name or the code). */
export function countryChoices(locale: string): { value: string; label: string }[] {
  return COUNTRY_CODES.map((c) => ({ value: c, name: `${countryName(c, locale)} (${c})` }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .map(({ value, name }) => ({ value, label: flagged(value, name) }));
}

/** The longest value per field, as the API stores it (label 64; phone and country are held to their shapes). An email
 *  address is at most 254 characters, the most a mail address can be (a longer one could get no domain mail). */
export const CONTACT_MAX: Readonly<Record<ContactField, number>> = {
  label: 64, firstName: 64, lastName: 64, organization: 128, email: 254, phone: 32, address1: 100, address2: 128, city: 64, state: 64, postalCode: 16, country: 2,
};

/** The fields in the form's order: the first one with a problem is the one focused. */
export const FORM_ORDER: readonly ContactField[] = ['label', 'firstName', 'lastName', 'organization', 'email', 'phone', 'address1', 'address2', 'city', 'state', 'postalCode', 'country'];

// The API's shapes: one @ with a host of dotted labels; `+<1-3 digit calling code, never 0 first>.<4-14 digits>`.
const EMAIL = /^[^\s@<>()[\],;:"\\]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const PHONE = /^\+[1-9][0-9]{0,2}\.[0-9]{4,14}$/;
// A character above U+00FF (Latin-1), as the API's contact check: the registration service refuses such a letter, or
// stores another one in its place. Accented Latin-1 letters (é, ü, ñ, ß, ø) are fine.
const BEYOND_LATIN1 = /[^\u0000-\u00ff]/u;
/** The name, organisation and address fields: Latin-1 letters only. The label is the account's own and stays free
 *  text; the email, the phone and the country have their own shapes. */
const LATIN1_FIELDS: ReadonlySet<ContactField> = new Set<ContactField>(['firstName', 'lastName', 'organization', 'address1', 'address2', 'city', 'state', 'postalCode']);
/** Punctuation that phones and word processors put in by themselves, above U+00FF: the API writes it as the plain
 *  marks before its Latin-1 check ("O’Brien" is "O'Brien"), so it is no problem here either. */
const TYPOGRAPHIC: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u{2018}\u{2019}\u{201a}\u{2032}\u{2bc}]/gu, '\''],
  [/[\u{201c}\u{201d}\u{201e}\u{2033}]/gu, '"'],
  [/[\u{2010}\u{2011}\u{2013}\u{2014}\u{2015}\u{2212}]/gu, '-'],
  [/\u{2026}/gu, '...'],
];
/** The name and address fields as the API stores them (exported for the request body): typographic marks as plain ones. */
export const plainPunctuation = (value: string): string => TYPOGRAPHIC.reduce((text, [mark, plain]) => text.replace(mark, plain), value);
// An email address the registration service holds is plain ASCII (the API refuses any other with its own sentence).
const NOT_ASCII = /[^\u0000-\u007f]/u;

/** The ITU calling codes of each country (E.164), as the API's own table: the phone's
 *  calling code picker and where it starts (the address's country). A country missing here has no code of its own. */
const CODE_TABLE: Readonly<Record<string, string>> = {
  1: 'US CA AG AI AS BB BM BS DM DO GD GU JM KN KY LC MP MS PR SX TC TT UM VC VG VI',
  7: 'RU KZ', 20: 'EG', 27: 'ZA', 30: 'GR', 31: 'NL', 32: 'BE', 33: 'FR', 34: 'ES', 36: 'HU', 39: 'IT VA', 40: 'RO', 41: 'CH',
  43: 'AT', 44: 'GB GG IM JE', 45: 'DK', 46: 'SE', 47: 'NO SJ', 48: 'PL', 49: 'DE', 51: 'PE', 52: 'MX', 53: 'CU', 54: 'AR',
  55: 'BR', 56: 'CL', 57: 'CO', 58: 'VE', 60: 'MY', 61: 'AU CC CX', 62: 'ID', 63: 'PH', 64: 'NZ PN', 65: 'SG', 66: 'TH',
  81: 'JP', 82: 'KR', 84: 'VN', 86: 'CN', 90: 'TR', 91: 'IN', 92: 'PK', 93: 'AF', 94: 'LK', 95: 'MM', 98: 'IR',
  211: 'SS', 212: 'MA EH', 213: 'DZ', 216: 'TN', 218: 'LY', 220: 'GM', 221: 'SN', 222: 'MR', 223: 'ML', 224: 'GN',
  225: 'CI', 226: 'BF', 227: 'NE', 228: 'TG', 229: 'BJ', 230: 'MU', 231: 'LR', 232: 'SL', 233: 'GH', 234: 'NG', 235: 'TD',
  236: 'CF', 237: 'CM', 238: 'CV', 239: 'ST', 240: 'GQ', 241: 'GA', 242: 'CG', 243: 'CD', 244: 'AO', 245: 'GW', 246: 'IO',
  247: 'SH', 248: 'SC', 249: 'SD', 250: 'RW', 251: 'ET', 252: 'SO', 253: 'DJ', 254: 'KE', 255: 'TZ', 256: 'UG', 257: 'BI',
  258: 'MZ', 260: 'ZM', 261: 'MG', 262: 'RE YT TF', 263: 'ZW', 264: 'NA', 265: 'MW', 266: 'LS', 267: 'BW', 268: 'SZ',
  269: 'KM', 290: 'SH', 291: 'ER', 297: 'AW', 298: 'FO', 299: 'GL', 350: 'GI', 351: 'PT', 352: 'LU', 353: 'IE', 354: 'IS',
  355: 'AL', 356: 'MT', 357: 'CY', 358: 'FI AX', 359: 'BG', 370: 'LT', 371: 'LV', 372: 'EE', 373: 'MD', 374: 'AM',
  375: 'BY', 376: 'AD', 377: 'MC', 378: 'SM', 379: 'VA', 380: 'UA', 381: 'RS', 382: 'ME', 385: 'HR', 386: 'SI', 387: 'BA',
  389: 'MK', 420: 'CZ', 421: 'SK', 423: 'LI', 500: 'FK GS', 501: 'BZ', 502: 'GT', 503: 'SV', 504: 'HN', 505: 'NI',
  506: 'CR', 507: 'PA', 508: 'PM', 509: 'HT', 590: 'GP BL MF', 591: 'BO', 592: 'GY', 593: 'EC', 594: 'GF', 595: 'PY',
  596: 'MQ', 597: 'SR', 598: 'UY', 599: 'CW BQ', 670: 'TL', 672: 'NF AQ', 673: 'BN', 674: 'NR', 675: 'PG', 676: 'TO',
  677: 'SB', 678: 'VU', 679: 'FJ', 680: 'PW', 681: 'WF', 682: 'CK', 683: 'NU', 685: 'WS', 686: 'KI', 687: 'NC', 688: 'TV',
  689: 'PF', 690: 'TK', 691: 'FM', 692: 'MH', 850: 'KP', 852: 'HK', 853: 'MO', 855: 'KH', 856: 'LA', 880: 'BD',
  886: 'TW', 960: 'MV', 961: 'LB', 962: 'JO', 963: 'SY', 964: 'IQ', 965: 'KW', 966: 'SA', 967: 'YE', 968: 'OM', 970: 'PS',
  971: 'AE', 972: 'IL', 973: 'BH', 974: 'QA', 975: 'BT', 976: 'MN', 977: 'NP', 992: 'TJ', 993: 'TM', 994: 'AZ', 995: 'GE',
  996: 'KG', 997: 'KZ', 998: 'UZ',
};
const CALLING_CODES: ReadonlyMap<string, readonly string[]> = Object.entries(CODE_TABLE).reduce((byCountry, [code, countries]) => {
  for (const country of countries.split(' ')) byCountry.set(country, [...(byCountry.get(country) ?? []), code]);
  return byCountry;
}, new Map<string, string[]>());

/** The countries of each calling code, in the table's order (the first is the one a bare code means: +1 is the US). */
const CODE_COUNTRIES: ReadonlyMap<string, readonly string[]> = new Map(Object.entries(CODE_TABLE).map(([code, countries]) => [code, countries.split(' ')]));
// Where a country has two codes, the one its numbers are written with when it is not the first.
const MAIN_CODE: Readonly<Record<string, string>> = { SH: '290' };
/** The calling codes of a country ([] for none, such as Bouvet Island). */
export const callingCodes = (country: string): readonly string[] => CALLING_CODES.get(country.trim().toUpperCase()) ?? [];
/** The code a country's numbers are written with (Saint Helena's own +290, not Ascension's +247); null for none. */
export function mainCallingCode(country: string): string | null {
  const c = country.trim().toUpperCase();
  return MAIN_CODE[c] ?? callingCodes(c)[0] ?? null;
}
/** The country a calling code is read as: `prefer` when the code is one of its own, else the code's main country. */
export function countryOfCode(code: string, prefer = ''): string | null {
  if (callingCodes(prefer).includes(code)) return prefer.trim().toUpperCase();
  return CODE_COUNTRIES.get(code)?.[0] ?? null;
}
/** The calling code that starts a string of digits (codes never start one another, so at most one does). */
export function leadingCode(digits: string): string | null {
  for (const n of [1, 2, 3]) if (CODE_COUNTRIES.has(digits.slice(0, n))) return digits.slice(0, n);
  return null;
}
/** A phone as the API stores it (`+<code>.<number>`), in its two parts; null for anything else. */
export function phoneParts(phone: string): { code: string; number: string } | null {
  const m = /^\+([0-9]{1,3})\.([0-9]*)$/.exec(phone.replace(/\s+/g, ''));
  return m ? { code: m[1]!, number: m[2]! } : null;
}
// Countries whose numbers keep their leading 0 after the calling code (Italy's +39 06…, Côte d'Ivoire's +225 07…).
const KEEPS_ZERO: ReadonlySet<string> = new Set(['39', '378', '379', '225', '242']);
/** A number typed after a chosen calling code, as the API stores it: spaces, dashes, dots and brackets left out, the
 *  leading 0 a number is dialled with at home dropped (kept where the country keeps it). Anything else stays as typed,
 *  so the check names it. '' for no number. */
export function composePhone(code: string, number: string): string {
  let n = number.replace(/[\s\-.()/]+/g, '');
  if (n === '') return '';
  if (/^0[0-9]/.test(n) && !KEEPS_ZERO.has(code)) n = n.slice(1);
  return `+${code}.${n}`;
}
/** A number typed with its calling code ("+44 20 7946 0958", "0044…"), as the API stores it; null when no known code
 *  starts it. */
export function internationalPhone(typed: string): { code: string; phone: string } | null {
  const v = typed.trim().replace(/^00/, '+');
  if (!v.startsWith('+')) return null;
  const digits = v.slice(1).replace(/[\s\-.()/]+/g, '');
  const code = leadingCode(digits);
  return code ? { code, phone: `+${code}.${digits.slice(code.length)}` } : null;
}

/** A field's problem: a string key of the page, with the values its sentence names. */
export interface ContactProblem {
  readonly key: string;
  readonly vars?: Readonly<Record<string, number | string>>;
}

/** What an ending's registration takes of the owner's details beyond the API's own checks (the catalogue's
 *  contact_rules): plain letters only, the owner's whole name at most so long, a postal code of letters and digits. */
export interface EndingContactRules {
  readonly asciiOnly: boolean;
  readonly ownerNameMax: number | null;
  readonly postcodeRequired: boolean;
}
/** The fields a plain-letters ending checks (the label is the account's own; the phone, email and country have shapes). */
const PLAIN_FIELDS: readonly ContactField[] = ['firstName', 'lastName', 'organization', 'address1', 'address2', 'city', 'state', 'postalCode'];
// Printable ASCII, as the ending takes it.
const NOT_PLAIN = /[^ -~]/u;
/** A value written in plain letters: the accents taken off ("Hoódy" is "Hoody"), typographic marks as plain ones; null
 *  when some letter has no plain form (it has to be typed again). Offered to the person, never put in by itself. */
export function plainSpelling(value: string): string | null {
  const p = plainPunctuation(value.normalize('NFKD').replace(/\p{M}+/gu, '')).replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/ø/g, 'o').replace(/Ø/g, 'O');
  return NOT_PLAIN.test(p) ? null : p;
}
// A postal code as the ending takes it: letters, digits, spaces and hyphens, at most 10.
const POSTCODE_SHAPE = /^[A-Za-z0-9 -]{1,10}$/;

/** The API's checks, field by field, on the values as they are sent (trimmed, runs of spaces as one, the phone without
 *  spaces). An empty optional field has none. With an ending's rules (`rules`), its own checks too, after the API's. */
export function contactLimits(f: ContactFields, rules: EndingContactRules | null = null): Partial<Record<ContactField, ContactProblem>> {
  const out = apiLimits(f);
  if (!rules) return out;
  const v = (k: ContactField) => plainPunctuation(f[k].trim().replace(/\s+/g, ' ').normalize('NFC'));
  if (rules.asciiOnly) {
    for (const k of PLAIN_FIELDS) {
      if (out[k] || !NOT_PLAIN.test(v(k))) continue;
      const plain = plainSpelling(v(k));
      out[k] = plain ? { key: 'contact.problem.plainLetters', vars: { plain } } : { key: 'contact.problem.plainLettersRetype' };
    }
  }
  const whole = `${v('firstName')} ${v('lastName')}`.trim();
  if (rules.ownerNameMax !== null && !out.lastName && !out.firstName && whole.length > rules.ownerNameMax) out.lastName = { key: 'contact.problem.nameLong', vars: { max: rules.ownerNameMax } };
  // "N/A" (or "NA") is no postal code (the API stores none): nothing to check the shape of.
  const pc = /^n\/?a$/i.test(v('postalCode')) ? '' : v('postalCode');
  if (rules.postcodeRequired && pc !== '' && !out.postalCode && !POSTCODE_SHAPE.test(pc)) out.postalCode = { key: 'contact.problem.postcodeShape' };
  return out;
}

function apiLimits(f: ContactFields): Partial<Record<ContactField, ContactProblem>> {
  const out: Partial<Record<ContactField, ContactProblem>> = {};
  for (const k of FORM_ORDER) {
    const v = f[k].trim().replace(/\s+/g, ' ');
    if (v === '') continue;
    // As the API measures a field: NFC first (an accent typed as a separate mark becomes its one Latin-1 letter); for
    // the name and address fields, typographic punctuation as the plain marks, then any letter above U+00FF. The label
    // is the account's own and is measured as typed.
    const n = k === 'label' ? v : v.normalize('NFC');
    const t = LATIN1_FIELDS.has(k) ? plainPunctuation(n) : n;
    if (LATIN1_FIELDS.has(k) && BEYOND_LATIN1.test(t)) {
      out[k] = { key: 'contact.problem.notLatin' };
      continue;
    }
    if (k === 'phone') {
      const p = v.replace(/\s+/g, '');
      const code = /^\+([0-9]{1,3})\./.exec(p)?.[1];
      if (!PHONE.test(p)) out.phone = { key: 'contact.problem.phone' };
      else if (p.replace(/[^0-9]/g, '').length > 15) out.phone = { key: 'contact.problem.phoneLong' };
      // A phone of another country than the address's is fine: the registries take any calling code,
      // so the code is never checked against the country.
      // A +1 number (North America) has exactly 10 digits after the dot (the API refuses others: phone_invalid).
      else if (code === '1' && p.split('.')[1]?.length !== 10) out.phone = { key: 'contact.problem.phoneNanp' };
    } else if (k === 'country') {
      if (!isCountryCode(v)) out.country = { key: 'contact.problem.countryUnknown' };
    // The length the API counts: after NFC and the punctuation (… counts as three).
    } else if (t.length > CONTACT_MAX[k]) {
      out[k] = { key: 'contact.problem.tooLong', vars: { max: CONTACT_MAX[k] } };
    // A letter beyond plain ASCII in an email address has its own sentence, before the shape check.
    } else if (k === 'email' && NOT_ASCII.test(t)) {
      out.email = { key: 'contact.problem.emailNotAscii' };
    } else if (k === 'email' && !EMAIL.test(t)) {
      out.email = { key: 'contact.problem.email' };
    }
  }
  return out;
}

/** The page's first checks (logic contactProblems: what is still empty, the basic shapes) with the API's checks under
 *  them: a field the first checks name keeps that problem. */
export function mergeProblems(first: Partial<Record<ContactField, string>>, api: Partial<Record<ContactField, ContactProblem>>): Partial<Record<ContactField, ContactProblem>> {
  const out: Partial<Record<ContactField, ContactProblem>> = { ...api };
  for (const k of FORM_ORDER) {
    const key = first[k];
    if (key) out[k] = { key };
  }
  return out;
}

/** Countries whose addresses have no postal code (as the API's CONTACT_POSTCODE_OPTIONAL_COUNTRIES, e.g. Hong Kong):
 *  the field may be left empty there. Elsewhere it is required. */
export const POSTCODE_OPTIONAL: ReadonlySet<string> = new Set((
  'AE AG AO AQ AW BF BI BJ BO BS BV BW BZ CD CF CG CI CK CM DJ DM ER FJ GD GH GM GQ GS GY HK HM JM KI KM KN KP ' +
  'LC ML MO MR MS MW NR NU QA RW SB SC SL SO SR SS ST SY TD TF TG TK TL TO TT TV UG VU YE ZW'
).split(' '));

/** The first checks without "postal code required" in a country that has none. */
export function withoutOptionalPostcode(first: Partial<Record<ContactField, string>>, f: ContactFields): Partial<Record<ContactField, string>> {
  if (first.postalCode !== 'contact.problem.required' || !POSTCODE_OPTIONAL.has(f.country.trim().toUpperCase())) return first;
  const { postalCode: _skip, ...rest } = first;
  return rest;
}

/** The first field with a problem, in the form's order. */
export const firstProblem = (problems: Partial<Record<ContactField, unknown>>): ContactField | undefined => FORM_ORDER.find((k) => problems[k] !== undefined);
