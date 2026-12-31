// What the "@" list shows for a query, from what is already known: pure, so a letter typed is answered at once. The host (pages/mention)
// reads what the query asks for and hands the answers in as they come; one computer that is slow or silent holds up nothing but its own rows.
import type { ComputerShownState } from '@core';
import type { IconName } from '../icons';
import type { Translate } from '../strings';
import { mentionAsk, mentionBody, mentionLabel, mentionName, SECTIONS, type Mention, type MentionAsk, type MentionPlace, type Section } from './mention.pure';
import type strings from './strings.en.json';

/** One read: not asked yet or on its way, failed, or here. */
export type MentionRead<T> = 'reading' | 'failed' | readonly T[];

export interface MentionFile {
  name: string;
  dir: boolean;
}
/** A note, a program or a terminal of one computer. */
export interface MentionThing {
  id: string;
  name: string;
  line?: string;
  notebook?: string;
}
export interface MentionComputer extends MentionPlace {
  color?: string | null;
  state?: ComputerShownState;
  /** Why nothing of it can be mentioned here, and the way out. */
  off?: { why: string; way?: { label: string; onPress: () => void; busy?: boolean } };
}

/** What the host knows now. */
export interface MentionWorld {
  /** The chat's computer and its folder (absolute). Without a folder ("" or absent) the chat has none to list. */
  own: { id: string; folder?: string } | null;
  /** The computers of the chat's realm, the chat's own first; null while the list is read. */
  computers: readonly MentionComputer[] | null;
  /** Why `computers` may not be all of them: still being read, or not read. */
  missing?: 'reading' | 'failed';
  /** What was mentioned or opened lately, newest first. */
  recent: readonly Mention[];
  /** A folder of a computer by its absolute path, ending in "/". */
  folder: (computer: string, dir: string) => MentionRead<MentionFile>;
  things: (computer: string, section: Section) => MentionRead<MentionThing>;
  /** The home folder of a computer, ending in "/". */
  home: (computer: string) => string;
  /** Files below a computer's home that match the words, where the host searches for them. */
  found?: (words: string) => readonly Mention[];
}

export interface MentionEntry {
  key: string;
  name: string;
  sign: IconName;
  computer?: { color?: string | null; state?: ComputerShownState };
  line?: string;
  on?: string;
  group?: string;
  off?: MentionComputer['off'];
  /** What the pick writes; `opens`: the list goes on inside it. */
  body?: string;
  opens?: boolean;
  /** The finished mention. */
  mention?: Mention;
}

export interface MentionList {
  trail: string[];
  entries: MentionEntry[];
  note: string | null;
  busy: boolean;
  /** The query one step back, null at the start. */
  back: string | null;
}

type T = Translate<typeof strings>;
/** The most rows one list draws; the rest is found by typing. */
export const MENTION_ROWS = 60;
/** On how many computers typed words look for notes, programs and terminals. */
const SEARCHED = 20;
/** More computers than this are shown in two parts: the chat's own and the last NEAR used, then the others. */
const MANY = 12;
const NEAR = 6;
const RECENT = 3;
const CHAT_FILES = 5;
const KIND_OF: Readonly<Record<Section, { kind: Mention['kind']; sign: IconName }>> = {
  notes: { kind: 'note', sign: 'kit-notes' }, programs: { kind: 'program', sign: 'kit-daemon' }, terminals: { kind: 'terminal', sign: 'terminal' },
};
export const SECTION_NAMES = Object.keys(SECTIONS) as Section[];

/** One letter asks no computer, unless it can be a word by itself. */
const enough = (words: string): boolean => [...words.trim()].length >= 2 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(words);
/** The computers typed words are looked for on: the host reads these, and the list waits for no others. */
export const mentionSearched = <C extends MentionComputer>(words: string, computers: readonly C[]): readonly C[] => (enough(words) ? computers.filter((c) => !c.off).slice(0, SEARCHED) : []);

/** Before everything else, a folder that only begins with the words too (filesOf). */
const EXACT = -4;
/** How well a name answers the words: EXACT it is them, 0 begins with them, 1 a word of it does, 2 holds them; null not at all. Every word must be there. */
export function mentionRank(name: string, words: string): number | null {
  const n = name.toLowerCase();
  const all = words.toLowerCase().split(/\s+/u).filter(Boolean);
  if (all.length === 0) return 0;
  if (n === all.join(' ')) return EXACT;
  if (!all.every((w) => n.includes(w))) return null;
  const first = all[0] as string;
  if (n.startsWith(first)) return 0;
  return /[\s._\-/]/u.test(n[n.indexOf(first) - 1] ?? '') ? 1 : 2;
}
function ranked<X>(items: readonly X[], nameOf: (x: X) => string, words: string, bonus: (x: X) => number = () => 0): X[] {
  const hits: { x: X; r: number; i: number }[] = [];
  items.forEach((x, i) => { const r = mentionRank(nameOf(x), words); if (r !== null) hits.push({ x, r: r + bonus(x), i }); });
  return hits.sort((a, b) => a.r - b.r || a.i - b.i).map((h) => h.x);
}
/** A folder's entries: hidden names only once a dot is typed, folders first. */
const filesOf = (all: readonly MentionFile[], words: string): MentionFile[] =>
  ranked(all.filter((f) => f.name.startsWith('.') === words.startsWith('.')), (f) => f.name, words, (f) => (f.dir ? 0 : 3));

