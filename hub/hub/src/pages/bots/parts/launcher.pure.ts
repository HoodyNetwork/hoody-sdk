// The Bot chat page's "Save as HTML" file, made in the Hub: the same bytes the chat page itself saves (the chat page's own
// buildLauncher and exportName). The file is a small page with no script: a redirect and one "Open <label>" link that open
// the chat page in its own tab. The key rides in the address after # only when one is passed, the theme likewise.
// ../launcher-vectors.json holds the chat page's own answers, made from the chat page and never edited by hand; it is byte
// for byte the server's copy of these vectors, and the two change together (../launcher.test.ts checks every vector here).
// No DOM and no imports: the terminal build loads it too. Saving the file is launcher.ts.

/** The chat page's address as the page checks it (its ORIGIN_RE): http or https, a lower-case host, an optional
 *  port, nothing after it (no slash, path, query or fragment). */
const ORIGIN_RE = /^https?:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::\d{1,5})?$/;

/** A Bot key as the chat page takes one (its KEY_RE). */
export const BOT_KEY_RE = /^hbk_[A-Za-z0-9]{43}$/;

/** The page's own text escape (its esc): the five characters that matter in HTML text and quoted attributes. */
function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'));
}

/**
 * The saved file of the chat page at `origin`, named `label` (its buildLauncher: the same text for the same input).
 * `key`: a Bot key to put after # (null: none); `theme`: 'dark' or 'light' to put after # too (null or empty: none).
 * Throws, as the page does, for an origin the page would not have, a key that is not a Bot key, or another theme.
 */
export function buildLauncher(origin: string, label: string, key: string | null, theme: string | null): string {
  if (!ORIGIN_RE.test(origin)) throw new Error('origin');
  if (key !== null && !BOT_KEY_RE.test(key)) throw new Error('key');
  if (theme && theme !== 'dark' && theme !== 'light') throw new Error('theme');
  const frag: string[] = [];
  if (key) frag.push(`key=${key}`);
  if (theme) frag.push(`theme=${theme}`);
  const url = esc(`${origin}/${frag.length ? `#${frag.join('&')}` : ''}`);
  const name = esc(label);
  return (
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="referrer" content="no-referrer">\n' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">\n` +
    `<meta http-equiv="refresh" content="0; url=${url}">\n` +
    `<title>${name} · Hoody Bot</title>\n<style>` +
    'html,body{margin:0;height:100%;background:#101010;font:16px system-ui,sans-serif}' +
    'p{margin:0;padding:0 16px;min-height:44px;display:flex;align-items:center;background:#DEDEDE}a{color:#0741ff}</style>\n</head>\n' +
    `<body>\n<p><a href="${url}" rel="noopener noreferrer">Open ${name}</a></p>\n</body>\n</html>\n`
  );
}

/** The saved file's name: `<label>.html` from characters safe in a file name on every system (its exportName). */
export function exportName(label: string): string {
  const n = String(label || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 64);
  return `${n || 'hoody-bot'}.html`;
}

/** The chat page's origin for the address the Hub shows it at (`https://<host>/`): that address without its slash, or
 *  null when the chat page would not have it (it would refuse to save a file for it). */
export function launcherOrigin(address: string | null | undefined): string | null {
  const origin = (address ?? '').replace(/\/$/, '');
  return ORIGIN_RE.test(origin) ? origin : null;
}

/** The name the chat page gives itself until it has read the Bot's status: its host's first label ("bot" for none). */
export function launcherLabel(origin: string): string {
  return origin.replace(/^https?:\/\//, '').split(':')[0]!.split('.')[0] || 'bot';
}

/** The file for the chat page at `origin`, with `key` in it or none: its name and its text. Throws as buildLauncher. */
export function launcherFile(origin: string, key: string | null): { name: string; html: string } {
  const label = launcherLabel(origin);
  return { name: exportName(label), html: buildLauncher(origin, label, key, null) };
}
