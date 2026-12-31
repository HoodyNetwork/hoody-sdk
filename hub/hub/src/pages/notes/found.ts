// The notes the top bar's search finds by the words in them (find.ts), and nothing typed: the last ones the Notes page lists. One row
// leads to the field on the page with the same words, where AI can be asked too (shell/bar/find loads this, never the page, and only
// while text is typed or Notes are looked through).
import { formatRelative, useStrings } from '@kit';
import type { FindReader, PageFound } from '../../shell/bar/find/find.pure';
import { shownOf, useApi, useComputers, useNotes } from './data';
import { canFind, plain, withTitles, wordsOf } from './find';
import strings from './strings.en.json';
import type { Row } from './types';
import { useFind } from './useFind';

const MAX = 20;

export const useFound: FindReader = (query) => {
  const t = useStrings(strings);
  const api = useApi();
  const computers = useComputers();
  const all = computers.data ?? [];
  const shown = shownOf(all);
  const { loads } = useNotes(shown, api);
  const q = query.trim().slice(0, 200);
  const find = useFind(api, all, q);
  const rows = shown.flatMap((c) => {
    const l = loads[c.id];
    return l?.state === 'ok' && l.me ? l.recent.items.map((n): Row => ({ id: `${c.id}~${n.id}`, computerId: c.id, computer: c.name, userId: l.me!.userId, note: n, title: n.title, section: n.section, at: n.at })) : [];
  });
  const line = (computer: string, at: number | null) => (at ? `${computer}, ${formatRelative(at)}` : computer);
  if (!canFind(q)) {
    if (!rows.length) return null;
    // One letter is looked for in the titles alone; quotes with nothing in them find nothing.
    const words = wordsOf(q);
    const fits = q === '' ? rows : !words.length ? [] : rows.filter((r) => { const title = plain(r.title); return words.every((w) => title.includes(w) || w === (r.id.split('~')[1] ?? '').toLowerCase()); });
    return fits.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, MAX)
      .map((r) => ({ id: r.id, name: r.title, to: `/notes?sel=${encodeURIComponent(r.id)}`, computer: r.computer, line: line(r.computer, r.at), at: r.at }));
  }
  if (!all.length) return null;
  const page = `/notes?${new URLSearchParams({ find: q }).toString()}`;
  // A computer that was not searched is named here too.
  const missed = all.filter((c) => {
    const said = find.on[c.id];
    return c.state !== 'running' || (said && (said.state !== 'ok' || said.partial));
  }).map((c) => c.name);
  const hits = withTitles(find.hits, rows, find.on, q).slice(0, MAX).map((h): PageFound => ({
    id: h.id, name: h.title || t('note.title'), computer: h.computer, line: line(h.computer, h.at), at: h.at, ...(h.line ? { text: h.line } : {}),
    // One in another notebook, and an entry of a table, open from the page's own finds: only they know what it is and who the person is.
    to: h.notebook === undefined && !h.entry ? `/notes?sel=${encodeURIComponent(h.id)}` : page,
  }));
  const more: PageFound = {
    id: 'find', name: t('find.all'), to: page,
    line: [missed.length ? t('find.missed', { names: missed.join(', ') }) : '', computers.whole ? '' : t('find.first', { count: all.length })].filter(Boolean).join(' ') || t('find.allLine'),
  };
  // Second, not last: the window shows only the first few finds of each kind, and this row says what was not searched.
  return [...hits.slice(0, 1), more, ...hits.slice(1)];
};
