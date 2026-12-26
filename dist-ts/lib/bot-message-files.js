/**
 * Local files for a message to a Bot: what `box.agent.bots.ask(..., { files })` and `hoody agent bots messages send
 * --file` share. Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * Files go inside the message while they fit under the agent's request limit. The rest are uploaded first, each under
 * a key made from the message's key, so a message sent again under its key never stores a file twice.
 */
export const BOT_MESSAGE_MAX_FILES = 4;
/** The agent reads an upload for up to 60 seconds; the client waits a little longer for its answer. */
export const BOT_FILE_TIMEOUT_MS = 65_000;
/** The agent takes no larger `max_file_bytes`, so at this limit its setting cannot be raised. */
const HIGHEST_FILE_LIMIT = 10 * 1024 * 1024;
/** Leaves room for the text and the JSON around it under the agent's 8 MiB request limit. */
const INLINE_BUDGET = 7.5 * 1024 * 1024;
/** What a file declares when its caller named no media type: the agent decides from the bytes. */
const UNDECLARED_MEDIA_TYPE = 'application/octet-stream';
const TOKEN = "[!#$%&'*+.^_`|~0-9A-Za-z-]+";
/** `type/subtype` with optional `; name=value` parameters, the form the agent parses. */
const MEDIA_TYPE = new RegExp(`^${TOKEN}/${TOKEN}(?:\\s*;\\s*${TOKEN}=(?:${TOKEN}|"[^"\\\\\\r\\n]*"))*$`);
function declaredMediaType(mediaType) {
    if (mediaType === undefined)
        return UNDECLARED_MEDIA_TYPE;
    if (typeof mediaType !== 'string' || mediaType.length > 255 || !MEDIA_TYPE.test(mediaType.trim())) {
        throw new TypeError('A Bot file mediaType must be a media type such as image/png. Leave it out to let the agent read the type from the bytes.');
    }
    return mediaType.trim();
}
/** The Bot Files settings a refusal can name (`details.switch`), in the words of the Bot's Files settings. */
const FILE_SETTINGS = {
    accept_owner: '"accept files from me"',
    allowed_kinds: 'the allowed file kinds',
    any_type_owner: '"accept any file type from me"',
    max_disk_bytes: 'the file storage limit',
    max_file_bytes: 'the maximum file size',
    max_files_per_message: 'the number of files per message',
};
const SETTING_NAME = /^[a-z][a-z0-9_]{0,63}$/;
/** A byte count for people: whole MiB or KiB when exact, else bytes. */
export function formatBotFileBytes(bytes) {
    if (bytes >= 1024 * 1024 && bytes % (1024 * 1024) === 0)
        return `${bytes / (1024 * 1024)} MiB`;
    if (bytes >= 1024 && bytes % 1024 === 0)
        return `${bytes / 1024} KiB`;
    return `${bytes} byte${bytes === 1 ? '' : 's'}`;
}
export function describeBotFileLimits(details) {
    const d = details !== null && typeof details === 'object' && !Array.isArray(details) ? details : {};
    const out = { sentences: [] };
    if (typeof d.max_bytes === 'number' && Number.isSafeInteger(d.max_bytes) && d.max_bytes > 0) {
        out.maxBytes = d.max_bytes;
        out.scope = d.switch === 'any_type_owner' ? 'kind' : d.switch === 'max_file_bytes' && d.max_bytes >= HIGHEST_FILE_LIMIT ? 'highest' : 'file';
        const size = formatBotFileBytes(d.max_bytes);
        out.sentences.push(out.scope === 'kind' ? `The limit for this kind of file is ${size}.`
            : out.scope === 'highest' ? `The limit is ${size}, the most a Bot accepts.` : `The limit is ${size}.`);
    }
    if (out.scope !== 'highest' && typeof d.switch === 'string' && SETTING_NAME.test(d.switch)) {
        out.setting = d.switch;
        out.change = `The Bot's owner can change ${FILE_SETTINGS[d.switch] ?? `the "${d.switch}" setting`} in the Bot's Files settings.`;
        out.sentences.push(out.change);
    }
    return out;
}
/** Why the Bot dropped a message, for the reasons that name something its sender can do; undefined for any other. */
export function describeBotDropReason(reason) {
    switch (reason) {
        case 'access_revoked': return 'its sender may no longer write to this Bot';
        case 'file_unavailable': return "the Bot could not prepare this message's files; the Bot's log says why";
        case 'file_busy': return 'one of its files is used by too many waiting messages or tasks; wait for them to finish or upload the file again';
        case 'file_too_large': return "its pictures are too large together for this Bot's agent; send fewer or smaller pictures";
        default: return undefined;
    }
}
function base64(bytes) {
    const chunkSize = 24 * 1024; // a multiple of 3: the parts join without padding between them
    let result = '';
    for (let start = 0; start < bytes.length; start += chunkSize) {
        result += btoa(String.fromCharCode(...bytes.subarray(start, start + chunkSize)));
    }
    return result;
}
async function sha256(bytes) {
    // A browser has it on https pages and localhost only.
    const subtle = globalThis.crypto?.subtle;
    if (subtle === undefined)
        throw new Error('Files for a Bot need Web Crypto: open this page over https.');
    const digest = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
/**
 * The message body fields for `inputs`, uploading through `upload` what does not fit inside the message. Every input is
 * checked before the first upload. `identities` is what the message's receipt must name (matchesBotMessageFiles).
 */
export async function prepareBotMessageFiles(inputs, messageKey, upload) {
    if (inputs.length > BOT_MESSAGE_MAX_FILES)
        throw new Error(`Attach at most ${BOT_MESSAGE_MAX_FILES} files to a Bot message.`);
    if (!/^[\x21-\x7e]{1,255}$/.test(messageKey) || /^(compat|chan):/.test(messageKey)) {
        throw Object.assign(new Error('Use a valid idempotency key before attaching Bot files.'), { code: 'INVALID_IDEMPOTENCY_KEY' });
    }
    const files = await Promise.all(inputs.map(async ({ name, data, mediaType }) => {
        if (typeof name !== 'string' || name.trim() === '' || Array.from(name).length > 255) {
            throw new Error('A Bot file needs a name of 1 to 255 characters.');
        }
        const blob = data instanceof Blob;
        if (!blob && !(data instanceof Uint8Array))
            throw new TypeError('Bot file data must be a Uint8Array or Blob.');
        const type = declaredMediaType(mediaType);
        const bytes = blob ? new Uint8Array(await data.arrayBuffer()) : new Uint8Array(data);
        const attachment = { type: type.toLowerCase().startsWith('image/') ? 'image' : 'file', name, media_type: type };
        const inlineSize = new TextEncoder().encode(JSON.stringify({ ...attachment, data: '' })).length + 4 * Math.ceil(bytes.length / 3) + 1;
        return { name, bytes, type, attachment, inlineSize, sha256: await sha256(bytes) };
    }));
    // The agent puts uploaded files before the ones inside the message. Keep the last ones that fit inside and upload
    // the ones before them, so the Bot receives the files in the caller's order.
    let firstInline = files.length;
    let remaining = INLINE_BUDGET;
    while (firstInline > 0 && files[firstInline - 1].inlineSize <= remaining) {
        remaining -= files[--firstInline].inlineSize;
    }
    const refs = [];
    const attachments = [];
    const identities = [];
    for (const [index, file] of files.entries()) {
        if (index >= firstInline) {
            attachments.push({ ...file.attachment, data: base64(file.bytes) });
            identities.push({ sha256: file.sha256 });
            continue;
        }
        const key = await sha256(new TextEncoder().encode(JSON.stringify([messageKey, index])));
        const stored = await upload({ name: file.name, bytes: file.bytes, mediaType: file.type, idempotencyKey: `bot-file-${key}` });
        // Asked again under the same key after the stored file was deleted or expired: the agent names the file without its
        // digest. A message it already took is still answered by its key, so the message request decides.
        const gone = stored?.sha256 === undefined && (stored?.state === 'deleted' || stored?.state === 'expired');
        if (!stored?.id || (!gone && stored.sha256 !== file.sha256))
            throw new Error(`The uploaded file "${file.name}" could not be verified. The message was not sent.`);
        refs.push({ id: stored.id });
        identities.push({ id: stored.id, sha256: file.sha256 });
    }
    return { body: { ...(refs.length ? { files: refs } : {}), ...(attachments.length ? { attachments } : {}) }, identities };
}
/** Whether a receipt names the same files in the same order. */
export function matchesBotMessageFiles(received, expected) {
    return received?.length === expected.length && expected.every((file, index) => {
        const actual = received[index];
        return actual?.sha256 === file.sha256 && (file.id === undefined || actual.id === file.id);
    });
}
