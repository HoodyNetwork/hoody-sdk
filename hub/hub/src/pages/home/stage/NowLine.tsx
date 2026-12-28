// The line under Home's greeting: of each computer what is so. A few are named; many are counted, and only those that need a
// look are named. What needs a look among the person's own programs follows as a link, once their computers answered.
import { Link, useStrings } from '@kit';
import { links as computers } from '../../computers/links';
import { links as programs } from '../../programs/links';
import { names } from '../away/AwayList';
import type { Overview } from '../data';
import { usePageTarget } from '../parts/usePageTarget';
import { useStageComputers, type StageComputer, type Stand } from './data';
import s from './stage.module.css';
import strings from './strings.en.json';

/** With more computers than this, those that run are counted, not named. */
const NAMED = 4;

export function NowLine({ ov }: { ov: Overview }) {
  const t = useStrings(strings);
  const { computers: all, look } = useStageComputers(ov.computers);
  const list = usePageTarget('computers', computers.list);
  const own = usePageTarget('programs', programs.list);
  const at = (...how: readonly Stand[]) => all.filter((c) => how.includes(c.stand));
  const said = (key: 'now.run' | 'now.off' | 'now.paused' | 'now.start' | 'now.look' | 'now.lost', of: readonly StageComputer[]) =>
    of.length === 0 ? '' : t(key, { count: of.length, names: names().format(of.slice(0, NAMED).map((c) => c.name)) });
  const many = all.length > NAMED;
  const words = [
    said('now.lost', at('lost')),
    said('now.look', at('failed', 'look')),
    many ? t('now.many', { running: at('running', 'lost').length, total: all.length }) : said('now.run', at('running')),
    many ? '' : said('now.start', at('starting')),
    many ? '' : said('now.paused', at('paused')),
    many ? '' : said('now.off', at('stopped')),
  ].filter(Boolean).join(' ');
  return (
    <span className={s.now}>
      <span>{words}</span>
      {look > 0 && own && <Link variant="nav" className={s.look} href={own.href}>{t('now.programs', { count: look })}</Link>}
      {!ov.realm.all && list && <Link variant="nav" href={list.href}>{ov.realm.name}</Link>}
    </span>
  );
}
