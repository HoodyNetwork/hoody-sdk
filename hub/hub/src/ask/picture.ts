// picture.ts: a picture of a kind a model cannot be shown, drawn by the browser as one it can (PNG or JPEG). One way for every message
// box: the agent chats (attachio.ts) and the Bots' (pages/bots/files.read.ts). What goes with it (the file itself) is the box's to say.
import { hostEnv } from '@core';
import { shrinkSize, sniff } from './attach';

export type Oddity = 'webp' | 'bmp' | 'avif' | 'heic' | 'svg' | 'other';
export interface Drawn { bytes: Uint8Array<ArrayBuffer>; media: 'image/png' | 'image/jpeg' }
/** Draws it with its long side at most 2560 and at most `max` bytes; null when this browser cannot open it, or nothing that small comes of it. */
export type Draw = (file: Blob, odd: Oddity | 'gif', max: number) => Promise<Drawn | null>;

/** As much of a file as `oddPicture` looks at. */
export const ODD_HEAD = 1024;
const TRIES = 4;
/** A drawing in lines has no size of its own that counts: small ones are drawn large enough to be read. */
const LINES_SIDE = 1024;
const HEIC = /^(?:hei[cxms]|hev[cmsx]|mif1|msf1)$/;
const SVG = /^\uFEFF?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE\s+svg[^>]*>\s*)*<svg[\s>/]/i;

/** The kind of a picture that is no PNG, JPEG or GIF, by its first bytes; what the browser calls it counts only where they say nothing. */
export function oddPicture(head: Uint8Array, type = ''): Oddity | null {
  const known = sniff(head);
  if (known) return known === 'image/webp' ? 'webp' : known === 'image/bmp' ? 'bmp' : null;
  const text = new TextDecoder().decode(head.subarray(0, ODD_HEAD));
  if (text.slice(4, 8) === 'ftyp') {
    const brand = text.slice(8, 12);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    if (HEIC.test(brand)) return text.slice(16, 64).includes('avif') ? 'avif' : 'heic';
    return null;
  }
  if (SVG.test(text) || type === 'image/svg+xml') return 'svg';
  return type.startsWith('image/') && !/^image\/(?:png|jpeg|gif)$/.test(type) ? 'other' : null;
}

/** A file neither a Bot nor an agent gets anything from yet: they can't listen, watch, or open an Office file. */
export type Unread = 'sound' | 'video' | 'office';
const OFFICE = /\.(?:docx?|xlsx?|pptx?|od[tsp])$/i;

/** Whether it is one, by its first bytes. An Office file is a zip or an old container inside, so its name says the rest. */
export function unreadKind(head: Uint8Array, name: string, type = ''): Unread | null {
  if (sniff(head) || oddPicture(head)) return null;
  const at = (from: number, to: number): string => String.fromCharCode(...head.subarray(from, to));
  const heard = (video: boolean): Unread => (type.startsWith('audio/') || !video ? 'sound' : 'video');
  const start = at(0, 4);
  if (start === 'RIFF') return at(8, 12) === 'WAVE' ? 'sound' : at(8, 12) === 'AVI ' ? 'video' : null;
  if (start === 'OggS') return heard(/\.ogv$/i.test(name));
  if (start === 'fLaC' || start.startsWith('ID3')) return 'sound';
  if (start === '\x1a\x45\xdf\xa3') return heard(!/\.(?:weba|mka)$/i.test(name));
  if (at(4, 8) === 'ftyp') return heard(!/^M4[AB] /.test(at(8, 12)) && !/\.m4[ab]$/i.test(name));
  // MP3 without a tag, or plain AAC. A text in UTF-16 begins with FF FE.
  if (head[0] === 0xff && ((head[1]! & 0xe6) === 0xe2 || (head[1]! & 0xf6) === 0xf0)) return 'sound';
  return (start === 'PK\x03\x04' || start === '\xd0\xcf\x11\xe0') && OFFICE.test(name) ? 'office' : null;
}

/** The same by the name alone, for a file that is too large to be read. */
export function unreadNamed(name: string): Unread | null {
  if (OFFICE.test(name)) return 'office';
  if (/\.(?:mp3|m4[ab]|wav|og[ga]|opus|flac|aac|weba|mka)$/i.test(name)) return 'sound';
  return /\.(?:mp4|m4v|mov|webm|mkv|avi|ogv)$/i.test(name) ? 'video' : null;
}

