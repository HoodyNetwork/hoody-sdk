// The API page's catalog: every operation of the published API once, as an index row.
//
// Contract, in plain words:
//   - catalog.gen.json is buildCatalog(<the public OpenAPI description, the SDK and CLI mappings,
//     the CLI command files and their parameter index>, <the API page mapping of the published docs>) as JSON (catalog.build.ts). hub/scripts/api-catalog-gen.ts writes it;
//     catalog.sync.test.ts (HUB_API_SYNC=1) compares it with the sources; HUB_API_CATALOG_REGEN=1 rewrites it.
//   - It holds no descriptions and no examples: ids, methods, paths, summaries, parameter names, the body's type and
//     required fields, the auth kind, the SDK call, the CLI command and the docs route. Every string in it passed the
//     public-text gate at generation.
//   - loadCatalog() is the only way in: the JSON is its own chunk, fetched when the API page opens, never before.

/** How a request is authorised. account: the account API with `Bearer $HOODY_TOKEN`. kit: a program on a computer,
 *  reached through its URL, never the account token. notes: the Notes program's own identity header. public: an
 *  account operation that needs no token (a named allowlist). */
export type AuthKind = 'account' | 'kit' | 'notes' | 'public';

export type BodyType = 'json' | 'multipart' | 'binary' | 'form' | 'text' | 'other';

export interface CatalogBody {
  readonly type: BodyType;
  /** The required top-level fields of a JSON body, in the spec's order. */
  readonly required: readonly string[];
  /** Those whose value is not a string: their placeholder is written bare (`{"rows":<rows>}`), so nothing runs until it
   *  is replaced with the real number, list or object, and no value is made up for it. */
  readonly bare?: readonly string[];
  /** The spec does not mark the body required. */
  readonly optional: boolean;
}

export interface CatalogSdk {
  /** The call from the client: `api.auth.tokens.create` (account) or `browser.instances.start` (one computer). */
  readonly call: string;
  /** Its arguments as its signature names them, in order; an optional one ends in `?` (`options?`). */
  readonly args: readonly string[];
}

export interface CatalogOp {
  readonly id: string;
  readonly service: string;
  /** The tag's name without its service prefix; null for an untagged operation. */
  readonly tag: string | null;
  /** Upper case: the HTTP methods, and the WebDAV and kit verbs of x-additional-paths (MKCOL, PROPFIND, ...). */
  readonly method: string;
  readonly path: string;
  /** The path the program itself serves, where the merged spec key differs (exec `/{path}`). */
  readonly originalPath: string | null;
  /** Other methods the same endpoint accepts (a PATCH twin folded under PUT). */
  readonly also: readonly string[] | null;
  readonly summary: string | null;
  readonly pathParams: readonly string[];
  readonly query: readonly string[];
  /** The required query parameters that take no value (route selectors, the spec's enum ['']): written bare (`?zip`).
   *  Every other name in `query` takes one (`q=<q>`). */
  readonly selectors: readonly string[];
  readonly headers: readonly string[];
  readonly body: CatalogBody | null;
  readonly auth: AuthKind;
  /** The spec declares no security for this account operation: the snippet still sends the token, with a note. */
  readonly authUndeclared: boolean;
  /** Its host among its service's `hosts`; null for the account API, and for a program operation whose host is not
   *  known (no template of its own, and its siblings disagree): it shows no snippet. */
  readonly host: number | null;
  /** The required query parameter that names the program's instance (`terminal_id`, `id`), or null. The proxy overwrites
   *  it with the host's own index, so a plain request to the first instance's host would act on the first instance
   *  whatever it asked for: this operation has no plain HTTP snippet. */
  readonly instanceBy: string | null;
  readonly sdk: CatalogSdk | null;
  readonly cli: string | null;
  readonly deprecated: boolean;
  /** The docs page route (`/api/projects/`), or null for an operation on the named no-docs allowlist. */
  readonly docs: string | null;
}

/** A program's host on a computer: `<project>-<computer>-<seg>[-<instance>].<server>.<computers domain>`. */
export interface CatalogHost {
  /** The host label (`browser`, `n` for notifications, `logs` for proxy logs). */
  readonly seg: string;
  /** Whether the host carries an instance number (`-1`): every program but egress. */
  readonly indexed: boolean;
}

export interface CatalogService {
  readonly id: string;
  /** The distinct hosts its operations declare; empty for the account API. */
  readonly hosts: readonly CatalogHost[];
}

