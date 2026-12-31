import { attach, picture } from '@ask/io';

const MiB = 1024 * 1024;
export const FILE_KINDS = ['image', 'text', 'markdown', 'csv', 'json', 'pdf', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const OWNER_KINDS = FILE_KINDS.slice(0, -1) as Exclude<FileKind, 'other'>[];
const STATES = ['staged', 'bound', 'produced', 'released', 'archived', 'expired', 'deleted'] as const;
export type FileState = (typeof STATES)[number];
export const FILE_COUNT = 4;
export const PIXEL_CAP = 24_000_000;
export const FILE_MAX = 10 * MiB;
/** The agent's cap on max_disk_bytes. */
export const DISK_MAX = 256 * MiB;
const FILE_ID = /^bf_[0-9A-HJKMNP-TV-Z]{16}$/;
const REF = /^f[1-9][0-9]*$/;
const SHA = /^[0-9a-f]{64}$/;
const NAME = /^[^/\\\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+$/u;
const IMAGE_MEDIA = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
type ImageMedia = (typeof IMAGE_MEDIA)[number];
const MEDIA = {
  text: 'text/plain', markdown: 'text/markdown', csv: 'text/csv', json: 'application/json', pdf: 'application/pdf', other: 'application/octet-stream',
} as const;
type FileMedia = ImageMedia | (typeof MEDIA)[keyof typeof MEDIA];

export interface FilePolicy {
  accept_owner: boolean;
  allowed_kinds: readonly string[];
  readonly supported_kinds?: readonly string[];
  /** The picture types this Bot's agent shows its model, where it says so. An agent that does not knows PNG, JPEG and GIF. */
  readonly image_types?: readonly string[];
  any_type_owner: boolean;
  max_file_bytes: number;
  max_files_per_message: number;
  retention_days: number;
  max_disk_bytes: number;
  vision_fallback: 'agent' | 'say';
}

export interface FileUsage {
  day: string;
  filesToday: number;
  bytesToday: number;
  diskBytes: number;
  diskMaxBytes: number;
  visionTurnsToday: number;
}

export interface BotFileRef {
  id: string;
  ref: string;
  name: string;
  kind: FileKind;
  media: FileMedia;
  state: FileState;
  size?: number;
  width?: number;
  height?: number;
}

export interface FileManifest {
  name: string;
  size: number;
  sha256: string;
  /** A picture: a held send draws its chip as one. */
  image?: true;
}

export interface InlineFile {
  type: 'image' | 'file';
  media_type: FileMedia;
  name: string;
  data: string;
}

export const objectOf = (v: unknown): Record<string, unknown> | undefined =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : undefined;
const int = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const inList = <T extends string>(values: readonly T[], v: unknown): v is T => values.some((x) => x === v);
const fileId = (v: unknown): v is string => typeof v === 'string' && FILE_ID.test(v);
/** A file name a held manifest can read back (manifestOf) and the agent keeps. */
export const fileName = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() === v && v !== '.' && v !== '..' && [...v].length <= 255 && NAME.test(v);
const digest = (v: unknown): v is string => typeof v === 'string' && SHA.test(v);

// A newer agent can name kinds this Hub cannot send yet.
const validKinds = (v: unknown): v is string[] => Array.isArray(v) &&
  v.every((kind) => typeof kind === 'string' && kind.length <= 64 && kind.trim() !== '') && new Set(v).size === v.length;

/** The numbers of a policy that a person sets, and the agent's own caps: it refuses a save above them. */
export const FILE_LIMITS = { max_file_bytes: FILE_MAX, max_files_per_message: FILE_COUNT, retention_days: 90, max_disk_bytes: DISK_MAX } as const;
/** Whether every number is one the agent takes. One outside stays in its field as typed, and Save waits. */
export const fileLimitsFit = (p: Pick<FilePolicy, keyof typeof FILE_LIMITS>): boolean =>
  (Object.keys(FILE_LIMITS) as (keyof typeof FILE_LIMITS)[]).every((key) => int(p[key], 1, FILE_LIMITS[key]));

export function filePolicyOf(raw: unknown): FilePolicy | undefined {
  const b = objectOf(raw);
  if (!b) return undefined;
  const { accept_owner, allowed_kinds, supported_kinds, image_types, any_type_owner, max_file_bytes, max_files_per_message, retention_days, max_disk_bytes, vision_fallback } = b;
  if (typeof accept_owner !== 'boolean' || typeof any_type_owner !== 'boolean' ||
    !validKinds(allowed_kinds) ||
    !int(max_file_bytes, 1) || !int(max_files_per_message, 1, FILE_COUNT) || !int(retention_days, 1, 90) || !int(max_disk_bytes, 1) ||
    (vision_fallback !== 'agent' && vision_fallback !== 'say')) return undefined;
  // supported_kinds is only read: one that cannot be read counts as missing and never takes the settings away.
  return { accept_owner, allowed_kinds, ...(validKinds(supported_kinds) ? { supported_kinds } : {}), ...(validKinds(image_types) ? { image_types } : {}), any_type_owner, max_file_bytes, max_files_per_message, retention_days, max_disk_bytes, vision_fallback };
}

export function fileUsageOf(raw: unknown): FileUsage | undefined {
  const b = objectOf(raw);
  if (!b) return undefined;
  const { day, files_today, bytes_today, disk_bytes, disk_max_bytes, vision_turns_today } = b;
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day || !int(files_today) || !int(bytes_today) || !int(disk_bytes) ||
    !int(disk_max_bytes, 1) || !int(vision_turns_today)) return undefined;
  return { day, filesToday: files_today, bytesToday: bytes_today, diskBytes: disk_bytes, diskMaxBytes: disk_max_bytes, visionTurnsToday: vision_turns_today };
}

export const fileGone = (state: FileState): boolean => state === 'expired' || state === 'deleted';

export function fileRefOf(raw: unknown): BotFileRef | null {
  const b = objectOf(raw);
  if (!b) return null;
  const { id, ref, name, media_type: media, kind, size, width, height, state } = b;
  if (!fileId(id) || typeof ref !== 'string' || !REF.test(ref) || !fileName(name) || !inList(STATES, state)) return null;
  if (typeof kind !== 'string' || !kind.trim() || typeof media !== 'string' || !media.trim()) return null;
  const gone = fileGone(state);
  if (size === undefined ? !gone : !int(size)) return null;
  if (width !== undefined || height !== undefined) {
    if ((kind !== 'image' && inList(FILE_KINDS, kind)) || !int(width, 1, PIXEL_CAP) || !int(height, 1, PIXEL_CAP) || width * height > PIXEL_CAP) return null;
  }
  // Keep unfamiliar files as downloads. Only a recognised picture gets a preview.
  if (!inList(FILE_KINDS, kind) || (kind === 'image' ? !inList(IMAGE_MEDIA, media) : media !== MEDIA[kind])) {
    return { id, ref, name, media: MEDIA.other, kind: 'other', state, size: size as number | undefined };
  }
  return { id, ref, name, media: media as FileMedia, kind, state, size: size as number | undefined, width: width as number | undefined, height: height as number | undefined };
}

/** A message's files as one card each: a picture the Hub drew from a file that went along belongs to that file (`seen`). */
export function cardsOf(files: readonly BotFileRef[]): readonly { file: BotFileRef; seen?: BotFileRef }[] {
  const drawn = new Map<string, BotFileRef>();
  for (const f of files) {
    const of = f.kind === 'image' ? picture.drawnFrom(f.name) : null;
    const whole = of === null ? undefined : files.find((x) => x.kind === 'other' && x.name === of && (!fileGone(x.state) || fileGone(f.state)));
    if (whole && !drawn.has(whole.id)) drawn.set(whole.id, f);
  }
  const hidden = new Set([...drawn.values()].map((f) => f.id));
  return files.filter((f) => !hidden.has(f.id)).map((file) => { const seen = drawn.get(file.id); return seen ? { file, seen } : { file }; });
}

/** undefined represents an omitted optional list. null means the list is unreadable in its entirety. */
export function fileRefsOf(raw: unknown, max = Infinity): readonly BotFileRef[] | null | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > max) return null;
  const ids = new Set<string>();
  const refs = new Set<string>();
  const files: BotFileRef[] = [];
  for (const item of raw) {
    const file = fileRefOf(item);
    if (!file || ids.has(file.id) || refs.has(file.ref)) return null;
    ids.add(file.id);
    refs.add(file.ref);
    files.push(file);
  }
  return files;
}

