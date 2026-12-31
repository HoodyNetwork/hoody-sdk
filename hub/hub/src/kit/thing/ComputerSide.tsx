// The computer something is on, as every side panel shows it: beside a folder, a note, a Bot or an agent's chat. Its name with its
// state and place opens its page; then its server, its disk, and the ways into it, one press each.
//   - Every line that reacts to the pointer is a link or a button, so the keyboard and a finger reach the same. What a card adds on
//     hover (kit ComputerHover, ServerHover) stands on the page the line opens.
//   - It reads nothing: all of it is what the Hub's own list knows. `disk` is what the page has read anyway.
//   - One that is gone or not the person's to see is its name alone, without ways. One the list does not reach has the state the page
//     read (`state`) and the link to its page.
import { useId, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { useRooms } from '@core';
import { usePageLink } from '../../shell/pageLinks';
import { ComputerHover } from '../controls/ComputerHover';
import { CountryFlag } from '../controls/CountryFlag';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Link } from '../controls/Link';
import { ServerHover } from '../controls/ServerHover';
import { ComputerLetter, useComputerStateWord } from '../data/ComputerRow';
import { formatBinaryBytes } from '../format';
import { Icon } from '../icons';
import { StateWord, type ThingState } from '../look/parts';
import { HoverCard, HoverCardBody } from '../overlays/HoverCard';
import { PixelSign } from '../PixelSign';
import { PointSign } from '../PointSign';
import { useStrings } from '../strings';
import { ComputerDots } from './computerThing';
import { sideDisk, type OwnDisk } from './sideDisk';
import { useComputerWays, useSideComputer, type ComputerWay, type PageState } from './useComputerWays';
import strings from './ComputerSide.strings.en.json';
import s from './ComputerSide.module.css';

export interface ComputerSideProps {
  /** Its full id. */
  id: string;
  name: string;
  color?: string | null | undefined;
  /** Its state as the page read it: said, and its page linked, where the Hub's list does not hold it (the first hundred). */
  state?: PageState | undefined;
  /** What the page itself has read of its disk; 'reading': on its way, so its line keeps its place. */
  disk?: OwnDisk | 'reading' | null | undefined;
  /** Nothing is said of its disk: what the panel is about does not lie on it (a cloud storage). */
  noDisk?: boolean;
  /** The place the page is itself: no way leads there again. */
  here?: ComputerWay['id'];
}

const TONE: Readonly<Record<string, ThingState['tone']>> = { running: 'on', silent: 'unsure', failed: 'bad', expired: 'bad', starting: 'soon' };

export function ComputerSide({ id, name, color, state: read, disk, noDisk = false, here }: ComputerSideProps) {
  const t = useStrings(strings);
  const { c, state, href } = useSideComputer(id, name, read);
  const word = useComputerStateWord();
  const ways = useComputerWays(c, here);
  const press = useDisabledPressRef<HTMLButtonElement>();
  const page = usePageLink('computers');
  const place = c?.server?.city ?? c?.place;
  const server = c?.server?.name;
  const serverId = c?.serverFacts && !c.serverFacts.ended ? c.serverFacts.id : undefined;
  const inside = (
    <>
      <ComputerLetter name={name} color={c?.color ?? color} />
      <span className={s.who}>
        <bdi className={s.name}>{name}</bdi>
        {(state || place) && (
          <span className={s.about}>
            {state && <StateWord tone={TONE[state] ?? 'off'} label={word(state)} />}
            {place && <CountryFlag code={c?.flag} quiet>{place}</CountryFlag>}
          </span>
        )}
      </span>
    </>
  );
  return (
    <div className={s.side} data-card-panel="">
      <div className={s.head} data-thing-row="">
        {href ? <ComputerHover id={id} name={name}><Link variant="plain" href={href} className={s.press!}>{inside}</Link></ComputerHover> : <span className={s.press}>{inside}</span>}
        {c && <ComputerDots id={id} />}
      </div>
      {server && (
        <Line label={t('server')} href={page && serverId ? `${page.href}/servers?server=${encodeURIComponent(serverId)}` : undefined} around={(link) => <ServerHover computer={id}>{link}</ServerHover>}>
          <bdi>{server}</bdi>
        </Line>
      )}
      {!noDisk && <Disk id={id} name={name} own={disk} href={href} />}
      {ways.length > 0 && (
        <ul className={s.ways} aria-label={t('ways', { name })}>
          {ways.map((w) => {
            const look = <><PointSign><PixelSign name={w.sign ?? 'computer'} size={20} /></PointSign><span>{w.label}</span></>;
            return <li key={w.id}>{w.href ? <Link variant="plain" href={w.href} className={s.way!}>{look}</Link> : <AriaButton ref={press} className={s.way!} onPress={() => w.onPress?.()}>{look}</AriaButton>}</li>;
          })}
        </ul>
      )}
    </div>
  );
}

