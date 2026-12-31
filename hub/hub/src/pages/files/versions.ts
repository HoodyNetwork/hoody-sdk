// Earlier versions of a file, as the files program's journal keeps them.
//
//   - versionsOf(raw) reads a page of ?history: each version whose content is kept, by the file's own number for it. A
//     record of anything else (rights, owner, a content too large or not text) is no version a person can get back.
//   - `known` says whether the file as it is now is what the newest record says. Only then is the text of now in the list
//     too, and only then may a version take its place; else it goes beside it under a name of its own.
import { api, download } from '@core';
import { useEffect, useState } from 'react';
import { target as targetOf, type FilesComputer } from './data';
import { partsOf } from './logic';
import { fileHeadRoute, sinceRoute, VERSION_BYTES, versionRoute, versionsRoute } from './routes';

export interface Version { readonly seq: number; readonly at: number; readonly size: number | null }
export interface Versions { readonly items: readonly Version[]; readonly known: boolean; readonly next: number | null }

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const nat = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** A page of a file's history, or null when the answer is none. Oldest first, as the program gives it. */
export function versionsOf(raw: unknown): Versions | null {
  const d = obj(raw);
  if (!d || !Array.isArray(d.revisions) || typeof d.has_more !== 'boolean') return null;
  const items: Version[] = [];
  for (const r of d.revisions) {
    const x = obj(r);
    if (!x) return null;
    // A change keeps what the file was after it (blob_after); a copy or a move keeps the content it brought (blob).
    const kept = typeof x.blob_after === 'boolean' ? x.blob_after : x.blob === true;
    if (!kept || !nat(x.seq) || x.seq < 1 || !nat(x.ts)) continue;
    items.push({ seq: x.seq, at: x.ts, size: nat(x.size_after) ? x.size_after : nat(x.size) ? x.size : null });
  }
  return { items, known: d.head_matches_disk === true, next: d.has_more && nat(d.next_after_id) ? d.next_after_id : null };
}

const callOf = (c: FilesComputer, path: string) => ({ target: targetOf({ id: c.id, project: c.project_id ?? '', server: c.server_name ?? '', path }), params: { parts: partsOf(path) } });
/** Pages of 1,000 records read at most: a file changed more often than that shows its newest ones. */
const PAGES = 5;
export async function readVersions(c: FilesComputer, path: string, signal: AbortSignal): Promise<Versions> {
  const all: Version[] = [];
  let after = 0;
  for (let n = 0; ; n++) {
    const page = versionsOf(await api(versionsRoute as never, { ...callOf(c, path), signal, query: { history: '', limit: '1000', after_id: String(after) } }));
    if (!page) throw new Error('NOT_A_HISTORY');
    all.push(...page.items);
    if (page.next === null || n + 1 >= PAGES) return { items: all.reverse(), known: page.known, next: page.next };
    after = page.next;
  }
}

/** A version's content, as it was. */
export async function readVersion(c: FilesComputer, path: string, seq: number, signal?: AbortSignal): Promise<Blob> {
  const got = await download(versionRoute, { ...callOf(c, path), ...(signal ? { signal } : {}), query: { revision: String(seq) }, maxBytes: VERSION_BYTES });
  return new Blob(got.parts);
}
/** What changed from a version to the file now: the lines without the diff's own two title lines. '' = nothing did. */
export const linesOf = (diff: string): string => diff.replace(/^--- .*\n\+\+\+ .*\n/, '').replace(/^@@ .* @@.*$/gm, '…').replace(/^…\n/, '').trimEnd();

export interface Since { readonly text: string; readonly etag: string | null }
/** The file's tag first, then what changed: a write in between makes the tag old, and a replace bound to it is refused. */
export async function readSince(c: FilesComputer, path: string, seq: number, signal: AbortSignal): Promise<Since> {
  const head = await api(fileHeadRoute as never, { ...callOf(c, path), signal }) as { etag?: unknown } | null;
  const got = await download(sinceRoute, { ...callOf(c, path), signal, query: { diff: '', from_seq: String(seq) }, maxBytes: VERSION_BYTES });
  const etag = typeof head?.etag === 'string' && !head.etag.startsWith('W/') ? head.etag : null;
  return { text: linesOf(await new Blob(got.parts).text()), etag };
}

export type Read<T> = { readonly at: 'reading' } | { readonly at: 'read'; readonly value: T } | { readonly at: 'failed'; readonly error: unknown };
/** One read of this window, again for every `key`; an answer for another key, or a window that closed, is dropped. */
export function useRead<T>(key: string | null, run: (signal: AbortSignal) => Promise<T>): Read<T> {
  const [got, setGot] = useState<{ key: string; read: Read<T> } | null>(null);
  useEffect(() => {
    if (key === null) return undefined;
    const ac = new AbortController();
    const say = (read: Read<T>) => { if (!ac.signal.aborted) setGot({ key, read }); };
    run(ac.signal).then((value) => say({ at: 'read', value }), (error: unknown) => say({ at: 'failed', error }));
    return () => ac.abort();
    // The key names everything the read depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return got && got.key === key ? got.read : { at: 'reading' };
}
