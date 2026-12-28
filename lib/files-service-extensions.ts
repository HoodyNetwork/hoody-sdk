/**
 * Files service extensions — prototype patches for FilesService, ImagesService
 * (files namespace) and FilesService (notes namespace).
 *
 * Architecture:
 *   This module extends the auto-generated service classes with convenience
 *   helpers (classify, getUrl, getZipUrl, images.getThumbnailUrl, list),
 *   value readers (readText, readJson, readBytes), a boolean `exists` over
 *   the generated HEAD call, and a JSON-default override (search) without
 *   modifying the generated code.
 *
 *   It uses the same declare-module + prototype-patch pattern as
 *   lib/exec-scripts.ts and lib/terminal-exec.ts.
 *
 *   1. `declare module` augmentation: adds new method signatures so callers
 *      see them with full type safety.
 *   2. Prototype patching: `patchFilesServiceExtensions()` attaches the
 *      implementations to each service prototype, guarded by Symbol.for()
 *      for idempotency.
 */

import { FilesService } from '../generated/files/files.service.js';
import { UiService as FilesUiService } from '../generated/files/ui.service.js';
import type { FilesServiceBase } from '../generated/files/files.service.generated.js';
import type { FilesUiGetPageResponse } from '../generated/types.js';
import { facadeOptions } from '../generated/facade-types.js';
import { ApiError, ValidationError, isApiError, refuseRetiredOptions } from '../generated/errors.js';
import { KitService } from '../generated/files/kit.service.js';
import { FilesService as NotesFilesService } from '../generated/notes/files.service.js';
import { ImagesService } from '../generated/files/images.service.js';
// Notes TUS upload helpers (upload / resumeUpload / uploads.getOffset /
// uploads.cancel) live in their own module; patched with the rest so every
// entry that loads the files extensions gets them.
import { patchNotesUploadExtensions } from './notes-upload.js';
// Notes ZIP export (notebooks.exportStream), patched here for the same reason.
import { patchNotesExportExtensions } from './notes-export.js';

// ---------------------------------------------------------------------------
// Idempotency guards (Symbol.for survives HMR / duplicate imports)
// ---------------------------------------------------------------------------

const FILES_PATCH_MARKER = Symbol.for('hoody.sdk.files.service.extensions');
const IMAGE_PATCH_MARKER = Symbol.for('hoody.sdk.images.service.extensions');

// ---------------------------------------------------------------------------
// Template variable type (shared)
// ---------------------------------------------------------------------------

type TemplateVars = {
  projectId?: string;
  computerId?: string;
  serviceIndex?: string | number;
  server?: string;
};

/**
 * Options of the file readers: the options of `files.get` (query parameters
 * such as `revision`, `at` or `lines`, and per-call request options) without
 * `responseType` / `rawResponse`, which each reader sets itself.
 */
export type FilesReadOptions = Omit<
  NonNullable<Parameters<FilesServiceBase['get']>[1]>,
  'responseType' | 'rawResponse'
>;

/** The per-call host overrides of the readers: the third argument of `files.get`. */
type FilesReadTarget = Parameters<FilesServiceBase['get']>[2];

/**
 * Options of `files.exists`: those of the HEAD request (the revision
 * selectors and per-call request options) without `responseType` /
 * `rawResponse`: the answer is a boolean.
 */
export type FilesExistsOptions = Omit<
  NonNullable<Parameters<FilesServiceBase['__exists']>[1]>,
  'responseType' | 'rawResponse'
>;

// ---------------------------------------------------------------------------
// Module augmentation — files namespace
// ---------------------------------------------------------------------------

