import { finishWork } from './work.js';
import { names } from './names.js';
import english from './export.strings.en.json';

export interface ZipFile { name: string; data: string | Uint8Array }

// The same reflected CRC as ask/attach.ts. The kit cannot import Ask.
const table = new Uint32Array(256);
for (let n = 0; n < table.length; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c;
}
const chunk = 65536;
function* encode(data: ZipFile['data'], encoder: TextEncoder) {
  if (typeof data !== 'string') return [data];
  const blocks: Uint8Array[] = [];
  for (let i = 0; i < data.length;) {
    let end = Math.min(data.length, i + chunk);
    // Keep surrogate pairs together for the same bytes as encode(data).
    if (end < data.length && /[\ud800-\udbff]/.test(data.charAt(end - 1))) end--;
    blocks.push(encoder.encode(data.slice(i, end)));
    i = end;
    yield;
  }
  return blocks;
}

function* crc32(blocks: Uint8Array[]) {
  let c = 0xffffffff;
  for (const bytes of blocks) {
    for (let i = 0; i < bytes.length; i++) {
      c = table[(c ^ bytes[i]!) & 255]! ^ (c >>> 8);
      if ((i & (chunk - 1)) === chunk - 1) yield;
    }
    yield;
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function* zipSteps(files: readonly ZipFile[], words = english) {
  if (files.length >= 0xffff) throw new RangeError(words.large);
  const encoder = new TextEncoder(), unique = names(false, words);
  let local = 0, central = 0;
  const entries = [];
  for (const file of files) {
    const name = encoder.encode(unique(file.name));
    const blocks = yield* encode(file.data, encoder);
    const length = blocks.reduce((n, b) => n + b.length, 0);
    local += 30 + name.length + length;
    central += 46 + name.length;
    if (name.length > 0xffff || local + central + 22 >= 0xffffffff) throw new RangeError(words.large);
    entries.push({ name, blocks, length });
    yield;
  }
  const bytes = new Uint8Array(local + central + 22);
  const view = new DataView(bytes.buffer);
  let pos = 0;
  function word(n: number) { view.setUint16(pos, n, true); pos += 2; }
  function long(n: number) { view.setUint32(pos, n, true); pos += 4; }
  function put(b: Uint8Array) { bytes.set(b, pos); pos += b.length; }
  let directory = local;
  for (const { name, blocks, length } of entries) {
    const offset = pos, crc = yield* crc32(blocks);
    function common() {
      word(20); word(0x800); word(0); // UTF8, stored
      word(0); word(33); // Earliest DOS date, independent of the machine's time zone
      long(crc); long(length); long(length);
      word(name.length); word(0);
    }
    long(0x04034b50); common(); put(name);
    for (const block of blocks) { put(block); yield; }
    const resume = pos;
    pos = directory;
    long(0x02014b50); word(20); common();
    word(0); word(0); word(0); long(32); long(offset); put(name);
    directory = pos;
    pos = resume;
    yield;
  }
  pos = directory;
  long(0x06054b50); word(0); word(0); word(files.length); word(files.length);
  long(central); long(local); word(0);
  return bytes;
}

export const zipOf = (...args: Parameters<typeof zipSteps>) => finishWork(zipSteps(...args));
