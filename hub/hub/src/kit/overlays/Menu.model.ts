// The ActionMenu's model: items, groups, the sections they render as, the reasons
// said once, keyboard-open focus and the footer section. Pure: shared by the web menu (Menu.tsx re-exports it) and the
// terminal menu (Menu.term.tsx).
import type { ReactElement } from 'react';
import { copyText } from '../data/Ids';
import type { IconName } from '../icons';
import type { PixelSignName } from '../PixelSign';

export interface MenuAction {
  id: string;
  label: string;
  icon?: IconName;
  /** The large form ("+ New"): the thing's own sign, 32 px, instead of an icon. Give it to every entry of the menu or to none. */
  sign?: PixelSignName;
  /** A small picture in the lead place instead of an icon (a `MenuThumb`). */
  picture?: ReactElement;
  /** Keyboard hint shown at the end of the row. */
  shortcut?: string;
  tone?: 'default' | 'danger';
  isDisabled?: boolean;
  /** The item opens a dialog or drawer: its label ends with "…" (added when missing). */
  opens?: boolean;
  /** Choosing it keeps the menu open: it changes what the menu itself shows (a copy that then says Copied). */
  stays?: boolean;
  /** With `stays`: its answer is another list ("More"), drawn in its own order. Without it no entry of an open menu moves. */
  relists?: boolean;
  /** Its place in the list is meant: a long flat list never gathers it into a titled group (titledGroups). */
  inPlace?: boolean;
  /** What it does, one short line under the label, enabled or not; a disabled item's `disabledReason` takes its place. */
  description?: string;
  /** The description is a value (an id, an address): it stays on one line. */
  oneLine?: boolean;
  /** What a screen reader says for the row where the label shown leaves out what a press does ("Copy Project ID" for
   *  "Project ID"). It holds the label. */
  spoken?: string;
  /** Its description is a warning: it stands whole, in the warning color. */
  caution?: boolean;
  /** It opens a new tab: the row ends with the outside mark, and its description is read with those words. For an item
   *  with a `description` (the words have no other place). */
  external?: boolean;
  /** Why it is disabled, one short line under the label ("Stop it first"). */
  disabledReason?: string;
  /** Copy this text instead of acting: the item confirms inline ("Copied"), then the menu closes. */
  copy?: string;
  /** Choosing it shows these entries in the menu's place, with a way back at the top (`listShown`): one row for a few small
   *  things of one kind ("Copy", copyEntry.ts). The menu stays open; `onAction` is not called. */
  list?: readonly PlainAction[];
  /** In a `list`, on the web: what stands at the end of the row, on its one line, in place of the line under the label. */
  value?: string;
  /** With `value`: the whole of it, for the hover. */
  valueTip?: string;
  /** In a `list`: its small group. Groups stand between thin lines, in the order they first come; `name` is for a screen reader. */
  part?: { id: string; name?: string };
  /** In a `list`: it is the way to get what the row with this id lacks. The web draws both as one row, this one its button. */
  wayOf?: string;
  /** Made by `listShown`: the row is that way, and these are the words on its button. */
  act?: string;
  /** An on/off choice: set it (true or false) to make the item a menuitemcheckbox; leave it out for a plain item. */
  checked?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- the buttons import this model
  onPress?: import('../controls/Button').ButtonProps['onPress'];
  /** Runs on choice; for a copy item, after a successful copy (pass `() => undefined` if nothing else happens). */
  onAction: () => void;
}

/** Run an item outside the menu (a row's single-key shortcut): copies for a copy item, then acts. */
export async function runMenuAction(i: MenuAction): Promise<boolean> {
  if (i.copy === undefined) {
    i.onAction();
    return true;
  }
  const ok = await copyText(i.copy);
  if (ok) i.onAction();
  return ok;
}

/** How long a copy item shows "Copied" before the menu closes, in ms. */
export const COPIED_MS = 1500;

/** Items; a `'-'` entry draws a separator. */
export type MenuEntry = MenuAction | '-';