declare module '../generated/files/files.service.js' {
  interface FilesService {
    classify(filepath: string): 'renderable' | 'binary' | 'text';
    getUrl(
      absPath: string,
      options?: { download?: '' },
      templateVars?: TemplateVars,
    ): string;
    /** URL that downloads a directory as a zip (the URL of `zip`, without sending the request). */
    getZipUrl(directory: string, templateVars?: TemplateVars): string;
    /**
     * List a directory as JSON: `files.ui.getPage(path, { json: '' })`. The root HTML listing
     * stays `files.ui.getPage`. It always asks for JSON, so it resolves to the listing
     * (`r.data.paths`), never to the bytes `getPage` can return.
     */
    list(
      path: string,
      options?: Omit<NonNullable<Parameters<FilesUiService['getPage']>[1]>, 'json' | 'responseType' | 'rawResponse'>,
      templateVars?: Parameters<FilesUiService['getPage']>[2],
    ): Promise<FilesUiGetPageResponse>;
    /**
     * Read a file as text (UTF-8). Resolves to the string itself, no
     * `{ statusCode, message, data }` envelope. A missing file rejects with
     * the `ApiError` of `get` (`err.status === 404`). `path` names a file:
     * a directory path answers its listing. A byte order mark at the start
     * (EF BB BF) is not part of the string: use `readBytes` to write a file
     * back exactly as it was.
     */
    readText(path: string, options?: FilesReadOptions, templateVars?: FilesReadTarget): Promise<string>;
    /**
     * Read a file and parse it as JSON. Resolves to the parsed value, no
     * envelope. The file is fetched as text and parsed here, so its content
     * is never taken for a response envelope. Content that is not JSON
     * rejects with a `SyntaxError` naming the path.
     */
    readJson<T = unknown>(path: string, options?: FilesReadOptions, templateVars?: FilesReadTarget): Promise<T>;
    /**
     * Read a file as bytes. Resolves to a `Uint8Array`, no envelope
     * (`Buffer.from(bytes)` when Buffer methods are needed).
     */
    readBytes(path: string, options?: FilesReadOptions, templateVars?: FilesReadTarget): Promise<Uint8Array>;
    /**
     * Whether a file or directory exists at `path`: true, or false when the
     * kit answers 404. Any other failure (a refused path, no access, the kit
     * unreachable) rejects with its `ApiError`. For the size and times of an
     * existing path use `stat`.
     */
    exists(
      path: string,
      options?: FilesExistsOptions,
      templateVars?: FilesReadTarget,
    ): Promise<boolean>;
  }
}

// ---------------------------------------------------------------------------
// Module augmentation — notes namespace
// ---------------------------------------------------------------------------

// Notes gets classify only. getUrl built a files-kit path
// (`/api/v1/files/{path}`) on the notes host, which has no such route — notes
// attachments are addressed by notebook + file id (`notes.files.download`).
declare module '../generated/notes/files.service.js' {
  interface FilesService {
    classify(filepath: string): 'renderable' | 'binary' | 'text';
  }
}

// ---------------------------------------------------------------------------
// Module augmentation — image processing
// ---------------------------------------------------------------------------

declare module '../generated/files/images.service.js' {
  interface ImagesService {
    getThumbnailUrl(
      imagePath: string,
      options?: { width?: number; height?: number; format?: string; quality?: string },
      templateVars?: TemplateVars,
    ): string;
  }
}

// ---------------------------------------------------------------------------
// Pure helper — file classification
// ---------------------------------------------------------------------------

function classifyFile(filepath: string): 'renderable' | 'binary' | 'text' {
  const dot = filepath.lastIndexOf('.');
  const lastSlash = filepath.lastIndexOf('/');
  if (dot === -1 || dot === filepath.length - 1 || dot <= lastSlash) return 'text';
  const ext = filepath.slice(dot + 1).toLowerCase();

  const RENDERABLE = new Set([
    // Images
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif',
    // Video
    'mp4', 'webm', 'ogg', 'ogv', 'mov',
    // Audio
    'mp3', 'wav', 'flac', 'aac', 'oga', 'weba', 'opus',
    // PDF
    'pdf',
  ]);

  const BINARY = new Set([
    // Archives
    'zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar',
    // Executables / shared libs
    'exe', 'dll', 'so', 'dylib', 'bin', 'wasm',
    // Fonts
    'ttf', 'otf', 'woff', 'woff2',
    // Databases
    'sqlite', 'db',
  ]);

  if (RENDERABLE.has(ext)) return 'renderable';
  if (BINARY.has(ext)) return 'binary';
  return 'text';
}

// ---------------------------------------------------------------------------
// Path encoding
// ---------------------------------------------------------------------------

/**
 * Percent-encode a filesystem path per segment, REFUSING relative segments.
 *
 * Separators must survive — whole-value encoding turns `/tmp/f.txt` into one
 * opaque segment and the server answers `400 Invalid path`. But preserving them
 * lets a caller-supplied value introduce segments, and dots are unreserved, so
 * `encodeURIComponent('..') === '..'` passes straight through. These helpers
 * build `/api/v1/files/<path>` URLs, so without this guard a caller-supplied
 * value resolves out of the route before the request is even sent:
 *
 *     /api/v1/files/../../elsewhere   ->   /api/elsewhere
 *
 * The files kit rejects dot segments too, but `new URL()` normalises the
 * traversal during URL construction, so the request would arrive at a
 * different endpoint and that check would never see the path. The pipe helpers
 * in lib/pipe-stream.ts refuse dot segments for the same reason.
 *
 * Checked after percent-decoding, since `%2e%2e` normalises identically.
 */
