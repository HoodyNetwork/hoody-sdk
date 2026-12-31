// Vitest: a picture of a kind a Bot is not shown (WebP, SVG, a moving GIF) goes as one it is shown, with the file itself beside it.
import { describe, expect, it, vi } from 'vitest';
import type { picture } from '@ask/io';
import { cardsOf, type BotFileRef, type FilePolicy } from './files.logic';
import { goingOf, prepareFile, type DraftFile } from './files.read';

const MiB = 1024 * 1024;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text'], any_type_owner: true, max_file_bytes: 10 * MiB, max_files_per_message: 4,
  max_disk_bytes: 256 * MiB, retention_days: 7, vision_fallback: 'agent',
};
const text = (s: string) => new TextEncoder().encode(s);
const webp = (flags = 0): Uint8Array<ArrayBuffer> => new Uint8Array([...text('RIFF'), 0, 0, 0, 0, ...text('WEBPVP8X'), 10, 0, 0, 0, flags, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const drawing = (got: picture.Drawn | null = { bytes: JPEG, media: 'image/jpeg' }) => vi.fn<picture.Draw>(async () => got);
const read = (name: string, data: BlobPart, draw: picture.Draw, rules = policy, apart = false) => prepareFile(new File([data], name), rules, 'Unnamed', undefined, apart, draw);
const fileOf = async (...a: Parameters<typeof read>): Promise<DraftFile> => {
  const got = await read(...a);
  if (!('file' in got)) throw new Error(got.reason);
  return got.file;
};

describe('a WebP for a Bot', () => {
  it('goes as a JPEG the Bot is shown, and the file itself unchanged beside it', async () => {
    const draw = drawing();
    const file = await fileOf('cat.webp', webp(), draw);
    expect(draw).toHaveBeenCalledWith(expect.any(File), 'webp', 4 * MiB);
    expect(file).toMatchObject({ kind: 'image', wire: { type: 'image', media_type: 'image/jpeg', name: 'cat.webp.jpg' }, manifest: { image: true }, drawn: { name: 'cat.webp' } });
    const going = goingOf([file], 'What is this?', 4);
    expect(going.wires.map((w) => [w.type, w.media_type, w.name])).toEqual([['image', 'image/jpeg', 'cat.webp.jpg'], ['file', 'application/octet-stream', 'cat.webp']]);
    expect(Uint8Array.from(atob(going.wires[1]!.data), (c) => c.charCodeAt(0))).toEqual(webp());
    expect(going.manifest[1]).toMatchObject({ name: 'cat.webp', size: webp().length });
  });

  it('goes alone where the Bot takes no other files, or one more has no room', async () => {
    const only = await fileOf('cat.webp', webp(), drawing(), { ...policy, any_type_owner: false });
    expect(only.drawn).toEqual({ name: 'cat.webp', size: webp().length, whole: null });
    const file = await fileOf('cat.webp', webp(), drawing());
    expect(goingOf([file], '', 1).wires).toHaveLength(1);
    expect(goingOf([file, file, file], '', 4).wires.map((w) => w.type)).toEqual(['image', 'image', 'image', 'file']);
    expect(goingOf([file], '', 1).key).toBe(goingOf([file], '', 4).key);
  });

  it('that cannot be drawn goes as a file and says that it is not seen; where the Bot takes none, it is refused', async () => {
    expect(await fileOf('cat.webp', webp(), drawing(null))).toMatchObject({ kind: 'other', unseen: true, wire: { type: 'file', name: 'cat.webp' } });
    expect(await read('cat.webp', webp(), drawing(null), { ...policy, any_type_owner: false })).toEqual({ name: 'cat.webp', reason: 'undrawn' });
  });

  it('goes as it is to an agent that shows its model WebP, but not one that moves', async () => {
    const rules = { ...policy, image_types: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] };
    const draw = drawing();
    expect(await fileOf('cat.webp', webp(), draw, rules)).toMatchObject({ kind: 'image', wire: { type: 'image', media_type: 'image/webp', name: 'cat.webp' } });
    expect(draw).not.toHaveBeenCalled();
    expect(await fileOf('cat.webp', webp(2), draw, rules)).toMatchObject({ wire: { media_type: 'image/jpeg' } });
  });

  it('is no picture where the Bot takes no pictures', async () => {
    const draw = drawing();
    expect(await fileOf('cat.webp', webp(), draw, { ...policy, allowed_kinds: ['text'] })).toMatchObject({ kind: 'other' });
    expect(draw).not.toHaveBeenCalled();
  });
});

it('a moving GIF goes as its first frame, without the file the agent would refuse', async () => {
  const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  const gif = new Uint8Array([...text('GIF89a'), 1, 0, 1, 0, 0, 0, 0, ...frame, ...frame, 0x3b]);
  const draw = drawing({ bytes: JPEG, media: 'image/jpeg' });
  expect((await fileOf('wave.gif', gif, draw)).drawn).toMatchObject({ name: 'wave.gif', whole: null });
  expect(await read('wave.gif', gif, drawing(null))).toEqual({ name: 'wave.gif', reason: 'image' });
});

it.each([
  ['sound', 'song.mp3', text('ID3\u0004')],
  ['video', 'clip.webm', new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])],
  ['office', 'plan.docx', new Uint8Array([0x50, 0x4b, 3, 4])],
] as const)('%s: refused as what the Bot gets nothing from, and named as that where it goes for work on it', async (kind, name, bytes) => {
  expect(await read(name, bytes, drawing(), { ...policy, any_type_owner: false })).toEqual({ name, reason: kind });
  expect(await fileOf(name, bytes, drawing())).toMatchObject({ kind: 'other', unread: kind });
});

it('a sent picture and the file it was drawn from are one card', () => {
  const ref = (n: number, name: string, kind: 'image' | 'other', state: BotFileRef['state'] = 'bound'): BotFileRef =>
    ({ id: `bf_${n}`, ref: `f${n}`, name, kind, media: kind === 'image' ? 'image/jpeg' : 'application/octet-stream', state, size: 3 });
  const seen = ref(1, 'cat.webp.jpg', 'image'), file = ref(2, 'cat.webp', 'other'), else_ = ref(3, 'a.b.png', 'image');
  expect(cardsOf([seen, else_, file])).toEqual([{ file: else_ }, { file, seen }]);
  expect(cardsOf([seen, { ...file, state: 'deleted' }]).map((c) => c.file.name)).toEqual(['cat.webp.jpg', 'cat.webp']);
  // Deleted together, they stay the one card they were.
  expect(cardsOf([{ ...seen, state: 'deleted' }, { ...file, state: 'deleted' }]).map((c) => c.file.name)).toEqual(['cat.webp']);
});
