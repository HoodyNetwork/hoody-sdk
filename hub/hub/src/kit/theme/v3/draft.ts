// A draft: what the dashboard agent hands over, checked in one step. It holds the document (or the changes to the one
// that is there), where it is shown, what stands behind each own data entry, and what could not be done. An accepted
// draft is the agent's answer: the Hub shows the last accepted one of the session. So the document the person sees is
// the very text that was checked, and a model writes it once.
//
// The Hub and the agent's tool lay a series of drafts on each other with this one function: a draft with `changes`
// builds on the document of the draft before it, or on the one the person had open.
//
// What stands behind an own data entry (its binding) names a computer and an address. It is never part of the document.
//
// Pure: a value in, a value out.
import { noticed } from './noticed';
import { CARDS, check, outline, patch, type Fault, type Warning } from './program';
import { completeDocument, homeSlots, isObj, USUAL } from './short';
import type { OwnShape } from './tiles';
import type { Json } from './walk';

type O = Record<string, Json>;
/** beside: a page of its own with a row in the menu. screen: the same page without the menu. home: in place of Home. */
export const PLACES = ['beside', 'screen', 'home'] as const;
export type Place = (typeof PLACES)[number];
const CANNOT_MAX = 10;
const CANNOT_TEXT = 300;

/** What a binding holds, by the shape of the entry it stands behind: its keys, and which may be left out. An accepted
 *  draft adds `shape`: a binding holds only while its entry has the shape it was chosen for. Without that, an entry
 *  turned from `script` (called on a press) into `values` (read every minute) would call the old script by itself. */
const BINDING: Readonly<Record<OwnShape, { must: readonly string[]; may: readonly string[] }>> = {
  values: { must: ['own', 'computer', 'path'], may: ['shape'] },
  computer: { must: ['own', 'computer'], may: ['shape'] },
  page: { must: ['own', 'computer', 'path'], may: ['port', 'shape'] },
  program: { must: ['own', 'computer', 'program'], may: ['shape'] },
  bot: { must: ['own', 'computer', 'realm', 'bot'], may: ['shape'] },
  script: { must: ['own', 'computer', 'path'], may: ['shape'] },
};
/** What a button acts on. Values and pages are only read, so a new wording (a translation) keeps what stands behind them. */
const ACTED_ON: readonly OwnShape[] = ['script', 'program', 'computer', 'bot'];
/** The form of each part: what a kept connection takes (connections.ts), no more. So a wrong part is refused here, where
 *  the agent can put it right, and an accepted binding is never one the Hub cannot connect. */
const FORM: Readonly<Record<string, RegExp>> = {
  own: /^own-\d{1,2}$/, computer: /^[0-9a-f]{24}$/, program: /^\d{1,10}$/, realm: /^(global|[0-9a-f]{24})$/, bot: /^[^~\s\p{Cc}]{1,64}$/u,
  // A script's path as it is run: no query, no step upwards, never the kit's own API.
  path: /^(?!\/api\/v1(?:\/|$))(?!.*\/\/)(?!.*\/\.{1,2}(?:\/|$))\/[a-z0-9._~/-]{0,511}$/i,
};
const goodPart = (key: string, v: Json | undefined, shape: OwnShape): boolean =>
  key === 'shape' ? v === shape : key === 'port' ? typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 65535 : typeof v === 'string' && FORM[key]!.test(v);
const WANTS: Readonly<Record<string, string>> = {
  own: 'the id of an entry in "own"', computer: 'the id of a computer: 24 characters 0-9 a-f, not its name',
  path: 'the path of the script, beginning with "/": letters, digits, ".", "_", "~", "-" and "/", no question mark', port: 'a port number, only for a page that is no script',
  program: 'the id of the program: digits as text; without it leave the binding out, the person picks the program', bot: 'the id of the Bot; without it leave the binding out, the person picks the Bot',
  realm: 'the realm of the Bot: 24 characters 0-9 a-f, or "global"',
};

