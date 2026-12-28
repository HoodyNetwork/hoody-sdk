import { attach } from '@ask/io';
import type { FileAt } from '../attach/links';
import { shrinkImage } from './files.shrink';
import { allowedFile, FILE_MAX, fileName, kindCap, messageFits, PIXEL_CAP, sentKind, type FileKind, type FileManifest, type FilePolicy, type InlineFile } from './files.logic';

/** large: over "Maximum file size", which can be raised; largeText: a text file over its kind cap that "Accept any file type
 *  from me" would send as another file; largeFixed: over a limit no setting lifts. */
export type FileRefusal = 'type' | 'kind' | 'disabled' | 'large' | 'largeText' | 'largeFixed' | 'image' | 'invalid' | 'count' | 'body' | 'read';
/** `at`: the computer it was read from. No message holds it: it is asked for the right to it before the file goes (add/useAdd.tsx). */
export type DraftFile = { id: string; kind: FileKind; wire: InlineFile; manifest: FileManifest; resized: boolean; at?: FileAt;
  /** The conversation it was chosen in, by its session ('' before its first message): it goes into no other. */
  session?: string };
export type FileRead = { file: DraftFile } | { reason: FileRefusal; name: string };

const png = 'image/png';
const jpeg = 'image/jpeg';
const gif = 'image/gif';
const extension = /\.([^.]+)$/u;
// The bytes decide, as the agent's sniff does (a name never makes text opaque): the HTML tags its sniff knows, XML, SVG
// and PDF. A script is text, also with a #! line. The agent sorts the examples of files.types.json the same way.
const opaqueText = /^\s*(?:%PDF-|<!-{2}|<\?xml|<(?:!doctype\s+html|html|head|body|script|iframe|style|svg|h1|div|font|table|a|title|b|br|p)(?=[\s/>]|$))/iu;

function csvOk(text: string): boolean {
  // Match quoted fields and record width. Blank lines carry no record.
  let width = 0;
  let fields = 1;
  let state: 'start' | 'bare' | 'quote' | 'end' = 'start';
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (state === 'quote') {
      if (c === undefined) return false;
      if (c === '"') state = 'end';
    } else if (state === 'end' && c === '"') {
      state = 'quote';
    } else if (c === ',') {
      fields++;
      state = 'start';
    } else if (c === '\n' || c === undefined || (c === '\r' && text[i + 1] === '\n')) {
      if (state !== 'start' || fields > 1) {
        if (width && fields !== width) return false;
        width = fields;
      }
      if (c === '\r') i++;
      fields = 1;
      state = 'start';
    } else if (c === '"' && state === 'start') {
      state = 'quote';
    } else {
      if (c === '"' || state === 'end') return false;
      state = 'bare';
    }
  }
  return width > 0;
}

function classify(bytes: Uint8Array, name: string): { kind: FileKind; media: InlineFile['media_type'] } | null {
  const media = attach.sniff(bytes);
  if (media === png || media === jpeg || media === gif) return { kind: 'image', media };
  const text = media ? null : attach.decodeText(bytes);
  if (text === null || opaqueText.test(text) || (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4)) {
    return { kind: 'other', media: 'application/octet-stream' };
  }
  const ext = extension.exec(name)?.[1]?.toLowerCase();
  if (ext === 'json') {
    try { JSON.parse(text); } catch { return null; }
    return { kind: 'json', media: 'application/json' };
  }
  if (ext === 'csv') return csvOk(text) ? { kind: 'csv', media: 'text/csv' } : null;
  if (ext === 'md') return { kind: 'markdown', media: 'text/markdown' };
  return { kind: 'text', media: 'text/plain' };
}

function gifIsStill(b: Uint8Array): boolean {
  let i = 13 + ((b[10]! & 0x80) ? 3 * (2 << (b[10]! & 7)) : 0);
  let frames = 0;
  while (i < b.length) {
    const tag = b[i++];
    if (tag === 0x3b) return frames === 1;
    if (tag === 0x2c) {
      if (++frames > 1 || i + 9 >= b.length) return false;
      const packed = b[i + 8]!;
      i += 10 + ((packed & 0x80) ? 3 * (2 << (packed & 7)) : 0);
    } else if (tag === 0x21) {
      i++;
    } else return false;
    while (i < b.length) {
      const length = b[i++]!;
      if (length === 0) break;
      i += length;
    }
  }
  return false;
}

