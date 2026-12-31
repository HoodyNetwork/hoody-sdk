import { attach, picture } from '@ask/io';
import type { FileAt } from '../attach/links';
import { shrinkImage } from './files.shrink';
import { allowedFile, attachmentBytes, FILE_MAX, fileName, kindCap, knowsPdf, messageFits, messageFitsBytes, PIXEL_CAP, takesWebp, sentKind, type FileKind, type FileManifest, type FilePolicy, type InlineFile } from './files.logic';

/** large: over "Maximum file size", which can be raised; largeText: a text file over its kind cap that "Accept any file type
 *  from me" would send as another file; largeFixed: over a limit no setting lifts; undrawn: a picture this browser cannot open, of a kind
 *  the Bot is not shown; sound, video, office: a file the Bot gets nothing from yet, whatever the settings. */
export type FileRefusal = picture.Unread | 'type' | 'kind' | 'disabled' | 'large' | 'largeText' | 'largeFixed' | 'image' | 'undrawn' | 'invalid' | 'count' | 'body' | 'read';
interface Sent { wire: InlineFile; manifest: FileManifest }
/** `at`: the computer it was read from. No message holds it: it is asked for the right to it before the file goes (add/useAdd.tsx). */
export type DraftFile = Sent & { id: string; kind: FileKind; resized: boolean; at?: FileAt;
  /** `wire` is a picture drawn from the chosen file, of a kind the Bot cannot be shown. `whole`: that file itself, unchanged, for work on
   *  it; it goes along where the message has room (`goingOf`). null: the Bot takes no such file, so only the picture goes. */
  drawn?: { name: string; size: number; whole: Sent | null };
  /** A picture that goes as a file only: this browser could not draw it. */
  unseen?: true;
  /** It goes as a file for work on it, and the Bot can't listen to it, watch it or read it. */
  unread?: picture.Unread;
  /** The conversation it was chosen in, by its session ('' before its first message): it goes into no other. */
  session?: string };
export type FileRead = { file: DraftFile } | { reason: FileRefusal; name: string };

const png = 'image/png';
const jpeg = 'image/jpeg';
const gif = 'image/gif';
const extension = /\.([^.]+)$/u;
const pdfHeader = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d; // %PDF-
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
  if (pdfHeader(bytes)) return { kind: 'pdf', media: 'application/pdf' };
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
  if (media === gif && picture.gifIsStill(bytes)) return [view.getUint16(6, true), view.getUint16(8, true)];
  return media === jpeg ? jpegSize(bytes, view) : null;
}

type Shrink = typeof shrinkImage;

const MiB = 1024 * 1024;
/** Which size refusal names what lifts it: the setting only when raising it (up to the agent's own caps) would. */
function tooLarge(kind: FileKind, size: number, policy: FilePolicy): FileRefusal {
  const text = kind !== 'image' && kind !== 'other' && kind !== 'pdf';
  if (text && !policy.any_type_owner && size <= kindCap('other', policy)) return 'largeText';
  const top = kind === 'image' ? 4 * MiB : FILE_MAX;
  return policy.max_file_bytes < top && size <= top ? 'large' : 'largeFixed';
}

async function sentOf(kind: FileKind, media: InlineFile['media_type'], name: string, bytes: Uint8Array<ArrayBuffer>): Promise<Sent> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const sha256 = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    wire: { type: kind === 'image' ? 'image' : 'file', media_type: media, name, data: attach.base64(bytes) },
    manifest: { name, size: bytes.length, sha256, ...(kind === 'image' ? { image: true as const } : {}) },
  };
}