export function manifestOf(raw: unknown): readonly FileManifest[] | null {
  if (!Array.isArray(raw) || raw.length > FILE_COUNT) return null;
  const result: FileManifest[] = [];
  for (const item of raw) {
    const f = objectOf(item);
    if (!f || !fileName(f.name) || !int(f.size) || !digest(f.sha256) || (f.image !== undefined && f.image !== true)) return null;
    result.push({ name: f.name, size: f.size, sha256: f.sha256, ...(f.image === true ? { image: true as const } : {}) });
  }
  return result;
}

export function receiptMatches(raw: unknown, manifest: readonly FileManifest[]): boolean {
  if (raw === undefined) return manifest.length === 0;
  if (!Array.isArray(raw) || raw.length !== manifest.length) return false;
  const ids = new Set<string>();
  return raw.every((item, i) => {
    const f = objectOf(item);
    if (!f || !fileId(f.id) || ids.has(f.id) || !digest(f.sha256) || f.sha256 !== manifest[i]?.sha256) return false;
    ids.add(f.id);
    return true;
  });
}

export function kindCap(kind: FileKind, policy: FilePolicy): number {
  return Math.min(policy.max_file_bytes, kind === 'image' ? 4 * MiB : kind === 'other' || kind === 'pdf' ? FILE_MAX : MiB);
}

