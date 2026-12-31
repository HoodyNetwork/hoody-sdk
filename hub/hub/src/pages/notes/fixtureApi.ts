// The Notes page's fixture Api (hub:dev, hub:shots, tests): each call reads the current fixture state. Fixture-only:
// fixtures.ts installs it through fixtureApiSeam.ts, so no live module imports this file (the terminal ship build
// refuses any fixture module as an input).
import { LATENCY_MS, fixtureStore, loadFixtures, type MutationAnswer, type QueryAnswer } from '@app/fixtures';
import type { NotesApi, Settled } from './api';
import { parseHits, plain, wordsOf, type FoundOn } from './find';
import { sampleText } from './fixtures.page';
import { RECENT_MANY, unusedNotebook } from './logic';
import type { Computer, FxNotes, Loaded, NoteRow, Rejection, Section } from './types';

// ── the Api over the page's fixtures (hub:dev, hub:shots, tests): no hooks; each call reads the current state ──
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function answer(key: string): Promise<QueryAnswer | MutationAnswer | null> {
  const fx = await loadFixtures('notes');
  if (!fx) return null;
  const st = fx.states[fixtureStore.get().state ?? ''] ?? fx.states[fx.default];
  return (st?.[key] ?? null) as QueryAnswer | MutationAnswer | null;
}
// The sample notes answer at once (the note then loads behind them); `fx=loading` shows the wait.
const wait = (ans: { delayMs?: number } | null) => sleep(ans?.delayMs ?? (fixtureStore.get().latency === 'normal' ? 60 : LATENCY_MS[fixtureStore.get().latency]));

const notes = (code: string, message: string) => ({ code, message });
function refusal(kind: string, status: number, code?: string): Rejection {
  return { kind, status, ...(code ? { code, data: notes(code, 'refused') } : {}) };
}

const SECOND_BOOK = 'c9d0e1f2a3b4c5d6e7f8a9b0';
const ROLLBACK = 'Stop the workers, restore the last snapshot, then start the old version again.';
const SECOND = [
  { type: 'page', nodeId: 'd0e1f2a3b4c5d6e7f8a9b0c1', name: 'Rollback steps', place: 'Releases', text: ROLLBACK, ago: 26 * 3600_000 },
  { type: 'record', nodeId: 'd0e1f2a3b4c5d6e7f8a9b0c2', name: 'Restore fails on arm', place: 'Releases/Bugs', text: '', ago: 50 * 3600_000 },
];

let takenOnce = false;
const REFUSALS: Record<string, Rejection> = {
  cantAdd: refusal('private', 403, 'notebook_readonly'),
  protected: refusal('private', 403),
  noPlace: refusal('bad_request', 400, 'parent_required'),
  gone: refusal('not_found', 404, 'notebook_not_found'),
  taken: refusal('bad_request', 409, 'unknown'),
};

// A fixture state may answer a delete under the key `remove` (a MutationAnswer; codes below). Without one the delete is done.
const REMOVE_REFUSALS: Record<string, Rejection> = {
  cantRemove: refusal('private', 403, 'forbidden'),
  protected: refusal('private', 403),
  gone: refusal('not_found', 404, 'not_found'),
};

const PLACE = 'c3d4e5f6a7b8c9d0e1f2a3b4';
/** Who reads a sample section besides the person: the first one everybody, a private one nobody, the rest one of them. */
const PEOPLE: Readonly<Record<string, string>> = { d1b2c3d4e5f6a7b8c9d0e1f2: 'Mira', e1b2c3d4e5f6a7b8c9d0e1f2: 'Jonas' };
const readersOf = (s: Section | undefined): string[] => (!s || (!s.open && s.name === 'Personal') || s.id.endsWith('08') ? [] : Object.keys(PEOPLE).slice(0, s.open ? 2 : 1));

