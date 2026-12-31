// The files of New chat's message while it is not sent: they live exactly as long as its words (draftKeep.ts). In memory only, kept
// while another page is open, taken along by the start, back in the box when that start sent nothing or is not followed any more,
// and gone (their thumbnails let go) once the chat they went to is open or the account goes.
// They are read and judged by the rules of every message (@ask/io attach, readFiles), as in an open chat.
import { onBump } from '@core';
import type { Starter } from '@kit';
import { attach as A, readFiles, revoke } from '@ask/io';
import { useSyncExternalStore } from 'react';

interface Box {
  files: readonly A.Att[];
  /** Files that were not added, each with its reason. */
  refused: readonly A.Refusal[];
  /** Reads still on. */
  reading: number;
}
const EMPTY: Box = { files: [], refused: [], reading: 0 };
let box = EMPTY;
/** The files a start took, by its place (computer and realm). */
const started = new Map<string, readonly A.Att[]>();
/** Bumped when the account goes: a read that ends after that keeps nothing. */
let gen = 0;
let chain: Promise<void> = Promise.resolve();

const subs = new Set<() => void>();
const set = (next: Partial<Box>): void => { box = { ...box, ...next }; for (const f of subs) f(); };
let heard: () => void = () => undefined;
/** Calls `f` when the person's files at the box change (not when they go with the account). */
export const onFiles = (f: () => void): void => { heard = f; };
const put = (next: Partial<Box>): void => { set(next); heard(); };
/** Whether files stand at the box. */
export const filesHere = (): boolean => box.files.length > 0;
/** Files stood here before a reload of the tab, which cannot bring them back: said once, where files that were not added are. */
export const filesLost = (): void => set({ refused: [{ key: 'ask.attGone', name: '' }] });
const subscribe = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
const letGo = (list: readonly A.Att[]): void => { for (const x of list) if (x.kind === 'image') revoke(x.url); };
const count = (kind: A.Att['kind']) => box.files.filter((x) => x.kind === kind).length;

onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  gen += 1;
  letGo(box.files);
  for (const list of started.values()) letGo(list);
  started.clear();
  set(EMPTY);
});

/** Adds files, one pick after another. `typed`: the message as it stands when they are read (all of it together must fit). */
export function addFiles(given: readonly File[] | Promise<readonly File[]>, typed: () => string): void {
  if ('length' in given && given.length === 0) return;
  const at = gen;
  put({ reading: box.reading + 1 });
  chain = chain.then(async () => {
    let read: A.Prepared[] = [];
    const list = await given;
    try { read = await readFiles(list, { imgs: A.IMG_MAX - count('image'), texts: A.TXT_MAX - count('text') }); }
    catch { read = list.map((f) => ({ ok: false as const, why: { key: 'ask.attReadFail', name: A.safeName(f.name, 'file') } })); }
    const add = read.flatMap((p) => (p.ok ? [p.att] : []));
    if (gen !== at) return letGo(add);
    const r = A.admit(box.files, add, typed());
    letGo(add.filter((x) => !r.list.includes(x)));
    put({ files: r.list, refused: [...read.flatMap((p) => (p.ok ? [] : [p.why])), ...r.refused] });
  }).catch(() => undefined).finally(() => { if (gen === at) put({ reading: Math.max(0, box.reading - 1) }); });
}

export function removeFile(id: string): void {
  letGo(box.files.filter((x) => x.id === id));
  put({ files: box.files.filter((x) => x.id !== id) });
}
export const dismissRefused = (): void => put({ refused: [] });

/** The files as a start carries them. */
export const startParts = (files: readonly A.Att[]) => {
  const imgs = files.filter((x): x is A.Img => x.kind === 'image'), texts = files.filter((x): x is A.TextFile => x.kind === 'text');
  return {
    ...(imgs.length ? { images: imgs.map((x) => ({ name: x.name, mime: x.media, data: x.data })) } : {}),
    ...(texts.length ? { files: texts.map((x) => ({ name: x.name, text: x.text })) } : {}),
  };
};

/** A start took the box's files. Once its chat opened they are done, also while no New chat is open. */
export function filesTook(place: string, starter: Starter): void {
  if (box.files.length === 0) return;
  const mine = box.files;
  started.set(place, mine);
  put({ files: [], refused: [] });
  const off = starter.subscribe(() => {
    const { k } = starter.state().phase;
    if (k === 'waiting' || k === 'starting' || k === 'unknown') return;
    off();
    if (k === 'opened' && started.get(place) === mine) filesDone(place);
  });
}
/** The chat they went to is open. */
export function filesDone(place: string): void {
  letGo(started.get(place) ?? []);
  started.delete(place);
}
/** Nothing was sent, or the start is not followed any more: they come back, before what was added since. */
export function filesBack(place: string): void {
  const back = started.get(place);
  if (!back) return;
  started.delete(place);
  // Together they may be more than one message takes: what does not fit is said by its name.
  const r = A.admit(back, box.files, '');
  letGo(box.files.filter((x) => !r.list.includes(x)));
  put({ files: r.list, refused: r.refused });
}

const now = () => box;
/** The files at the box, the ones that were not added, and whether one is still being read. */
export const useStartFiles = (): Box => useSyncExternalStore(subscribe, now, now);
