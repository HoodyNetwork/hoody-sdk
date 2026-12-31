// The files of a message box on the page of a thing (askhere), while its message is not sent: read and judged by the rules of every message
// (@ask/io attach, readFiles), in the words of the chat's own box. In memory only and by box, so they stay while its page is away, as its
// words do. The start gets copies of its own, so a message that was not sent has them all here still.
import { keepsChanges, onBump } from '@core';
import { formatBytes, formatNumber, useStrings, type ComposerAttachment } from '@kit';
import { attach as A, readFiles, revoke } from '@ask/io';
import { useCallback, useSyncExternalStore } from 'react';
import strings from './BoxFiles.strings.en.json';

interface Box { files: readonly A.Att[]; refused: readonly A.Refusal[]; reading: number }
const EMPTY: Box = { files: [], refused: [], reading: 0 };
const all = new Map<string, Box>();
/** Bumped when the account goes: a read that ends after that keeps nothing. */
let gen = 0;
let chain: Promise<void> = Promise.resolve();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
const at = (key: string): Box => all.get(key) ?? EMPTY;
function put(key: string, next: Partial<Box>): void {
  const box = { ...at(key), ...next };
  if (box.files.length + box.refused.length + box.reading === 0) all.delete(key);
  else all.set(key, box);
  for (const f of subs) f();
}
const letGo = (list: readonly A.Att[]): void => { for (const x of list) if (x.kind === 'image') revoke(x.url); };
const drop = (key: string, ids: readonly string[]): void => {
  const { files } = at(key);
  letGo(files.filter((x) => ids.includes(x.id)));
  put(key, { files: files.filter((x) => !ids.includes(x.id)) });
};

/** Every box is emptied (the account goes; tests). */
export function forgetBoxFiles(): void {
  gen += 1;
  for (const { files } of all.values()) letGo(files);
  all.clear();
  for (const f of subs) f();
}
onBump((reason) => { if (!keepsChanges(reason)) forgetBoxFiles(); });

function add(key: string, given: readonly File[] | Promise<readonly File[]>, typed: () => string): void {
  if ('length' in given && given.length === 0) return;
  const mine = gen;
  put(key, { reading: at(key).reading + 1 });
  const count = (kind: A.Att['kind']) => at(key).files.filter((x) => x.kind === kind).length;
  chain = chain.then(async () => {
    const list = await given;
    let read: A.Prepared[];
    try { read = await readFiles(list, { imgs: A.IMG_MAX - count('image'), texts: A.TXT_MAX - count('text') }); }
    catch { read = list.map((f) => ({ ok: false as const, why: { key: 'ask.attReadFail', name: A.safeName(f.name, 'file') } })); }
    const got = read.flatMap((p) => (p.ok ? [p.att] : []));
    if (gen !== mine) return letGo(got);
    const r = A.admit(at(key).files, got, typed());
    letGo(got.filter((x) => !r.list.includes(x)));
    put(key, { files: r.list, refused: [...read.flatMap((p) => (p.ok ? [] : [p.why])), ...r.refused] });
  }).catch(() => undefined).finally(() => { if (gen === mine) put(key, { reading: Math.max(0, at(key).reading - 1) }); });
}

/** The files as a start carries them. */
const startParts = (files: readonly A.Att[]) => {
  const imgs = files.filter((x): x is A.Img => x.kind === 'image'), texts = files.filter((x): x is A.TextFile => x.kind === 'text');
  return {
    ...(imgs.length ? { images: imgs.map((x) => ({ name: x.name, mime: x.media, data: x.data })) } : {}),
    ...(texts.length ? { files: texts.map((x) => ({ name: x.name, text: x.text })) } : {}),
  };
};

export interface BoxFiles {
  attachments: ComposerAttachment[];
  onAddFiles: (files: readonly File[] | Promise<readonly File[]>) => void;
  onRemoveAttachment: (id: string) => void;
  /** How many pictures still go with the message. */
  room: number;
  /** Files that were not added, each with its reason. */
  refused: string[];
  dismiss: () => void;
  /** Why the message can't go with its files now; '' when it can. */
  why: string;
  /** What a start carries, and what to call once it arrived: its files leave the box, later ones stay. */
  take: () => { parts: ReturnType<typeof startParts>; arrived: () => void };
}

/** `whole`: the message as it would go, without its files. */
export function useBoxFiles(key: string, whole: string): BoxFiles {
  const t = useStrings(strings);
  const read = () => at(key);
  const { files, refused, reading } = useSyncExternalStore(subscribe, read, read);
  const line = (k: string, name = '', size?: number) => t(`att.${k.slice(7, 8).toLowerCase()}${k.slice(8)}` as 'att.notText', { name, size: size === undefined ? '' : formatBytes(size) });
  const blocked = reading > 0 ? 'ask.attReading' : A.sendBlock(whole, files, 'create');
  return {
    attachments: files.map((x) => ({
      id: x.id, kind: x.kind, name: x.name, url: x.kind === 'image' ? x.url : null,
      meta: x.kind === 'text' ? t('att.lines', { count: x.lines, n: formatNumber(x.lines) })
        : x.resized ? t('att.resized', { from: formatBytes(x.resized.from), to: formatBytes(x.resized.to) }) : formatBytes(x.bytes),
    })),
    onAddFiles: (given) => add(key, given, () => whole),
    onRemoveAttachment: (id) => drop(key, [id]),
    room: A.IMG_MAX - files.filter((x) => x.kind === 'image').length,
    refused: refused.map((r) => line(r.key, r.name, r.size)),
    dismiss: useCallback(() => put(key, { refused: [] }), [key]),
    why: blocked ? line(blocked) : '',
    take: () => { const ids = files.map((x) => x.id); return { parts: startParts(files), arrived: () => drop(key, ids) }; },
  };
}
