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
import { UiService as FilesUiService } from '../generated/files/ui.service.js';
import type { FilesServiceBase } from '../generated/files/files.service.generated.js';
import type { FilesUiGetPageResponse } from '../generated/types.js';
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
export type FilesReadOptions = Omit<NonNullable<Parameters<FilesServiceBase['get']>[1]>, 'responseType' | 'rawResponse'>;
/** The per-call host overrides of the readers: the third argument of `files.get`. */
type FilesReadTarget = Parameters<FilesServiceBase['get']>[2];
/**
 * Options of `files.exists`: those of the HEAD request (the revision
 * selectors and per-call request options) without `responseType` /
 * `rawResponse`: the answer is a boolean.
 */
export type FilesExistsOptions = Omit<NonNullable<Parameters<FilesServiceBase['__exists']>[1]>, 'responseType' | 'rawResponse'>;
declare module '../generated/files/files.service.js' {
    interface FilesService {
        classify(filepath: string): 'renderable' | 'binary' | 'text';
        getUrl(absPath: string, options?: {
            download?: '';
        }, templateVars?: TemplateVars): string;
        /** URL that downloads a directory as a zip (the URL of `zip`, without sending the request). */
        getZipUrl(directory: string, templateVars?: TemplateVars): string;
        /**
         * List a directory as JSON: `files.ui.getPage(path, { json: '' })`. The root HTML listing
         * stays `files.ui.getPage`. It always asks for JSON, so it resolves to the listing
         * (`r.data.paths`), never to the bytes `getPage` can return.
         */
        list(path: string, options?: Omit<NonNullable<Parameters<FilesUiService['getPage']>[1]>, 'json' | 'responseType' | 'rawResponse'>, templateVars?: Parameters<FilesUiService['getPage']>[2]): Promise<FilesUiGetPageResponse>;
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
        exists(path: string, options?: FilesExistsOptions, templateVars?: FilesReadTarget): Promise<boolean>;
    }
}
declare module '../generated/notes/files.service.js' {
    interface FilesService {
        classify(filepath: string): 'renderable' | 'binary' | 'text';
    }
}
declare module '../generated/files/images.service.js' {
    interface ImagesService {
        getThumbnailUrl(imagePath: string, options?: {
            width?: number;
            height?: number;
            format?: string;
            quality?: string;
        }, templateVars?: TemplateVars): string;
    }
}
/**
 * A legacy-surface URL (`/<path>?<query>`) whose path starts with `api/v1` names the kit's REST
 * API, not the file: it goes as the root with the path in `?path=`, the server's escape for it.
 */
export declare function filesRootEscape(url: string, base?: string | readonly (string | undefined)[]): string;
/** The first segments hoody-files reads as a command at `/api/v1/files/<first>/…`, by method (HEAD is routed as GET). */
export declare const FILES_REST_ALIASES: Readonly<Record<string, readonly string[]>>;
/**
 * A REST files URL (`/api/v1/files/<path>`) whose first segment is an alias name of `method`, or
 * whose whole path is exactly `health`, gets that segment's first letter percent-encoded (the
 * file, not the command). `health/` already names the file on every server and is left alone.
 */
export declare function filesRestAliasEscape(method: string, url: string, base?: string | readonly (string | undefined)[]): string;
/**
 * Installs every helper of this module on the generated files, images and notes services,
 * the notes upload and export helpers included. Safe to call again; importing this module
 * already runs it.
 */
export declare function patchFilesServiceExtensions(): void;
export {};