/** The largest file one chat message holds: its bytes go as base64, four for every three, beside a little JSON. */
export const MESSAGE_FILE_MAX = Math.floor((attach.BODY_BYTES - 1024) * 3 / 4);

/** Whether the Bot's agent knows PDF as a kind of its own. It then goes by the bytes and asks for that kind, also under
 *  "Accept any file type"; an older agent takes a PDF only as any other file. */
export const knowsPdf = (policy: FilePolicy): boolean => policy.supported_kinds?.includes('pdf') === true;

/** Whether the Bot's agent shows its model a WebP itself; for an older one the Hub draws a picture of it. */
export const takesWebp = (policy: FilePolicy): boolean => policy.image_types?.includes('image/webp') === true;

/** The kind the file goes out as. A PDF the owner turned off stays a PDF, so its refusal names the switch that lifts it.
 *  Text over its own cap goes as any other file, where the owner accepts those. */
export function sentKind(kind: FileKind, size: number, policy: FilePolicy): FileKind {
  if (kind === 'pdf') return knowsPdf(policy) ? kind : 'other';
  return kind !== 'image' && kind !== 'other' && policy.any_type_owner && size > kindCap(kind, policy) && size <= kindCap('other', policy) ? 'other' : kind;
}

export function allowedFile(kind: FileKind, policy: FilePolicy): boolean {
  if (!policy.accept_owner) return false;
  if (kind === 'other') return policy.any_type_owner;
  if (kind === 'pdf' && !knowsPdf(policy)) return false;
  return inList(OWNER_KINDS, kind) && policy.allowed_kinds.includes(kind);
}

export function messageFits(text: string, attachments: readonly InlineFile[]): boolean {
  return messageFitsBytes(text, attachmentBytes(attachments));
}

/** The UTF-8 bytes the attachments take in a message body (`JSON.stringify(attachments)`): megabytes of base64, so a
 *  composer works it out once per set of files, not on every keystroke (messageFitsBytes). */
export function attachmentBytes(attachments: readonly InlineFile[]): number {
  return new TextEncoder().encode(JSON.stringify(attachments)).length;
}

/** messageFits with the attachments' bytes known (attachmentBytes): the body `{"text":…,"attachments":…}` is its parts
 *  joined, and JSON.stringify never leaves a lone surrogate, so its bytes are the sum of the parts' bytes. */
export function messageFitsBytes(text: string, attachmentsBytes: number): boolean {
  return new TextEncoder().encode(`{"text":${JSON.stringify(text)},"attachments":`).length + attachmentsBytes + 1 <= attach.BODY_BYTES;
}

/** Whether the Bot's current conversation can take files: 'off' when it started before its lead had file tools (a restart
 *  turns them on). */
export type LeadFiles = 'on' | 'off';

/**
 * The Bot's own session read (GET /sessions/{id}): `started.bot_file_tools`. Only the Bot's own, attached session counts
 * (the id asked for, opened by this Bot and uid, no delegate `ref`); its start parameters must be an object, where an omitted
 * field means the lead has no file tools. null when the read cannot say: another session, not attached, no start parameters,
 * or a field of the wrong type. With `expect.realm`, an origin realm that is given must be that realm (a malformed or another
 * realm cannot say).
 */
export function leadFilesOf(raw: unknown, expect: { sessionId: string; botId: string; uid: string; realm?: string }): LeadFiles | null {
  const b = objectOf(raw);
  const session = objectOf(b?.session);
  const origin = objectOf(session?.origin);
  const started = objectOf(b?.started);
  if (!session || session.id !== expect.sessionId || !origin || origin.kind !== 'bot' || origin.bot_id !== expect.botId ||
    origin.bot_uid !== expect.uid || origin.ref !== undefined || b?.attached !== true || !started) return null;
  if (expect.realm !== undefined && origin.realm !== undefined && origin.realm !== expect.realm) return null;
  const tools = started.bot_file_tools;
  if (tools === true) return 'on';
  return tools === undefined || tools === false ? 'off' : null;
}