export function fixtureApi(): NotesApi {
  // Notes made through this Api (a create answered created, or read back by Check again): the next read of that
  // computer lists them first, as the real Notes does. Kept per Api, so per page mount.
  const opened = new Set<string>();
  const made: Record<string, NoteRow[]> = {};
  // Notes deleted through this Api: the next read of that computer no longer lists them, and a read of one says not found.
  const removed: Record<string, string[]> = {};
  // Sections made and notes moved through this Api: the next read of that computer has them.
  const sectionsMade: Record<string, Section[]> = {};
  const moved: Record<string, Record<string, string>> = {};
  const placeOf: Record<string, string> = {};
  const sectionsOf = (c: Computer, f: FxNotes | undefined): Section[] => {
    const place = f?.place === undefined ? { parentId: PLACE, section: 'Work' } : f.place;
    const names = [...new Set([...(place ? [place.section] : []), ...(f?.notes ?? []).map((n) => n.section)])].filter(Boolean);
    const own = f?.sections ?? names.map((name, i): Section => ({ id: place && name === place.section ? place.parentId : `5ec0${(i + 1).toString(16)}`.padEnd(24, '0'), name, canAdd: true, open: i === 0 }));
    return [...own, ...(sectionsMade[c.id] ?? [])];
  };
  const fxOf = async (c: Computer): Promise<FxNotes | undefined> => {
    const a = await answer('notes');
    return a && 'data' in a ? (a.data as Record<string, FxNotes>)[c.id] : undefined;
  };
  const isRemoved = (c: Computer, id: string) => removed[c.id]?.includes(id) ?? false;
  const add = (c: Computer, id: string, title: string, parentId?: string) => {
    if (parentId) placeOf[id] = parentId;
    if (!made[c.id]?.some((n) => n.id === id)) made[c.id] = [{ id, title, section: '', at: Date.now(), hasBody: false }, ...(made[c.id] ?? [])];
  };
  return {
    async load(c, purpose): Promise<Loaded | null> {
      const a = await answer('notes');
      await wait(a as { delayMs?: number } | null);
      const all = (a && 'data' in a ? (a.data as Record<string, FxNotes>) : {}) ?? {};
      const f = all[c.id];
      if (!f) return { state: 'unreachable' };
      if (f.hang) return new Promise<never>(() => undefined);
      if (f.state !== 'ok') return { state: f.state, readError: f.readError };
      if (purpose === 'create') opened.add(c.id);
      if (f.hasNotebook === false && !opened.has(c.id)) return unusedNotebook();
      const me = { userId: 'a1b2c3d4e5f6a7b8c9d0e1f2', notebookId: f.notebookId ?? 'b2c3d4e5f6a7b8c9d0e1f2a3', role: 'owner' };
      const create = f.place === undefined ? { parentId: 'c3d4e5f6a7b8c9d0e1f2a3b4', section: 'Work' } : f.place;
      const named = (id: string | undefined) => (id === undefined ? undefined : sectionsOf(c, f).find((x) => x.id === id)?.name);
      const items = [...(made[c.id] ?? []).map((n) => ({ ...n, section: named(placeOf[n.id]) ?? create?.section ?? '' })), ...(f.notes ?? [])]
        .filter((n) => !isRemoved(c, n.id)).map((n) => ({ ...n, section: named(moved[c.id]?.[n.id]) ?? n.section }));
      return { state: 'ok', me, recent: { items: items.slice(0, RECENT_MANY), partial: f.partial ?? false, create, ...(items.length >= RECENT_MANY ? { more: true } : {}) }, moves: !f.cannotMove, trash: !f.cannotMove, views: !f.old && f.selected !== undefined, ...(f.old ? { writers: false } : {}) };
    },
    async find(c, q): Promise<FoundOn> {
      const f = await fxOf(c);
      await wait(null);
      if (f?.hang) return new Promise<never>(() => undefined);
      if (f?.state === 'older') return { state: 'titles' };
      if (f?.state !== 'ok') return { state: 'away' };
      const words = wordsOf(q), nb = f.notebookId ?? 'b2c3d4e5f6a7b8c9d0e1f2a3';
      const items = (f.notes ?? []).filter((n) => !isRemoved(c, n.id)).flatMap((n) => {
        const text = sampleText(n.title), all = plain([n.title, ...text].join(' '));
        if (!words.every((w) => all.includes(w))) return [];
        // A sentence says more than a heading with the word alone.
        const said = text.filter((x) => words.some((w) => plain(x).includes(w)));
        const line = said.find((x) => x.length > 20) ?? said[0] ?? null;
        return [{ type: 'page', nodeId: n.id, name: n.title, path: `${n.section}/${n.title.replaceAll('/', '\\/')}`, excerpt: line, changedAt: n.at === null ? null : new Date(n.at).toISOString() }];
      });
      const said = parseHits({ items, nextCursor: null, partial: false }, c, { id: nb, name: 'Notes', userId: 'a1b2c3d4e5f6a7b8c9d0e1f2' }, true);
      if (!said) return { state: 'away' };
      // One sample computer has a second notebook, with a page and an entry of a table.
      const second = c.name !== 'borealis' ? [] : SECOND.filter((n) => words.every((w) => plain(`${n.name} ${n.text}`).includes(w)))
        .map((n) => ({ type: n.type, nodeId: n.nodeId, name: n.name, path: `${n.place}/${n.name}`, excerpt: n.text || null, changedAt: new Date(Date.now() - n.ago).toISOString() }));
      const more = parseHits({ items: second }, c, { id: SECOND_BOOK, name: 'Release team', userId: 'a1b2c3d4e5f6a7b8c9d0e1f3' }, false);
      return { state: 'ok', ...said, hits: [...said.hits, ...(more?.hits ?? [])] };
    },
    async text(_c, _nb, id) {
      await wait(null);
      const n = SECOND.find((x) => x.nodeId === id);
      return n ? { ok: true, text: n.text } : { ok: false, err: refusal('not_found', 404, 'not_found') };
    },
    views(c, _nb, label, on) {
      let open = true;
      void fxOf(c).then((f) => {
        const first = f?.notes?.[0];
        if (!open || !first || f.selected === undefined) return;
        on({ k: 'snapshot', views: [{ viewId: `${label}-tab`, nodeId: first.id, selection: f.selected, revision: '12', saved: true, focused: true, usedAt: 1 }] });
      });
      return () => { open = false; };
    },
    async send(c, _nb, body): Promise<Settled> {
      const a = (await answer('create')) as MutationAnswer | null;
      await wait(a);
      if (!a || !('outcome' in a)) return { ok: false, err: { kind: 'unreachable', code: 'NETWORK' } };
      if (a.outcome === 'done') {
        add(c, body.id, body.attributes.name, body.parentId);
        return { ok: true, body: { id: body.id, type: 'page' } };
      }
      if (a.outcome === 'not_sent') return { ok: false, err: { notSent: true } };
      if (a.outcome === 'pending') return { ok: false, err: { kind: 'unreachable', code: 'NETWORK' } };
      if (a.code === 'taken') {
        if (takenOnce) {
          add(c, body.id, body.attributes.name);
          return { ok: true, body: { id: body.id, type: 'page' } };
        }
        takenOnce = true;
      }
      return { ok: false, err: REFUSALS[a.code ?? ''] ?? { kind: 'unavailable', status: 500 } };
    },
    async node(c, _nb, sent): Promise<Settled> {
      const a = (await answer('node')) as QueryAnswer | null;
      await wait(a as { delayMs?: number } | null);
      if (a && 'data' in a && (a.data as { matching?: boolean }).matching) {
        add(c, sent.id, sent.name, sent.parentId);
        return { ok: true, body: { id: sent.id, type: 'page', parentId: sent.parentId, name: sent.name } };
      }
      return { ok: false, err: refusal('not_found', 404, 'not_found') };
    },
    async remove(c, _nb, id): Promise<Settled> {
      const a = (await answer('remove')) as MutationAnswer | null;
      await wait(a);
      if (!a || !('outcome' in a) || a.outcome === 'done') {
        if (isRemoved(c, id)) return { ok: false, err: REMOVE_REFUSALS.gone as Rejection };
        removed[c.id] = [...(removed[c.id] ?? []), id];
        return { ok: true, body: { success: true } };
      }
      if (a.outcome === 'not_sent') return { ok: false, err: { notSent: true } };
      if (a.outcome === 'pending') return { ok: false, err: { kind: 'unreachable', code: 'NETWORK', pending: true } };
      return { ok: false, err: REMOVE_REFUSALS[a.code ?? ''] ?? { kind: 'unavailable', status: 500, pending: true } };
    },
    async present(c, _nb, id): Promise<Settled> {
      await wait(null);
      if (isRemoved(c, id)) return { ok: false, err: REMOVE_REFUSALS.gone as Rejection };
      const name = [...(made[c.id] ?? []), ...((await fxOf(c))?.notes ?? [])].find((n) => n.id === id)?.title;
      return { ok: true, body: { id, type: 'page', ...(name ? { name } : {}) } };
    },
    async sections(c) {
      const f = await fxOf(c);
      await wait(null);
      return f?.state === 'ok' ? sectionsOf(c, f) : null;
    },
    async addSection(c, _nb, body): Promise<Settled> {
      const a = (await answer('section')) as MutationAnswer | null;
      await wait(a);
      if (a && 'outcome' in a && a.outcome !== 'done') return { ok: false, err: a.outcome === 'not_sent' ? { notSent: true } : a.outcome === 'pending' ? { kind: 'unreachable', code: 'NETWORK', pending: true } : REMOVE_REFUSALS.cantRemove as Rejection };
      sectionsMade[c.id] = [...(sectionsMade[c.id] ?? []), { id: body.id, name: body.attributes.name, canAdd: true, open: false }];
      return { ok: true, body: { id: body.id, type: 'section' } };
    },
    async move(c, _nb, id, body): Promise<Settled> {
      const a = (await answer('move')) as MutationAnswer | null;
      await wait(a);
      if (a && 'outcome' in a && a.outcome !== 'done' && !(a.outcome === 'pending' && body.dryRun)) return { ok: false, err: a.outcome === 'not_sent' ? { notSent: true } : a.outcome === 'pending' ? { kind: 'unreachable', code: 'NETWORK', pending: true } : REMOVE_REFUSALS.cantRemove as Rejection };
      const f = await fxOf(c);
      const all = sectionsOf(c, f);
      const from = moved[c.id]?.[id] ?? placeOf[id] ?? all.find((x) => x.name === f?.notes?.find((n) => n.id === id)?.section)?.id ?? PLACE;
      const [was, will] = [readersOf(all.find((x) => x.id === from)), readersOf(all.find((x) => x.id === body.parentId))];
      if (!body.dryRun) moved[c.id] = { ...moved[c.id], [id]: body.parentId };
      return { ok: true, body: { node: { id }, moved: !body.dryRun && from !== body.parentId, previous: { parentId: from }, gainedReaders: will.filter((x) => !was.includes(x)), lostReaders: was.filter((x) => !will.includes(x)) } };
    },
    people: async () => PEOPLE,
    async linked(c, _nb, id) {
      const a = await answer('notes');
      await wait(null);
      const items = (a && 'data' in a ? (a.data as Record<string, FxNotes>)[c.id]?.notes : undefined) ?? [];
      const i = items.findIndex((n) => n.id === id);
      if (i < 0 || items.length < 3) return [];
      const at = (n: number) => items[n % items.length] as NoteRow;
      return [{ id: at(i + 1).id, title: at(i + 1).title, way: 'in' as const }, { id: at(i + 2).id, title: at(i + 2).title, way: 'out' as const }];
    },
    async hands(c, _nb, id) {
      const a = await answer('notes');
      await wait(null);
      if ((await fxOf(c))?.old) return null;
      const items = (a && 'data' in a ? (a.data as Record<string, FxNotes>)[c.id]?.notes : undefined) ?? [];
      const i = items.findIndex((n) => n.id === id);
      const at = items[i]?.at;
      if (i < 0 || !at) return null;
      const h = 3_600_000;
      const sets = [
        [{ name: 'Atlas Bot', kind: 'bot', did: 'wrote', at }, { name: 'You', kind: 'you', did: 'wrote', at: at - 2 * h }, { name: 'Codex', kind: 'agent', did: 'read', at: at - h }],
        [{ name: 'You', kind: 'you', did: 'wrote', at }, { name: 'Claude Code', kind: 'agent', did: 'wrote', at: at - 3 * h }, { name: 'Site Guard', kind: 'bot', did: 'read', at: at - h }],
        [{ name: 'You', kind: 'you', did: 'wrote', at }],
      ] as const;
      // The same answer as the list: the Bot wrote last only where the list says so.
      return (items[i]?.bot ? sets[0] : sets[1 + (i % 2)]) ?? null;
    },
    async download() {
      const a = (await answer('download')) as MutationAnswer | null;
      await wait(a);
      return a?.outcome === 'done' ? 'saved' : a?.code === 'TOO_BIG' ? 'tooBig' : 'failed';
    },
  };
}

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets the last one. Every fixture module with memory exports this name (pages/fixture-memory.term.test.ts). */
export function resetFixtureServer(): void {
  takenOnce = false;
}