function bindingFaults(doc: O, bindings: Json | undefined): Fault[] {
  if (bindings === undefined) return [];
  if (!Array.isArray(bindings)) return [{ path: 'bindings', problem: 'is a list' }];
  const own = new Map((doc.own as O[]).map((o) => [o.id, o.shape as OwnShape]));
  const seen = new Set<Json>();
  return bindings.flatMap((b, i): Fault[] => {
    const at = `bindings.${i}`;
    if (!isObj(b)) return [{ path: at, problem: 'is not an object' }];
    const shape = own.get(b.own!);
    if (shape === undefined) return [{ path: `${at}.own`, problem: 'is no entry of "own" in the document', allowed: [...own.keys()] as Json }];
    if (seen.has(b.own!)) return [{ path: `${at}.own`, problem: 'has a binding already' }];
    seen.add(b.own!);
    const { must, may } = BINDING[shape];
    return [
      ...must.filter((key) => !goodPart(key, b[key], shape)).map((key) => ({ path: `${at}.${key}`, problem: `is missing or not right for the shape ${shape}`, allowed: WANTS[key]! })),
      ...Object.keys(b).filter((key) => !must.includes(key) && !(may.includes(key) && goodPart(key, b[key], shape))).map((key) => ({ path: `${at}.${key}`, problem: may.includes(key) ? 'is not right' : `has no place in a binding of the shape ${shape}`, allowed: [...must, ...may] as Json })),
    ];
  });
}

function cannotFaults(cannot: Json | undefined): Fault[] {
  if (cannot === undefined) return [];
  const good = Array.isArray(cannot) && cannot.length <= CANNOT_MAX && cannot.every((x) => typeof x === 'string' && x.trim() !== '' && x.length <= CANNOT_TEXT);
  return good ? [] : [{ path: 'cannot', problem: `is a list of at most ${CANNOT_MAX} sentences, each up to ${CANNOT_TEXT} characters` }];
}

const blocksOf = (list: Json | undefined): string[] => (Array.isArray(list) ? list : []).map((x) => String((x as O).block));
/** The Hub's own cards a document places among its tiles: they are drawn on Home only. */
const homeCards = (doc: Json): string[] => blocksOf(homeSlots(doc)?.cards).filter((id) => Object.hasOwn(CARDS, id));
/** A whole document whose Home has no card of the Hub and no Ask left. */
const tilesOnly = (doc: Json): boolean => homeSlots(doc) !== null && homeCards(doc).length === 0 && !blocksOf(homeSlots(doc)!.lead).includes('home.ask');

/** Whether a draft says "usual" for the cards of Home (short.ts), in its document or in a change. */
function saysUsual(q: O): boolean {
  const among = (v: Json | undefined): boolean => Array.isArray(v) && v.includes(USUAL);
  return among(homeSlots(q.document ?? null)?.cards) || (Array.isArray(q.changes) && q.changes.some((c) => isObj(c) && (c.place === USUAL || c.insert === USUAL || among(c.value))));
}

/**
 * Checks one draft. `before` is the accepted draft it builds on (or `{document}` for the design the person has open),
 * null for none. An accepted answer holds the whole draft (`document`, `place`, `bindings`, `cannot`) and what the agent
 * looks at: the Home as text, notes, warnings, `unconnected` (own entries nothing stands behind yet).
 */
