// How a file is shown beside a talk, by its name: pure, so the panel, a file's menu and their tests ask one table.
export type LookKind = 'picture' | 'markdown' | 'table' | 'web' | 'sound' | 'film' | 'pdf' | 'sealed' | 'text';

const KINDS: readonly (readonly [LookKind, RegExp])[] = [
  ['picture', /\.(png|jpe?g|gif|webp|avif)$/iu],
  ['markdown', /\.(md|markdown)$/iu],
  ['table', /\.(csv|tsv)$/iu],
  ['web', /\.(html?|xhtml|svg)$/iu],
  ['sound', /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac)$/iu],
  ['film', /\.(mp4|m4v|webm|ogv|mov)$/iu],
  ['pdf', /\.pdf$/iu],
  ['sealed', /\.(zip|gz|tgz|tar|bz2|xz|zst|7z|rar|jar|iso|img|bin|exe|dll|so|dylib|wasm|db|sqlite3?|docx?|xlsx?|pptx?|od[tsp]|epub|psd|heic|tiff?|woff2?|ttf|otf)$/iu],
];
export const lookOf = (name: string): LookKind => KINDS.find(([, r]) => r.test(name))?.[0] ?? 'text';

/** The most that is read to be shown: text by its lines, anything else whole. */
export const lookMax = (kind: LookKind): number => (kind === 'text' || kind === 'markdown' || kind === 'table' || kind === 'web' ? 400_000 : 10 * 1024 * 1024);

const TYPES: Readonly<Record<string, string>> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime',
};
/** The media type a tab of its own may get for the bytes. A web page or a drawing opened from bytes would run as a page of the Hub, so
 *  it never has one ('' : no such tab); any other text is plain text there. */
export function tabType(name: string): string {
  const kind = lookOf(name);
  if (kind === 'web' || kind === 'sealed') return '';
  return TYPES[/\.([a-z0-9]+)$/iu.exec(name)?.[1]?.toLowerCase() ?? ''] ?? 'text/plain;charset=utf-8';
}

/** The rows of a table written as text: quoted fields, doubled quotes, line breaks inside quotes. */
export function tableRows(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/u, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}