/** The folder a path stands in, with its "/" at the end. */
const upOf = (path: string): string => path.replace(/[^/]+\/?$/u, '');
const partsOf = (dir: string): string[] => dir.split('/').filter(Boolean);

export function mentionList(query: string, world: MentionWorld, t: T): MentionList {
  const computers = world.computers ?? [];
  const ask = mentionAsk(query, computers);
  const own = world.own;
  const body = (m: Mention) => mentionBody(m, own, computers);
  const label = (c: MentionPlace) => mentionLabel(c, computers);
  const missing = world.missing ? t(`note.missing.${world.missing}`) : null;
  /** More computers are on their way. */
  const coming = world.missing === 'reading' || (world.computers === null && world.missing === undefined);
  /** A place on a computer that is not in the list: it may still come, else there is nothing to show. */
  const nowhere = (): MentionList => ({ trail: [], back: '', entries: [], note: coming ? t('note.reading') : missing ?? t('note.noMatch', { words: query }), busy: coming });
  const placeOf = (id: string): MentionPlace | undefined => computers.find((c) => c.id === id);

  const finished = (m: Mention, sign: IconName, more: Partial<MentionEntry> = {}): MentionEntry => ({
    key: `${m.kind}:${m.computer.id}:${m.path ?? m.id ?? ''}`, name: m.name, sign, body: mentionName(m, computers), mention: m, ...more,
  });
  const fileEntry = (computer: MentionPlace, dir: string, f: MentionFile, group?: string): MentionEntry => {
    const path = dir + f.name + (f.dir ? '/' : '');
    const m: Mention = { kind: f.dir ? 'folder' : 'file', computer: { id: computer.id, name: computer.name }, path, name: f.name };
    return finished(m, f.dir ? 'files' : 'file', { ...(group ? { group } : {}), ...(f.dir ? { opens: true, mention: undefined, body: body(m) } : {}) });
  };
  const thingEntry = (computer: MentionPlace, section: Section, x: MentionThing, group?: string): MentionEntry => {
    const k = KIND_OF[section];
    return finished({ kind: k.kind, computer: { id: computer.id, name: computer.name }, id: x.id, name: x.name, ...(x.notebook ? { notebook: x.notebook } : {}) }, k.sign,
      { ...(x.line ? { line: x.line } : {}), ...(group ? { group } : {}) });
  };
  const computerEntry = (c: MentionComputer): MentionEntry => ({
    key: `computer:${c.id}`, name: c.name, sign: 'computer', computer: { color: c.color, state: c.state }, group: t('group.computers'),
    // Two of one name are told apart by the end of their id.
    ...(c.id === own?.id ? { line: t('here') } : label(c) !== c.name ? { line: label(c) } : {}), ...(c.off ? { off: c.off } : { body: `${label(c)}/`, opens: true }),
  });
  const recentEntry = (m: Mention, group: string): MentionEntry => finished(m, m.kind === 'file' ? 'file' : m.kind === 'folder' ? 'files' : m.kind === 'computer' ? 'computer' : KIND_OF[m.kind === 'note' ? 'notes' : m.kind === 'program' ? 'programs' : 'terminals'].sign, {
    group, ...(m.path && m.kind !== 'computer' ? { line: upOf(m.path).replace(/(.)\/$/u, '$1') } : {}), ...(m.computer.id !== own?.id ? { on: label(m.computer) } : {}),
  });
  const capped = (entries: MentionEntry[], trail: string[], back: string | null, note: string | null = null, busy = false): MentionList => ({
    trail, back, busy, entries: entries.slice(0, MENTION_ROWS),
    note: note ?? (entries.length > MENTION_ROWS ? t('note.more', { max: MENTION_ROWS }) : null),
  });
  const usable = (id: string): boolean => { const c = computers.find((x) => x.id === id); return !!c && !c.off; };

  /** The list of a folder: "This folder" first (the folder itself is what is meant), then what is in it. */
  const folderList = (computer: MentionPlace, dir: string, words: string, trail: string[], back: string): MentionList => {
    const got = world.folder(computer.id, dir);
    const self: MentionEntry[] = words === '' && dir !== '/'
      ? [finished({ kind: 'folder', computer: { id: computer.id, name: computer.name }, path: dir, name: partsOf(dir).at(-1) ?? '/' }, 'files', { name: t('folder.this'), line: dir.replace(/\/$/u, '') })] : [];
    if (got === 'reading') return capped([], trail, back, t('note.readingOn', { name: computer.name }), true);
    if (got === 'failed') return capped([], trail, back, t('note.failed'));
    const files = filesOf(got, words).map((f) => fileEntry(computer, dir, f));
    return capped([...self, ...files], trail, back, files.length > 0 ? null : words ? t('note.noMatch', { words }) : t('note.nothing'));
  };
  const ownOff = computers.find((c) => c.id === own?.id && c.off);
  const offNote = (c: MentionComputer): MentionList => ({ trail: [label(c)], back: '', entries: [computerEntry(c)], note: null, busy: false });

  switch (ask.at) {
    case 'outside':
      return { trail: [], back: '', entries: [], note: t('note.outside'), busy: false };

    case 'all': {
      const words = ask.words;
      const folder = own?.folder ? own.folder.replace(/\/*$/u, '/') : null;
      const chat = own && folder && !ownOff ? world.folder(own.id, folder) : [];
      const here = own ? placeOf(own.id) ?? { id: own.id, name: '' } : null;
      const recent = world.recent.filter((m) => usable(m.computer.id));
      if (words === '') {
        // Of many computers the chat's own and those used last stand before the rest.
        const used = [...new Set(recent.map((m) => m.computer.id))].filter((id) => id !== own?.id).slice(0, NEAR);
        const isNear = (c: MentionComputer) => computers.length <= MANY || c.id === own?.id || used.includes(c.id);
        const rankOf = (c: MentionComputer) => (c.id === own?.id ? -1 : used.indexOf(c.id));
        const near = computers.length <= MANY ? computers : computers.filter(isNear).sort((a, b) => rankOf(a) - rankOf(b));
        const far = computers.filter((c) => !isNear(c));
        const entries = [
          ...recent.slice(0, RECENT).map((m) => recentEntry(m, t('group.recent'))),
          ...(here && folder && Array.isArray(chat) ? filesOf(chat as readonly MentionFile[], '').slice(0, CHAT_FILES).map((f) => fileEntry(here, folder, f, t('group.chat'))) : []),
          ...near.map(computerEntry),
          ...far.map((c) => ({ ...computerEntry(c), group: t('group.others', { n: far.length }) })),
        ];
        const reading = entries.length === 0 && coming;
        return capped(entries, [], null, reading ? t('note.reading') : missing ?? (entries.length === 0 ? t('note.nothing') : null), reading);
      }
      // The words search everything that is known: names of computers first, then the chat's files, lately used, and what is on the computers.
      const seen = new Set<string>();
      const once = (list: MentionEntry[]) => list.filter((e) => !seen.has(e.key) && seen.add(e.key));
      const searched = new Set(mentionSearched(words, computers).map((c) => c.id));
      let waits = coming || (chat === 'reading' && !!own && usable(own.id));
      const things = SECTION_NAMES.flatMap((section) => {
        const all: { c: MentionComputer; x: MentionThing }[] = [];
        for (const c of computers) {
          if (c.off) continue;
          const got = world.things(c.id, section);
          if (got === 'reading') waits ||= searched.has(c.id);
          else if (got !== 'failed') for (const x of got) all.push({ c, x });
        }
        return ranked(all, ({ x }) => x.name, words).slice(0, 8).map(({ c, x }) => ({ ...thingEntry(c, section, x, t(section)), ...(c.id === own?.id ? {} : { on: label(c) }) }));
      });
      const entries = once([
        ...ranked(computers, (c) => c.name, words).map(computerEntry),
        ...ranked(recent, (m) => m.name, words).slice(0, 6).map((m) => recentEntry(m, t('group.recent'))),
        ...(here && folder && Array.isArray(chat) ? filesOf(chat as readonly MentionFile[], words).slice(0, 12).map((f) => fileEntry(here, folder, f, t('group.chat'))) : []),
        ...(world.found?.(words) ?? []).filter((m) => usable(m.computer.id)).slice(0, 12).map((m) => recentEntry(m, t('files'))),
        ...things,
      ]);
      if (entries.length > 0) return capped(entries, [], null);
      if (waits) return capped([], [], null, t('note.reading'), true);
      const none = !enough(words) ? t('note.short') : computers.filter((c) => !c.off).length > SEARCHED ? t('note.noMatchFirst', { words, max: SEARCHED }) : t('note.noMatch', { words });
      return capped([], [], null, missing ? `${none} ${missing}` : none);
    }

    case 'own': {
      if (ownOff) return offNote(ownOff);
      if (!own?.folder) return { trail: [], back: '', entries: [], note: t('note.noMatch', { words: query }), busy: false };
      const here = placeOf(own.id);
      if (!here) return nowhere();
      // A folder of the chat may have a computer's name: the way back stays in the chat's folder.
      const up = upOf(ask.dir);
      const back = up !== '' && mentionAsk(up, computers).at !== 'own' ? `./${up}` : up;
      return folderList(here, own.folder.replace(/\/*$/u, '/') + ask.dir, ask.words, partsOf(ask.dir), back);
    }

    case 'computer': {
      const c = computers.find((x) => x.id === ask.computer.id) as MentionComputer;
      if (c.off) return offNote(c);
      const rows: MentionEntry[] = [
        { key: 'home', name: t('files'), sign: 'files', line: t('files.line'), body: label(c) + world.home(c.id), opens: true },
        ...SECTION_NAMES.map((section): MentionEntry => ({ key: section, name: t(section), sign: KIND_OF[section].sign, line: t(`${section}.line`), body: `${label(c)}/${section}:`, opens: true })),
        // Last: Enter pressed in haste opens the files, it does not take everything.
        finished({ kind: 'computer', computer: { id: c.id, name: c.name }, name: c.name }, 'computer', { name: t('whole'), line: t('whole.line', { name: c.name }) }),
      ];
      // The folders of the system show once a letter is typed for them: the person's own are under "Files".
      const top = ask.words === '' ? null : world.folder(c.id, '/');
      const files = Array.isArray(top) ? filesOf(top as readonly MentionFile[], ask.words).map((f) => fileEntry(c, '/', f, t('group.inside', { name: c.name }))) : [];
      const entries = [...ranked(rows, (r) => r.name, ask.words), ...files];
      if (entries.length === 0 && top === 'reading') return capped([], [label(c)], '', t('note.readingOn', { name: c.name }), true);
      return capped(entries, [label(c)], '', entries.length > 0 ? null : t('note.noMatch', { words: ask.words }));
    }

    case 'section': {
      const c = computers.find((x) => x.id === ask.computer.id) as MentionComputer;
      if (c.off) return offNote(c);
      const trail = [label(c), t(ask.section)];
      const got = world.things(c.id, ask.section);
      if (got === 'reading') return capped([], trail, `${label(c)}/`, t('note.readingOn', { name: c.name }), true);
      if (got === 'failed') return capped([], trail, `${label(c)}/`, t('note.failedOn', { name: c.name }));
      const entries = ranked(got, (x) => x.name, ask.words).map((x) => thingEntry(c, ask.section, x));
      return capped(entries, trail, `${label(c)}/`, entries.length > 0 ? null : ask.words ? t('note.noMatch', { words: ask.words }) : t('note.nothing'));
    }

    case 'files': {
      const id = ask.computer?.id ?? own?.id;
      const c = computers.find((x) => x.id === id);
      if (!c) return nowhere();
      if (c.off) return offNote(c);
      const lead = ask.computer ? label(c) : '';
      const dir = `/${ask.dir}`;
      return folderList(c, dir, ask.words, [...(lead ? [lead] : ['']), ...partsOf(dir)], dir === '/' ? (lead ? `${lead}/` : '') : lead + upOf(dir));
    }
  }
}

/** What the host has to read for a query: the folder, and whether notes, programs and terminals of all computers are wanted. */
export function mentionWants(query: string, world: Pick<MentionWorld, 'own' | 'computers'>): { ask: MentionAsk; folder: { computer: string; dir: string } | null; things: 'all' | { computer: string; section: Section } | null } {
  const ask = mentionAsk(query, world.computers ?? []);
  const own = world.own;
  const folder = own?.folder ? own.folder.replace(/\/*$/u, '/') : null;
  switch (ask.at) {
    case 'all': return { ask, folder: own && folder ? { computer: own.id, dir: folder } : null, things: 'all' };
    case 'own': return { ask, folder: own && folder ? { computer: own.id, dir: folder + ask.dir } : null, things: null };
    case 'computer': return { ask, folder: { computer: ask.computer.id, dir: '/' }, things: null };
    case 'files': return { ask, folder: ask.computer || own ? { computer: ask.computer?.id ?? (own as { id: string }).id, dir: `/${ask.dir}` } : null, things: null };
    case 'section': return { ask, folder: null, things: { computer: ask.computer.id, section: ask.section } };
    case 'outside': return { ask, folder: null, things: null };
  }
}
