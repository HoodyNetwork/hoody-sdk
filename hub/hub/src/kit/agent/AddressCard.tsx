// AddressCard: which server an address of one of your computers leads to, on hover and on keyboard focus (HoverCard).
//   <AddressCard href={href} tip="Opens example.org"><Link href={href}>…</Link></AddressCard>
// The card stands only where the facts are certain: the address names a program, a port or a kit part of a computer in the
// shell's list, by its project and its id, and the server in the address is the one that computer runs on. A mark (`mark`) has
// looked whose computer it is already: one that is not proven yours gets no card. Every other address keeps the plain tip.
// The card names the thing in the mark's own words (markLabel: the computer, the program and its number, and that it is off where
// the mark says so) and adds the server alone: not whether it runs, who may open it, or when that was read. It holds nothing to
// press: the ways on are the mark's own. The same facts describe the link for a screen reader, the country in words. The address
// itself is never written out: it holds ids.
import { type ReactElement, useId, useMemo } from 'react';
import { hostEnv, proxyDomain, readLink, type LinkRead } from '@core';
import { CountryFlag } from '../controls/CountryFlag';
import { serverTip } from '../controls/serverTip';
import { asCode } from '../format';
import { useShellData } from '../hooks';
import { hubLocale } from '../lang';
import { HoverCard, HoverCardBody } from '../overlays/HoverCard';
import { Tooltip } from '../overlays/Popover';
import { usePagesOf } from '../pick/usePagesOf';
import { placeBeside } from '../purchase/placeWords';
import { useStrings } from '../strings';
import { type Mark, markOf } from './linkHost';
import { markLabel } from './markLabel';
import strings from './AddressCard.strings.en.json';
import markStrings from './LinkMark.strings.en.json';

export interface AddressCardProps {
  /** The address as the link holds it. */
  href: string;
  /** The tip of an address that gets no card ("Opens example.org"). */
  tip: string;
  /** The mark this address is drawn as, where it is one. */
  mark?: Mark;
  /** The one link or button. */
  children: ReactElement;
}

/** A computer as the shell lists it. */
type ShellComputer = ReturnType<typeof useShellData>['computers'][number];

const FAMILIES: readonly string[] = ['program', 'port', 'kit'];

/** The row of the computer an address leads to, and only while its server is the one the address names: by the server's exact
 *  name alone, never by the name it is shown under. */
function computerOf(read: LinkRead | null, computers: readonly ShellComputer[]): ShellComputer | undefined {
  if (!read || !FAMILIES.includes(read.family)) return undefined;
  const c = computers.find((x) => x.id === read.computer && x.project === read.project);
  return read.server && c?.server?.host === read.server ? c : undefined;
}

/** A country's name in the Hub's language, or '' where the flag names none. */
function countryOf(flag: string | undefined): string {
  const code = asCode(flag);
  if (typeof code !== 'string' || !/^[a-z]{2}$/i.test(code)) return '';
  try { return new Intl.DisplayNames([hubLocale()], { type: 'region' }).of(code.toUpperCase()) ?? ''; } catch { return ''; }
}

/** An address with its card, or with its plain tip. */
export function AddressCard({ href, tip, mark, children }: AddressCardProps) {
  const t = useStrings(strings);
  const kt = useStrings(markStrings);
  const id = useId();
  const { computers } = useShellData();
  const pages = usePagesOf();
  const read = useMemo(() => readLink(href, { proxy: proxyDomain(), origin: hostEnv().pageAddress?.origin ?? '' }), [href]);
  const c = mark && mark.owner?.k !== 'own' ? undefined : computerOf(read, computers);
  // Named as a mark names it, by the row just found: only the name is taken from it, so no state is said.
  const named = mark ?? (read && c ? markOf(read, { computers: { rows: [{ id: c.id, project_id: c.project, name: c.name, status: 'running' }], complete: false, failed: false }, lives: null, runs: null }) : null);
  // The server as the tip of a computer's name calls it (serverTip: its shown name first; no line for a computer that is gone).
  const server = serverTip(c)[0];
  const known = c && server && named ? { name: server, city: c.server?.city, flag: c.flag, title: markLabel(named, kt) } : null;
  const places = known ? [known.city, countryOf(known.flag)].filter((x): x is string => !!x && x !== known.name) : [];
  const place = [...new Set(places)].join(' · ');
  // The tip and the card stand around the link all the while, and one of them is off: a list that arrives, or an address that
  // changes while its reply is being written, never makes the link anew under a person's focus.
  return (
    <>
      <Tooltip content={tip} isDisabled={known !== null}>
        <HoverCard
          {...(known ? { describedBy: id } : {})}
          card={known && (() => (
            <HoverCardBody
              title={known.title}
              sign="web"
              facts={[{ sign: 'server', label: t('address.server'), value: <CountryFlag code={known.flag} place={placeBeside(`${known.name} · ${place}`, known.flag)}>{known.name}</CountryFlag>, href: pages.server(c?.id), ...(place ? { note: place } : {}) }]}
            />
          ))}
        >
          {children}
        </HoverCard>
      </Tooltip>
      {known && <span id={id} hidden>{t('address.server')} <bdi>{known.name}</bdi> <bdi>{place}</bdi></span>}
    </>
  );
}
