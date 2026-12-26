// The reader's refusal codes as the designer words them: one table keyed by code, used for the
// repair line sent to the model (loop.ts repairLine) and for the panel's message when a message ends refused (the
// strings key refusalKey(code)). A code the table does not know still gets a usable line (the generic hint and the
// code itself), so a new reader code never breaks a repair; codes.test.ts holds the table to the reader's closed list.
//
// The codes: the reader's V3_CODES (kit/theme/v3/walk.ts, 31): every code but text:* has its own row; text:* (json.ts
// TextRefusal) has rows for the three a model reply can plausibly hit and the family hint for the rest. Plus the
// designer's own `word` (words.ts, after the reader).

/** What the model is told to fix, per code (model-facing English, never shown to the person: the panel words a code
 *  through strings.en.json, refusalKeyOf). Plain words; never a vendor name. Written as rows, not an object literal,
 *  so the code `text` is not taken for a UI text property. */
const ROWS: readonly (readonly [code: string, hint: string])[] = [
  // Each says what is wrong AND how to write it right: the model rewrites the whole document from this line.
  ['shape', 'the value there has the wrong form: give every key the contract lists at that place, drop any key it does not list, and write "default" where that is allowed'],
  ['version', 'write v 3 and the catalogue version given above as cv'],
  ['enum', 'use one of the values the contract lists for that exact field'],
  ['colour', 'a colour must be "#rrggbb"'],
  ['range', 'use a number inside the field’s range, on its step; the "most" of a meter on a value without a full length of its own is a number too, not "default"'],
  ['text', 'a text is empty, too long, starts or ends with a space, or holds a character text may not hold; the unit of "money" is the currency’s three capital letters, such as "EUR"'],
  ['count', 'that list holds more items than allowed: shorten it to its limit'],
  ['duplicate', 'that item is there twice: a block appears once per arrangement (across all its slots), and a list of distinct items repeats none; keep one'],
  ['id', 'use an id from the catalogue lists'],
  ['place', 'that block may not sit there: put it only at one of its addresses and in one of its slots (its line in the blocks list)'],
  ['shell', 'fix that tier’s grid: as many row tracks as area rows and column tracks as area columns, every area a rectangle, main in each, and room for main in each (the layout guide’s line on the page’s room)'],
  ['size', 'use one of the sizes listed for that block, or "default"; an example answer has at most 2048 bytes and four levels'],
  ['account-word', 'only a person\'s own theme may say "account"; write the look, menu or layout out in full instead'],
  ['account-reach', 'this tier must keep a way to the account (the account zone in top, or a menu listing Account that it can open)'],
  ['required', 'a REQUIRED block of that screen is missing: put it back in one of its slots at one of its sizes (the blocks list marks REQUIRED blocks)'],
  ['tile', 'a tile and its place belong together: give every entry of tiles one placement home.<its id> in a page that is written out, give every such placement its entry, and leave no series, columns, links or buttons empty'],
  ['source', 'name an own entry that exists and has the shape needed there (values for "from", computer for "computer", page for a frame, for a button the word before the dot of its "do"), and drop any own entry no tile names'],
  ['field', 'a field name is steps of letters, digits, "_" or "-" joined by dots, at most five, one of them may be "*"; an example answer has every field the tiles read of its entry'],
  ['link', 'write a web address as host and path only, such as example.com/orders: no "https://", port, "?" or "#", and never the address of a computer'],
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
