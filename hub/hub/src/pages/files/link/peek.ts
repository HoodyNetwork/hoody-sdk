// What a link holds, before anything is downloaded: its name, its size and whether the site has it. The computer asks, never this
// browser: its curl program sends one HEAD request (no content) and follows no redirect itself; each next address is checked here
// like the first (attach/attachUrl.ts does the same). Only a public address without a sign-in in it is asked for.
//   - Nothing depends on it: a computer without that program, a site that takes no HEAD (a link signed for one download answers 403)
//     or no answer in time is 'none', and nothing is said.
//   - The link goes in the request's body, never in an address, and the answer is kept in this window's memory only.
import { api, defineRoute, outsideUrl } from '@core';
import { useEffect, useRef, useState } from 'react';
import { partsOf } from '../logic';
import { usableName } from './logic';

const WAIT_S = 12;
const REDIRECTS = 5;
/** A pause in the typing before the site is asked. */
const PAUSE_MS = 450;

export const headRoute = defineRoute({
  method: 'POST', path: '/api/v1/curl/request', scope: 'kit', kit: 'curl', index: 1,
  body: ['url', 'method', 'response', 'timeout', 'follow_redirects'], secret: true, maxBytes: 256 * 1024, timeoutMs: (WAIT_S + 5) * 1000,
});

export type Peek =
  | { readonly state: 'reading' | 'none' }
  /** The site answered that it has nothing there (404, 410), or wants a sign-in (401). */
  | { readonly state: 'missing' | 'locked' }
  | { readonly state: 'ok'; readonly name: string | null; readonly size: number | null };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The name a site gives its file (Content-Disposition; the encoded form first), or null. */
export function dispositionName(raw: string): string | null {
  const long = /filename\*\s*=\s*(?:utf-8|iso-8859-1)?'[^']*'([^;]+)/iu.exec(raw)?.[1]?.trim();
  if (long) { try { const n = partsOf(decodeURIComponent(long)).at(-1) ?? ''; if (usableName(n)) return n; } catch { /* the plain form below */ } }
  const m = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/iu.exec(raw);
  const n = (m?.[1]?.replace(/\\(.)/gu, '$1') ?? m?.[2] ?? '').trim();
  return usableName(n) ? n : null;
}

const pathName = (url: string): string | null => {
  let n = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '';
  try { n = decodeURIComponent(n); } catch { /* as it stands */ }
  return usableName(n) ? n : null;
};

/** One answer of the curl program: where it leads on, or what it says of the file. null: it does not read. */
export function headAnswer(raw: unknown, url: string): { readonly next: string } | Peek | null {
  const r = obj(raw), h = obj(r.headers);
  const status = r.status_code;
  if (typeof status !== 'number') return null;
  const text = (k: string): string => (typeof h[k] === 'string' ? (h[k] as string) : '');
  if (status >= 300 && status < 400 && text('location')) {
    try { return { next: new URL(text('location'), url).href }; } catch { return null; }
  }
  if (status === 404 || status === 410) return { state: 'missing' };
  if (status === 401) return { state: 'locked' };
  if (status < 200 || status > 299) return { state: 'none' };
  const size = /^\d{1,16}$/u.test(text('content-length')) ? Number(text('content-length')) : null;
  // A HEAD whose site does not count says 0 for a file that is not empty: no size, then.
  return { state: 'ok', name: dispositionName(text('content-disposition')) ?? pathName(url), size: size === 0 ? null : size };
}

type Where = { id: string; project_id: string; server_name: string };

export async function peek(c: Where, link: string): Promise<Peek> {
  let url = link;
  for (let hop = 0; hop <= REDIRECTS; hop++) {
    const out = outsideUrl(url);
    if (!out) return { state: 'none' };
    let got: ReturnType<typeof headAnswer>;
    try {
      got = headAnswer(await api(headRoute as never, {
        target: { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } }, recovers: true,
        body: { url: out.url, method: 'HEAD', response: 'json', timeout: WAIT_S, follow_redirects: false } as never,
      }), out.url);
    } catch { return { state: 'none' }; }
    if (!got) return { state: 'none' };
    if (!('next' in got)) {
      // The first address names it where the last one is only a storage's own key.
      return got.state === 'ok' && got.name && !/\./u.test(got.name) ? { ...got, name: pathName(link) ?? got.name } : got;
    }
    url = got.next;
  }
  return { state: 'none' };
}

/** What is known of each link (by the link), asked for once each, after a pause. A link that is not to be asked is not in it. */
export function usePeeks(c: Where, links: readonly string[], enabled: boolean): ReadonlyMap<string, Peek> {
  const known = useRef<{ id: string; at: Map<string, Peek> }>({ id: '', at: new Map() });
  const [, draw] = useState(0);
  // Another computer may reach what this one can't.
  if (known.current.id !== c.id) known.current = { id: c.id, at: new Map() };
  const asked = links.join('\n');
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => {
    if (!enabled || !asked) return undefined;
    const mine = known.current.at;
    const id = setTimeout(() => {
      for (const link of asked.split('\n')) {
        if (mine.has(link) || !outsideUrl(link)) continue;
        mine.set(link, { state: 'reading' });
        void peek(c, link).then((p) => { mine.set(link, p); if (here.current) draw((n) => n + 1); });
      }
      draw((n) => n + 1);
    }, PAUSE_MS);
    return () => clearTimeout(id);
  }, [asked, enabled, c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return known.current.at;
}
