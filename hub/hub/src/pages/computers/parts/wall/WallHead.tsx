// The words over the wall: the one thing that matters now (WallWords, after the page's sentence), and how the computers stand
// (WallCounts, over the list). Every count leads to the computers it counts.
import { ComputerLink, Link, TextButton, useStrings } from '@kit';
import { Lamp } from '../../../../kit/chat/Lamp';
import { links } from '../../links';
import { selOf, stateGroup } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Server } from '../../types';
import { slotsOf } from '../upgrade';
import { useStripServers } from '../useStripServers';
import s from './wall.module.css';

type Group = ReturnType<typeof stateGroup>;
const inGroup = (computers: Computer[], g: Group) => computers.filter((c) => stateGroup(c.status, c.server_expired) === g);

/** `whole`: the list was read to its end. From a part of it a problem is still true; "all is well" is not, nor any count.
 *  `part`: 'needs' only says what waits for the person (after the page's sentence), 'calm' only that all is well (over the list),
 *  'all' says either (a phone, where both stand in one line). */
export function WallWords({ part, computers, whole, servers, onGet }: { part: 'needs' | 'calm' | 'all'; computers: Computer[]; whole: boolean; servers: Server[] | undefined; onGet?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const problems = inGroup(computers, 'problems');
  const single = problems.length === 1 ? problems[0] : undefined;
  const slots = slotsOf(useStripServers(servers));
  if (problems.length ? part === 'calm' : !whole || part === 'needs') return null;
  return (
    <span className={s.leadText} data-tone={problems.length ? 'bad' : 'good'}>
      {/* It waits for the person: the yellow mark. The red cross stands at the failed computer itself. */}
      <Lamp state={problems.length ? 'needs' : 'working'} />
      <span>{single ? <><bdi><ComputerLink name={single.name} id={single.id} variant="quiet" dots={false} /></bdi> {t('wall.needsOne')}</> : problems.length ? t('wall.needs', { count: problems.length }) : t('wall.fine', { count: inGroup(computers, 'running').length })}</span>
      {problems.length ? (
        <Link variant="nav" iconEnd="chevron-right" href={single ? links.item(selOf(single)) : links.problems}>{single ? t('strip.review', { name: single.name }) : t('strip.reviewAll')}</Link>
      ) : onGet && slots.max > slots.used ? (
        <TextButton onPress={onGet}>{t('create.roomLeft', { count: slots.max - slots.used })}</TextButton>
      ) : null}
    </span>
  );
}

/** How full a server is, and what gives more room, stands at that server (inside/all/ServerPlate.tsx). */
export function WallCounts({ computers, whole }: { computers: Computer[]; whole: boolean }) {
  const t = useStrings(strings);
  // What needs a look is said by the sentence before these counts; when all is well it says how many run, too.
  const calm = inGroup(computers, 'problems').length === 0;
  const counts = (['running', 'starting', 'stopped'] as const).map((id) => ({ id, n: inGroup(computers, id).length })).filter((x) => x.id === 'running' ? !calm : x.n > 0);
  if (!whole || !counts.length) return null;
  return (
    <span className={s.counts} role="group" aria-label={t('strip.label')}>
      {counts.map((x) => (
        <Link key={x.id} variant="plain" className={s.count} href={`${links.list}?state=${x.id}`}><strong>{x.n}</strong> {t(`filter.state.${x.id}`)}</Link>
      ))}
    </span>
  );
}
