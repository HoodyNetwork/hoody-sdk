// A model's name where the computer has none for it: made from the last part of its id, never the raw path.

/** Short parts that are initials. */
const INITIALS = /^(?:ai|gpt|glm|llm|moe|oss|vl)$/i;
const word = (w: string): string => (INITIALS.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1));

/** "GPT-5 mini" for gpt-5-mini, "Claude Opus 5.6" for claude-opus-5-6, "Gemini 3 Pro" for gemini-3-pro, "Kimi K2" for kimi-k2. An id that
 *  has capitals, or no words to part (o3-mini, auto@latest), stays as it is. */
export function writtenId(id: string): string {
  const gpt = /^gpt-([\d.]+o?)(?:-(.+))?$/i.exec(id);
  // OpenAI writes its small ones small; a date at the end stays one piece.
  if (gpt) return ['GPT-' + gpt[1], ...(gpt[2] ?? '').split(/-(?!\d\d(?:-|$))/).filter(Boolean).map((w) => (/^(?:mini|nano)$/.test(w) ? w : word(w)))].join(' ');
  // Another provider's "hoody-free" must not read as Hoody Free, and what looks like a key stays whole, so that it is still hidden.
  if (!/^[a-z][a-z0-9._-]*$/.test(id) || /^(?:o\d|hoody|sk-)/.test(id)) return id;
  const plain = id.startsWith('claude-') ? id.replace(/-20\d{6}$/, '').replace(/-(\d{1,2})-(\d{1,2})(?=-|$)/, '-$1.$2') : id;
  return plain.split(/[-_]+/).filter(Boolean).map(word).join(' ');
}

/** By its spec: "GPT-5" for openai/gpt-5, "Claude Sonnet 5.6" for openrouter/anthropic/claude-sonnet-5-6. */
export const writtenModel = (spec: string): string => writtenId(spec.slice(spec.lastIndexOf('/') + 1)) || spec;
