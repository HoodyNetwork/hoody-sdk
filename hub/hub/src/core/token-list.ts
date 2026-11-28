// token-list.ts: the one rule for reading an API key list answer (GET /auth-tokens), shared by the Keys page and Home's
// first-steps milestone, so both read the same answer the same way. A key id is 24 lowercase hex (the API's token
// schema); a `data` that is not a list, a row without such an id, an id listed twice, or a `truncated` that is present
// but not a boolean is not a list (null). `truncated` is left out by the API when false.

/** A key id as the API's token schema writes it. */
export const TOKEN_ID = /^[0-9a-f]{24}$/;

/** The rows and the cut flag of a key list answer, or null when the answer is not a list of keys. */
export function tokenListOf(r: unknown): { rows: readonly { id: string }[]; truncated: boolean } | null {
  const o = (r ?? null) as { data?: unknown; truncated?: unknown } | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.data)) return null;
  if (o.truncated !== undefined && typeof o.truncated !== 'boolean') return null;
  const seen = new Set<string>();
  for (const row of o.data as unknown[]) {
    const id = row && typeof row === 'object' ? (row as { id?: unknown }).id : undefined;
    if (typeof id !== 'string' || !TOKEN_ID.test(id) || seen.has(id)) return null;
    seen.add(id);
  }
  return { rows: o.data as { id: string }[], truncated: o.truncated === true };
}