function encodeFilePathSegments(path: string, label: string): string {
  const segments = path.split('/');
  // Drop LEADING empties. The call sites strip exactly ONE separator, so a
  // `//tmp/f.txt` input would otherwise survive as `/tmp/f.txt` here and emit
  // `/api/v1/files//tmp/f.txt`, which the files kit refuses (it strips one
  // separator, then rejects the remaining leading one as an absolute path);
  // the CLI's encoder handles the same value. Interior and trailing empties
  // are preserved: hoody-code proxies on this path and hoody-pipe keys channels by
  // it, so a doubled separator names a DIFFERENT target.
  let start = 0;
  while (start < segments.length && segments[start] === '') start++;
  return segments
    .slice(start)
    .map(segment => {
      let decoded = segment;
      try {
        decoded = decodeURIComponent(segment);
      } catch {
        // Malformed escape cannot decode to a dot segment.
      }
      if (segment === '.' || segment === '..' || decoded === '.' || decoded === '..') {
        throw new Error(
          `Invalid ${label}: "${path}" contains a "${segment}" path segment. ` +
            'Relative segments are not allowed because they change which endpoint is called.',
        );
      }
      return encodeURIComponent(segment);
    })
    .join('/');
}

/**
 * hoody-files' two surfaces share one path space (the generator's files-path-escape.ts has the
 * whole story). The URL helpers below apply the same escapes the generated methods apply to the
 * built URL (`requestUrl`: a path, or an origin and a path); every other URL is returned as built.
 *
 * `base` is what the URL was built on (filesBaseOf): the client's baseURL (base-URL mode), the
 * service's URL template as expanded for the call (template mode). The escapes apply only when the files server is at the
 * host root: a base with any path of its own (a server `--path-prefix` or a proxy mount, which the
 * SDK cannot tell apart) gets the URL back exactly as built. Leading slashes count as one (the
 * server trims them all), and a rewritten URL has exactly one slash after the origin.
 */
interface FilesUrlParts { head: string; own: string; query: string }

/**
 * Whether every base (a base URL, an expanded URL template) has no path of its own (the files server at the host
 * root). Only '', '/', an absolute http(s) base or a `//host` base can: any other relative base ('./', 'api', '/api')
 * carries a path of its own (in a page it resolves against the page's address). The path is read as the HTTP
 * client's URL parser reads it: a `\` is a path separator, `//h` is a host with no path.
 */
function filesBaseAtRoot(base: string | readonly (string | undefined)[] | undefined): boolean {
  const bases = Array.isArray(base) ? base : [base as string | undefined];
  return bases.every((raw) => {
    const b = raw ?? '';
    if (b === '' || b === '/') return true;
    const abs = /^https?:\/\//i.test(b) ? b : b.startsWith('//') ? 'http:' + b : undefined;
    if (abs === undefined) return false;
    try { return new URL(abs).pathname.replace(/\/+/g, '') === ''; } catch { return false; }
  });
}