/** The owner settings a file refusal may name as the one that lifts it (`details.switch`). */
export type FileSwitch = 'allowed_kinds' | 'any_type_owner' | 'max_file_bytes' | 'max_disk_bytes';
/** Each refusal code with its status and the switches it may name. */
const FILE_REFUSALS = {
  files_not_accepted: { status: 415, switches: [] },
  file_type_refused: { status: 415, switches: ['allowed_kinds', 'any_type_owner'] },
  // any_type_owner: a text file over its kind cap that the other-file cap would take.
  file_too_large: { status: 413, switches: ['max_file_bytes', 'any_type_owner'] },
  bot_files_full: { status: 507, switches: ['max_disk_bytes'] },
  file_invalid: { status: 422, switches: [] },
  // A file attached to too many pending messages or tasks: no setting lifts it.
  file_busy: { status: 409, switches: [] },
} as const satisfies Record<string, { status: number; switches: readonly FileSwitch[] }>;
export type FileRefusalCode = keyof typeof FILE_REFUSALS;
export interface FileRefusalRead {
  code: FileRefusalCode;
  switch?: FileSwitch;
  /** file_too_large: the byte limit the file went over. Absent: the pictures are too large together for the Bot's agent,
   *  which no setting lifts (no switch then either). */
  maxBytes?: number;
}

/**
 * A refused message with files: the code, its status and the kept details (switch, max_bytes). null for any other refusal,
 * a status that does not fit the code, a switch the code cannot name, a switch on a file_too_large without its limit, or a
 * field of the wrong type.
 */
export function fileRefusalOf(code: unknown, status: unknown, details: unknown): FileRefusalRead | null {
  if (typeof code !== 'string' || !Object.prototype.hasOwnProperty.call(FILE_REFUSALS, code)) return null;
  const rule = FILE_REFUSALS[code as FileRefusalCode];
  if (status !== rule.status) return null;
  const d = details === undefined ? {} : objectOf(details);
  if (!d) return null;
  const sw = d.switch;
  if (sw !== undefined && !(rule.switches as readonly string[]).includes(sw as string)) return null;
  const max = d.max_bytes;
  if (code === 'file_too_large' ? (max === undefined ? sw !== undefined : !int(max, 1)) : max !== undefined) return null;
  return { code: code as FileRefusalCode, ...(sw !== undefined ? { switch: sw as FileSwitch } : {}), ...(max !== undefined ? { maxBytes: max as number } : {}) };
}

export const FILE_SETTING_KEYS = ['accept_owner', 'allowed_kinds', 'any_type_owner', 'max_file_bytes', 'max_files_per_message', 'retention_days', 'max_disk_bytes', 'vision_fallback'] as const;
export type FilePolicyPatch = Partial<Pick<FilePolicy, (typeof FILE_SETTING_KEYS)[number]>>;
const sameSetting = (a: FilePolicy[keyof FilePolicy], b: unknown): boolean =>
  Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x) => b.includes(x)) : a === b;

export function filePolicyPatch(draft: FilePolicy | undefined, base: FilePolicy | undefined): FilePolicyPatch | undefined {
  if (!draft || !base) return undefined;
  const changed = FILE_SETTING_KEYS.filter((key) => !sameSetting(draft[key], base[key]));
  const patch = Object.fromEntries(changed.map((key) => [key, draft[key]])) as FilePolicyPatch;
  // An agent that does not know PDF refuses the entire PATCH while PDF is on the list: from a draft that outlived the agent
  // that offered it, or saved there before the computer went back to an older agent. Any save then takes it off.
  const kinds = patch.allowed_kinds ?? base.allowed_kinds;
  if (changed.length > 0 && !knowsPdf(base) && kinds.includes('pdf')) {
    patch.allowed_kinds = kinds.filter((kind) => kind !== 'pdf');
    if (sameSetting(patch.allowed_kinds, base.allowed_kinds)) delete patch.allowed_kinds;
  }
  return Object.keys(patch).length ? patch : undefined;
}

export function filePolicyKept(policy: FilePolicy | undefined, patch: Record<string, unknown> | FilePolicyPatch): boolean {
  return policy !== undefined && Object.keys(patch).length > 0 &&
    Object.entries(patch).every(([key, value]) => inList(FILE_SETTING_KEYS, key) && sameSetting(policy[key], value));
}