function jpegSize(bytes: Uint8Array, view: DataView): [number, number] | null {
  let i = 2;
  while (i + 4 < bytes.length && bytes[i++] === 0xff) {
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++]!;
    if (i + 2 > bytes.length) return null;
    const n = view.getUint16(i);
    if (n < 2 || i + n > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && n >= 8) {
      return [view.getUint16(i + 5), view.getUint16(i + 3)];
    }
    i += n;
  }
  return null;
}

export function imageSize(bytes: Uint8Array<ArrayBuffer>, media: typeof png | typeof jpeg | typeof gif): [number, number] | null {
  if (!attach.headerOk(media, bytes)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (media === png && bytes.length >= 24) return [view.getUint32(16), view.getUint32(20)];
  if (media === gif && gifIsStill(bytes)) return [view.getUint16(6, true), view.getUint16(8, true)];
  return media === jpeg ? jpegSize(bytes, view) : null;
}

type Shrink = typeof shrinkImage;

const MiB = 1024 * 1024;
/** Which size refusal names what lifts it: the setting only when raising it (up to the agent's own caps) would. */
function tooLarge(kind: FileKind, size: number, policy: FilePolicy): FileRefusal {
  const text = kind !== 'image' && kind !== 'other';
  if (text && !policy.any_type_owner && size <= kindCap('other', policy)) return 'largeText';
  const top = kind === 'image' ? 4 * MiB : FILE_MAX;
  return policy.max_file_bytes < top && size <= top ? 'large' : 'largeFixed';
}

let sequence = 0;
export async function prepareFile(file: File, policy: FilePolicy, fallback: string, shrink: Shrink = shrinkImage): Promise<FileRead> {
  // The name as sent, trimmed after any cut: every manifest this makes can be read back after a lost answer.
  const cut = attach.safeName(file.name, fallback).trim();
  const name = fileName(cut) || cut === '.' || cut === '..' ? cut : fallback;
  const reject = (reason: FileRefusal): FileRead => ({ name, reason });
  if (!policy.accept_owner) return reject('disabled');
  if (name === '.' || name === '..') return reject('invalid');
  try {
    const head = attach.sniff(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    const image = head === png || head === jpeg || head === gif;
    if (!image && head && !policy.any_type_owner) return reject('type');
    // Bound the read before allocating. Larger images can be reduced after a bounded header check.
    if (image ? file.size > 64 * MiB : file.size > kindCap(policy.any_type_owner ? 'other' : 'text', policy)) {
      return reject(image ? 'largeFixed' : tooLarge(policy.any_type_owner ? 'other' : 'text', file.size, policy));
    }
    let bytes = new Uint8Array(await file.arrayBuffer());
    const type = classify(bytes, name);
    if (!type) return reject('invalid');
    // As the agent does: with any file type on, a text file over its kind cap goes out as another file.
    const kind = sentKind(type.kind, bytes.length, policy);
    if (!allowedFile(kind, policy)) return reject(kind === 'other' ? 'type' : 'kind');
    const cap = kindCap(kind, policy);
    let media: InlineFile['media_type'] = kind === 'other' ? 'application/octet-stream' : type.media;
    let resized = false;
    if (media === png || media === jpeg || media === gif) {
      const size = imageSize(bytes, media);
      if (!size || Math.min(...size) < 1 || size[0] * size[1] > PIXEL_CAP) return reject('image');
      // A picture over its cap must be made smaller; a large side is made smaller where this Hub can (the agent takes it
      // as it is within its byte and pixel caps, so a Hub that cannot shrink sends it unchanged).
      if (bytes.length > cap || Math.max(...size) > attach.SHRINK_SIDE) {
        const smaller = await shrink(bytes, media, cap);
        if (smaller) {
          bytes = new Uint8Array(await smaller.arrayBuffer());
          const next = attach.sniff(bytes);
          if (next !== png && next !== jpeg && next !== gif) return reject('image');
          const smallerSize = imageSize(bytes, next);
          if (!smallerSize || Math.min(...smallerSize) < 1 || Math.max(...smallerSize) > attach.SHRINK_SIDE) return reject('image');
          media = next;
          resized = true;
        }
      }
    }
    if (bytes.length > cap) return reject(tooLarge(kind, bytes.length, policy));
    const data = attach.base64(bytes);
    const wire: InlineFile = { type: kind === 'image' ? 'image' : 'file', media_type: media, name, data };
    if (!messageFits('', [wire])) return reject('body');
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const sha256 = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
    return { file: { id: String(++sequence), kind, wire, resized, manifest: { name, size: bytes.length, sha256, ...(kind === 'image' ? { image: true as const } : {}) } } };
  } catch {
    return reject('read');
  }
}
