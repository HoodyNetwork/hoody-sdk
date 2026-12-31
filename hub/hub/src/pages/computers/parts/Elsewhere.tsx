// "On <name>": what the computer holds, as one Overview section. First the tabs of this page that have a count here
// (programs from the Programs tab's read while it runs, own addresses from the list row beside its free addresses by
// name; Backups has none, and its tab stands above), then the other pages that show this computer (files, schedules,
// logs, Bots, Board, SSH keys). Each row uses the row system: an icon first, a sentence-case name, a navigation link at the end.
// A page this load does not serve is left out; pages that act on the current computer make this one current first.
import { hubLocale, Icon, RowNote, SignText, Link, TextButton, followPageLink, useGo, usePageLink, useStrings, type IconName, type PixelSignName, type PageLink } from '@kit';
import type { ReactNode } from 'react';
import { chooseComputer, hostEnv } from '@core';
import { links as board } from '../../board/links';
import { links as bots } from '../../bots/links';
import { NamedAddress, useNamedAddresses } from '../../domains/links';
import { links as files } from '../../files/links';
import { links as keys } from '../../keys/links';
import { links as logs } from '../../logs/links';
import { links as schedules } from '../../schedules/links';
import { usePrograms } from '../data';
import { links } from '../links';
import { bucket, selOf } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { useElsewhere } from './elsewhere';
import { IdRow, touchClass } from './PartBits';
import { FactRow, FactRows } from './TabRows';
import { Part } from './wall/Part';

/** `current`: the page acts on the current computer, so following the link makes this one current first. Schedules and SSH keys carry
 *  the computer in the address too: opened in a second tab, or copied, the link runs no press. */
interface Place {
  id: 'files' | 'schedules' | 'logs' | 'keys' | 'board' | 'bots';
  icon: IconName;
  pixel: PixelSignName;
  href: string;
  current: boolean;
}

/** Builds the list of cross-page destinations for a computer. */
export function placesOf(c: Computer): Place[] {
  const handle = selOf(c);
  return [
    // Files reads its list only so far (a realm past that limit): the exact id lets it read this computer by itself.
    { id: 'files', icon: 'files', pixel: 'folder', href: `${files.at(handle)}&cid=${encodeURIComponent(c.id)}`, current: false },
    { id: 'schedules', icon: 'schedules', pixel: 'schedule', href: schedules.computer(handle), current: true },
    { id: 'logs', icon: 'logs', pixel: 'pulse', href: logs.computer(handle), current: false },
    { id: 'bots', icon: 'bot', pixel: 'bot', href: bots.byComputer(handle), current: false },
    { id: 'board', icon: 'board', pixel: 'board', href: board.board, current: true },
    { id: 'keys', icon: 'key', pixel: 'key', href: keys.sshOf(handle), current: true },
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
  const handle = selOf(c);
  const running = bucket(c.status) === 'running';
  // The Programs tab's own read (the same cache entry), only while the computer runs.
  const programs = usePrograms(c, running);
  const mine = programs.data?.filter((p) => !p.system);
  const active = running && !c.server_expired && !programs.isError ? mine?.filter((p) => p.state === 'running') : undefined;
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
              running: active?.length ?? 0,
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
  // In the browser the Hub's left menu lists these places; the terminal has no such menu.
  const places = hostEnv().browserPage === true ? [] : placesOf(c).filter((p) => served[p.id] !== null);
  // Outside the realm chosen at the top it can't become the current one: the pages that need that are off and say why.
  const elsewhere = useElsewhere(c);
  const why = elsewhere && !current ? t('goto.elsewhere', { name: c.name }) : undefined;
  const makers = current || why ? [] : places.filter((p) => p.current).map((p) => t(`goto.${p.id}`));
  // The computer's free addresses (Domains owns them) are named, to open and to copy; its own names are a count. "None"
  // is said only when it has neither, and with more free ones than are named the link is to the whole list.
  const free = useNamedAddresses({ computer: c.id, project: c.project_id });
  const addressWords = countWords(free.is === 'some' && free.more ? undefined : c.proxy_domains_count, {
    none: t(free.is === 'none' ? 'on.addresses.none' : free.is === 'reading' ? 'on.reading' : 'on.seeList'),
    some: (count) => t('on.addresses.count', { count }),
    unknown: t('on.seeList'),
  });
  return (
    <Part
      id="on"
      title={t('on.title', { name: c.name })}
      flush
      {...(makers.length > 0
        ? {
            note: t('goto.makesCurrent', {
              pages: new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).format(makers),
              name: c.name,
            }),
          }
        : {})}
    >
      <nav aria-label={t('goto.title', { name: c.name })}>
        <FactRows label={t('on.title', { name: c.name })}>
          <FactRow lead={<Icon name="programs" />} name={t('tab.programs')}>
            <NavTo href={links.programs(handle)}>{programWords}</NavTo>
            {active?.length ? (
              <RowNote>{t('card.lastRunning', { programs: new Intl.ListFormat(hubLocale(), { style: 'short' }).format(active.slice(0, 3).map((p) => p.name)) })}</RowNote>
            ) : null}
          </FactRow>
          <FactRow links={free.is === 'some'} lead={<Icon name="link" />} name={t('on.addresses')}>
            {free.is === 'some' ? free.rows.map((a) => <NamedAddress key={a.id} a={a} />) : null}
            <NavTo href={links.ports(handle)}>{addressWords}</NavTo>
          </FactRow>
          {places.length > 0 ? (
            <FactRow links lead={<Icon name="apps" />} name={t('goto.title', { name: c.name })}>
              {places.map((p) => (
                <PlaceLink key={p.id} place={p} link={served[p.id]!} why={p.current ? why : undefined} onFollow={p.current && !current ? () => chooseComputer(c) : undefined} />
              ))}
            </FactRow>
          ) : null}
        </FactRows>
      </nav>
    </Part>
  );
}

/** A value that opens another place: ink, underlined on hover, with its ›. */
function NavTo({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link variant="nav" href={href}>
      <IdRow>
        {children}
        <Icon name="chevron-right" size="sm" />
      </IdRow>
    </Link>
  );
}

function PlaceLink({ place, link, why, onFollow }: { place: Place; link: PageLink; why: string | undefined; onFollow: (() => void) | undefined }) {
  const t = useStrings(strings);
  const go = useGo();
  // The page's own name; what it holds is said by the page.
  const words = <SignText sign={{ pixel: place.pixel }}>{t(`goto.${place.id}`)}</SignText>;
  if (why) return <TextButton literal className={touchClass} isDisabled disabledReason={why} onPress={() => undefined}>{words}</TextButton>;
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
    <Link variant="nav" href={place.href} {...(onFollow ? { onPress: onFollow } : {})}>
      {words}
    </Link>
  );
}
