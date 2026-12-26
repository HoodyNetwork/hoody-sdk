// The direction of a text that stands alone in its own box (a table cell, a page's title) on a right-to-left page. One
// without a letter of a right-to-left script reads from the left whatever it holds: "/api/v1/keys/{id}", "Answers ok.",
// "front Bright Lynx". Left to the page's direction its signs change ends, and a box too narrow for it cuts its START
// ("...ont Bright Lynx"), because a line that is too long runs out at the page's far side.
import { hubDir } from '../lang';

const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const LATIN_LETTER = /[A-Za-z\u00c0-\u024f]/;

/** Does the text hold a letter of a language written from the right (the Hub has one: Arabic)? */
export const hasRtl = (text: string): boolean => RTL_LETTER.test(text);

/** The direction of a value a person copies (a DNS record, an address, a code) on a right-to-left page: from the left,
 *  but one that holds letters of a right-to-left script goes by its first letter, so it stays readable. */
export const valueDir = (value: string): 'ltr' | 'auto' | undefined =>
  hubDir() !== 'rtl' ? undefined : RTL_LETTER.test(value) ? 'auto' : 'ltr';

/** 'ltr' for such a text on a right-to-left page; undefined (the page's direction) for every other text and page. */
export const latinDir = (text: unknown): 'ltr' | undefined =>
  hubDir() === 'rtl' && typeof text === 'string' && LATIN_LETTER.test(text) && !RTL_LETTER.test(text) ? 'ltr' : undefined;
