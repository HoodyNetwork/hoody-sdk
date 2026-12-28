// Sample photos for the rows of a list: twelve small drawn pictures (sky, sun, water or hills) as whole PNG files, so the sample
// data shows what a folder of photos looks like. Nothing is compressed: the deflate stream holds the pixels as they are.
const SIDE = 64;

type Colour = readonly [number, number, number];
interface Scene { readonly high: Colour; readonly low: Colour; readonly far: Colour; readonly near: Colour; readonly sun: Colour | null; readonly sunX: number; readonly rough: number; readonly water: boolean }
const SCENES: readonly Scene[] = [
  { high: [104, 156, 206], low: [214, 229, 238], far: [92, 114, 132], near: [44, 74, 62], sun: null, sunX: 0, rough: 9, water: false },
  { high: [226, 128, 84], low: [250, 208, 142], far: [92, 84, 112], near: [28, 78, 112], sun: [255, 240, 196], sunX: 42, rough: 3, water: true },
  { high: [68, 126, 200], low: [176, 212, 240], far: [214, 120, 92], near: [96, 150, 78], sun: null, sunX: 0, rough: 6, water: false },
  { high: [196, 160, 122], low: [232, 208, 178], far: [150, 98, 66], near: [104, 66, 48], sun: [246, 232, 214], sunX: 20, rough: 5, water: false },
  { high: [148, 172, 196], low: [226, 232, 238], far: [108, 126, 146], near: [58, 76, 94], sun: null, sunX: 0, rough: 11, water: false },
  { high: [98, 162, 190], low: [244, 224, 176], far: [70, 118, 142], near: [22, 84, 116], sun: [255, 246, 214], sunX: 34, rough: 2, water: true },
  { high: [120, 112, 178], low: [240, 178, 178], far: [122, 78, 128], near: [58, 44, 88], sun: [255, 226, 200], sunX: 14, rough: 7, water: false },
  { high: [58, 142, 160], low: [202, 236, 226], far: [52, 122, 104], near: [30, 86, 66], sun: null, sunX: 0, rough: 8, water: false },
  { high: [24, 34, 74], low: [92, 84, 142], far: [40, 44, 84], near: [16, 20, 44], sun: [236, 236, 222], sunX: 46, rough: 10, water: false },
  { high: [240, 186, 96], low: [252, 232, 178], far: [204, 142, 72], near: [150, 92, 46], sun: [255, 250, 226], sunX: 28, rough: 4, water: false },
  { high: [116, 184, 224], low: [232, 244, 250], far: [118, 176, 188], near: [40, 126, 168], sun: [255, 252, 232], sunX: 50, rough: 1, water: true },
  { high: [166, 188, 164], low: [230, 236, 216], far: [120, 148, 104], near: [66, 98, 58], sun: null, sunX: 0, rough: 6, water: false },
];

const mix = (a: Colour, b: Colour, part: number): Colour => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * part)) as unknown as Colour;
function pixel(s: Scene, x: number, y: number): Colour {
  const ridge = (base: number, rise: number, turn: number) => base - rise * Math.abs(Math.sin(x / 9 + turn)) - rise * 0.5 * Math.sin(x / 4 + turn);
  if (y > ridge(s.water ? 60 : 54, s.water ? 1 : s.rough * 0.7, 2.1)) return s.water ? mix(s.near, s.far, 0.25) : s.near;
  if (s.water && y > 40) return (y + Math.floor(x / 5)) % 6 === 0 ? mix(s.near, s.low, 0.35) : mix(s.far, s.near, (y - 40) / 20);
  if (y > ridge(42, s.rough, 0.4)) return s.far;
  if (s.sun && (x - s.sunX) ** 2 + (y - 18) ** 2 < 36) return s.sun;
  return mix(s.high, s.low, y / 42);
}

const four = (n: number): number[] => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function crc(bytes: readonly number[]): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function part(name: string, data: readonly number[]): number[] {
  const named = [...[...name].map((ch) => ch.charCodeAt(0)), ...data];
  return [...four(data.length), ...named, ...four(crc(named))];
}

const drawn = new Map<string, Uint8Array>();
/** The nth sample photo as a PNG file, `side` pixels wide and high; after the twelfth they come again. */
export function samplePhoto(n: number, side = SIDE): Uint8Array {
  const which = ((n % SCENES.length) + SCENES.length) % SCENES.length;
  const was = drawn.get(`${which}|${side}`);
  if (was) return was;
  const raw: number[] = [];
  for (let y = 0; y < side; y += 1) {
    raw.push(0);
    for (let x = 0; x < side; x += 1) raw.push(...pixel(SCENES[which]!, (x * SIDE) / side, (y * SIDE) / side));
  }
  let a = 1;
  let b = 0;
  for (const v of raw) { a = (a + v) % 65521; b = (b + a) % 65521; }
  // The bytes as they are go out in blocks of at most 65535; the last one says so.
  const blocks: number[] = [];
  for (let from = 0; from < raw.length; from += 65535) {
    const some = raw.slice(from, from + 65535);
    const size = [some.length & 255, some.length >>> 8];
    for (const v of [from + 65535 >= raw.length ? 1 : 0, ...size, ...size.map((x) => x ^ 255), ...some]) blocks.push(v);
  }
  const stream = [0x78, 0x01, ...blocks, ...four(((b << 16) | a) >>> 0)];
  const file = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...part('IHDR', [...four(side), ...four(side), 8, 2, 0, 0, 0]), ...part('IDAT', stream), ...part('IEND', [])]);
  drawn.set(`${which}|${side}`, file);
  return file;
}
