// The pure rule of AmountField (AmountField.tsx on the web, AmountField.term.tsx in the terminal): which quick pick the
// typed amount matches. No React, no DOM.

/** An amount as written: plain digits with no leading zero, and at most two decimals. No sign, no exponent. */
const AMOUNT = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

/**
 * Whether the typed amount is the pick's: both are written as amounts and are equal ("10", "10.0" and "10.00" are one
 * amount). Text that is not an amount ("10.", "010", "+10", "1e1", "10.000") matches no pick, whatever number it reads
 * as; an empty or blank field matches none either, not even one worth 0.
 */
export function isPickedAmount(typed: string, pick: string): boolean {
  const a = typed.trim();
  const b = pick.trim();
  return AMOUNT.test(a) && AMOUNT.test(b) && Number(a) === Number(b);
}
