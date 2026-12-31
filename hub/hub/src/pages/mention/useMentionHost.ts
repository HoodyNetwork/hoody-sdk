// "@" of a message box on real computers: which computers the chat may use, what is on them, and the mentions of the draft. Every message box
// takes it from here (links.ts), so the list and its limits are the same everywhere. Limits: a computer outside the chat's realm is not
// shown at all, not even by name; one the chat may not use, or that is off, is shown gray with the reason. A mention gives no right.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { computerLifecycle, computerShownState, computerState, useCore } from '@core';
import { mentionSearched, mentionsKept, mentionStrings, mentionWants, MENTION_SECTIONS, useNow, useStrings, type KeptMention, type Mention, type MentionComputer, type MentionHost } from '@kit';
import { useFilesComputers, type FilesComputer } from '../files/links';
import { notesApi } from '../notes/links';
import { isPart, mentionReads, plainName, readAccount, readFolder, readThings, type MentionReads } from './reads';

export interface MentionFor {
  /** The chat's realm: 'global' for one that has the whole account; 'all' while it is not settled, then only the chat's own computer shows. */
  realm: string;
  /** The chat's computer, as a target's parts, and its folder. An empty name: not known here, the list of computers has it. */
  own: { id: string; name: string; project: string; server: string; folder: string } | null;
  /** Why the chat can't use a computer, in a few words (a Bot's own list), with the way to change that; null when it can. */
  reach?: (c: FilesComputer) => { why: string; way?: { label: string; onPress: () => void } } | null;
  /** Names the draft: its mentions are kept under it. */
  draft: string;
}

const ACCOUNT = 'computers';
const HOME = '/home/user/';
const RECENT_KEPT = 12;
/** How long after a failed read of the account's computers it is made again, while a draft waits for it. */
const AGAIN_MS = 15_000;
/** A read that takes longer is said. */
const SLOW_MS = 1500;

// Kept in memory only, and apart for each sign-in; the picks of a draft are the kit's (mentionsKept), where a message taken back finds them.
interface Store { reads: MentionReads; recent: readonly Mention[] }
let stores: { who: string; store: Store } | null = null;
function storeOf(who: string): Store {
  mentionsKept.signIn(who);
  if (stores?.who !== who) stores = { who, store: { reads: mentionReads(), recent: [] } };
  return stores.store;
}
const lifecycle = computerLifecycle.forPage('ai');

/** The computers of the chat's realm, its own first. One whose realms the list does not say is left out: its name may be another realm's. */
export function mentionComputers(rows: readonly FilesComputer[], at: Pick<MentionFor, 'realm' | 'own' | 'reach'>, offOf: (c: FilesComputer) => MentionComputer['off'] | undefined): MentionComputer[] {
  const own = at.own?.id;
  return rows
    .filter((c) => c.id === own || at.realm === 'global' || c.realm_ids?.includes(at.realm) === true)
    .sort((a, b) => Number(b.id === own) - Number(a.id === own))
    .map((c) => {
      const off = at.reach?.(c) ?? offOf(c);
      return { id: c.id, name: c.name, color: c.color ?? null, state: computerShownState(c), ...(off ? { off } : {}) };
    });
}

