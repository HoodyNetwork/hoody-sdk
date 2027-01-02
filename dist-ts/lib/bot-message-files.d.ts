/**
 * Local files for a message to a Bot: what `box.agent.bots.ask(..., { files })` and `hoody agent bots messages send
 * --file` share. Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * Files go inside the message while they fit under the agent's request limit. The rest are uploaded first, each under
 * a key made from the message's key, so a message sent again under its key never stores a file twice.
 */
/** A local file for a message to a Bot. */
export interface BotAskFile {
    name: string;
    data: Uint8Array | Blob;
    /**
     * The media type to declare, such as `image/png`. Declared only when given here: without it the file goes as
     * `application/octet-stream` and the agent reads its type from the bytes. A Blob's own `type` is never sent.
     */
    mediaType?: string;
}
export declare const BOT_MESSAGE_MAX_FILES = 4;
/** The agent reads an upload for up to 60 seconds; the client waits a little longer for its answer. */
export declare const BOT_FILE_TIMEOUT_MS = 65000;
/** A byte count for people: whole MiB or KiB when exact, else bytes. */
export declare function formatBotFileBytes(bytes: number): string;
/** What a Bot file refusal's `details` say: its size limit (`max_bytes`) and the Files setting that can lift it (`switch`). */
export interface BotFileLimits {
    maxBytes?: number;
    /**
     * What `maxBytes` holds for: `kind` is the limit of this kind of file (a picture is measured after the agent resized
     * it), `highest` is the most any Bot accepts, which no setting raises.
     */
    scope?: 'file' | 'kind' | 'highest';
    setting?: string;
    /** `setting` as a sentence for people. */
    change?: string;
    /** The size limit and the setting as sentences, in that order; empty when the details carry neither. */
    sentences: string[];
}
export declare function describeBotFileLimits(details: unknown): BotFileLimits;
/** Why the Bot dropped a message, for the reasons that name something its sender can do; undefined for any other. */
export declare function describeBotDropReason(reason: unknown): string | undefined;
interface Attachment {
    type: 'image' | 'file';
    name: string;
    media_type: string;
    data: string;
}
interface FileIdentity {
    sha256: string;
    id?: string;
}
interface Upload {
    name: string;
    /** `Uint8Array<ArrayBuffer>`, in words that TypeScript before 5.7 reads too: this is in the published types. */
    bytes: Uint8Array & {
        readonly buffer: ArrayBuffer;
    };
    mediaType: string;
    idempotencyKey: string;
}
/**
 * The message body fields for `inputs`, uploading through `upload` what does not fit inside the message. Every input is
 * checked before the first upload. `identities` is what the message's receipt must name (matchesBotMessageFiles).
 */
export declare function prepareBotMessageFiles(inputs: readonly BotAskFile[], messageKey: string, upload: (file: Upload) => Promise<{
    id?: string;
    sha256?: string;
    state?: string;
} | undefined>): Promise<{
    body: {
        files?: {
            id: string;
        }[];
        attachments?: Attachment[];
    };
    identities: FileIdentity[];
}>;
/** Whether a receipt names the same files in the same order. */
export declare function matchesBotMessageFiles(received: readonly FileIdentity[] | undefined, expected: readonly FileIdentity[]): boolean;
export {};
