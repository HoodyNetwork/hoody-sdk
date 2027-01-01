// No entry of an open menu moves: who aims at "Logs" must never hit "Stop" because something was read meanwhile and came in above it.
// What was drawn keeps its place and its height until the menu closes. What comes late joins at the end; what goes stays in its place,
// greyed, and does nothing. Two lists replace the old one whole: one that shares no entry with it (a "Loading" row gives way to the real
// list), and the one that an entry of the menu itself asked for ("More").
// Pure, on the sections as Menu.model.ts makes them.
import type { MenuAction, MenuSectionModel } from './Menu.model';

type Item = MenuSectionModel['items'][number];
export interface StillItem extends Item {
  /** The line came after the row was drawn: read out, not drawn. */
  lateLine?: boolean;
  /** The words whose room the row keeps: its line has gone, or says something else now, which is cut to that room. */
  roomFor?: string;
  gone?: boolean;
}
export interface StillSection extends Omit<MenuSectionModel, 'items'> {
  items: StillItem[];
  /** It came while the menu was open. */
  late?: true;
  /** The notes that came after the section was drawn: read out, not drawn. */
  lateNotes?: readonly string[];
  /** The notes that hold no more: only their room stays. */
  emptyNotes?: readonly string[];
}
export interface Still { sections: StillSection[]; /** Every row stands somewhere else now. */ replaced: boolean }

const idsOf = (xs: readonly MenuSectionModel[]) => xs.flatMap((x) => x.items.map((i) => i.action.id));

/** The entry as it stands once the page no longer has it. */
const greyed = (a: MenuAction): MenuAction => ({
  id: a.id, label: a.label, isDisabled: true, onAction: () => undefined,
  ...(a.icon ? { icon: a.icon } : {}), ...(a.sign ? { sign: a.sign } : {}), ...(a.picture ? { picture: a.picture } : {}), ...(a.tone ? { tone: a.tone } : {}),
  ...(a.checked !== undefined ? { checked: a.checked } : {}), ...(a.opens ? { opens: true } : {}), ...(a.shortcut ? { shortcut: a.shortcut } : {}),
});

function stillItem(was: StillItem, now: Item | undefined): StillItem {
  const height = was.roomFor ?? (was.lateLine ? undefined : was.line?.text);
  if (!now) return { action: greyed(was.action), describedBy: [], gone: true, ...(height !== undefined ? { roomFor: height } : {}) };
  if (height === undefined) return now.line ? { ...now, lateLine: true } : now;
  // Other words could need a line more or less: they stand in the room of the ones before.
  return now.line?.text === height ? now : { ...now, roomFor: height };
}

/** The sections to draw: `was` as drawn so far (undefined: just opened), `now` as the page has them. */
export function stillSections(was: readonly StillSection[] | undefined, now: readonly MenuSectionModel[], ownChange = false): Still {
  if (!was) return { sections: [...now], replaced: false };
  const before = new Set(idsOf(was));
  const here = new Map(now.flatMap((x) => x.items.map((i) => [i.action.id, { section: x, item: i }] as const)));
  const news = [...here.keys()].some((id) => !before.has(id));
  if ((ownChange && (news || [...before].some((id) => !here.has(id)))) || (news && ![...before].some((id) => here.has(id)))) return { sections: [...now], replaced: true };
  const sections = was.map((x): StillSection => {
    const home = now.find((n) => n.key === x.key) ?? x.items.map((i) => here.get(i.action.id)?.section).find((n) => n?.select === x.select);
    const drawnNotes = x.notes.filter((n) => !x.lateNotes?.includes(n.id));
    const late = (home?.notes ?? []).filter((n) => !drawnNotes.some((d) => d.id === n.id));
    return {
      ...x,
      ...(home && x.select === 'one' ? { current: home.current } : {}),
      notes: [...drawnNotes.map((d) => home?.notes.find((n) => n.id === d.id) ?? d), ...late],
      lateNotes: late.map((n) => n.id),
      // Still true of a row here (it says it on its own line now): it stays to be read. Else only its room does.
      emptyNotes: drawnNotes.filter((d) => !home?.notes.some((n) => n.id === d.id) && !x.items.some((i) => here.get(i.action.id)?.item.line?.text === d.text)).map((d) => d.id),
      items: x.items.map((i) => stillItem(i, here.get(i.action.id)?.item)),
    };
  });
  const taken = new Set([...before, ...here.keys(), ...was.map((x) => x.key)]);
  for (const x of now) {
    const items = x.items.filter((i) => !before.has(i.action.id));
    if (!items.length) continue;
    let key = `${x.key}+late`;
    while (taken.has(key)) key += '+';
    taken.add(key);
    // Its title stands where the group began; here the group is only named. A note it shares with rows above is drawn up there.
    const own = was.some((w) => w.key === x.key);
    sections.push({ key, late: true, danger: x.danger, rule: true, select: x.select, current: x.current, name: x.label ?? x.name, ...(own ? {} : { label: x.label }), notes: own ? [] : x.notes, items });
  }
  return { sections, replaced: false };
}

/** The same for a plain list of a menu that draws its own rows (the tabs' More): late ones at the end, one that has gone as `gone` makes it. */
export function stillList<T extends { id: string }>(was: readonly T[] | undefined, now: readonly T[], gone: (x: T) => T): T[] {
  if (!was) return [...now];
  const here = new Map(now.map((x) => [x.id, x] as const));
  const before = new Set(was.map((x) => x.id));
  return [...was.map((x) => here.get(x.id) ?? gone(x)), ...now.filter((x) => !before.has(x.id))];
}

/** How long a dangerous entry has to have stood where it is before the pointer can choose it. */
export const DANGER_STANDS_MS = 500;
const HARSH = /^(?:force-)?stop\b|^restart\b|^delete\b|^remove\b/;
export const isDangerous = (a: MenuAction): boolean => a.tone === 'danger' || HARSH.test(a.id);
