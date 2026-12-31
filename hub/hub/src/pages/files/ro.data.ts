// The read-only actions' data: a preview's bytes and a search below a folder, all through core.
// Nothing here changes anything, so nothing is held (the unknown-outcome rule has nothing to keep).
//
// Contract, in plain words:
//   - usePreview(c, path, name, enabled) reads one file's preview while `enabled` (the preview is open): an image's
//     thumbnail as bytes (?thumbnail&size=1024, at most 512 KiB) shown as a data: URL, anything else as its first 400
//     lines (?lines=1-401, at most 256 KiB: the 401st line only says there is more). Each read starts fresh, and an answer for another file or a closed preview
//     is dropped. States: loading, image, text, off (thumbnails are off: 403), big (over the byte bound), notImage
//     (the bytes are no picture the Hub shows), notText (a NUL byte), gone (404), failed (anything else).
//   - useFind(c, base, q, round, enabled) searches names and paths below `base` (one part deep or more) for `q`
//     through ?q=; select reads it with foundOf, so an answer that is not a listing is an error, never "nothing
//     found". `round` counts the person's asks: each ask is a fresh search, never a cached answer.
import { coreSource, download, type SourceTable } from '@core';
import { useCallback, useEffect, useState } from 'react';
import type { FilesComputer } from './data';
import { blockedPath, partsOf } from './logic';
import { ROW_THUMB_BYTES, ROW_THUMB_SIZE, THUMB_BYTES, THUMB_SIZE, TEXT_ASK, TEXT_BYTES, TEXT_FIRST, TEXT_LINES, foundOf, imageDataUrl, previewKind, textHitsOf, TEXT_HITS, TEXT_HITS_FILE, textPreviewOf, type Found, type TextHit } from './ro';
import { findRoutes, linesRoutes, textRoutes, thumbRoutes } from './ro.routes';

interface At { id: string; project: string; server: string; path: string }
const atOf = (c: FilesComputer | undefined, path: string): At => ({ id: c?.id ?? '', project: c?.project_id ?? '', server: c?.server_name ?? '', path });
const placed = (p: At) => !!(p.id && p.project && p.server);
const target = (p: At) => ({ project: { id: p.project }, container: { id: p.id, server_name: p.server } });
const params = (p: At) => Object.fromEntries(partsOf(p.path).map((s, i) => [`p${i}`, s]));

export type PreviewState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'image'; readonly url: string }
  | { readonly kind: 'text'; readonly text: string; readonly lines: number; readonly more: boolean }
  | { readonly kind: 'off' | 'big' | 'notImage' | 'notText' | 'gone' | 'failed'; readonly error?: unknown };

/** How a failed preview read reads (see the contract). */
export function previewProblem(err: unknown, image: boolean): PreviewState {
  const e = (err ?? {}) as { kind?: unknown; status?: unknown };
  if (e.kind === 'too_large') return { kind: 'big' };
  if (e.status === 404) return { kind: 'gone' };
  if (image && e.status === 403) return { kind: 'off' };
  return { kind: 'failed', error: err };
}

/** An image as a small picture for its row, as a data: URL; null when the answer is no picture. Throws what the read throws (a 403:
 *  small pictures are switched off on this computer; `too_large`: over ROW_THUMB_BYTES). */
export async function readThumb(c: FilesComputer, path: string, signal: AbortSignal): Promise<string | null> {
  const p = atOf(c, path);
  const route = thumbRoutes[partsOf(path).length - 1];
  if (!route || !placed(p) || blockedPath(path)) return null;
  const res = await download(route, { target: target(p), params: params(p), signal, query: { thumbnail: '', size: ROW_THUMB_SIZE }, maxBytes: ROW_THUMB_BYTES });
  return imageDataUrl(new Uint8Array(await new Blob(res.parts).arrayBuffer()));
}

const LOADING: PreviewState = { kind: 'loading' };

/** `from`: the first line of a text shown (1: the top); past the file's end the answer is a text of no lines. `readable` false: by its
 *  name no text (a film, a document of an office program), so it is not read at all and says notText; a picture is still shown. */
