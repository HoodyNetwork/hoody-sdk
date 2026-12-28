// Under the open computer: the person's websites and apps, and their Bots, each from a read that names them. A list that was not
// read says so and offers it again; it never reads as "none".
import { Button, Icon, Link, Section, TextButton, cx, useStrings, type IconName } from '@kit';
import { botShape } from '@kit/pure';
import type { BotActivity } from '@core';
import type { ReactNode } from 'react';
import { links as bots } from '../../bots/links';
import { links as programs } from '../../programs/links';
import { fewNames, shortWhen } from '../away/AwayList';
import homeStrings from '../strings.en.json';
import { usePageTarget } from '../parts/usePageTarget';
import type { Site, SitesRead, StageRead } from './data';
import s from './stage.module.css';
import strings from './strings.en.json';

/** The most rows of each list: the page that holds them all is one press away. */
const MOST = 6;

function Mark({ icon, name }: { icon?: IconName; name?: string }) {
  if (icon) return <span className={s.mark} aria-hidden="true"><Icon name={icon} /></span>;
  const [ink, path] = botShape(name ?? '');
  return <span className={s.mark} aria-hidden="true"><svg viewBox="0 0 16 16" focusable="false"><path fill={ink} d={path} fillRule="evenodd" /></svg></span>;
}

/** The address without its https://, as a person says it. */
export const spoken = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

/** What can be said of a website from its link and its computer. Whether the page itself answers is not known here.
 *  `asleep`: the word is a sentence that names its computer, which does not run. */
export function useSiteWord(): (site: Site) => { word: string; up: boolean; asleep?: boolean } {
  const t = useStrings(strings);
  return (site) => {
    if (site.on === false) return { word: t('sites.linkOff'), up: false };
    if (site.computer && !site.computer.running) return { word: t('sites.asleep', { computer: site.computer.name }), up: false, asleep: true };
    return { word: site.on === true ? t('sites.linkOn') : '', up: site.on === true };
  };
}

function Row({ mark, title, under, end, up, ltr = false }: { mark: ReactNode; title: string; under: string; end: string; up?: boolean; ltr?: boolean }) {
  return (
    <>
      {mark}
      <span className={s.rowText}><strong>{ltr ? <bdi dir="ltr">{title}</bdi> : title}</strong>{under && <span>{under}</span>}</span>
      {end && <span className={s.state} data-up={up ? '' : undefined}>{end}</span>}
    </>
  );
}

