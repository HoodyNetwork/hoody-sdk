// The one reader of the Hoody AI catalogue's answer (GET /api/v1/ai/models, a public read) for AccountModelSelect.
// No imports. The answer is `{ data: { updated_at, models: [{ id, name, description?, context_length?, ... }] } }`.
// A body that is not that shape is unknown (null: the chooser shows its failed state); inside it, a row without a
// usable id and name is dropped, and an id seen before keeps its first row. Only the fields the chooser shows are read.

export interface AccountModel {
  /** The catalogue's model id ("minimax/minimax-m3.1-flash"), sent as written. */
  id: string;
  /** Its display name, shown as data. */
  name: string;
  /** The part of the id before its first `/` (the maker), the option's group; '' when the id has none. */
  maker: string;
  /** Its context window in tokens, when the catalogue gives a positive whole number. */
  context?: number;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The catalogue's models, in the catalogue's order, or null when the body is not the catalogue. */
export function accountModelsOf(body: unknown): AccountModel[] | null {
  if (!isObj(body) || !isObj(body.data) || !Array.isArray(body.data.models)) return null;
  const out: AccountModel[] = [];
  const seen = new Set<string>();
  for (const row of body.data.models as unknown[]) {
    if (!isObj(row)) continue;
    const { id, name, context_length: ctx } = row;
    if (typeof id !== 'string' || !ID.test(id) || seen.has(id)) continue;
    if (typeof name !== 'string' || name.trim() === '' || name.length > 200) continue;
    seen.add(id);
    const slash = id.indexOf('/');
    out.push({
      id,
      name: name.trim(),
      maker: slash > 0 ? id.slice(0, slash) : '',
      ...(typeof ctx === 'number' && Number.isSafeInteger(ctx) && ctx > 0 ? { context: ctx } : {}),
    });
  }
  return out;
}
