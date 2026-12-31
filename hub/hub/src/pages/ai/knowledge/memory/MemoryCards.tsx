// What agents remember, as cards of one size over the list of projects: the sentence they wrote, what kind it is and which project it
// belongs to. A card opens that record in its project. The words over the cards choose one project; a project past the first few is
// read once it is chosen. Everything a project holds, with its search and its raw material, stays one press away in the list below.
import { Button, Link, formatNumber, useSearchParam, useStrings } from '@kit';
import { useMemo, type ReactNode } from 'react';
import cards from '../../auto/cards.module.css';
import { Kinds } from '../../place/Kinds';
import { Name } from '../../place/Name';
import { apart } from '../../place/sideways';
import { links } from '../../links';
import { useItemPages, type ItemsQuery, type MemoryAt } from './data';
import { keptIn, type ItemRow, type Kind, type ProjectRow } from './logic';
import strings from './Memory.strings.en.json';
import s from './Memory.module.css';

/** How many projects are read before one is chosen, and how many cards show of all of them and of one. */
const PROJECTS_READ = 6;
const SHOWN_ALL = 9;
const SHOWN_ONE = 24;
/** How many projects stand as words over the cards; the list below holds every one. */
const WORDS = 6;

type T = ReturnType<typeof useStrings<typeof strings>>;
const TYPES: Readonly<Record<string, 'type.fact' | 'type.preference' | 'type.workflow' | 'type.architecture' | 'type.pattern' | 'type.bug' | 'type.decision' | 'type.gotcha'>> = {
  decision: 'type.decision', gotcha: 'type.gotcha', fact: 'type.fact', preference: 'type.preference', workflow: 'type.workflow', architecture: 'type.architecture', pattern: 'type.pattern', bug: 'type.bug',
};
/** The kind in words. A type the Hub does not know stands as the agent wrote it. */
export const kindWord = (x: ItemRow, t: T): string => (x.kind === 'memory' ? (TYPES[x.type] ? t(TYPES[x.type]!) : x.type) : t(x.kind === 'lesson' ? 'one.lesson' : 'one.slot'));

/** The stores to read of a project: only those that hold something a person wrote or an agent kept. */
export const storesOf = (r: ProjectRow): Kind[] => [...(r.memories > 0 ? ['memory' as const] : []), ...(r.lessons > 0 ? ['lesson' as const] : []), ...(r.slots > 0 ? ['slot' as const] : [])];

export function hrefOf(at: MemoryAt, project: string, x: ItemRow): string {
  const first: Kind = project === '' ? 'lesson' : 'memory';
  const q = new URLSearchParams({ ...(at.realm === 'global' ? { realm: 'global' } : {}), ...(project === '' ? { wide: '1' } : { project }), ...(x.kind === first ? {} : { kind: x.kind }), sel: x.id });
  return `${links.memory}?${q.toString()}`;
}

/** `rows`: the projects, the realm-wide one by its shown name. `side`: whose memory it is, at the end of the line of words. */
export function MemoryCards({ at, rows, side, onOpen }: { at: MemoryAt; rows: readonly ProjectRow[]; side: ReactNode; onOpen: (key: string) => void }) {
  const t = useStrings(strings);
  const [chosen, setChosen] = useSearchParam('of');
  const holding = useMemo(() => rows.filter((r) => keptIn(r) > 0).sort((a, b) => keptIn(b) - keptIn(a)), [rows]);
  const idOf = (r: ProjectRow) => (r.key === '' ? '~wide' : r.key);
  const one = holding.find((r) => idOf(r) === chosen);
  const read = one ? [one] : holding.slice(0, PROJECTS_READ);
  const asked = read.flatMap((r) => storesOf(r).map((kind) => ({ row: r, query: { ...at, project: r.key, kind, q: '', page: 1 } satisfies ItemsQuery })));
  const pages = useItemPages(asked.map((a) => a.query));
  const found = asked
    .flatMap((a, i) => (pages[i]?.data?.items ?? []).filter((x) => x.text).map((x) => ({ row: a.row, x })))
    .sort((a, b) => b.x.when.localeCompare(a.x.when))
    .slice(0, one ? SHOWN_ONE : SHOWN_ALL);
  const reading = pages.some((p) => p.isPending);
  const failed = pages.some((p) => p.error);
  const total = holding.reduce((n, r) => n + keptIn(r), 0);
  const words = holding.slice(0, WORDS);
  if (one && !words.includes(one)) words.push(one);
  const more = (one ? keptIn(one) : total) > found.length;
  return (
    <section aria-label={t('cards.title')} className={s.kept}>
      <div className={s.keptBar}>
        {holding.length > 1
          ? (
            <Kinds
              label={t('cards.which')}
              items={[{ id: 'all', label: t('allProjects'), count: total }, ...words.map((r) => ({ id: idOf(r), label: r.name, count: keptIn(r) }))]}
              value={one ? idOf(one) : 'all'}
              onChange={(id) => setChosen(id === 'all' ? undefined : id, { replace: true })}
            />
          ) : <span />}
        {side}
      </div>
      {found.length > 0 && (
        <ul className={s.keptCards}>
          {found.map(({ row, x }) => (
            <li key={`${row.key} ${x.kind} ${x.id}`}>
              <Link href={hrefOf(at, row.key, x)} variant="plain" className={`${cards.card} ${s.keptCard}`}>
                <span className={s.keptText}><bdi>{x.text}</bdi></span>
                <span className={s.keptFoot}><span>{apart()}{kindWord(x, t)}</span><span className={s.keptOf}>{apart()}<Name>{row.name}</Name></span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {found.length === 0 && (reading || failed) && <p className={cards.quiet}>{t(reading ? 'p.reading' : 'cards.unread')}</p>}
      {one && more && !reading && <div><Button size="sm" variant="secondary" onPress={() => onOpen(one.key)}>{t('cards.open', { n: formatNumber(keptIn(one)), name: one.name })}</Button></div>}
    </section>
  );
}