export function draft(q: O, before: O | null = null): O {
  const no = (faults: Fault[]): O => ({ ok: false, faults: faults as unknown as Json });
  const has = (key: string): boolean => Object.hasOwn(q, key);
  if (has('document') === has('changes')) return no([{ path: '', problem: 'needs either "document" (a new design) or "changes" (to the one that is there)' }]);
  let doc: O;
  let changed: Json | undefined;
  if (has('changes')) {
    if (!isObj(before?.document)) return no([{ path: 'changes', problem: 'there is no design to change yet: send the whole "document"' }]);
    const p = patch(before.document, q.changes!);
    if (p.ok !== true) return p;
    doc = p.document as O;
    changed = p.changed;
  } else doc = completeDocument(q.document!) as O;
  const place = q.place ?? before?.place ?? 'beside';
  const c = check(doc, place === 'home');
  const faults = [...(c.ok === true ? bindingFaults(doc, q.bindings) : (c.faults as unknown as Fault[])), ...cannotFaults(q.cannot)];
  if (!PLACES.includes(place as Place)) faults.push({ path: 'place', problem: 'is no place', allowed: [...PLACES] });
  else if (place !== 'home' && saysUsual(q)) faults.push({ path: 'cards', problem: '"usual" stands for the cards of the person\'s Home, and this dashboard is a page beside it', allowed: ['"place":"home"', 'or tiles that read the same from the Hub'] });
  if (faults.length > 0) return { ...no(faults), ...(c.more === true ? { more: true } : {}) };

  // A change says only what is new: the other entries keep what stood behind them, as long as the entry is there and has
  // the shape it was chosen for (a binding from before that rule has the shape its entry had in that document). One the
  // Hub could not connect is let go, so its entry stands in `unconnected` and the person is asked. What a button acts on
  // is let go too when its sentence changes: "Restart the shop" turned into "Empty the cache" must not press the old script.
  const ofOwn = (d: Json | undefined, key: 'shape' | 'says'): Map<Json, Json> => new Map((isObj(d) && Array.isArray(d.own) ? (d.own as O[]) : []).map((o) => [o.id!, o[key]!]));
  const shapes = ofOwn(doc, 'shape');
  const were = ofOwn(before?.document, 'shape');
  const says = ofOwn(doc, 'says');
  const saysBefore = ofOwn(before?.document, 'says');
  const sameThing = (id: Json): boolean => !ACTED_ON.includes(shapes.get(id) as OwnShape) || says.get(id) === saysBefore.get(id);
  const own = [...shapes.keys()] as string[];
  const said = (q.bindings ?? []) as O[];
  const kept = (has('changes') && Array.isArray(before?.bindings) ? (before.bindings as Json[]) : [])
    .filter((b): b is O => isObj(b) && shapes.has(b.own!) && shapes.get(b.own!) === (b.shape ?? were.get(b.own!)) && sameThing(b.own!) && !said.some((x) => x.own === b.own))
    .filter((b) => BINDING[shapes.get(b.own!) as OwnShape].must.every((key) => goodPart(key, b[key], shapes.get(b.own!) as OwnShape)));
  const bindings = [...kept, ...said].map((b) => ({ ...b, shape: shapes.get(b.own!)! }));
  const unconnected = own.filter((id) => !bindings.some((b) => (b as O).own === id));
  // The look of one page leaves the menu beside it as it is (look/css.ts), so nothing is said about the menu's colours or
  // the frame's parts.
  const warnings = (c.warnings as unknown as Warning[]).filter((w) => place === 'home' || !/^(look\.colours\.(light|dark)\.sidebar$|layout\.shell\.)/.test(w.path));
  if (place !== 'home') {
    if (doc.nav !== 'account') warnings.push({ path: 'nav', says: 'is not used: a dashboard beside Home leaves the menu of the usual Hub as it is', needs: 'leave it out, or "place":"home"' });
    if (isObj(doc.layout) && doc.layout.shell !== 'default') warnings.push({ path: 'layout.shell', says: 'is not used: a dashboard beside Home leaves the Hub around it as it is', needs: 'leave it out; "place":"screen" shows the dashboard without the menu, "place":"home" changes the Hub itself' });
  }
  if (place !== 'home') for (const card of new Set(homeCards(doc))) warnings.push({ path: card, says: 'is a card of the Hub that is drawn on Home only: this dashboard stands beside it and will not show it', needs: 'a tile that reads the same from the Hub, or "place":"home"' });
  // Said once: not again for a change to a Home that was so before. It names the three wishes it may be, each with its way:
  // "right for a new Home" alone was read as "right" by a design that was only asked for other colours.
  if (place === 'home' && tilesOnly(doc) && !(has('changes') && before?.place === 'home' && tilesOnly(before.document!))) warnings.push({
    path: 'home', says: 'has lost what the person has there today: Ask and the usual cards are gone (computer, Bots, billing, notifications, email)',
    needs: 'for a wish about colours, letters, the menu or the frame, send the design again without "tiles", "own" and "cards": Home stays whole. To add something to Home, "usual" at the end of "cards", or the change {"place":"usual"}. Leave it so only when they asked for a Home with other or fewer things on it',
  });
  // A change is told of what it brought, not of what the person had before it.
  warnings.push(...noticed(doc, place as Place, has('changes') && isObj(before?.document) ? { document: before.document, place: PLACES.find((p) => p === before.place) ?? 'beside' } : null));
  const o = outline(doc, place === 'home');
  const notes = [...(o.notes as Json[])];
  const type = isObj(doc.look) ? doc.look.type : undefined;
  if (place === 'screen' && !(isObj(type) && typeof type.scale === 'number' && type.scale > 1)) notes.push('the letters have the usual size, and a screen on the wall is read from afar: look.type.scale 1.25 is the largest');
  return {
    ok: true, document: doc, place, bindings: bindings as Json, cannot: q.cannot ?? [], ...(changed === undefined ? {} : { changed }),
    unconnected, views: o.views!, notes, warnings: warnings as unknown as Json,
  };
}
