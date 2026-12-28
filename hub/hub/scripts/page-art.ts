// Takes a drawn object of the website in for the page heads (src/kit/layouts/PageArt.tsx): cuts it to what is visible, makes it as large
// as three times the size it is shown at, and saves it as WebP. The head centres the file on the title, so a file with empty
// margins would hang beside it: headart.spec.ts refuses one with more than 2 % on any side.
//   bun hub/scripts/page-art.ts <picture: svg, webp or png> <name> [dark]
// `dark` makes <name>.dark.webp beside it: the same object with a thin light edge, for a black one that would get lost on the dark ground.
// Then add the name with the size this prints to ART in PageArt.tsx, and its line to PageArt.module.css. HUB_CHROME: the browser to use.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { artBox, ART_LARGE } from '../src/kit/layouts/artBox';

/** The light edge of a dark ground's file, in its pixels: three of them are one on a page. */
const RIM = 3;
/** Its light grey, from the Hub's own colours. */
const edge = /--hx-verdict-muted:\s*([^;]+);/.exec(readFileSync(join(import.meta.dirname, '../src/kit/tokens.css'), 'utf8'))?.[1];
if (!edge) throw new Error('tokens.css has no --hx-verdict-muted');

const [from, name, ground] = process.argv.slice(2);
if (!from || !name || !/^[a-z]+$/.test(name) || (ground !== undefined && ground !== 'dark')) throw new Error('usage: bun hub/scripts/page-art.ts <picture> <name in lowercase letters> [dark]');
const dark = ground === 'dark';
const mime = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' }[extname(from)];
if (!mime) throw new Error('a picture is an svg, a webp or a png');

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'], ...(process.env.HUB_CHROME ? { executablePath: process.env.HUB_CHROME } : {}) });
try {
  const page = await browser.newPage();
  const src = `data:${mime};base64,${readFileSync(from).toString('base64')}`;
  const seen = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    // An svg has no pixels of its own: twice its written size is plenty.
    const k = url.startsWith('data:image/svg') ? 2 : 1;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth * k;
    c.height = img.naturalHeight * k;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let [l, t, r, b] = [c.width, c.height, -1, -1];
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if ((data[(y * c.width + x) * 4 + 3] as number) >= 32) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    (window as unknown as { cut: HTMLCanvasElement }).cut = c;
    return { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  }, src);
  if (seen.w < 2 || seen.h < 2) throw new Error('nothing to see in it');
  const box = artBox(seen.w / seen.h);
  // Never larger than what was drawn.
  const scale = Math.min(1, (box.w * ART_LARGE * 3) / seen.w);
  const size = { w: Math.round(seen.w * scale), h: Math.round(seen.h * scale) };
  const out = await page.evaluate(({ seen: s, size: full, rim, color }) => {
    // With an edge the object is drawn that much smaller, so the file and its middle stay the same.
    const fit = Math.min((full.w - 2 * rim) / full.w, (full.h - 2 * rim) / full.h);
    const z = { w: Math.round(full.w * fit), h: Math.round(full.h * fit) };
    // Halved step by step, then the rest: one big step leaves jagged edges.
    let c = document.createElement('canvas');
    c.width = s.w;
    c.height = s.h;
    c.getContext('2d')!.drawImage((window as unknown as { cut: HTMLCanvasElement }).cut, -s.x, -s.y);
    for (let last = false; !last;) {
      last = c.width <= z.w * 2;
      const n = document.createElement('canvas');
      n.width = last ? z.w : Math.round(c.width / 2);
      n.height = last ? z.h : Math.round(c.height / 2);
      const g = n.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(c, 0, 0, n.width, n.height);
      c = n;
    }
    if (rim === 0) return c.toDataURL('image/webp', 0.9);
    // The edge: the object's own shape in one light grey, set around in a circle, and the object on top.
    const shape = document.createElement('canvas');
    shape.width = z.w;
    shape.height = z.h;
    const p = shape.getContext('2d')!;
    p.drawImage(c, 0, 0);
    p.globalCompositeOperation = 'source-in';
    p.fillStyle = color;
    p.fillRect(0, 0, z.w, z.h);
    const o = document.createElement('canvas');
    o.width = full.w;
    o.height = full.h;
    const q = o.getContext('2d')!;
    const [x, y] = [(full.w - z.w) / 2, (full.h - z.h) / 2];
    for (let a = 0; a < 32; a++) q.drawImage(shape, x + Math.cos((a * Math.PI) / 16) * rim, y + Math.sin((a * Math.PI) / 16) * rim);
    q.drawImage(c, x, y);
    return o.toDataURL('image/webp', 0.9);
  }, { seen, size, rim: dark ? RIM : 0, color: edge });
  const bytes = Buffer.from(out.slice(out.indexOf(',') + 1), 'base64');
  writeFileSync(join(import.meta.dirname, '../src/kit/layouts/pageart', `${name}${dark ? '.dark' : ''}.webp`), bytes);
  process.stdout.write(`${name}: [${size.w}, ${size.h}], ${bytes.length} bytes\n`);
} finally {
  await browser.close();
}