export type PlainAction = Omit<MenuAction, 'checked'> & { checked?: never };
interface MenuGroupBase {
  id: string;
  /** Shown above the group in the one label shape; also its accessible name. */
  label?: string;
  /** The group's accessible name when it shows no label (required for a one-of group without one). */
  name?: string;
  /** The reason for every disabled item of the group that has none of its own, said once at its top. */
  note?: string;
}
/** A run of rows between rules that declares its kind; only a plain group may hold danger items. */
export type MenuGroup =
  | (MenuGroupBase & { select?: undefined; items: readonly PlainAction[] })
  | (MenuGroupBase & { select: 'one'; current: string | null; items: readonly (PlainAction & { tone?: 'default' })[] })
  | (MenuGroupBase & { select: 'many'; items: readonly (MenuAction & { checked: boolean; tone?: 'default' })[] });
/** What ActionMenu takes: legacy entries and groups, in order. */
export type MenuList = readonly (MenuEntry | MenuGroup)[];

const isGroup = (e: MenuEntry | MenuGroup): e is MenuGroup => e !== '-' && 'items' in e;

/** The id of the row that leads from an entry's `list` back to the whole menu. */
export const LIST_BACK = 'menu-list-back';
/** What the menu shows while the `list` of entry `id` is open: the way back, then the list under the entry's own name.
 *  Null when no such entry is there (any more), or it is off: then the menu itself shows. `parts` (the web): in its small groups,
 *  the entry's name at the head of the menu instead, and a row that lacks something is one with the way to get it. */
export function listShown(items: MenuList, id: string | null, back: string, parts = false): { items: MenuList; first: string | undefined; label: string } | null {
  if (id === null) return null;
  const all = items.flatMap((e): readonly MenuAction[] => (e === '-' ? [] : isGroup(e) ? e.items : [e]));
  const of = all.find((e) => e.id === id);
  if (!of?.list?.length || of.isDisabled) return null;
  const way: PlainAction = { id: LIST_BACK, label: back, icon: 'arrow-left', stays: true, onAction: () => undefined };
  return { items: [way, ...(parts ? listParts(id, of.list) : [{ id: `${id}-list`, label: of.label, items: of.list }])], first: of.list[0]?.id, label: of.label };
}

function listParts(id: string, list: readonly PlainAction[]): MenuGroup[] {
  const groups = new Map<string, { id: string; name?: string; items: PlainAction[] }>();
  for (const x of list) {
    if (x.wayOf !== undefined) continue;
    const to = list.find((w) => w.wayOf === x.id);
    const row: PlainAction = to ? { id: x.id, label: x.label, act: to.label, spoken: `${x.label}, ${to.label}`, onAction: to.onAction } : x;
    const key = x.part?.id ?? 'all';
    const group = groups.get(key);
    if (group) group.items.push(row);
    else groups.set(key, { id: `${id}-${key}`, ...(x.part?.name ? { name: x.part.name } : {}), items: [row] });
  }
  return [...groups.values()];
}

/** What the menu is about, said at its head: the thing's sign, its name and one fact. */
export interface MenuAbout {
  name: string;
  /** One fact, never two joined by a dot ("Running", "Changed 5 minutes ago"). */
  fact?: string | ReactElement | undefined;
  /** The thing's own sign (kit/PixelSign), or anything else up to 32 px (a computer's letter, a Bot's face). */
  sign?: PixelSignName | undefined;
  mark?: ReactElement | undefined;
}

/** From this many entries a flat list gets titles by itself. */
const TITLES_FROM = 6;
const SHARES = new Set<IconName>(['link', 'share', 'qr']);
/** A long flat list gets two titled groups by itself: what hands the thing to somebody (links, copies), and what takes it along
 *  (downloads, exports). Everything else keeps its place and its rules, before them. A list with groups of its own, or a short one, stays. */
