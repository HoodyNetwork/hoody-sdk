import english from './export.strings.en.json';

const device = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])(?:\s*\.|$)/i;
const utf8 = new TextEncoder();
function bounded(s: string, limit: number) {
  // Leave room for a suffix and extension on both UTF8 and UTF16 filesystems.
  let bytes = 0, end = 0;
  for (const c of s) {
    bytes += utf8.encode(c).length;
    if (bytes > limit) break;
    end += c.length;
  }
  return s.slice(0, end).replace(/[ .]+$/, '');
}
export function safeName(s: string, limit = 96, words = english) {
  const base = bounded(s.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ').replace(/^[. ]+/, ''), limit) || words.untitled;
  return device.test(base) ? '_' + base : base;
}
export function names(folder = false, words = english) {
  const used = new Set<string>();
  const next = new Map<string, number>();
  return (path: string) => {
    const parts = path.split('/');
    const last = parts.pop() || '';
    const ext = folder ? '' : /\.[a-z0-9]{1,10}$/i.exec(last)?.[0] || '';
    const base = safeName(last.slice(0, last.length - ext.length), 96, words);
    const root = [...parts.map(part => safeName(part, 96, words)), base].join('/');
    const key = (root + ext).toUpperCase();
    let n = next.get(key) ?? 1;
    let name: string;
    do {
      name = root + (n === 1 ? '' : ' (' + n + ')') + ext;
      n++;
    } while (used.has(name.toUpperCase()));
    used.add(name.toUpperCase());
    next.set(key, n);
    return name;
  };
}
