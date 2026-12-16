// "On <name>": what the computer holds, as one Overview section. First the tabs of this page with a count where the
// computer's row or a read this page already makes says one (programs from the Programs tab's read while it runs,
// snapshots and own addresses from the list row), then the other pages that show this computer (files, schedules,
// logs, Bots, Board, SSH keys). Each row uses the row system: an icon first, a sentence-case name, a navigation link at the end.
// A page this load does not serve is left out; pages that act on the current computer make this one current first.
import { hubLocale, AnatomySection, Icon, Link, TextButton, followPageLink, useGo, usePageLink, useStrings, type IconName, type PageLink } from '@kit';
import type { ReactNode } from 'react';
import { chooseComputer } from '@core';
import { links as board } from '../../board/links';
import { links as bots } from '../../bots/links';
import { links as files } from '../../files/links';
import { links as keys } from '../../keys/links';
import { links as logs } from '../../logs/links';
import { links as schedules } from '../../schedules/links';
import { usePrograms } from '../data';
import { links } from '../links';
import { bucket, handleOf } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { IdRow, touchClass } from './PartBits';
import { FactRow, FactRows } from './TabRows';

/** `current`: the page acts on the current computer, so following the link makes this one current first. */
interface Place {
  id: 'files' | 'schedules' | 'logs' | 'keys' | 'board' | 'bots';
  icon: IconName;
  href: string;
  current: boolean;
}

/** Builds the list of cross-page destinations for a computer. */
export function placesOf(c: Computer): Place[] {
  const handle = handleOf(c);
  return [
    // Files reads its list only so far (a realm past that limit): the exact id lets it read this computer by itself.
    { id: 'files', icon: 'files', href: `${files.at(handle)}&cid=${encodeURIComponent(c.id)}`, current: false },
    { id: 'schedules', icon: 'schedules', href: schedules.list, current: true },
    { id: 'logs', icon: 'logs', href: logs.computer(handle), current: false },
    { id: 'bots', icon: 'bot', href: bots.byComputer(handle), current: false },
    { id: 'board', icon: 'board', href: board.board, current: true },
    { id: 'keys', icon: 'key', href: keys.ssh, current: true },
  ];
}

/** A count's words: the read's number, or "See the list" while it is not known (never a guess, never a dash). */
function countWords(n: unknown, words: { none: string; some: (count: number) => string; unknown: string }): string {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return words.unknown;
  return n === 0 ? words.none : words.some(n);
}

/** Renders the "On <name>" Overview group listing this computer's tabs and served Hub pages. */
export function OnThis({ c, current }: { c: Computer; current: boolean }) {
  const t = useStrings(strings);
  const handle = handleOf(c);
  const running = bucket(c.status) === 'running';
  // The Programs tab's own read (the same cache entry), only while the computer runs.
  const programs = usePrograms(c, running);
  const mine = programs.data?.filter((p) => !p.system);
  // An expired computer never runs again (409 COMPUTER_EXPIRED): say so, never ask to start it.
  const programWords =
    c.server_expired === true
      ? t('on.programs.expired')
      : !running
        ? t('on.programs.notRunning')
        : programs.isError || !mine
          ? programs.isPending
            ? t('on.reading')
            : t('on.seeList')
          : t('on.programs.count', {
              running: mine.filter((p) => p.state === 'running').length,
              total: mine.length,
            });
  // One page link per place, in placesOf's fixed order (the same six ids every render).
  const served: Record<Place['id'], PageLink | null> = {
    files: usePageLink('files'),
    schedules: usePageLink('schedules'),
    logs: usePageLink('logs'),
    bots: usePageLink('bots'),
    board: usePageLink('board'),
    keys: usePageLink('keys'),
  };
  const places = placesOf(c).filter((p) => served[p.id] !== null);
  const makers = current ? [] : places.filter((p) => p.current).map((p) => t(`goto.${p.id}`));
  const addressWords = countWords(c.proxy_domains_count, {
    none: t('on.addresses.none'),
    some: (count) => t('on.addresses.count', { count }),
    unknown: t('on.seeList'),
  });
  return (
    <AnatomySection
      headingStyle="group"
      id="on"
      title={t('on.title', { name: c.name })}
      state={{ kind: 'ready' }}
      flush
      {...(makers.length > 0
        ? {
            description: t('goto.makesCurrent', {
              pages: new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).format(makers),
              name: c.name,
            }),
          }
        : {})}
    >
      <nav aria-label={t('goto.title', { name: c.name })}>
        <FactRows label={t('on.title', { name: c.name })}>
          <FactRow lead={<Icon name="programs" />} name={t('tab.programs')} end={<NavTo href={links.programs(handle)}>{programWords}</NavTo>}>
            {null}
          </FactRow>
          <FactRow lead={<Icon name="clock" />} name={t('tab.backups')} end={<NavTo href={links.item(handle) + '&tab=backups'}>{t('on.seeList')}</NavTo>}>
            {null}
          </FactRow>
          <FactRow lead={<Icon name="globe" />} name={t('on.addresses')} end={<NavTo href={links.ports(handle)}>{addressWords}</NavTo>}>
            {null}
          </FactRow>
          {places.map((p) => (
            <FactRow
              key={p.id}
              lead={<Icon name={p.icon} />}
              name={t(`goto.${p.id}`)}
              end={<PlaceLink place={p} link={served[p.id]!} onFollow={p.current && !current ? () => chooseComputer(c) : undefined} />}
            >
              {null}
            </FactRow>
          ))}
        </FactRows>
      </nav>
    </AnatomySection>
  );
}

/** A value that opens another place: ink, underlined on hover, with its ›. */
function NavTo({ href, onPress, children }: { href: string; onPress?: (() => void) | undefined; children: ReactNode }) {
  return (
    <Link variant="nav" href={href} {...(onPress ? { onPress } : {})}>
      <IdRow>
        {children}
        <Icon name="chevron-right" size="sm" />
      </IdRow>
    </Link>
  );
}

function PlaceLink({ place, link, onFollow }: { place: Place; link: PageLink; onFollow: (() => void) | undefined }) {
  const t = useStrings(strings);
  const go = useGo();
  const words = t(`on.${place.id}`);
  if (link.kind !== 'hub') {
    return (
      <TextButton
        literal
        className={touchClass}
        onPress={() => {
          onFollow?.();
          followPageLink(link, go);
        }}
      >
        {words}
      </TextButton>
    );
  }
  return (
    <NavTo href={place.href} onPress={onFollow}>
      {words}
    </NavTo>
  );
}
