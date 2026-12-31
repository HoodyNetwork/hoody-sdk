// What the agents remember about one folder: the memory project whose folder it is, newest first. The records, their words and their links
// are the Memory page's own (knowledge/memory); searching, editing and deleting stay there, one press away.
import type { ReactNode } from 'react';
import { EmptyState, formatRelative, LinkButton, Skeleton, useStrings } from '@kit';
import { Area, Rows, ThingRow } from '@kit/look';
import { links } from '../../links';
import { useItemPages, useMemoryStatus, useProjects, type ItemsQuery, type MemoryAt } from '../../knowledge/memory/data';
import { keptIn, libraryState } from '../../knowledge/memory/logic';
import { hrefOf, kindWord, storesOf } from '../../knowledge/memory/MemoryCards';
import memoryStrings from '../../knowledge/memory/Memory.strings.en.json';
import type { FolderAt } from '../data';
import { useInRealm } from './start';
import strings from './home.strings.en.json';
import s from './home.module.css';

/** So many records stand here; the Memory page has the rest. */
const SHOWN = 24;

/** `pointer`: what stands here when the memory cannot be read or is off; the Memory page says why. */
export function Remembered({ at, pointer }: { at: FolderAt; pointer: ReactNode }) {
  const t = useStrings(strings);
  const tm = useStrings(memoryStrings);
  const inRealm = useInRealm(at);
  const from: MemoryAt = { target: at.target, realm: at.realm };
  const state = libraryState(useMemoryStatus(from));
  const projects = useProjects(from, state === 'ready');
  // A realm keeps one memory for all its computers: a folder of the same path on another one is not this one.
  const mine = (projects.data ?? []).filter((p) => p.key !== '' && p.root === at.cwd && (!p.computer || p.computer === at.target.container.id) && keptIn(p) > 0);
  const asked = mine.flatMap((p) => storesOf(p).map((kind) => ({ project: p.key, query: { ...from, project: p.key, kind, q: '', page: 1 } satisfies ItemsQuery })));
  const pages = useItemPages(asked.map((a) => a.query));
  if (state === 'loading' || (state === 'ready' && projects.isPending)) return <Skeleton variant="card" />;
  if (state !== 'ready' || projects.error || pages.some((p) => p.error)) return <>{pointer}</>;
  if (mine.length === 0) return <EmptyState size="sm" icon="database" title={t('memory.none')} body={t('memory.noneWhy')} />;
  const rows = asked
    .flatMap((a, i) => (pages[i]?.data?.items ?? []).filter((x) => x.text).map((x) => ({ project: a.project, x })))
    .sort((a, b) => (a.x.when < b.x.when ? 1 : a.x.when > b.x.when ? -1 : 0))
    .slice(0, SHOWN);
  // The Memory page shows Global wherever its address asks for it.
  const to = (href: string) => (at.realm === 'global' ? href : inRealm(href));
  const all = to(`${links.memory}?${new URLSearchParams({ ...(at.realm === 'global' ? { realm: 'global' } : {}), project: mine[0]!.key }).toString()}`);
  return (
    <Area className={s.alone} title={t('memory')} sign="memory" count={mine.reduce((n, p) => n + keptIn(p), 0)} action={all && <LinkButton size="sm" variant="secondary" href={all}>{t('memory.open')}</LinkButton>}>
      {pages.some((p) => p.isPending) ? <Skeleton variant="text" rows={4} /> : (
        <Rows label={t('memory')}>
          {rows.map(({ project, x }) => (
            <ThingRow key={`${project}|${x.kind}|${x.id}`} name={x.text} href={to(hrefOf(from, project, x))}
              line={<span className={s.facts}><span>{kindWord(x, tm)}</span>{x.when ? <span>{formatRelative(Date.parse(x.when))}</span> : null}</span>} />
          ))}
        </Rows>
      )}
    </Area>
  );
}