/** Splits a built URL into its origin, the files path and the query; undefined when it has none or a base has a path. */
function filesUrlParts(url: string, base: string | readonly (string | undefined)[] | undefined): FilesUrlParts | undefined {
  if (!filesBaseAtRoot(base)) return undefined;
  // Only a path or an http(s) URL, the two forms the HTTP client sends as such; any other scheme is sent as built.
  if (url.charAt(0) !== '/' && !/^https?:\/\//i.test(url)) return undefined;
  const pathStart = url.charAt(0) === '/' ? 0 : url.indexOf('/', url.indexOf('://') + 3);
  if (pathStart < 0) return undefined;
  const queryStart = url.indexOf('?', pathStart);
  const own = url.slice(pathStart, queryStart < 0 ? undefined : queryStart).replace(/^\/+/, '');
  return { head: url.slice(0, pathStart), own, query: queryStart < 0 ? '' : url.slice(queryStart + 1) };
}

/**
 * A legacy-surface URL (`/<path>?<query>`) whose path starts with `api/v1` names the kit's REST
 * API, not the file: it goes as the root with the path in `?path=`, the server's escape for it.
 */
export function filesRootEscape(url: string, base?: string | readonly (string | undefined)[]): string {
  const p = filesUrlParts(url, base);
  if (!p || (p.own !== 'api/v1' && !p.own.startsWith('api/v1/'))) return url;
  return p.head + '/?path=' + encodeURIComponent('/' + p.own)
    + (url.indexOf('?', p.head.length) < 0 ? '' : '&' + p.query);
}

/** The first segments hoody-files reads as a command at `/api/v1/files/<first>/…`, by method (HEAD is routed as GET). */
export const FILES_REST_ALIASES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  GET: Object.freeze(['stat', 'grep', 'glob', 'realpath']),
  HEAD: Object.freeze(['stat', 'grep', 'glob', 'realpath']),
  PUT: Object.freeze(['append']),
  POST: Object.freeze(['move', 'copy']),
  PATCH: Object.freeze(['chmod', 'chown']),
});

/**
 * A REST files URL (`/api/v1/files/<path>`) whose first segment is an alias name of `method`, or
 * whose whole path is exactly `health`, gets that segment's first letter percent-encoded (the
 * file, not the command). `health/` already names the file on every server and is left alone.
 */
export function filesRestAliasEscape(method: string, url: string, base?: string | readonly (string | undefined)[]): string {
  const prefix = 'api/v1/files/';
  const p = filesUrlParts(url, base);
  if (!p || !p.own.startsWith(prefix)) return url;
  const rawPath = p.own.slice(prefix.length);
  const first = rawPath.split('/')[0] ?? '';
  const aliases = FILES_REST_ALIASES[method.toUpperCase()] ?? [];
  if (rawPath !== 'health' && !aliases.includes(first)) return url;
  return p.head + '/' + prefix + '%' + first.charCodeAt(0).toString(16).toUpperCase() + rawPath.slice(1)
    + (url.indexOf('?', p.head.length) < 0 ? '' : '?' + p.query);
}

/**
 * The bases a service's built URL was built on, as the generated methods read them: the URL template as
 * buildTemplateUrl expanded it (every variable it reads, inherited or per call; a relative one builds a path on the
 * client's baseURL), or, when it built no template (none in use, or one left incomplete), the client's baseURL. A
 * built URL that does not start with the expanded template gets a base with a path (sent as built).
 */
function filesBaseOf(service: unknown, url: string, template: string | undefined): string[] {
  const s = service as { http?: { getBaseURL?: () => string } };
  const read = s.http?.getBaseURL?.() ?? '';
  // A URL built on a `//host` template is a host and a path only on an empty baseURL; the HTTP client joins it as a
  // path onto any other, so there it is sent as built.
  const hostForm = template !== undefined && template.startsWith('//') && url.startsWith(template);
  const baseURL = hostForm && read.replace(/\/$/, '') !== '' ? '/joined-as-a-path' : read;
  if (template === undefined || !url.startsWith(template)) return ['/not-built-on-its-template'];
  if (template === '') return [baseURL];
  return url.charAt(0) === '/' ? [template, baseURL] : [template];
}

/**
 * Applies `escape` to a service's built URL on the bases it was built on (filesBaseOf). A URL built on a `//host`
 * template (`//{serverName}`) is a host, then a path, as a `//host` base is: it is read as `http:` + the URL and given
 * back without that prefix (the escapes change only what follows the host). Any other URL is passed as it is.
 */
function filesEscapeBuilt(service: unknown, url: string, template: string | undefined,
  escape: (url: string, base: string[]) => string): string {
  const bases = filesBaseOf(service, url, template);
  if (template === undefined || !template.startsWith('//') || !url.startsWith(template)) return escape(url, bases);
  const out = escape('http:' + url, bases.map((b) => (b.startsWith('//') ? 'http:' + b : b)));
  return out.startsWith('http:') ? out.slice('http:'.length) : url;
}

/** The template part of a URL buildTemplateUrl built from `pattern` (one expansion, read once): the URL before the
 *  still unreplaced pattern ('' in base-URL mode), or undefined when it does not end with it. */
function filesTemplateOf(built: string, pattern: string): string | undefined {
  return built.endsWith(pattern) ? built.slice(0, built.length - pattern.length) : undefined;
}