export function titledGroups(items: MenuList, words: { share: string; take: string }): MenuList {
  if (items.some((e) => isGroup(e)) || items.filter((e) => e !== '-').length < TITLES_FROM) return items;
  const kind = (e: MenuEntry | MenuGroup) => {
    if (e === '-' || isGroup(e) || e.inPlace || e.tone === 'danger' || e.checked !== undefined) return undefined;
    if (e.icon === 'download' || /^export/.test(e.id)) return 'take';
    return e.copy !== undefined || (e.icon && SHARES.has(e.icon)) ? 'share' : undefined;
  };
  const of = (k: 'share' | 'take') => {
    const found = items.filter((e) => kind(e) === k) as PlainAction[];
    return found.length > 1 ? found : [];
  };
  const share = of('share');
  const take = of('take');
  if (!share.length && !take.length) return items;
  const rest = items.filter((e) => !share.includes(e as PlainAction) && !take.includes(e as PlainAction));
  return [...rest, ...(share.length ? [{ id: 'titled-share', label: words.share, items: share }] : []), ...(take.length ? [{ id: 'titled-take', label: words.take, items: take }] : [])];
}

/** One short line fits under an entry. What is longer shows its first sentence, if that fits, and waits as a whole behind the "i". */
export function shortHelp(text: string): { line?: string; more: boolean } {
  const wide = (x: string) => [...x].reduce((n, c) => n + (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 1.9 : 1), 0) <= 42;
  if (wide(text)) return { line: text, more: false };
  const first = /^.+?(?:[.!?](?=\s)|[。！？])/.exec(text)?.[0];
  return first && wide(first) ? { line: first, more: true } : { more: true };
}

/** One rendered section (exported for tests). Ids are the menu's own: `line` and note ids are what aria-describedby names. */
export interface MenuSectionModel {
  key: string;
  label?: string;
  name?: string;
  select?: 'one' | 'many';
  current?: string | null;
  danger: boolean;
  /** A rule above it: the first section of each later group, and the first of the danger area. */
  rule: boolean;
  notes: { id: string; text: string; describes: readonly string[] }[];
  items: { action: MenuAction; line?: { id: string; text: string }; describedBy: readonly string[] }[];
}

interface Source {
  /** The section identity's parts: ['g', group id] or ['e', run of loose entries] (sectionKey makes the string). */
  key: readonly (string | number)[];
  label?: string;
  name?: string;
  select?: 'one' | 'many';
  current?: string | null;
  note?: string;
  items: readonly MenuAction[];
  legacy: boolean;
}
interface Resolved { action: MenuAction; reason?: { text: string; fromNote: boolean } }
interface Draft { key: readonly (string | number)[]; label?: string; name?: string; select?: 'one' | 'many'; current?: string | null; danger: boolean; lead: boolean; members: Resolved[] }

/** Runs of plain and checked items, in order (a legacy checked run gets its own selection section). */
function checkRuns<T>(xs: readonly T[], checked: (x: T) => boolean): T[][] {
  const runs: T[][] = [];
  for (const x of xs) {
    const last = runs[runs.length - 1];
    if (last?.[0] !== undefined && checked(last[0]) === checked(x)) last.push(x);
    else runs.push([x]);
  }
  return runs;
}
const isChecked = (r: Resolved) => r.action.checked !== undefined;

/** A section's key from its identity parts: distinct parts give distinct keys whatever the ids hold (a group 'files'
 *  with a danger item and a group 'files-danger' stay apart); menuSections then keeps it off every item id too, since
 *  sections and items share React Aria's key space. */
const sectionKey = (parts: readonly (string | number)[]) => JSON.stringify(parts);

/** Dev diagnostics already told, by menu (the menu's id) and kind: each kind said once per menu, whatever ids it names
 *  then, never in production. */
const told = new Set<string>();
function tell(menuId: string, kind: string, text: string) {
  if (!import.meta.env.DEV) return;
  const k = `${menuId}\n${kind}`;
  if (told.has(k)) return;
  if (told.size > 1000) told.clear();
  told.add(k);
  console.error(text);
}

/** The rendered sections, in four ordered steps: each item's reason is resolved in its own group; danger
 *  items move to the danger area with their reason and their group's label or name; a section shows a note for a reason
 *  it shares (its group's note, or one reason of two or more disabled items) unless an earlier section shows it already,
 *  and each item says the rest on its own line;
 *  then each item's description ids name only lines that are rendered. Recomputed on every render. */