/** Whether a GIF has one frame. A moving one is refused by agents and models: they get its first frame. */
export function gifIsStill(b: Uint8Array): boolean {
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

/** Whether a WebP moves, as its header says. */
export const webpMoves = (b: Uint8Array): boolean => b.length > 20 && String.fromCharCode(...b.subarray(12, 16)) === 'VP8X' && (b[20]! & 2) !== 0;

/** The name a drawn picture goes under: the file's own, and then what it is now. */
export const drawnName = (name: string, media: Drawn['media']): string => `${[...name].slice(0, 110).join('')}.${media === 'image/png' ? 'png' : 'jpg'}`;
/** Only behind a picture's own ending: somebody's plan.zip.png is no drawing of plan.zip. */
const DRAWN = /^(.+\.(?:webp|bmp|avif|hei[cf]|svg|tiff?|jxl|ico))\.(?:png|jpg)$/iu;
/** The name of the file a picture was drawn from; null: its name does not say so. */
export const drawnFrom = (name: string): string | null => DRAWN.exec(name)?.[1] ?? null;

interface Open { source: CanvasImageSource; w: number; h: number; close: () => void }

async function openImage(file: Blob): Promise<Open | null> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  const close = (): void => URL.revokeObjectURL(url);
  try {
    img.src = url;
    await img.decode();
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, close };
  } catch { close(); return null; }
}

async function open(file: Blob, odd: Oddity | 'gif'): Promise<Open | null> {
  // A bitmap is the first frame, turned as the file says. Browsers make none of an SVG, and Safari opens some kinds as an image only.
  if (odd !== 'svg' && typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (bmp) return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
  }
  // An SVG is only drawn as an image when it says that it is one. As an image it runs no script and loads nothing.
  return openImage(odd === 'svg' ? new Blob([sizedSvg(await file.text())], { type: 'image/svg+xml' }) : file);
}

/** An SVG that names no size of its own, with one: some browsers draw nothing of it otherwise, and an empty picture would go out. */
export function sizedSvg(text: string): string {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  const named = (side: string): boolean => /^\s*[\d.]+(?!.*%)/.test(root.getAttribute(side) ?? '');
  if (root.localName !== 'svg' || (named('width') && named('height'))) return text;
  const [, , w = 0, h = 0] = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const up = w > 0 && h > 0 ? LINES_SIDE / Math.max(w, h) : 0;
  root.setAttribute('width', String(up ? w * up : LINES_SIDE));
  root.setAttribute('height', String(up ? h * up : LINES_SIDE));
  return new XMLSerializer().serializeToString(doc);
}

function seeThrough(g: CanvasRenderingContext2D, w: number, h: number): boolean {
  const d = g.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return true;
  return false;
}

export const drawPicture: Draw = async (file, odd, max) => {
  // A terminal draws nothing: the file goes as it is there, and the box says that it is not seen.
  if (hostEnv().browserPage !== true) return null;
  const from = await open(file, odd);
  if (!from) return null;
  try {
    let { w, h } = from;
    if (odd === 'svg') {
      if (!w || !h) { w = LINES_SIDE; h = LINES_SIDE; }
      const up = Math.max(1, LINES_SIDE / Math.max(w, h));
      w *= up;
      h *= up;
    }
    if (!w || !h) return null;
    let media: Drawn['media'] | null = null;
    for (let step = 0; step < TRIES; step++) {
      const to = shrinkSize(w, h, step);
      const c = document.createElement('canvas');
      c.width = to.w;
      c.height = to.h;
      const g = c.getContext('2d');
      if (!g) return null;
      g.imageSmoothingQuality = 'high';
      g.drawImage(from.source, 0, 0, to.w, to.h);
      const as = media ??= seeThrough(g, to.w, to.h) ? 'image/png' : 'image/jpeg';
      const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, as, 0.92));
      if (out && out.type === as && out.size <= max) return { bytes: new Uint8Array(await out.arrayBuffer()), media: as };
    }
    return null;
  } catch { return null; } finally { from.close(); }
};