// ---------------------------------------------------------------------------
// Value readers
// ---------------------------------------------------------------------------

/** The retired option keys of files.get (its generated refusal table). */
const FILES_GET_RETIRED_OPTIONS = [['Range', 'range'], ['IfRange', 'ifRange']] as const;

type GetFn = (path: string, options?: Record<string, unknown>, templateVars?: FilesReadTarget) => Promise<unknown>;

/**
 * `get` with the decoding forced: set AFTER the caller's options, so a
 * `responseType` or `rawResponse` slipped in (plain JS has no type check)
 * cannot hand back the envelope or another representation.
 */
function getRaw(
  service: { get: GetFn },
  method: string,
  path: unknown,
  responseType: 'text' | 'arrayBuffer',
  options: FilesReadOptions | undefined,
  templateVars: FilesReadTarget,
): Promise<unknown> {
  if (typeof path !== 'string' || path === '') {
    throw new ValidationError(`files.${method}: path must be a non-empty string`, 'path');
  }
  // files.get refuses these too, but under its own name; check them here on
  // the caller's object so the error names the method the caller used.
  refuseRetiredOptions(options, `files.${method}`, FILES_GET_RETIRED_OPTIONS);
  // facadeOptions keeps inherited and non-enumerable keys, so files.get sees
  // (and refuses or sends) every key the caller passed; an object spread
  // would drop them without a word.
  const given = options !== null && typeof options === 'object' ? facadeOptions(options as Record<string, unknown>) : {};
  return service.get(path, { ...given, responseType, rawResponse: true }, templateVars)
    .catch((err: unknown) => { throw relabelRefusal(err, 'files.get', `files.${method}`); });
}

/**
 * A refusal the backing call raised names that call (`files.get does not take "stat"`); the caller
 * used files.readText / readBytes / readJson. Relabel it in place, keeping its class, field and replacement text. Any other error
 * (transport, HTTP) passes through untouched.
 */
function relabelRefusal(err: unknown, backing: string, helper: string): unknown {
  if (!(err instanceof ValidationError) || !err.message.startsWith(backing)) return err;
  const next = err.message.charAt(backing.length);
  if (next !== ' ' && next !== ':' && next !== '(') return err;
  err.message = helper + err.message.slice(backing.length);
  if (typeof err.stack === 'string') err.stack = err.stack.replace(backing, helper);
  const retired = err as unknown as { method?: unknown };
  if (retired.method === backing) Object.defineProperty(err, 'method', { value: helper });
  return err;
}


function describeValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value !== 'object') return typeof value;
  return (value as object).constructor?.name ?? 'object';
}

async function getText(
  service: { get: GetFn },
  method: string,
  path: string,
  options: FilesReadOptions | undefined,
  templateVars: FilesReadTarget,
): Promise<string> {
  const body = await getRaw(service, method, path, 'text', options, templateVars);
  if (typeof body !== 'string') {
    throw new TypeError(`files.${method}(${path}): expected the file text, got ${describeValue(body)}`);
  }
  return body;
}

function readText(
  this: { get: GetFn },
  path: string,
  options?: FilesReadOptions,
  templateVars?: FilesReadTarget,
): Promise<string> {
  return getText(this, 'readText', path, options, templateVars);
}

async function readJson<T = unknown>(
  this: { get: GetFn },
  path: string,
  options?: FilesReadOptions,
  templateVars?: FilesReadTarget,
): Promise<T> {
  const text = await getText(this, 'readJson', path, options, templateVars);
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new SyntaxError(
      `files.readJson(${path}): the file is not valid JSON: ${(err as Error).message}`,
      { cause: err },
    );
  }
}

async function readBytes(
  this: { get: GetFn },
  path: string,
  options?: FilesReadOptions,
  templateVars?: FilesReadTarget,
): Promise<Uint8Array> {
  const body = await getRaw(this, 'readBytes', path, 'arrayBuffer', options, templateVars);
  // Brand checks, not instanceof: in a hoody-exec script the bytes may come
  // from another realm than this module's ArrayBuffer.
  if (Object.prototype.toString.call(body) === '[object ArrayBuffer]') return new Uint8Array(body as ArrayBuffer);
  // A Buffer or another view (a transport or middleware that answers one):
  // the same bytes as a plain Uint8Array, so the result type never varies.
  if (ArrayBuffer.isView(body)) return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  throw new TypeError(`files.readBytes(${path}): expected the file bytes, got ${describeValue(body)}`);
}