export function usePreview(c: FilesComputer | undefined, path: string, name: string, enabled: boolean, from = 1, readable = true): { state: PreviewState; retry: () => void } {
  // The state keeps the key of the read it answers: a render for another file (its effect not run yet) gets loading,
  // never the last file's bytes under the new file's name.
  const [got, setGot] = useState<{ of: string; state: PreviewState }>({ of: '', state: { kind: 'loading' } });
  const [round, setRound] = useState(0);
  const p = atOf(c, path);
  const image = previewKind(name) === 'image';
  const key = `${p.id}|${p.project}|${p.server}|${path}|${image}|${from}|${readable}`;
  useEffect(() => {
    if (!enabled) return;
    const setState = (state: PreviewState) => setGot({ of: key, state });
    const n = partsOf(path).length;
    const route = (image ? thumbRoutes : linesRoutes)[n - 1];
    setState({ kind: 'loading' });
    if (!route || !placed(p) || blockedPath(path)) { setState({ kind: 'failed' }); return; }
    if (!image && !readable) { setState({ kind: 'notText' }); return; }
    const ac = new AbortController();
    let live = true;
    const read = (lines: string) => download(route, {
      target: target(p), params: params(p), signal: ac.signal,
      query: image ? { thumbnail: '', size: THUMB_SIZE } : { lines },
      maxBytes: image ? THUMB_BYTES : TEXT_BYTES,
    }).then(async (res) => new Uint8Array(await new Blob(res.parts).arrayBuffer()));
    read(from > 1 ? `${from}-${from + TEXT_LINES}` : TEXT_ASK).then((bytes) => {
      if (!live) return;
      if (image) {
        const url = imageDataUrl(bytes);
        setState(url ? { kind: 'image', url } : { kind: 'notImage' });
        return;
      }
      const shown = textPreviewOf(bytes);
      setState(shown === null ? { kind: 'notText' } : { kind: 'text', ...shown });
    }, (err: unknown) => {
      if (!live) return;
      // Too big with the look-ahead line: the shown lines are asked on their own; that the file goes on is then known.
      if (image || (err as { kind?: unknown } | null)?.kind !== 'too_large') { setState(previewProblem(err, image)); return; }
      read(from > 1 ? `${from}-${from + TEXT_LINES - 1}` : TEXT_FIRST).then((bytes) => {
        if (!live) return;
        const shown = textPreviewOf(bytes);
        // The file goes on only if this read still holds every shown line: one that came back shorter is a file that
        // shrank between the two reads, and says what this read found.
        setState(shown === null ? { kind: 'notText' } : { kind: 'text', ...shown, more: shown.more || shown.lines >= TEXT_LINES });
      }, (e: unknown) => { if (live) setState(previewProblem(e, image)); });
    });
    return () => { live = false; ac.abort(); };
    // key names everything the read depends on; round is Try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, round]);
  const retry = useCallback(() => setRound((r) => r + 1), []);
  return { state: enabled && got.of === key ? got.state : LOADING, retry };
}

// ── Find by name ────────────────────────────────────────────────────────────────────────────────────────────
interface FindParams extends At { q: string; round: number }
export interface FoundList { readonly base: string; readonly items: readonly Found[]; readonly capped: boolean }
const reads: Record<string, NonNullable<SourceTable['reads']>[string]> = {};
findRoutes.forEach((route, i) => {
  reads[`find${i + 1}`] = {
    route,
    input: (p: FindParams) => (placed(p) ? { target: target(p), params: params(p), query: { q: p.q } } : { params: params(p), query: { q: p.q } }),
    select: (raw: unknown, p: FindParams): FoundList => {
      const got = foundOf(raw, p.path);
      if (!got) throw new Error('NOT_A_LISTING');
      return { base: p.path, ...got };
    },
    staleTime: 30_000,
  };
});
/** The lines a search inside files found (`cut`: it stopped before its end). */
export interface TextList { readonly base: string; readonly items: readonly TextHit[]; readonly cut: boolean }
textRoutes.forEach((route, i) => {
  reads[`text${i + 1}`] = {
    route,
    input: (p: FindParams) => {
      const query = { pattern: p.q, fixed_string: 'true', ignore_case: 'true', max_count: String(TEXT_HITS_FILE), max_matches: String(TEXT_HITS) };
      return placed(p) ? { target: target(p), params: params(p), query } : { params: params(p), query };
    },
    select: (raw: unknown, p: FindParams): TextList => {
      const got = textHitsOf(raw, p.path);
      if (!got) throw new Error('NOT_A_LISTING');
      return { base: p.path, ...got };
    },
    staleTime: 30_000,
  };
});
const source = coreSource('files-find', { reads });

/** Searches below `base` while `enabled` and `q` is set (findQuery checked it). */
export function useFind(c: FilesComputer | undefined, base: string, q: string, round: number, enabled: boolean) {
  const n = partsOf(base).length;
  const ok = !!c && n >= 1 && n <= findRoutes.length && !blockedPath(base) && !!q;
  return source.useQuery<FoundList, FindParams>(`find${ok ? n : 1}`, { ...atOf(c, base), q, round }, { enabled: enabled && ok });
}

/** Searches inside the text files below `base`, upper and lower case alike, the text taken as it is written. */
export function useFindText(c: FilesComputer | undefined, base: string, q: string, round: number, enabled: boolean) {
  const n = partsOf(base).length;
  const ok = !!c && n >= 1 && n <= textRoutes.length && !blockedPath(base) && !!q;
  return source.useQuery<TextList, FindParams>(`text${ok ? n : 1}`, { ...atOf(c, base), q, round }, { enabled: enabled && ok });
}