export function Sites({ read, stage, shown, onShow }: { read: SitesRead; stage: StageRead; shown: string | null; onShow: (id: string) => void }) {
  const t = useStrings(strings);
  const h = useStrings(homeStrings);
  const wordOf = useSiteWord();
  const all = usePageTarget('programs', programs.list);
  // A program that a link already leads to is that website: it stands once.
  const linked = new Set(read.sites.flatMap((x) => (x.computer ? [`${x.computer.handle}:${x.port}`] : [])));
  const apps = stage.programs.filter((p) => p.port === null || !linked.has(`${p.handle}:${p.port}`));
  const sites = read.sites.slice(0, MOST);
  const rest = apps.slice(0, MOST - sites.length);
  const reading = read.state === 'loading' || !stage.settled;
  const none = sites.length + rest.length === 0;
  return (
    <Section title={t('sites.title')} actions={all && <Link variant="nav" href={all.href}>{t('sites.all')}</Link>}>
      {!none && (
        <ul className={s.sites}>
          {sites.map((x) => {
            const { word, up, asleep } = wordOf(x);
            return (
              <li key={x.id}>
                <Button literal variant="ghost" className={s.row} aria-label={t('sites.show', { name: spoken(x.url) })} aria-pressed={shown === x.id} onPress={() => onShow(x.id)}>
                  <Row mark={<Mark icon="link" />} title={x.name || spoken(x.url)} under={asleep ? word : x.computer ? t('sites.on', { computer: x.computer.name }) : ''} end={asleep ? '' : word} up={up} ltr />
                </Button>
              </li>
            );
          })}
          {all && rest.map((x) => (
            <li key={`${x.handle}/${x.id}`}>
              <Link variant="plain" className={s.row} href={`${programs.program(x.id)}&computer=${encodeURIComponent(x.handle)}`}>
                <Row mark={<Mark icon="programs" />} title={x.name} under={t('sites.on', { computer: x.computer })} end={h(x.state === 'running' ? 'context.running' : x.state === 'attention' ? 'context.attention' : 'context.stopped')} up={x.state === 'running'} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {none && (reading || (read.state === 'ok' && stage.unread.length === 0)) && <p className={s.quiet} role="status">{/* reason: one quiet line in the list's place; what is above it stays usable */}{t(reading ? 'sites.reading' : 'sites.none')}</p>}
      {read.state === 'denied' && <p className={s.quiet}>{t('sites.denied')}</p>}
      {read.state === 'failed' && <p className={s.quiet} role="status">{/* reason: the links alone failed; the programs beside them are shown, so no error in their place */}{t('sites.failed')} <TextButton onPress={read.again}>{t('mid.again')}</TextButton></p>}
      {stage.unread.length > 0 && <p className={s.quiet} role="status">{/* reason: names the computers that did not answer under the rows of those that did */}{t('sites.unread', { names: fewNames(stage.unread) })} <TextButton onPress={stage.again}>{t('mid.again')}</TextButton></p>}
    </Section>
  );
}

/** The Bots of the running computers: who waits first, then who did something last. */
export function BotsHere({ activity, nameOf, allRun }: { activity: readonly BotActivity[] | undefined; nameOf: (computer: string) => string | undefined; /** Every computer runs, so a list without a Bot is the whole truth. */ allRun: boolean }) {
  const t = useStrings(strings);
  const list = usePageTarget('bots', bots.list);
  if (!list) return null;
  const inBots = (path: string) => (list.asPage ? list.href : path);
  const all = (activity ?? []).flatMap((a) => a.bots.map((b) => ({ ...b, computer: nameOf(a.computer) })));
  const rows = [...all].sort((a, b) => Number(b.waits) - Number(a.waits) || (b.at ?? 0) - (a.at ?? 0)).slice(0, MOST);
  const failed = (activity ?? []).filter((a) => a.state === 'failed');
  const reading = activity === undefined || activity.some((a) => a.state === 'loading');
  return (
    <Section title={t('bots.title')} actions={<>{!list.asPage && <Link variant="nav" href={inBots(bots.newBot())}>{t('bots.new')}</Link>}<Link variant="nav" href={list.href}>{t('bots.all')}</Link></>}>
      {rows.length > 0 && (
        <ul className={cx(s.rows)}>
          {rows.map((b) => (
            <li key={b.key}>
              <Link variant="plain" className={s.row} href={inBots(bots.item(b.key))}>
                <Row mark={<Mark name={b.name} />} title={b.name} under={b.computer ? t('sites.on', { computer: b.computer }) : ''} end={b.waits ? t('bots.waits') : b.at ? t('bots.last', { time: shortWhen(b.at, Date.now()) }) : b.at === null ? t('bots.fresh') : ''} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 0 && (reading || failed.length === 0) && <p className={s.quiet} role="status">{/* reason: a short line under the title Your Bots, whose head has the way to a new one */}{t(reading ? 'bots.reading' : allRun ? 'bots.none' : 'bots.noneRunning')}</p>}
      {failed.length > 0 && (
        <p className={s.quiet} role="status">{/* reason: a part of the Bots is missing, the others stand over it; its own Try again */}
          {t('bots.failed', { names: fewNames(failed.map((a) => nameOf(a.computer) ?? '').filter(Boolean)) })}{' '}
          <TextButton onPress={() => { for (const a of failed) a.again(); }}>{t('mid.again')}</TextButton>
        </p>
      )}
    </Section>
  );
}