let sequence = 0;
/** `apart`: it goes up by itself (data.ts uploadBotFile), so the room of one message is no bound for it. */
export async function prepareFile(file: File, policy: FilePolicy, fallback: string, shrink: Shrink = shrinkImage, apart = false, draw: picture.Draw = picture.drawPicture): Promise<FileRead> {
  // The name as sent, trimmed after any cut: every manifest this makes can be read back after a lost answer.
  const cut = attach.safeName(file.name, fallback).trim();
  const name = fileName(cut) || cut === '.' || cut === '..' ? cut : fallback;
  const reject = (reason: FileRefusal): FileRead => ({ name, reason });
  if (!policy.accept_owner) return reject('disabled');
  if (name === '.' || name === '..') return reject('invalid');
  try {
    const header = new Uint8Array(await file.slice(0, picture.ODD_HEAD).arrayBuffer());
    const head = attach.sniff(header);
    const image = head === png || head === jpeg || head === gif;
    const odd = allowedFile('image', policy) ? picture.oddPicture(header, file.type) : null;
    const fits = async (sent: Sent, more: Partial<DraftFile>): Promise<FileRead> => !apart && !messageFits('', [sent.wire]) ? reject('body')
      : { file: { id: String(++sequence), kind: 'image', ...sent, resized: false, ...more } };
    /** The picture drawn from the file, with the file itself beside it where the Bot takes any type. */
    const drawn = async (of: picture.Oddity | 'gif'): Promise<FileRead | null> => {
      const got = await draw(file, of, kindCap('image', policy));
      if (!got) return null;
      const whole = of !== 'gif' && !apart && policy.any_type_owner && file.size <= kindCap('other', policy)
        ? await sentOf('other', 'application/octet-stream', name, new Uint8Array(await file.arrayBuffer())) : null;
      return fits(await sentOf('image', got.media, picture.drawnName(name, got.media), got.bytes), { drawn: { name, size: file.size, whole } });
    };
    if (odd) {
      if (file.size > 64 * MiB) return reject('largeFixed');
      if (odd === 'webp' && takesWebp(policy) && !picture.webpMoves(header) && file.size <= kindCap('image', policy)) {
        return await fits(await sentOf('image', 'image/webp', name, new Uint8Array(await file.arrayBuffer())), {});
      }
      const got = await drawn(odd);
      if (got) return got;
      if (!policy.any_type_owner) return reject('undrawn');
    }
    const unread = picture.unreadKind(header, name, file.type);
    if (unread && !policy.any_type_owner) return reject(unread);
    if (!image && head && !policy.any_type_owner) return reject('type');
    // Bound the read before allocating. Larger images can be reduced after a bounded header check.
    const pdf = pdfHeader(header) && knowsPdf(policy);
    if (pdf && !allowedFile('pdf', policy)) return reject('kind');
    const kindBeforeRead = pdf ? 'pdf' : policy.any_type_owner ? 'other' : 'text';
    if (image ? file.size > 64 * MiB : file.size > kindCap(kindBeforeRead, policy)) {
      return reject(image ? 'largeFixed' : tooLarge(kindBeforeRead, file.size, policy));
    }
    let bytes = new Uint8Array(await file.arrayBuffer());
    // A recording is one by its first bytes, also where the rest could be read as text.
    const type = unread ? { kind: 'other' as const, media: 'application/octet-stream' as const } : classify(bytes, name);
    if (!type) return reject('invalid');
    const kind = sentKind(type.kind, bytes.length, policy);
    if (!allowedFile(kind, policy)) return reject(kind === 'other' ? 'type' : 'kind');
    const cap = kindCap(kind, policy);
    let media: InlineFile['media_type'] = kind === 'other' ? 'application/octet-stream' : type.media;
    let resized = false;
    if (media === png || media === jpeg || media === gif) {
      const size = imageSize(bytes, media);
      if (!size && media === gif) return await drawn('gif') ?? reject('image');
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
    return await fits(await sentOf(kind, media, name, bytes), { kind, resized, ...(odd ? { unseen: true as const } : {}), ...(unread ? { unread } : {}) });
  } catch {
    return reject('read');
  }
}

/** What a message takes of the files in its box: each one, and then the files behind the drawn pictures, as many as still have room beside
 *  the others and the words. `key` names the files alone: which originals fit changes nothing about what the person chose. */
export function goingOf(files: readonly DraftFile[], words: string, room: number): { wires: readonly InlineFile[]; manifest: readonly FileManifest[]; key: string } {
  const sent: Sent[] = files.map((f) => ({ wire: f.wire, manifest: f.manifest }));
  // Asked on every keystroke: the megabytes of base64 are counted by their length, never written out.
  const weigh = (w: InlineFile): number => attachmentBytes([{ ...w, data: '' }]) + w.data.length;
  let bytes = sent.reduce((n, x) => n + weigh(x.wire), 0);
  for (const f of files) {
    const whole = f.drawn?.whole;
    if (!whole || sent.length >= room || !messageFitsBytes(words, bytes + weigh(whole.wire))) continue;
    sent.push(whole);
    bytes += weigh(whole.wire);
  }
  return { wires: sent.map((x) => x.wire), manifest: sent.map((x) => x.manifest), key: files.map((f) => `${f.manifest.sha256} ${f.manifest.name}`).join('\n') };
}