/** The draft's mentions, for the send (mentionsPacked) and for the box. */
export function useMentionHost(at: MentionFor | null): MentionHost | null {
  const t = useStrings(mentionStrings);
  const { account, realm: top } = useCore();
  // A box that is only drawn asks for the first page of the computers; the others are read once its "@" is open, or something needs them (below).
  const [further, setFurther] = useState(false);
  const list = useFilesComputers({ firstPage: !further });
  // Made at the first note asked for: a box that is only drawn needs none.
  const made = useRef<ReturnType<typeof notesApi> | null>(null);
  const notes = useCallback(() => (made.current ??= notesApi()), []);
  const store = storeOf(account ?? '');
  const { reads } = store;
  const version = useSyncExternalStore(reads.subscribe, reads.version, reads.version);
  const [picked, setPicked] = useState(0);
  const [starting, setStarting] = useState<ReadonlySet<string>>(new Set());

  const again = useRef<() => void>(() => undefined);
  const start = useCallback((c: FilesComputer) => {
    setStarting((was) => new Set(was).add(c.id));
    void lifecycle.run({ id: c.id, op: 'start' }).finally(() => {
      setStarting((was) => { const next = new Set(was); next.delete(c.id); return next; });
      list.retry();
      reads.stale(ACCOUNT);
      again.current();
    });
  }, [list, reads]);

  const realm = at?.realm;
  // The Hub's own list holds the realm shown at the top. A chat of another one reads the account's, once its "@" is open or its draft mentions something.
  const elsewhere = realm !== undefined && realm !== 'all' && top !== 'all' && top !== realm;
  const whole = elsewhere ? reads.get<FilesComputer>(ACCOUNT) : null;
  const rows = whole === null ? list.rows : whole === 'reading' || whole === 'failed' ? null : whole;
  // A folder whose path can't be written in one line is as none.
  const own = at?.own && at.own.folder !== '' && !plainName(at.own.folder) ? { ...at.own, folder: '' } : at?.own;
  const reach = at?.reach;
  const ownKey = own ? `${own.id}|${own.name}|${own.project}|${own.server}|${own.folder}` : '';
  // The chat's computer is there before the list is, and when the list leaves it out.
  const files = useMemo(() => {
    const all = rows ?? [];
    if (!own?.name || all.some((c) => c.id === own.id)) return all;
    const mine: FilesComputer = { id: own.id, name: own.name, project_id: own.project, server_name: own.server, status: 'running', rules: 'unknown' };
    return [mine, ...all];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ownKey names the computer
  }, [rows, ownKey]);
  const computers = useMemo(() => (realm === undefined ? [] : mentionComputers(files, { realm, own: own ?? null, ...(reach ? { reach } : {}) }, (c) => {
    // Its server has run out: starting it would do nothing.
    if (c.server_expired) return { why: t('off.expired') };
    const state = computerState(c.status);
    if (state === 'stopped') return { why: t('off.stopped'), way: { label: t('start'), busy: starting.has(c.id), onPress: () => start(c) } };
    if (state !== 'running') return { why: t('off.notReady') };
    return c.project_id && c.server_name ? undefined : { why: t('off.notReady') };
  })), [files, realm, ownKey, reach, starting, start, t]); // eslint-disable-line react-hooks/exhaustive-deps -- ownKey names the computer

  // `want` keeps one identity; what it reads is what the list shows then.
  const now = useRef({ computers, files, own, elsewhere });
  now.current = { computers, files, own, elsewhere };
  const terminalName = useCallback((id: string) => t('terminal.name', { id }), [t]);
  const asked = useRef<string | null>(null);
  const want = useCallback((query: string | null) => {
    asked.current = query;
    if (query === null) return;
    const { computers: seen, files: all, own: mine } = now.current;
    if (now.current.elsewhere) reads.ask(ACCOUNT, readAccount); else setFurther(true);
    const usable = (id: string): FilesComputer | undefined => (seen.some((c) => c.id === id && !c.off) ? all.find((c) => c.id === id) : undefined);
    const w = mentionWants(query, { own: mine ?? null, computers: seen });
    const dir = w.folder;
    const c = dir ? usable(dir.computer) : undefined;
    if (dir && c) reads.ask(`folder|${c.id}|${dir.dir}`, () => readFolder(c, dir.dir));
    const things = (x: FilesComputer, section: (typeof MENTION_SECTIONS)[number], searchOn?: string) => reads.ask(`${section}|${x.id}`, () => readThings(x, section, notes, terminalName), searchOn);
    if (w.things === 'all') {
      // Only once something is typed: opening the list asks no other computer.
      if (w.ask.at !== 'all') return;
      for (const x of mentionSearched(w.ask.words, seen)) { const f = usable(x.id); if (f) for (const section of MENTION_SECTIONS) things(f, section, x.id); }
    } else if (w.things) {
      const f = usable(w.things.computer);
      if (f) things(f, w.things.section);
    }
  }, [reads, notes, terminalName]);
  // A computer that comes to be there (the list is read, one was started) while the "@" list is open is asked then.
  const there = computers.filter((c) => !c.off).map((c) => c.id).join(' ');
  useEffect(() => { want(asked.current); }, [want, there, ownKey, elsewhere]);
  again.current = () => want(asked.current);

  const draft = at?.draft ?? '';
  const onPicked = useCallback((text: string, m: Mention) => {
    mentionsKept.add(draft, [[text, realm === undefined ? m : { ...m, realm }]]);
    const same = (x: Mention) => x.kind === m.kind && x.computer.id === m.computer.id && x.path === m.path && x.id === m.id;
    store.recent = [m, ...store.recent.filter((x) => !same(x))].slice(0, RECENT_KEPT);
    setPicked((n) => n + 1);
  }, [store, draft, realm]);

  const readKept = () => mentionsKept.of(draft);
  const kept = useSyncExternalStore(mentionsKept.subscribe, readKept, readKept);
  // The first page lacks a computer the draft names, or the chat's own one whose name only the list knows: the others are read without an "@".
  const has = (id: string) => rows?.some((c) => c.id === id) === true;
  const lacks = realm !== undefined && !elsewhere && rows !== null && ((!!own && !own.name && !has(own.id)) || [...kept.values()].some((m) => !has(m.computer.id)));
  useEffect(() => { if (lacks) setFurther(true); }, [lacks]);
  // What the draft mentions already needs that list too, with no "@" open: only it says whether those computers are this realm's.
  const mentions = elsewhere && kept.size > 0;
  // A read that failed is made again at once for another realm, and by itself as long as the draft needs it.
  useEffect(() => {
    if (!mentions) return;
    if (reads.get(ACCOUNT) === 'failed') reads.stale(ACCOUNT);
    reads.ask(ACCOUNT, readAccount);
  }, [mentions, realm, reads]);
  const failed = mentions && whole === 'failed';
  useEffect(() => {
    if (!failed) return;
    const id = setTimeout(() => { reads.stale(ACCOUNT); reads.ask(ACCOUNT, readAccount); }, AGAIN_MS);
    return () => clearTimeout(id);
  }, [failed, reads]);
  // The same for the Hub's own list, where that is the one the draft needs.
  const { retry } = list;
  const ownFailed = whole === null && kept.size > 0 && list.failed;
  // A list that kept its rows stays failed while it is read again: asked at every turn of the clock, not once.
  const turn = useNow(ownFailed, AGAIN_MS);
  const askedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!ownFailed) { askedAt.current = null; return; }
    // The clock's first time is when it failed; from there one read each turn (a timer may come a moment early).
    askedAt.current ??= turn;
    if (turn - askedAt.current < AGAIN_MS / 2) return;
    askedAt.current = turn;
    retry();
  }, [ownFailed, turn, retry]);
  // A pick made while the chat was to have another realm counts only if its computer is one of this realm's too; else its words are plain text.
  const known = useMemo(() => {
    const here = new Set(computers.map((c) => c.id));
    const gone = new Set(files.filter((c) => !here.has(c.id)).map((c) => c.id));
    const stays = (m: KeptMention) => here.has(m.computer.id) || (!gone.has(m.computer.id) && (m.realm === undefined || m.realm === realm));
    return [...kept.values()].every(stays) ? kept : new Map([...kept].filter(([, m]) => stays(m)));
  }, [kept, files, computers, realm]);
  const recent = store.recent;
  const missing = (whole === null ? list.failed : whole === 'failed') ? 'failed' as const
    : rows === null || (whole === null && list.more && !list.complete) ? 'reading' as const : undefined;
  // Lost is said only once it is certain: a realm is chosen and the whole list of computers is read. Until then the same ones are said to
  // be unchecked, a read that is quick aside.
  const out = useMemo(() => (known === kept || realm === 'all' ? undefined : new Map([...kept].filter(([text]) => !known.has(text)))), [known, kept, realm]);
  // The first page alone never makes it certain.
  const needsAll = out !== undefined && !elsewhere;
  useEffect(() => { if (needsAll) setFurther(true); }, [needsAll]);
  const open = out !== undefined && (missing !== undefined || (whole === null ? list.capped : Array.isArray(whole) && isPart(whole)));
  const waits = missing === 'reading';
  // Once it is said it stays while the read is made again, so the line does not come and go.
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (!open) { setSaid(false); return; }
    const id = setTimeout(() => setSaid(true), waits ? SLOW_MS : 0);
    return () => clearTimeout(id);
  }, [open, waits]);
  const lost = open ? undefined : out;
  const unchecked = open && (said || !waits) ? out : undefined;
  return useMemo<MentionHost | null>(() => (realm === undefined ? null : {
    own: own ? { id: own.id, ...(own.folder ? { folder: own.folder } : {}) } : null,
    computers: rows === null && !own?.name ? null : computers,
    ...(missing ? { missing } : {}), ...(lost ? { lost } : {}), ...(unchecked ? { unchecked } : {}),
    recent, known, want, onPicked,
    folder: (computer, dir) => reads.get(`folder|${computer}|${dir}`),
    things: (computer, section) => reads.get(`${section}|${computer}`),
    home: () => HOME,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` and `picked` say that the reads and the picks changed
  }), [realm, ownKey, rows === null, computers, missing, lost, unchecked, recent, known, want, onPicked, reads, version, picked]);
}

/** The mentions of a draft now, for a send outside of rendering. */
export const mentionsOfDraft = (account: string | null, draft: string): ReadonlyMap<string, Mention> => { storeOf(account ?? ''); return mentionsKept.of(draft); };