// ---------------------------------------------------------------------------
// exists
// ---------------------------------------------------------------------------

/** `exists` as a boolean over the generated HEAD call: 404 is the answer "no", not a failure. */
async function exists(
  this: { __exists: (path: string, options?: unknown, templateVars?: unknown) => Promise<unknown> },
  path: string,
  options?: FilesExistsOptions,
  templateVars?: unknown,
): Promise<boolean> {
  try {
    await this.__exists(path, options, templateVars);
    return true;
  } catch (err) {
    if (isApiError(err) && err.status === 404) return false;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Prototype patching
// ---------------------------------------------------------------------------

function patchFilesService(proto: any, includeFilesKitHelpers: boolean): void {
  if (proto[FILES_PATCH_MARKER]) return;

  proto.classify = classifyFile;

  // Files-kit only: the URL and the JSON defaults below name files-kit routes.
  if (!includeFilesKitHelpers) {
    proto[FILES_PATCH_MARKER] = true;
    return;
  }

  proto.getUrl = function (
    absPath: string,
    options?: { download?: '' },
    templateVars?: TemplateVars,
  ): string {
    const cleanPath = absPath.startsWith('/') ? absPath.slice(1) : absPath;
    const encoded = encodeFilePathSegments(cleanPath, 'file path');
    let requestUrl = this.buildTemplateUrl('/api/v1/files/{path}', templateVars || {});
    const template = filesTemplateOf(requestUrl, '/api/v1/files/{path}');
    requestUrl = requestUrl.replace('{path}', () => encoded);
    if (options && 'download' in options) {
      requestUrl += (requestUrl.includes('?') ? '&' : '?') + 'download';
    }
    return filesEscapeBuilt(this, requestUrl, template, (u, b) => filesRestAliasEscape('GET', u, b));
  };

  proto.getZipUrl = function (
    directory: string,
    templateVars?: TemplateVars,
  ): string {
    if (!directory) {
      throw new Error('directory is required');
    }
    const cleanDir = directory.startsWith('/') ? directory.slice(1) : directory;
    const encoded = encodeFilePathSegments(cleanDir, 'directory');
    let requestUrl = this.buildTemplateUrl('/{directory}?zip', templateVars || {});
    const template = filesTemplateOf(requestUrl, '/{directory}?zip');
    requestUrl = requestUrl.replace('{directory}', () => encoded);
    return filesEscapeBuilt(this, requestUrl, template, filesRootEscape);
  };

  // Inside a HoodyClient `ui` sits on the same `files` object (Object.assign in the client). A
  // FilesService built on its own (`hoody-sdk/files` subpath) has no `ui`, so `list` builds one from the
  // service's own transport, kit namespace and URL template, once per service.
  const standaloneUi = new WeakMap<object, FilesUiService>();
  proto.list = function (
    this: { ui?: { getPage: (path: string, options?: Record<string, unknown>, templateVars?: unknown) => unknown } },
    path: string,
    options?: Record<string, unknown>,
    templateVars?: unknown,
  ) {
    let ui = this.ui;
    if (!ui) {
      let own = standaloneUi.get(this);
      if (!own) {
        const self = this as unknown as {
          http: ConstructorParameters<typeof FilesUiService>[0];
          _kitNamespace?: string;
          defaultUrlTemplateVariables?: Record<string, string | number>;
          urlTemplatePattern?: string;
        };
        own = new FilesUiService(self.http, self._kitNamespace, self.defaultUrlTemplateVariables, self.urlTemplatePattern);
        standaloneUi.set(this, own);
      }
      ui = own as unknown as NonNullable<typeof ui>;
    }
    return ui.getPage(path, { ...(options ?? {}), json: '' }, templateVars);
  };

  proto.readText = readText;
  proto.readJson = readJson;
  proto.readBytes = readBytes;
  proto.exists = exists;

  {
    const origSearch = proto.search;
    if (typeof origSearch === 'function') {
      proto.search = function (...args: any[]) {
        const mutableArgs = [...args];
        const optionsIndex = 1;
        const options = (mutableArgs[optionsIndex] ?? {}) as Record<string, unknown>;
        if (!Object.prototype.hasOwnProperty.call(options, 'json')) {
          mutableArgs[optionsIndex] = { ...options, json: '' };
        }
        return origSearch.apply(this, mutableArgs);
      };
    }
  }

  // `delete` with `expect_type`: a file service that doesn't know the option ignores it and deletes whatever is there.
  // So the service is asked once per address what it can do, and nothing is deleted unless it names the option.
  {
    const origDelete = proto.delete;
    if (typeof origDelete === 'function') {
      const checksType = new WeakMap<object, Set<string>>();
      proto.delete = async function (path: unknown, options?: Record<string, unknown>, templateVars?: TemplateVars) {
        if (EXPECT_TYPES.has(options?.expect_type)) {
          // The question and the delete go out with the same values, whatever the caller does with its objects meanwhile.
          options = { ...options };
          if (templateVars) templateVars = { ...templateVars };
          const transport = this.http as object;
          const at = String(this.buildTemplateUrl('/api/v1/version', templateVars || {}));
          let known = checksType.get(transport);
          if (!known) checksType.set(transport, known = new Set());
          if (!known.has(at)) {
            const kit = new KitService(this.http, this._kitNamespace, this.defaultUrlTemplateVariables, this.urlTemplatePattern);
            let features: unknown;
            try {
              const answer = await kit.getVersion(templateVars, pickCallOptions(options!)) as unknown as { data?: { features?: unknown }; features?: unknown };
              features = answer?.data?.features ?? answer?.features;
            } catch (err) {
              if (!isApiError(err) || err.status !== 404) throw err;
            }
            if (!Array.isArray(features) || !features.includes('delete_expect_type')) {
              throw new ApiError({
                message: 'files.delete: the file service of this computer doesn\'t know expect_type yet and would delete whatever is at the path. '
                  + 'Nothing was deleted. Restart the computer to get a newer file service, then call it again. '
                  + 'Without expect_type nothing checks the type: first look with files.stat (with the same backend, if you gave one).',
                code: 'EXPECT_TYPE_NOT_SUPPORTED',
                method: 'DELETE',
                outcome: 'not_sent',
                attempts: 0,
              });
            }
            known.add(at);
          }
        }
        return origDelete.call(this, path, options, templateVars);
      };
    }
  }

  proto[FILES_PATCH_MARKER] = true;
}

/** The values of `expect_type`; any other one is refused by the generated call itself. */
const EXPECT_TYPES: ReadonlySet<unknown> = new Set(['file', 'dir', 'symlink', 'fifo', 'socket', 'device']);

/** What a call's own options say about reaching the service, for a question sent before it. */
function pickCallOptions(options: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ['signal', 'timeoutMs', 'headers', 'middlewareContext', 'authRetry']) if (options[key] !== undefined) out[key] = options[key];
  return out;
}

function patchImagesService(proto: any): void {
  if (proto[IMAGE_PATCH_MARKER]) return;

  proto.getThumbnailUrl = function (
    imagePath: string,
    options?: { width?: number; height?: number; format?: string; quality?: string },
    templateVars?: TemplateVars,
  ): string {
    const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
    const encoded = encodeFilePathSegments(cleanPath, 'image path');
    let requestUrl = this.buildTemplateUrl('/{image}', templateVars || {});
    const template = filesTemplateOf(requestUrl, '/{image}');
    requestUrl = requestUrl.replace('{image}', () => encoded);
    const params: string[] = ['thumbnail'];
    if (options?.width !== undefined) params.push(`width=${options.width}`);
    if (options?.height !== undefined) params.push(`height=${options.height}`);
    if (options?.format !== undefined) params.push(`format=${encodeURIComponent(options.format)}`);
    if (options?.quality !== undefined) params.push(`quality=${encodeURIComponent(options.quality)}`);
    requestUrl += (requestUrl.includes('?') ? '&' : '?') + params.join('&');
    return filesEscapeBuilt(this, requestUrl, template, filesRootEscape);
  };

  proto[IMAGE_PATCH_MARKER] = true;
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Installs every helper of this module on the generated files, images and notes services,
 * the notes upload and export helpers included. Safe to call again; importing this module
 * already runs it.
 */
export function patchFilesServiceExtensions(): void {
  patchFilesService(FilesService.prototype, true);
  patchFilesService(NotesFilesService.prototype, false);
  patchImagesService(ImagesService.prototype);
  patchNotesUploadExtensions();
  patchNotesExportExtensions();
}

// Auto-run on import (idempotent via Symbol.for guards)
patchFilesServiceExtensions();