export interface Catalog {
  readonly v: 1;
  readonly sources: Readonly<Record<'spec' | 'sdkMappings' | 'cliMappings' | 'cliCommands' | 'indexParams' | 'docsMapping', string>>;
  /** The account API's base URL. */
  readonly accountBase: string;
  /** The Notes identity header the notes snippets name (from its security scheme), with a placeholder value. */
  readonly notesAuth: { readonly name: string; readonly prefix: string };
  readonly counts: { readonly ops: number; readonly folded: number; readonly noSdk: number };
  readonly services: readonly CatalogService[];
  readonly ops: readonly CatalogOp[];
}

/** catalog.gen.json (format 2): the catalog with every operation as a row of COLS (no repeated keys), its tags and docs
 *  routes as indexes into their own lists, and everything that follows from other fields left out:
 *    - service (the operationId prefix) and pathParams (the path's `{name}`s) are not stored;
 *    - a field that is nearly always at its default (originalPath, also, query, headers, selectors, authUndeclared,
 *      deprecated, instanceBy) is stored only for the rows that differ, in `more`, by row number;
 *    - an SDK call is stored as its name alone when its arguments are the usual ones (sdkArgsOf), and a CLI command as its
 *      words alone when its options are the usual ones (cliTailOf); any other row keeps the whole text;
 *    - a body is `[type, required, optional?, bare?]`, trailing defaults left out.
 *  unpackCatalog(packCatalog(c)) equals c. The first format (v 1: one row per operation with every field, and instanceBy and
 *  selectors as maps by operation id) is still read, so a file written by an older generator opens. */
export interface PackedCatalog extends Omit<Catalog, 'ops' | 'v'> {
  readonly v: 2;
  readonly cols: readonly string[];
  readonly tags: readonly string[];
  readonly docs: readonly string[];
  readonly rows: readonly (readonly unknown[])[];
  /** Per row number: the fields of that row that are not at their default. */
  readonly more: Readonly<Record<string, Readonly<Partial<Pick<CatalogOp, 'originalPath' | 'also' | 'query' | 'headers' | 'selectors' | 'authUndeclared' | 'deprecated' | 'instanceBy'>>>>>;
}

/** The first format, read only. */
export interface PackedCatalogV1 extends Omit<Catalog, 'ops'> {
  readonly cols: readonly string[];
  readonly tags: readonly string[];
  readonly docs: readonly string[];
  readonly rows: readonly (readonly unknown[])[];
  readonly instanceBy: Readonly<Record<string, string>>;
  readonly selectors: Readonly<Record<string, readonly string[]>>;
}

const COLS = ['id', 'tag', 'method', 'path', 'summary', 'body', 'auth', 'host', 'sdk', 'cli', 'docs'] as const;
const COLS_V1 = ['id', 'tag', 'method', 'path', 'originalPath', 'also', 'summary', 'query', 'headers', 'body', 'auth', 'authUndeclared', 'host', 'sdk', 'cli', 'deprecated', 'docs'] as const;
type Col = (typeof COLS_V1)[number];
type More = PackedCatalog['more'][string];
const MORE_KEYS = ['originalPath', 'also', 'query', 'headers', 'selectors', 'authUndeclared', 'deprecated', 'instanceBy'] as const;
const DEFAULTS: Readonly<Record<(typeof MORE_KEYS)[number], unknown>> = { originalPath: null, also: null, query: [], headers: [], selectors: [], authUndeclared: false, deprecated: false, instanceBy: null };

