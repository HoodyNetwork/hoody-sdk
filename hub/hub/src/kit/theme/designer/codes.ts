// The reader's refusal codes as the designer words them: one table keyed by code, used for the
// repair line sent to the model (loop.ts repairLine) and for the panel's message when a message ends refused (the
// strings key refusalKey(code)). A code the table does not know still gets a usable line (the generic hint and the
// code itself), so a new reader code never breaks a repair; codes.test.ts holds the table to the reader's closed list.
//
// The codes: the reader's V3_CODES (kit/theme/v3/walk.ts, 27): every code but text:* has its own row; text:* (json.ts
// TextRefusal) has rows for the three a model reply can plausibly hit and the family hint for the rest. Plus the
// designer's own `word` (words.ts, after the reader).

/** What the model is told to fix, per code (model-facing English, never shown to the person: the panel words a code
 *  through strings.en.json, refusalKeyOf). Plain words; never a vendor name. Written as rows, not an object literal,
 *  so the code `text` is not taken for a UI text property. */
const ROWS: readonly (readonly [code: string, hint: string])[] = [
  ['shape', 'a value has the wrong shape, or a key is missing or not in the contract'],
  ['version', 'v must be 3 and cv the catalogue version given'],
  ['enum', 'a value is not one of the values allowed there'],
  ['colour', 'a colour must be "#rrggbb"'],
  ['range', 'a number is outside its range or off its step'],
  ['text', 'a text is empty, too long, starts or ends with a space, or holds a character text may not hold'],
  ['count', 'a list has more items than allowed'],
  ['duplicate', 'the same block twice in one arrangement'],
  ['id', 'an id that is not in the catalogue'],
  ['place', 'a block outside its own addresses or slots (see its catalogue entry)'],
  ['shell', 'every tier must place main, and each area must be a rectangle'],
  ['size', 'a size the block does not take'],
  ['account-word', 'only a person\'s own theme may say "account"; write the look, menu or layout out in full instead'],
  ['account-reach', 'this tier must keep a way to the account (the account zone in top, or a menu listing Account that it can open)'],
  ['required', 'a required block (loading, error, setup error, empty realm) was left out; put it back, at a size other than s'],
  ['code:markup', 'a text holds markup ("<" followed by a letter, "/", "!" or "?")'],
  ['code:scheme', 'a text holds a link or a scheme such as "https:" or "data:"'],
  ['code:css', 'a text holds CSS such as "url(" or "@import"'],
  ['text:too-big', 'the document is too long'],
  ['text:too-deep', 'the document is nested too deeply'],
  ['text:syntax', 'the reply is not valid JSON'],
  ['word', 'a text names a company or service the designer does not allow'],
];
export const REPAIR_HINTS: Readonly<Record<string, string>> = Object.fromEntries(ROWS);

/** The hint for a code: its row, else its family's ("text:<x>" -> a JSON text problem), else a generic one. */
export function hintFor(code: string): string {
  const row = REPAIR_HINTS[code];
  if (row !== undefined) return row;
  if (code.startsWith('text:')) return 'the reply is not plain strict JSON';
  if (code.startsWith('code:')) return 'a text holds something that looks like code';
  return 'the value there is not allowed';
}

/** The panel's strings key for a refusal code: "refusal.<code>" with ":" written "-" (":" separates i18n namespaces),
 *  or "refusal.other" when strings.en.json has no such row (see the census test). */
export const refusalKeyOf = (code: string): string => `refusal.${code.replace(/:/g, '-')}`;
