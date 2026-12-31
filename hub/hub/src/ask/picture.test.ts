// Vitest: which files are pictures a model cannot be shown (picture.ts), by their first bytes, and the names of what is drawn of them.
import { describe, expect, it } from 'vitest';
import { drawnFrom, drawnName, gifIsStill, oddPicture, sizedSvg, unreadKind, unreadNamed, webpMoves } from './picture';

const text = (s: string) => new TextEncoder().encode(s);
const boxed = (brand: string, more = '') => text(`\u0000\u0000\u0000\u0020ftyp${brand}\u0000\u0000\u0000\u0000${more}`);
const webp = (chunk: string, flags = 0) => new Uint8Array([...text('RIFF'), 0, 0, 0, 0, ...text(`WEBP${chunk}`), 10, 0, 0, 0, flags, 0, 0, 0]);

describe('oddPicture', () => {
  it.each([
    ['webp', webp('VP8 '), ''],
    ['bmp', text('BM0000'), ''],
    ['avif', boxed('avif'), ''],
    ['avif', boxed('mif1', 'miafavif'), ''],
    ['heic', boxed('heic'), ''],
    ['heic', boxed('mif1', 'heic'), ''],
    ['svg', text('<svg xmlns="http://www.w3.org/2000/svg"/>'), ''],
    ['svg', text('<?xml version="1.0"?>\n<!-- made by hand -->\n<svg width="4">'), ''],
    ['other', text('II*\u0000'), 'image/tiff'],
  ])('%s is told by its bytes', (kind, bytes, type) => { expect(oddPicture(bytes, type)).toBe(kind); });

  it.each([
    ['a PNG', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['a JPEG that is called a WebP', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/webp'],
    ['a film', boxed('isom'), 'video/mp4'],
    ['a page with a drawing in it', text('<!doctype html><svg></svg>'), 'text/html'],
    ['words', text('notes about <svg> files'), 'text/plain'],
  ])('%s is none', (_what, bytes, type) => { expect(oddPicture(bytes, type)).toBeNull(); });
});

describe('a file nobody gets anything from yet', () => {
  const box = (brand: string) => new Uint8Array([0, 0, 0, 32, ...text(`ftyp${brand}`)]);
  const zip = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0]);
  it.each([
    ['sound', 'song.mp3', new Uint8Array([...text('ID3'), 4, 0]), ''],
    ['sound', 'song.mp3', new Uint8Array([0xff, 0xfb, 0x90, 0]), ''],
    ['sound', 'tone.wav', text('RIFF0000WAVEfmt '), ''],
    ['sound', 'note.ogg', text('OggS'), ''],
    ['sound', 'memo.m4a', box('M4A '), ''],
    ['sound', 'memo', new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 'audio/webm'],
    ['video', 'clip.webm', new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 'video/webm'],
    ['video', 'clip.mp4', box('isom'), ''],
    ['video', 'clip.mov', box('qt  '), ''],
    ['office', 'plan.docx', zip, ''],
    ['office', 'old.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), ''],
  ])('%s: %s', (kind, name, bytes, type) => {
    expect(unreadKind(bytes, name, type)).toBe(kind);
  });
  it.each([
    ['pack.zip', zip],
    ['song.mp3', text('words under a wrong name')],
    ['notes.txt', new Uint8Array([0xff, 0xfe, 0x61, 0])],
    ['phone.heic', boxed('heic')],
    ['cat.webp', webp('VP8 ')],
    ['shot.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
  ])('not %s', (name, bytes) => { expect(unreadKind(bytes, name)).toBeNull(); });
  it('is told by its name where it is too large to be read', () => {
    expect(['a.MP3', 'b.mov', 'c.pptx', 'd.log', 'e.pdf'].map(unreadNamed)).toEqual(['sound', 'video', 'office', null, null]);
  });
});

it('a WebP that moves says so in its header', () => {
  expect(webpMoves(webp('VP8X', 2))).toBe(true);
  expect(webpMoves(webp('VP8X', 0x10))).toBe(false);
  expect(webpMoves(webp('VP8 ', 2))).toBe(false);
});

it('a GIF is still with one frame, and moves with two', () => {
  const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  const head = [...text('GIF89a'), 1, 0, 1, 0, 0, 0, 0];
  expect(gifIsStill(new Uint8Array([...head, ...frame, 0x3b]))).toBe(true);
  expect(gifIsStill(new Uint8Array([...head, ...frame, ...frame, 0x3b]))).toBe(false);
});

it('a drawn picture carries the name of its file, and gives it back', () => {
  expect(drawnName('cat.webp', 'image/jpeg')).toBe('cat.webp.jpg');
  expect(drawnName('logo.svg', 'image/png')).toBe('logo.svg.png');
  expect(drawnFrom('cat.webp.jpg')).toBe('cat.webp');
  expect(drawnFrom('cat.jpg')).toBeNull();
  expect(drawnFrom('plan.zip.png')).toBeNull();
});

it('an SVG without a size of its own gets one, in its own shape', () => {
  const root = (s: string) => new DOMParser().parseFromString(sizedSvg(s), 'image/svg+xml').documentElement;
  const size = (s: string) => [root(s).getAttribute('width'), root(s).getAttribute('height')];
  const open = '<svg xmlns="http://www.w3.org/2000/svg"';
  expect(size(`${open} viewBox="0 0 200 100"/>`)).toEqual(['1024', '512']);
  expect(size(`${open} width="100%" height="100%"/>`)).toEqual(['1024', '1024']);
  const own = `${open} width="40" height="20px"/>`;
  expect(sizedSvg(own)).toBe(own);
  expect(sizedSvg('<svg')).toBe('<svg');
});
