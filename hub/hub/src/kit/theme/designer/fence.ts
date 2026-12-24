// One surrounding code fence, removed once. Most models answer in plain text, and many wrap a JSON
// answer in a fence. After trimming, an opening line of three backticks (optionally "json", any case) and a closing
// line of three backticks at the very end are removed; nothing else is extracted (no prose stripping, no second
// fence, no "first { to last }"). Text that is not exactly one fenced block comes back trimmed and otherwise as is,
// and the theme reader decides.
const OPEN = /^```(?:json)?[ \t]*\r?\n/i;
const CLOSE = /\r?\n```$/;

export function stripOneFence(text: string): string {
  const t = text.trim();
  const open = OPEN.exec(t);
  if (!open) return t;
  const rest = t.slice(open[0].length);
  // An empty body closes on the opening line's newline.
  if (rest === '```') return '';
  const close = CLOSE.exec(rest);
  if (!close) return t;
  return rest.slice(0, close.index);
}
