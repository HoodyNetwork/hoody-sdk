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
// Pure helper — file classification
// ---------------------------------------------------------------------------
function classifyFile(filepath) {
    const dot = filepath.lastIndexOf('.');
    const lastSlash = filepath.lastIndexOf('/');
    if (dot === -1 || dot === filepath.length - 1 || dot <= lastSlash)
        return 'text';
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
    if (RENDERABLE.has(ext))
        return 'renderable';
    if (BINARY.has(ext))
        return 'binary';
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
function encodeFilePathSegments(path, label) {
    const segments = path.split('/');
    // Drop LEADING empties. The call sites strip exactly ONE separator, so a
    // `//tmp/f.txt` input would otherwise survive as `/tmp/f.txt` here and emit
    // `/api/v1/files//tmp/f.txt`, which the files kit refuses (it strips one
    // separator, then rejects the remaining leading one as an absolute path);
    // the CLI's encoder handles the same value. Interior and trailing empties
    // are preserved: hoody-code proxies on this path and hoody-pipe keys channels by
    // it, so a doubled separator names a DIFFERENT target.
    let start = 0;
    while (start < segments.length && segments[start] === '')
        start++;
    return segments
        .slice(start)
        .map(segment => {
        let decoded = segment;
        try {
            decoded = decodeURIComponent(segment);
        }
        catch {
            // Malformed escape cannot decode to a dot segment.
        }
        if (segment === '.' || segment === '..' || decoded === '.' || decoded === '..') {
            throw new Error(`Invalid ${label}: "${path}" contains a "${segment}" path segment. ` +
                'Relative segments are not allowed because they change which endpoint is called.');
        }
        return encodeURIComponent(segment);
    })
        .join('/');
}
/**
 * Whether every base (a base URL, an expanded URL template) has no path of its own (the files server at the host
 * root). Only '', '/', an absolute http(s) base or a `//host` base can: any other relative base ('./', 'api', '/api')
 * carries a path of its own (in a page it resolves against the page's address). The path is read as the HTTP
 * client's URL parser reads it: a `\` is a path separator, `//h` is a host with no path.
 */
function filesBaseAtRoot(base) {
    const bases = Array.isArray(base) ? base : [base];
    return bases.every((raw) => {
        const b = raw ?? '';
        if (b === '' || b === '/')
            return true;
        const abs = /^https?:\/\//i.test(b) ? b : b.startsWith('//') ? 'http:' + b : undefined;
        if (abs === undefined)
            return false;
        try {
            return new URL(abs).pathname.replace(/\/+/g, '') === '';
        }
        catch {
            return false;
        }
    });
}
/** Splits a built URL into its origin, the files path and the query; undefined when it has none or a base has a path. */
function filesUrlParts(url, base) {
    if (!filesBaseAtRoot(base))
        return undefined;
    // Only a path or an http(s) URL, the two forms the HTTP client sends as such; any other scheme is sent as built.
    if (url.charAt(0) !== '/' && !/^https?:\/\//i.test(url))
        return undefined;
    const pathStart = url.charAt(0) === '/' ? 0 : url.indexOf('/', url.indexOf('://') + 3);
    if (pathStart < 0)
        return undefined;
    const queryStart = url.indexOf('?', pathStart);
    const own = url.slice(pathStart, queryStart < 0 ? undefined : queryStart).replace(/^\/+/, '');
    return { head: url.slice(0, pathStart), own, query: queryStart < 0 ? '' : url.slice(queryStart + 1) };
}
/**
 * A legacy-surface URL (`/<path>?<query>`) whose path starts with `api/v1` names the kit's REST
 * API, not the file: it goes as the root with the path in `?path=`, the server's escape for it.
 */
export function filesRootEscape(url, base) {
    const p = filesUrlParts(url, base);
    if (!p || (p.own !== 'api/v1' && !p.own.startsWith('api/v1/')))
        return url;
    return p.head + '/?path=' + encodeURIComponent('/' + p.own)
        + (url.indexOf('?', p.head.length) < 0 ? '' : '&' + p.query);
}
/** The first segments hoody-files reads as a command at `/api/v1/files/<first>/…`, by method (HEAD is routed as GET). */
export const FILES_REST_ALIASES = Object.freeze({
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
export function filesRestAliasEscape(method, url, base) {
    const prefix = 'api/v1/files/';
    const p = filesUrlParts(url, base);
    if (!p || !p.own.startsWith(prefix))
        return url;
    const rawPath = p.own.slice(prefix.length);
    const first = rawPath.split('/')[0] ?? '';
    const aliases = FILES_REST_ALIASES[method.toUpperCase()] ?? [];
    if (rawPath !== 'health' && !aliases.includes(first))
        return url;
    return p.head + '/' + prefix + '%' + first.charCodeAt(0).toString(16).toUpperCase() + rawPath.slice(1)
        + (url.indexOf('?', p.head.length) < 0 ? '' : '?' + p.query);
}
/**
 * The bases a service's built URL was built on, as the generated methods read them: the URL template as
 * buildTemplateUrl expanded it (every variable it reads, inherited or per call; a relative one builds a path on the
 * client's baseURL), or, when it built no template (none in use, or one left incomplete), the client's baseURL. A
 * built URL that does not start with the expanded template gets a base with a path (sent as built).
 */
function filesBaseOf(service, url, template) {
    const s = service;
    const read = s.http?.getBaseURL?.() ?? '';
    // A URL built on a `//host` template is a host and a path only on an empty baseURL; the HTTP client joins it as a
    // path onto any other, so there it is sent as built.
    const hostForm = template !== undefined && template.startsWith('//') && url.startsWith(template);
    const baseURL = hostForm && read.replace(/\/$/, '') !== '' ? '/joined-as-a-path' : read;
    if (template === undefined || !url.startsWith(template))
        return ['/not-built-on-its-template'];
    if (template === '')
        return [baseURL];
    return url.charAt(0) === '/' ? [template, baseURL] : [template];
}
/**
 * Applies `escape` to a service's built URL on the bases it was built on (filesBaseOf). A URL built on a `//host`
 * template (`//{serverName}`) is a host, then a path, as a `//host` base is: it is read as `http:` + the URL and given
 * back without that prefix (the escapes change only what follows the host). Any other URL is passed as it is.
 */
function filesEscapeBuilt(service, url, template, escape) {
    const bases = filesBaseOf(service, url, template);
    if (template === undefined || !template.startsWith('//') || !url.startsWith(template))
        return escape(url, bases);
    const out = escape('http:' + url, bases.map((b) => (b.startsWith('//') ? 'http:' + b : b)));
    return out.startsWith('http:') ? out.slice('http:'.length) : url;
}
/** The template part of a URL buildTemplateUrl built from `pattern` (one expansion, read once): the URL before the
 *  still unreplaced pattern ('' in base-URL mode), or undefined when it does not end with it. */
function filesTemplateOf(built, pattern) {
    return built.endsWith(pattern) ? built.slice(0, built.length - pattern.length) : undefined;
}
// ---------------------------------------------------------------------------
// Value readers
// ---------------------------------------------------------------------------
/** The retired option keys of files.get (its generated refusal table). */
const FILES_GET_RETIRED_OPTIONS = [['Range', 'range'], ['IfRange', 'ifRange']];
/**
 * `get` with the decoding forced: set AFTER the caller's options, so a
 * `responseType` or `rawResponse` slipped in (plain JS has no type check)
 * cannot hand back the envelope or another representation.
 */
function getRaw(service, method, path, responseType, options, templateVars) {
    if (typeof path !== 'string' || path === '') {
        throw new ValidationError(`files.${method}: path must be a non-empty string`, 'path');
    }
    // files.get refuses these too, but under its own name; check them here on
    // the caller's object so the error names the method the caller used.
    refuseRetiredOptions(options, `files.${method}`, FILES_GET_RETIRED_OPTIONS);
    // facadeOptions keeps inherited and non-enumerable keys, so files.get sees
    // (and refuses or sends) every key the caller passed; an object spread
    // would drop them without a word.
    const given = options !== null && typeof options === 'object' ? facadeOptions(options) : {};
    return service.get(path, { ...given, responseType, rawResponse: true }, templateVars)
        .catch((err) => { throw relabelRefusal(err, 'files.get', `files.${method}`); });
}
/**
 * A refusal the backing call raised names that call (`files.get does not take "stat"`); the caller
 * used files.readText / readBytes / readJson. Relabel it in place, keeping its class, field and replacement text. Any other error
 * (transport, HTTP) passes through untouched.
 */
function relabelRefusal(err, backing, helper) {
    if (!(err instanceof ValidationError) || !err.message.startsWith(backing))
        return err;
    const next = err.message.charAt(backing.length);
    if (next !== ' ' && next !== ':' && next !== '(')
        return err;
    err.message = helper + err.message.slice(backing.length);
    if (typeof err.stack === 'string')
        err.stack = err.stack.replace(backing, helper);
    const retired = err;
    if (retired.method === backing)
        Object.defineProperty(err, 'method', { value: helper });
    return err;
}
function describeValue(value) {
    if (value === null)
        return 'null';
    if (typeof value !== 'object')
        return typeof value;
    return value.constructor?.name ?? 'object';
}
async function getText(service, method, path, options, templateVars) {
    const body = await getRaw(service, method, path, 'text', options, templateVars);
    if (typeof body !== 'string') {
        throw new TypeError(`files.${method}(${path}): expected the file text, got ${describeValue(body)}`);
    }
    return body;
}
function readText(path, options, templateVars) {
    return getText(this, 'readText', path, options, templateVars);
}
async function readJson(path, options, templateVars) {
    const text = await getText(this, 'readJson', path, options, templateVars);
    try {
        return JSON.parse(text);
    }
    catch (err) {
        throw new SyntaxError(`files.readJson(${path}): the file is not valid JSON: ${err.message}`, { cause: err });
    }
}
async function readBytes(path, options, templateVars) {
    const body = await getRaw(this, 'readBytes', path, 'arrayBuffer', options, templateVars);
    // Brand checks, not instanceof: in a hoody-exec script the bytes may come
    // from another realm than this module's ArrayBuffer.
    if (Object.prototype.toString.call(body) === '[object ArrayBuffer]')
        return new Uint8Array(body);
    // A Buffer or another view (a transport or middleware that answers one):
    // the same bytes as a plain Uint8Array, so the result type never varies.
    if (ArrayBuffer.isView(body))
        return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
    throw new TypeError(`files.readBytes(${path}): expected the file bytes, got ${describeValue(body)}`);
}
// ---------------------------------------------------------------------------
// exists
// ---------------------------------------------------------------------------
/** `exists` as a boolean over the generated HEAD call: 404 is the answer "no", not a failure. */
async function exists(path, options, templateVars) {
    try {
        await this.__exists(path, options, templateVars);
        return true;
    }
    catch (err) {
        if (isApiError(err) && err.status === 404)
            return false;
        throw err;
    }
}
// ---------------------------------------------------------------------------
// Prototype patching
// ---------------------------------------------------------------------------
function patchFilesService(proto, includeFilesKitHelpers) {
    if (proto[FILES_PATCH_MARKER])
        return;
    proto.classify = classifyFile;
    // Files-kit only: the URL and the JSON defaults below name files-kit routes.
    if (!includeFilesKitHelpers) {
        proto[FILES_PATCH_MARKER] = true;
        return;
    }
    proto.getUrl = function (absPath, options, templateVars) {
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
    proto.getZipUrl = function (directory, templateVars) {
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
    const standaloneUi = new WeakMap();
    proto.list = function (path, options, templateVars) {
        let ui = this.ui;
        if (!ui) {
            let own = standaloneUi.get(this);
            if (!own) {
                const self = this;
                own = new FilesUiService(self.http, self._kitNamespace, self.defaultUrlTemplateVariables, self.urlTemplatePattern);
                standaloneUi.set(this, own);
            }
            ui = own;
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
            proto.search = function (...args) {
                const mutableArgs = [...args];
                const optionsIndex = 1;
                const options = (mutableArgs[optionsIndex] ?? {});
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
            const checksType = new WeakMap();
            proto.delete = async function (path, options, templateVars) {
                if (EXPECT_TYPES.has(options?.expect_type)) {
                    // The question and the delete go out with the same values, whatever the caller does with its objects meanwhile.
                    options = { ...options };
                    if (templateVars)
                        templateVars = { ...templateVars };
                    const transport = this.http;
                    const at = String(this.buildTemplateUrl('/api/v1/version', templateVars || {}));
                    let known = checksType.get(transport);
                    if (!known)
                        checksType.set(transport, known = new Set());
                    if (!known.has(at)) {
                        const kit = new KitService(this.http, this._kitNamespace, this.defaultUrlTemplateVariables, this.urlTemplatePattern);
                        let features;
                        try {
                            const answer = await kit.getVersion(templateVars, pickCallOptions(options));
                            features = answer?.data?.features ?? answer?.features;
                        }
                        catch (err) {
                            if (!isApiError(err) || err.status !== 404)
                                throw err;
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
const EXPECT_TYPES = new Set(['file', 'dir', 'symlink', 'fifo', 'socket', 'device']);
/** What a call's own options say about reaching the service, for a question sent before it. */
function pickCallOptions(options) {
    const out = {};
    for (const key of ['signal', 'timeoutMs', 'headers', 'middlewareContext', 'authRetry'])
        if (options[key] !== undefined)
            out[key] = options[key];
    return out;
}
function patchImagesService(proto) {
    if (proto[IMAGE_PATCH_MARKER])
        return;
    proto.getThumbnailUrl = function (imagePath, options, templateVars) {
        const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
        const encoded = encodeFilePathSegments(cleanPath, 'image path');
        let requestUrl = this.buildTemplateUrl('/{image}', templateVars || {});
        const template = filesTemplateOf(requestUrl, '/{image}');
        requestUrl = requestUrl.replace('{image}', () => encoded);
        const params = ['thumbnail'];
        if (options?.width !== undefined)
            params.push(`width=${options.width}`);
        if (options?.height !== undefined)
            params.push(`height=${options.height}`);
        if (options?.format !== undefined)
            params.push(`format=${encodeURIComponent(options.format)}`);
        if (options?.quality !== undefined)
            params.push(`quality=${encodeURIComponent(options.quality)}`);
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
export function patchFilesServiceExtensions() {
    patchFilesService(FilesService.prototype, true);
    patchFilesService(NotesFilesService.prototype, false);
    patchImagesService(ImagesService.prototype);
    patchNotesUploadExtensions();
    patchNotesExportExtensions();
}
// Auto-run on import (idempotent via Symbol.for guards)
patchFilesServiceExtensions();
