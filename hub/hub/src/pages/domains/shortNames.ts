// The short names (the proxy's aliases) of all computers, for the list of addresses and the left menu. One read for the
// whole account; a change on a computer's page reads it again by itself (core drops every read of the route).
// They are changed on their computer's Programs page: its windows open by address (alias-edit, alias-domain, alias-remove).
import { aliasListRows, aliasRoutes, aliasRowsOf, defineQuery, recordOrEmpty, stringOrEmpty, useCan, type AliasRow } from '@core';

export interface ShortName extends AliasRow {
  /** Its computer's id; empty when the answer does not say. */
  readonly computer: string;
  /** Turned on; undefined when the answer does not say. */
  readonly on: boolean | undefined;
  /** It ended by itself. */
  readonly over: boolean;
}

export function shortNamesOf(raw: unknown): ShortName[] {
  const more = new Map((aliasListRows(raw) ?? []).map((x) => { const r = recordOrEmpty(x); return [stringOrEmpty(r.id), r] as const; }));
  return aliasRowsOf(raw).filter((x) => /^https?:\/\//.test(x.url) && URL.canParse(x.url)).map((x) => {
    const r = more.get(x.id) ?? {};
    const end = Date.parse(stringOrEmpty(r.expires_at));
    return { ...x, computer: stringOrEmpty(r.computer_id), on: typeof r.enabled === 'boolean' ? r.enabled : undefined, over: end <= Date.now() };
  });
}

const query = defineQuery<unknown, ShortName[]>(aliasRoutes.list, { select: shortNamesOf, staleTime: 60_000, keepFailed: true });

/** Asked only by who may see them. */
export function useShortNames() {
  const may = useCan('resources.proxy_aliases');
  return { ...query.use(undefined, { enabled: may }), may };
}