/** One fact with its name: the whole line is the link, where there is one. */
function Line({ label, href, around, children }: { label: string; href: string | undefined; around: (link: ReactNode) => ReactNode; children: ReactNode }) {
  const inside = <><span className={s.label}>{label}</span><span className={s.value}>{children}</span>{href && <Icon name="chevron-right" size="sm" className={s.go} />}</>;
  return href ? around(<Link variant="plain" href={href} className={s.line!}>{inside}</Link>) : <span className={s.line}>{inside}</span>;
}

/** How full the disk is, over the whole width: what this computer uses, what else is used on its server, and what is left. */
function Disk({ id, name, own, href }: { id: string; name: string; own: ComputerSideProps['disk']; href: string | undefined }) {
  const t = useStrings(strings);
  const says = useId();
  const room = useRooms().find((r) => r.computers.includes(id));
  const d = sideDisk(own === 'reading' ? undefined : own, room);
  if (!d) {
    return own === 'reading' ? (
      <span className={s.disk} aria-busy="true">
        <span className={s.diskWords}><span className={s.label}>{t('disk')}</span><span className={s.label}>{t('disk.reading')}</span></span>
        <span className={s.bar} />
      </span>
    ) : null;
  }
  const size = formatBinaryBytes;
  const part = (n: number) => `${(n / d.total) * 100}%`;
  const free = t(d.sure ? 'free' : 'free.most', { free: size(d.free) });
  const facts = [
    d.own !== undefined && d.others !== undefined ? { label: t('fact.this', { name }), value: size(d.own) } : { label: t('fact.used'), value: size(d.used) },
    d.others === undefined ? null : { label: t('fact.others'), value: size(d.others) },
    { label: t('fact.free'), value: size(d.free) },
    { label: t('fact.total'), value: size(d.total) },
  ];
  const low = d.level !== 'ok';
  const inside = (
    <>
      <span className={s.diskWords}>
        <span className={s.label}>{t('disk')}</span>
        {low && <span className={s.low}>{t(d.level === 'full' ? 'full' : 'low')}</span>}
        <span className={s.value}>{free}</span>
      </span>
      <span className={s.bar} data-level={d.level} aria-hidden="true">
        <span style={{ inlineSize: part(d.own ?? d.used) }} />
        {d.others !== undefined && <span data-others="" style={{ inlineSize: part(d.others) }} />}
      </span>
    </>
  );
  return (
    <>
      {href ? (
        <HoverCard over describedBy={says} card={() => <HoverCardBody sign="disk" title={t(d.others === undefined ? 'disk.of' : 'disk.server', { name })} {...(d.sure ? {} : { about: t('most.why') })} facts={facts} />}>
          <Link variant="plain" href={`${href}&tab=storage`} className={s.disk!}>{inside}</Link>
        </HoverCard>
      ) : <span className={s.disk}>{inside}</span>}
      <span id={says} hidden>{facts.flatMap((f) => (f ? [`${f.label}: ${f.value}`] : [])).join('. ')}</span>
      {low && href && <Link variant="nav" href={href} iconEnd="chevron-right" className={s.clean!}>{t('clean')}</Link>}
    </>
  );
}