export function menuSections(items: MenuList, menuId = 'menu'): MenuSectionModel[] {
  const sources: Source[] = [];
  let loose: MenuAction[] = [];
  const flush = () => {
    if (loose.length) sources.push({ key: ['e', sources.length], items: loose, legacy: true });
    loose = [];
  };
  for (const e of items) {
    if (e === '-') flush();
    else if (isGroup(e)) {
      flush();
      if (e.select === 'one' && e.label === undefined && e.name === undefined)
        tell(menuId, 'unnamed one-of', `ActionMenu: the one-of group '${e.id}' has no label or name, so its radio group is unnamed. Give it a label, or a name.`);
      sources.push({ key: ['g', e.id], label: e.label, name: e.name, select: e.select, current: e.select === 'one' ? e.current : undefined, note: e.note, items: e.items as readonly MenuAction[], legacy: false });
    } else loose.push(e);
  }
  flush();

  // 1. Each item's reason, in its source group.
  const missing: string[] = [];
  const resolve = (src: Source, a: MenuAction): Resolved => {
    if (!a.isDisabled) return { action: a };
    if (a.disabledReason) return { action: a, reason: { text: a.disabledReason, fromNote: false } };
    if (src.note) return { action: a, reason: { text: src.note, fromNote: true } };
    missing.push(a.id);
    return { action: a };
  };

  // 2. Regroup: danger items (from plain groups and legacy entries) to the danger area, one section per source group;
  // legacy danger items share one, split into homogeneous runs.
  const drafts: Draft[] = [];
  const dangerSlots: (Draft | Resolved[])[] = [];
  let looseDanger: Resolved[] | null = null;
  for (const src of sources) {
    const res = src.items.map((a) => resolve(src, a));
    const movable = src.select === undefined;
    const stay = movable ? res.filter((r) => r.action.tone !== 'danger') : res;
    const moved = movable ? res.filter((r) => r.action.tone === 'danger') : [];
    if (src.legacy) {
      // A run is named by its first entry, never by its place: one that comes in above it would draw all rows below anew, and a
      // press on one of them would be lost.
      checkRuns(stay, isChecked).forEach((run, ri) =>
        drafts.push({ key: ['e', run[0]?.action.id ?? ri],select: run[0] && isChecked(run[0]) ? 'many' : undefined, danger: false, lead: ri === 0, members: run }));
      if (moved.length) {
        if (!looseDanger) dangerSlots.push((looseDanger = []));
        looseDanger.push(...moved);
      }
    } else {
      if (stay.length) drafts.push({ key: src.key, label: src.label, name: src.name, select: src.select, current: src.current, danger: false, lead: true, members: stay });
      if (moved.length) dangerSlots.push({ key: [...src.key, 'danger'], label: src.label, name: src.name, danger: true, lead: false, members: moved });
    }
  }
  dangerSlots.forEach((slot, si) => {
    if (!Array.isArray(slot)) drafts.push({ ...slot, lead: si === 0 });
    else checkRuns(slot, isChecked).forEach((run, ri) =>
      drafts.push({ key: ['d', run[0]?.action.id ?? ri],select: run[0] && isChecked(run[0]) ? 'many' : undefined, danger: true, lead: si === 0 && ri === 0, members: run }));
  });

  // A dev diagnostic, never thrown: the item still renders disabled.
  if (missing.length) tell(menuId, 'missing reason', `ActionMenu: disabled item(s) without a reason: ${missing.join(', ')}. Give each a disabledReason, or its group a note.`);

  // Section keys, unique and never an item's id.
  const taken = new Set(drafts.flatMap((d) => d.members.map((m) => m.action.id)));
  const keys = drafts.map((d) => {
    let k = sectionKey(d.key);
    while (taken.has(k)) k += '#';
    taken.add(k);
    return k;
  });

  // 3 and 4. Notes per rendered section, then each item's line and description ids. Lines ('l') and notes ('n') never
  // share an id: their prefixes differ, an item id is one encoded token, and a note's index comes before its section key.
  const lineId = (a: MenuAction) => `${menuId}-l-${encodeURIComponent(a.id)}`;
  // A reason an earlier section shows as its note is not drawn again: the later items name that note.
  const shown = new Map<string, MenuSectionModel['notes'][number] & { describes: string[] }>();
  return drafts.map((d, di) => {
    const noteId = (k: number) => `${menuId}-n${k}-${encodeURIComponent(keys[di] ?? '')}`;
    // A group note shows where a disabled item of this section took it; in the danger area it counts like an own reason.
    const explicit = d.danger ? undefined : d.members.find((m) => m.reason?.fromNote)?.reason?.text;
    const count = new Map<string, number>();
    for (const m of d.members) if (m.reason && m.reason.text !== explicit) count.set(m.reason.text, (count.get(m.reason.text) ?? 0) + 1);
    const noteTexts = [...(explicit !== undefined ? [explicit] : []), ...[...count].filter(([, n]) => n > 1).map(([t]) => t)];
    const notes = noteTexts.filter((text) => !shown.has(text)).map((text, k) => ({ id: noteId(k), text, describes: [] as string[] }));
    for (const n of notes) shown.set(n.text, n);
    const sectionItems = d.members.map((m) => {
      const a = m.action;
      const note = m.reason ? shown.get(m.reason.text) : undefined;
      if (m.reason && !note) {
        const line = { id: lineId(a), text: m.reason.text };
        return { action: a, line, describedBy: [line.id] };
      }
      note?.describes.push(a.id);
      const line = a.description ? { id: lineId(a), text: a.description } : undefined;
      return { action: a, line, describedBy: [...(note ? [note.id] : []), ...(line ? [line.id] : [])] };
    });
    return {
      key: keys[di] ?? sectionKey(d.key),
      label: d.label,
      name: d.name,
      select: d.select,
      current: d.current,
      danger: d.danger,
      rule: d.lead && di > 0,
      notes,
      items: sectionItems,
    };
  });
}

