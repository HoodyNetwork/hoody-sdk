import type { NotesDocumentEditRequest, NotesDocumentEditResponse } from '../generated/types.js';
export interface NotesCall {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    path: string;
    query?: Record<string, string | number>;
    headers?: Record<string, string>;
    body?: Record<string, unknown>;
    /** The answer is text, not JSON. */
    text?: boolean;
    /** One attempt under sendKeyed's edit deadline. Disable the HTTP client's own retries. */
    attemptTimeoutMs?: number;
    signal?: AbortSignal;
}
/**
 * Sends one request. Rejects on any non-2xx with an error that carries `status`, and `code`, `retryAfterMs` and `outcome`
 * where they are known (both HTTP clients do).
 */
export interface NotesTransport {
    request(call: NotesCall): Promise<{
        data: unknown;
        etag?: string;
    }>;
    /** Tests pass a clock that does not wait. */
    clock?: {
        now(): number;
        sleep(ms: number, signal?: AbortSignal): Promise<void>;
    };
}
/** How long a request waits for a block somebody is typing in. */
export declare const BUSY_WAIT_MS = 30000;
/** A single deadline for busy blocks and, for edits and undos, lost answers as well. */
export declare function sendKeyed(t: NotesTransport, call: NotesCall, key?: string, onBusy?: () => void, retryLost?: boolean): Promise<{
    data: unknown;
    etag?: string;
}>;
export type NotesPageErrorCode = 
/** Nothing in the notebook has this id, path or name. */
'not_found'
/** Several have it: `matches` lists them. */
 | 'ambiguous'
/** It is there, but it is not something this can be done to. */
 | 'wrong_type'
/** The page has a text, and the caller named no version of it. */
 | 'version_required'
/** Somebody changed the page after it was read. Nothing was written. */
 | 'page_changed'
/** The text was read from another page. */
 | 'other_page' | 'no_edit' | 'already_undone' | 'empty_text'
/** More than Notes takes for one request. */
 | 'too_long'
/** No answer came: it may have been stored. `idempotencyKey` makes a repeat safe. */
 | 'outcome_unknown'
/** The move would let more people read it: `readers` lists their user ids. */
 | 'new_readers'
/** Notes on this computer is too old for this. */
 | 'too_old';
/** A refusal of these helpers. Refusals of the server arrive as ApiError. */
export declare class NotesPageError extends Error {
    readonly code: NotesPageErrorCode;
    readonly matches?: NotesPlace[];
    readonly readers?: string[];
    /** `not_found` for a path of which only the last name is missing: where it would be, and that name. */
    readonly missing?: {
        parent: NotesPlace;
        name: string;
    };
    /** `outcome_unknown`: repeat the call with this key, and what was stored is not stored again. */
    readonly idempotencyKey?: string;
    /** Exact target for a repeat or an explicit undo. */
    readonly pageId?: string;
    readonly editId?: string;
    constructor(code: NotesPageErrorCode, message: string, more?: {
        matches?: NotesPlace[];
        readers?: string[];
        missing?: {
            parent: NotesPlace;
            name: string;
        };
        idempotencyKey?: string;
        pageId?: string;
        editId?: string;
        cause?: unknown;
    });
}
/** A section, channel, page, folder, database, database entry (`record`) or file of a notebook. */
export interface NotesPlace {
    id: string;
    type: string;
    name: string;
    /** The names from the section down, `/` between them. */
    path: string;
    parentId: string | null;
}
/** `PUT …/document` and `POST …/document/append` take these. */
export declare const WITH_TEXT: string[];
/** One name as a step of a path. The same rule as `escapePathName` in Notes. */
export declare const escapeStep: (name: string) => string;
/** The names in a path. A `\` that stands before any other character is itself. */
export declare function stepsOf(path: string): string[];
/** `a page`, `a folder`. */
export declare const kindOf: (type: string) => string;
/** `Work/Plans/Roadmap`, or words for a place without a name. */
export declare const shown: (p: {
    path: string;
}) => string;
export interface RawNode {
    id: string;
    type: string;
    rootId?: string;
    parentId?: string | null;
    name?: unknown;
    attributes?: {
        name?: unknown;
    } | null;
}
export interface NotesPageOptions {
    /** The notebook. Left out: the caller's own default notebook. */
    notebookId?: string;
    signal?: AbortSignal;
}
/** Finds what an id, a path or a name stands for. One per command or SDK call. */
export declare class NotesFinder {
    readonly t: NotesTransport;
    readonly notebookId: string;
    readonly what: string;
    readonly signal?: AbortSignal | undefined;
    private features?;
    /** `what` is the command or method that asked, for a Notes that is too old for it. */
    constructor(t: NotesTransport, notebookId: string, what: string, signal?: AbortSignal | undefined);
    static open(t: NotesTransport, what: string, options?: NotesPageOptions): Promise<NotesFinder>;
    /** `path` is under the notebook. */
    call(method: NotesCall['method'], path: string, more?: Partial<NotesCall>): NotesCall;
    get<T>(path: string, query?: NotesCall['query']): Promise<T>;
    /** Refuses, before anything is changed, when Notes on the computer lacks one of these features. */
    needs(...wanted: string[]): Promise<void>;
    tooOld(): NotesPageError;
    private list;
    /** Follow depth continuations, then account for nodes the sidebar omits (records, views and messages). */
    descendants(place: NotesPlace): Promise<{
        children: number;
        atLeast: boolean;
    }>;
    /** What is directly in `parent`, or the sections. */
    children(parent: NotesPlace | null): Promise<NotesPlace[]>;
    /** The node with this id as Notes answers it, or undefined. */
    node(id: string): Promise<RawNode | undefined>;
    /** The place with this id, or undefined. */
    byId(id: string): Promise<NotesPlace | undefined>;
    /** Every place of the notebook but database entries. */
    private everything;
    /**
     * The one place `typed` stands for, of one of the types in `accept` (default: any). `inside` limits it to what is
     * directly in that place. Throws NotesPageError: not_found, ambiguous or wrong_type.
     */
    find(typed: string, accept?: readonly string[], inside?: NotesPlace): Promise<NotesPlace>;
    private one;
    private none;
}
/**
 * Takes the first line and the end line off. `version` is an ETag, or null for a page that had no text. `ended` is false
 * when the end line is missing: the text was cut, or somebody took the line out. It need not be the last line: a text
 * added after it stays, in a paragraph of its own.
 */