export const serviceOfId = (id: string): string => id.slice(0, Math.max(0, id.indexOf('_')));
const pathParamsOf = (path: string): string[] => [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
const kebab = (name: string): string => name.replace(/_/g, '-');

type ArgsOf = Pick<CatalogOp, 'path' | 'body'>;
/** The arguments an SDK call usually has: the path's names, then the body (`data`, `data?` when the body is optional), then `options?`. */
const sdkArgsOf = (o: ArgsOf): string[] => [...pathParamsOf(o.path), ...(o.body ? [o.body.optional ? 'data?' : 'data'] : []), 'options?'];
/** The options a CLI command usually names after its words: every path name, every query name that takes a value, and the
 *  required fields of a JSON body, each as ` --name '<name>'` (underscores written as hyphens). */
const cliTailOf = (o: Pick<CatalogOp, 'path' | 'body' | 'query' | 'selectors'>): string =>
  [...pathParamsOf(o.path), ...o.query.filter((q) => !o.selectors.includes(q)), ...(o.body && o.body.type === 'json' ? o.body.required : [])].map((n) => ` --${kebab(n)} '<${kebab(n)}>'`).join('');
const CLI_HEAD = 'hoody ';

export function packCatalog(c: Catalog): PackedCatalog {
  const tags = [...new Set(c.ops.map((o) => o.tag).filter((t): t is string => t !== null))].sort();
  const docs = [...new Set(c.ops.map((o) => o.docs).filter((d): d is string => d !== null))].sort();
  const more: Record<string, More> = {};
  const rows = c.ops.map((o, n) => {
    const extra: Record<string, unknown> = {};
    for (const k of MORE_KEYS) if (JSON.stringify(o[k]) !== JSON.stringify(DEFAULTS[k])) extra[k] = o[k];
    if (Object.keys(extra).length) more[String(n)] = extra as More;
    const body = o.body === null ? null : [o.body.type, o.body.required, ...(o.body.optional || o.body.bare ? [o.body.optional ? 1 : 0] : []), ...(o.body.bare ? [o.body.bare] : [])];
    const sdk = o.sdk === null ? null : JSON.stringify(o.sdk.args) === JSON.stringify(sdkArgsOf(o)) ? o.sdk.call : [o.sdk.call, ...o.sdk.args];
    const words = o.cli !== null && o.cli.startsWith(CLI_HEAD) ? o.cli.slice(CLI_HEAD.length, o.cli.length - cliTailOf(o).length) : null;
    const cli = o.cli === null ? null : words !== null && o.cli === `${CLI_HEAD}${words}${cliTailOf(o)}` && !words.startsWith(CLI_HEAD) ? words : o.cli;
    return [o.id, o.tag === null ? null : tags.indexOf(o.tag), o.method, o.path, o.summary, body, o.auth, o.host, sdk, cli, o.docs === null ? null : docs.indexOf(o.docs)];
  });
  const { ops: _ops, v: _v, ...rest } = c;
  return { v: 2, ...rest, cols: COLS, tags, docs, rows, more };
}

function unpackV1(p: PackedCatalogV1): Catalog {
  if (p.cols.join() !== COLS_V1.join() || !p.selectors || typeof p.selectors !== 'object') throw new Error('api catalog: unknown format');
  const { cols: _c, tags, docs, rows, instanceBy, selectors, ...rest } = p;
  const ops = rows.map((r) => {
    const o = Object.fromEntries(COLS_V1.map((k, i) => [k, r[i]])) as Record<Col, unknown>;
    const id = o.id as string, path = o.path as string;
    return {
      ...o,
      service: serviceOfId(id),
      pathParams: pathParamsOf(path),
      instanceBy: instanceBy[id] ?? null,
      selectors: selectors[id] ?? [],
      tag: o.tag === null ? null : tags[o.tag as number]!,
      docs: o.docs === null ? null : docs[o.docs as number]!,
    } as unknown as CatalogOp;
  });
  return { ...rest, ops };
}

export function unpackCatalog(p: PackedCatalog | PackedCatalogV1): Catalog {
  if (p.v !== 1 && p.v !== 2) throw new Error('api catalog: unknown format');
  if (p.v === 1) return unpackV1(p as PackedCatalogV1);
  const q = p as PackedCatalog;
  if (q.cols.join() !== COLS.join() || !q.more || typeof q.more !== 'object') throw new Error('api catalog: unknown format');
  const { cols: _c, tags, docs, rows, more, v: _v, ...rest } = q;
  const ops = rows.map((r, n) => {
    const o = Object.fromEntries(COLS.map((k, i) => [k, r[i]])) as Record<(typeof COLS)[number], unknown>;
    const id = o.id as string, path = o.path as string;
    const b = o.body as readonly unknown[] | null;
    const body = b === null ? null : { type: b[0], required: b[1], ...(b[3] ? { bare: b[3] } : {}), optional: b[2] === 1 };
    const extra = more[String(n)] ?? {};
    const op = { ...o, service: serviceOfId(id), pathParams: pathParamsOf(path), tag: o.tag === null ? null : tags[o.tag as number]!, docs: o.docs === null ? null : docs[o.docs as number]!, body, ...DEFAULTS, ...extra } as unknown as CatalogOp;
    const sdk = o.sdk as string | readonly string[] | null;
    const cli = o.cli as string | null;
    return {
      ...op,
      sdk: sdk === null ? null : typeof sdk === 'string' ? { call: sdk, args: sdkArgsOf(op) } : { call: sdk[0]!, args: sdk.slice(1) },
      cli: cli === null ? null : cli.startsWith(CLI_HEAD) ? cli : `${CLI_HEAD}${cli}${cliTailOf(op)}`,
    } as CatalogOp;
  });
  return { v: 1, ...rest, ops };
}

/** The catalog, as its own chunk: the API page is its only importer. */
export const loadCatalog = (): Promise<Catalog> => import('./catalog.gen.json').then((m) => unpackCatalog((m as { default: unknown }).default as PackedCatalog | PackedCatalogV1));