/** The label as shown: "Rename…" for an item that opens a dialog or drawer. */
export function menuLabel(i: MenuAction): string {
  return i.opens && !i.label.endsWith('…') ? `${i.label}…` : i.label;
}

/** Keyboard-opened focus: the current item of the first one-of group, else the first enabled non-danger
 *  item, else the first item; a danger item only when nothing else exists. */
export function menuInitialKey(sections: readonly MenuSectionModel[]): string | undefined {
  // The FIRST one-of group decides: with no current there (null, or an id it does not hold), the fallback, never
  // a later group's current.
  const one = sections.find((x) => x.select === 'one');
  if (one?.current != null && one.items.some((i) => i.action.id === one.current)) return one.current;
  const all = sections.flatMap((x) => x.items.map((i) => i.action));
  return (all.find((a) => !a.isDisabled && a.tone !== 'danger') ?? all.find((a) => a.tone !== 'danger') ?? all[0])?.id;
}

/** The footer's section, drawn last: its key kept off every section key and item id, each item's line its
 *  disabled reason or its description. */
export function footerSection(footer: readonly (MenuAction | undefined)[] | undefined, sections: readonly MenuSectionModel[], menuId = 'menu'): MenuSectionModel | undefined {
  const acts = (footer ?? []).filter((a): a is MenuAction => a !== undefined);
  if (acts.length === 0) return undefined;
  // The section key shares React Aria's collection with every item key, the footer's own items included.
  const taken = new Set([...sections.flatMap((x) => [x.key, ...x.items.map((i) => i.action.id)]), ...acts.map((a) => a.id)]);
  let key = sectionKey(['f']);
  while (taken.has(key)) key += '#';
  const missing = acts.filter((a) => a.isDisabled && !a.disabledReason).map((a) => a.id);
  if (missing.length) tell(menuId, 'missing reason', `ActionMenu: disabled footer item(s) without a reason: ${missing.join(', ')}. Give each a disabledReason.`);
  const items = acts.map((a) => {
    const text = a.isDisabled ? a.disabledReason : a.description;
    const line = text ? { id: `${menuId}-l-${encodeURIComponent(a.id)}`, text } : undefined;
    return { action: a, line, describedBy: line ? [line.id] : [] };
  });
  // No rule: the footer draws its own hairline (MenuFooter's look).
  return { key, danger: false, rule: false, notes: [], items };
}