export declare function takeLine(text: string): {
    text: string;
    id?: string;
    version?: string | null;
    ended?: boolean;
};
export interface NotesReadOptions extends NotesPageOptions {
    /** For changing the page: blocks that Markdown cannot carry stay as marked lines, a first line names the page and its version for `write`, and a last line marks the end. */
    edit?: boolean;
}
export interface NotesPageText extends NotesPlace {
    markdown: string;
    /** With `edit`: the version that was read. Absent when the page has no text yet. */
    etag?: string;
}
export interface NotesWriteOptions extends NotesPageOptions {
    /** Write only when the page is still at this version (the `etag` of a read). Goes before the version in the text. Not together with `replace`. */
    etag?: string;
    /** Replace what is there, whatever it is, and whatever version the text names. */
    replace?: boolean;
    /** Remove the marked blocks whose line is no longer in the text. Without it such a text is refused. */
    removeMissing?: boolean;
    /** An empty text is refused unless this is true. */
    allowEmpty?: boolean;
    /** For a page that is created. Left out: a key made from the place and the name, so a repeated call makes no second page. */
    idempotencyKey?: string;
}
export interface NotesAppendOptions extends NotesPageOptions {
    /** Create the page when its path leads to no page yet. */
    create?: boolean;
    /** A repeated call with the same key and the same text adds the text once. Left out: a new key for each call. */
    idempotencyKey?: string;
}
/** What the page could not hold as it was sent, and what was stored instead. */
export interface NotesRepair {
    rule?: string;
    did?: string;
    count?: number;
    blocks?: string[];
    [field: string]: unknown;
}
export interface NotesWritten extends NotesPlace {
    /** The page was made by this call. */
    created: boolean;
    /** The version that was stored, for the next `write`. */
    etag?: string;
    repairs?: NotesRepair[];
    /** After a `write` over an older text: how many of its blocks stayed, came and went. A comment on a removed block has no place on the page any more. */
    blockCounts?: {
        kept: number;
        new: number;
        removed: number;
    };
}
export interface NotesMoveOptions extends NotesPageOptions {
    /** Put it before this node of the section (id, or its name there). */
    before?: string;
    /** Put it after this node of the section (id, or its name there). */
    after?: string;
    /** Only say what would happen. */
    dryRun?: boolean;
    /** Move it even though more people can read it at the new place: all of them, or only the people with these user ids. */
    allowNewReaders?: boolean | string[];
}
export interface NotesMoved extends NotesPlace {
    /** False for a dry run, and when it was there already. */
    moved: boolean;
    /** Where it was. */
    from: {
        id: string;
        path: string;
    } | null;
    previous: {
        parentId: string | null;
        before?: string | null;
        after?: string | null;
    };
    /** User ids of the people who can read it only at the new place, and only at the old one. */
    gainedReaders: string[];
    lostReaders: string[];
}
export declare function readPage(f: NotesFinder, page: string, edit?: boolean): Promise<NotesPageText>;
/** What Notes takes as the Markdown of one request. */
export declare const MAX_MARKDOWN_BYTES: number;
/** Sends a request that changes something. When no answer comes, the error says so and holds the key for the repeat. */
export declare function change(f: NotesFinder, what: string, key: string | undefined, send: () => Promise<{
    data: unknown;
    etag?: string;
}>, then?: string): Promise<{
    data: unknown;
    etag?: string;
}>;
export declare function writePage(f: NotesFinder, page: string, given: string, options?: NotesWriteOptions): Promise<NotesWritten>;
export declare function appendToPage(f: NotesFinder, page: string, given: string, options?: NotesAppendOptions): Promise<NotesWritten & {
    blocks: string[];
}>;
export interface NotesEditOptions extends NotesPageOptions {
    /** Reuse this key and the same edits after a lost answer. Defaults to a fresh key per call. */
    idempotencyKey?: string;
}
export interface NotesUndoOptions extends NotesPageOptions {
    /** Required to take back an undo. Otherwise the latest edit is selected. */
    editId?: string;
}
export type NotesEdited = NotesPlace & NotesDocumentEditResponse['data'];
export declare function editPage(f: NotesFinder, page: string, body: NotesDocumentEditRequest, options?: NotesEditOptions, onBusy?: () => void): Promise<NotesEdited>;
export declare function undoPageEdit(f: NotesFinder, page: string, options?: NotesUndoOptions, onBusy?: () => void): Promise<NotesEdited>;
/** A move whose ids are settled: what was shown to a person is what is moved, whatever happens to the paths meanwhile. */
export interface NotesMovePlan {
    at: NotesPlace;
    target: NotesPlace;
    /** Only what would happen. */
    look(): Promise<NotesMoved>;
    /** Move it. Refused with `new_readers` when people could read it there who are not allowed to. */
    go(allowNewReaders: NotesMoveOptions['allowNewReaders']): Promise<NotesMoved>;
}
/** For a change that a repeated call may find done, and then refuses. */
export declare const LOOK_FIRST = "Look before you repeat it.";
export declare function planMove(f: NotesFinder, page: string, to: string, options?: NotesMoveOptions): Promise<NotesMovePlan>;
export declare function movePage(f: NotesFinder, page: string, to: string, options?: NotesMoveOptions): Promise<NotesMoved>;
/** Pages by id or by path. `page` is an id, a path such as `Work/Plans/Roadmap`, or a name that only one page has. */
export interface NotesPages {
    /** The text of a page or database entry as Markdown. */
    read(page: string, options?: NotesReadOptions): Promise<NotesPageText>;
    /**
     * Replace the text of a page. When only the last name of the path is missing, the page is made there.
     * Rejects with NotesPageError `page_changed` when somebody changed it since it was read, and `version_required` when
     * the page has a text and neither the text nor `etag` says which version it replaces. `outcome_unknown` means that no
     * answer came: repeat the call.
     */
    write(page: string, markdown: string, options?: NotesWriteOptions): Promise<NotesWritten>;
    /**
     * Add Markdown at the end of a page. `blocks` holds the ids of the new blocks. Rejects with NotesPageError
     * `outcome_unknown` when no answer came: repeat the call with the `idempotencyKey` of the error.
     */
    append(page: string, markdown: string, options?: NotesAppendOptions): Promise<NotesWritten & {
        blocks: string[];
    }>;
    /**
     * Apply the edits together. Wait up to 30 seconds while somebody is typing or an answer is lost.
     * New words are Markdown, except in code, where they stay as they are. Elsewhere a backslash keeps a sign as text.
     * Words that would start a heading or a list item are refused (`text_is_block`): read with `edit: true` and use write().
     * After outcome_unknown repeat with the error's idempotencyKey. Pass signal to cancel. After sending, the abort error carries pageId and idempotencyKey.
     */
    edit(page: string, body: NotesDocumentEditRequest, options?: NotesEditOptions): Promise<NotesEdited>;
    /**
     * Take back the latest edit, waiting as for edit(). An undo requires an explicit editId to take it back.
     * Repeat with the same editId after a lost answer. After sending, cancellation returns pageId, editId and idempotencyKey on the abort error.
     */
    undo(page: string, options?: NotesUndoOptions): Promise<NotesEdited>;
    /**
     * Move a page, folder, database or file into another place, with everything in it. Rejects with NotesPageError
     * `new_readers`, before anything is moved, when more people could read it there, unless `allowNewReaders` is true, and
     * `outcome_unknown` when no answer came: look where it is before you move it again.
     */
    move(page: string, to: string, options?: NotesMoveOptions): Promise<NotesMoved>;
}
declare module '../generated/notes/notes.service.js' {
    interface NotesService {
        readonly pages: NotesPages;
    }
}
/** Put `pages` beside the generated sub-services of `client.notes`. A client that has it is left alone. */
export declare function installNotesPages(client: object): void;
