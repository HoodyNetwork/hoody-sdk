// What a plan or a whole machine includes, one line each with its sign: the ONE list behind the cards on Plans and the window
// one buys in, so the two can never say different numbers. Each figure is the catalogue's, the mail plans' or the public
// plan terms'; a figure nobody gives leaves its line out.
import { CountryFlag, InfoTip, PixelSign, TipSign, formatMemory, formatNumber, formatStorage, useStrings, type PixelSignName } from '@kit';
import { listingRules } from '@core';
import type { ReactNode } from 'react';
import { useMailPlans } from '../data';
import { ownDomainsIncluded, paidPlanLimits, type MailPlanLimits } from '../mail-plans';
import { BARE_LIMITS } from '../plans-compare-logic';
import { ssdOnly } from '../servers/logic';
import { BARE_AI, FREE_SITES, least, planFigure, type Offer, type Spot } from './offers.pure';
import { SafeLine } from './Safety';
import foot from './PlansFoot.strings.en.json';
import { Shared } from './Shared';
import { placesLine, type W } from './words';
import s from './lineup.module.css';

function Spec({ sign, children }: { sign: PixelSignName; children: ReactNode }) {
  return <li><PixelSign name={sign} size={18} /><TipSign value={sign}><span>{children}</span></TipSign></li>;
}

/** The network: a plan's is a limit ("up to", its tip says why), a machine's the speed its listing gives. */
function Net({ w, mbps, plan, from }: { w: W; mbps: number | null; plan?: boolean; from?: ReactNode }) {
  if (mbps === null) return null;
  const speed = listingRules.bandwidthLine(mbps);
  return (
    <Spec sign="signal">
      {plan ? <span className={s.soft}>{w('line.upTo')} </span> : from}<bdi dir="ltr"><b>{speed}</b></bdi> {plan ? <InfoTip text={w('line.net.tip', { speed })} subject={w('line.net')}>{w('line.net')}</InfoTip> : w('line.net')}
    </Spec>
  );
}

/** One block is the free allowance, as on the website. */
function Ai({ w, n }: { w: W; n: number }) {
  return (
    <Spec sign="ai">
      <InfoTip text={n > 1 ? w('ai.tip', { n }) : w('ai.one')} subject={w('ai.times', { n })}>{w('line.ai')} <b>{w('ai.n', { n })}</b></InfoTip>
      <span className={s.blocks} aria-hidden="true">{Array.from({ length: Math.min(n, 20) }, (_, i) => <i key={i} />)}</span>
    </Spec>
  );
}

const MAIL_DOCS = 'https://docs.hoody.com/web/email-for-apps/';
const DOMAIN_DOCS = 'https://docs.hoody.com/web/email-domain/';

function Mail({ w, limits }: { w: W; limits: MailPlanLimits | undefined }) {
  const f = useStrings(foot);
  if (!limits) return null;
  const n = limits.max_mailboxes;
  const own = limits.max_custom_domains;
  const boxes = w('line.mail', { count: n === 'none' ? 2 : n });
  const domains = own === 'none' ? '' : w('line.domains', { count: own });
  return (
    <Spec sign="mail">
      <b>{n === 'none' ? w('line.mail.any') : formatNumber(n)}</b> <InfoTip text={w('line.mail.tip')} subject={boxes} link={{ href: MAIL_DOCS, label: f('docs') }}>{boxes}</InfoTip>
      {ownDomainsIncluded(limits) && domains && <span className={s.soft}> · <InfoTip text={w('line.domains.tip')} subject={domains} link={{ href: DOMAIN_DOCS, label: f('docs') }}>{domains}</InfoTip></span>}
    </Spec>
  );
}

function Flags({ w, places, full }: { w: W; places: readonly Spot[]; full?: boolean }) {
  const codes = [...new Set(places.map((x) => x.country).filter(Boolean))];
  if (!codes.length) return <Spec sign="map">{w(full ? 'places.full' : 'places.unread')}</Spec>;
  return (
    <Spec sign="map">
      <InfoTip text={placesLine(w, places)} subject={w('table.where')}>
        <span className={s.flags}>{codes.map((c) => <CountryFlag key={c} code={c} quiet />)} {full ? w('places.full') : w('countries', { count: codes.length })}</span>
      </InfoTip>
    </Spec>
  );
}

/** `fast`: SSD and NVMe alone, which its tip then says. A machine with a hard drive, or one that names no kind, has no tip. */
const Storage = ({ w, fast }: { w: W; fast: boolean }) => (fast ? <InfoTip text={w('line.storage.tip')} subject={w('line.storage')}>{w('line.storage')}</InfoTip> : <>{w('line.storage')}</>);
const Links = ({ w, n }: { w: W; n: number }) => <Spec sign="bot"><b>{formatNumber(n)}</b> <InfoTip text={w('line.links.tip')} subject={w('line.links')}>{w('line.links')}</InfoTip></Spec>;
const Sites = ({ w, n }: { w: W; n: number }) => <Spec sign="web"><b>{n}</b> <InfoTip text={w('line.sites.tip')} subject={w('line.sites')}>{w('line.sites')}</InfoTip></Spec>;
/** A word of a line with what it means. */
const Said = ({ term, tip }: { term: string; tip: string }) => <InfoTip text={tip} subject={term}>{term}</InfoTip>;
const Snaps = ({ w, n }: { w: W; n: number }) => <Spec sign="clock"><b>{formatNumber(n)}</b> <Said term={w('line.snaps')} tip={w('line.snaps.tip')} /></Spec>;

/** `size`: computers, processor and RAM. `main`: the other seven that matter. `rest`: snapshots and the places. */
export type Part = 'size' | 'main' | 'rest';

export function PlanIncluded({ w, offer: o, part }: { w: W; offer: Offer; part: Part }) {
  const mail = useMailPlans();
  const c = o.plan!;
  if (part === 'size') return (
    <>
      {o.computers !== null && <Spec sign="computer"><b>{o.computers}</b> <Shared subject={w('line.computers', { count: 2 })} text={w('tip.computers', { count: o.computers, cores: o.cores ?? 0, ram: formatMemory(o.ramGb ?? 0), disk: formatStorage(o.diskGb ?? 0) })}>{w('line.computers', { count: o.computers })}</Shared></Spec>}
      <Spec sign="bolt"><bdi dir="ltr"><b>{o.cores}</b> <Said term={w('line.vcpu')} tip={w('line.vcpu.tip')} /></bdi> · <bdi dir="ltr"><b>{formatMemory(o.ramGb ?? 0)}</b> <Said term={w('line.ram')} tip={w('line.ram.tip')} /></bdi></Spec>
    </>
  );
  if (part === 'rest') {
    const snaps = planFigure(c, 'snapshots');
    return <>{snaps !== null && <Snaps w={w} n={snaps} />}<Flags w={w} places={o.places} full={o.full} /></>;
  }
  const links = planFigure(c, 'boturls');
  const sites = FREE_SITES[c.tier ?? ''];
  return (
    <>
      <Spec sign="disk"><b>{formatStorage(o.diskGb ?? 0)}</b> <Storage w={w} fast /></Spec>
      <Net w={w} mbps={o.netMbps} plan />
      <Spec sign="shield"><SafeLine w={w} /></Spec>
      {links !== null && <Links w={w} n={links} />}
      {sites !== undefined && <Sites w={w} n={sites} />}
      <Mail w={w} limits={paidPlanLimits(mail.data, c.tier ?? null)} />
      <Ai w={w} n={c.mult ?? 1} />
    </>
  );
}

/** `machines`: those the card stands for, whose smallest figures are said with "from". `exact`: the first one alone, as it is. */
export function BareIncluded({ w, machines, part, exact = false }: { w: W; machines: readonly Offer[]; part: Part; exact?: boolean }) {
  const mail = useMailPlans();
  const one = exact ? (machines[0] ?? null) : null;
  const cores = one ? one.cores : least(machines, 'cores');
  const ram = one ? one.ramGb : least(machines, 'ramGb');
  const disk = one ? one.diskGb : least(machines, 'diskGb');
  const from = one ? null : <span className={s.soft}>{w('line.from')} </span>;
  if (part === 'size') return (
    <>
      <Spec sign="computer">{cores !== null && ram !== null && disk !== null ? <Shared subject={w('line.computers', { count: 2 })} text={w('tip.bare', { cores, ram: formatMemory(ram), disk: formatStorage(disk) })}>{w('computers.any')}</Shared> : <InfoTip text={w('more.computers.tip')} subject={w('computers.any')}>{w('computers.any')}</InfoTip>}</Spec>
      {cores !== null && ram !== null && <Spec sign="bolt">{from}<b>{cores}</b> <Said term={w('line.cores', { count: cores })} tip={w('line.cores.tip')} /> · <bdi dir="ltr"><b>{formatMemory(ram)}</b> <Said term={w('line.ram')} tip={w('line.ram.own')} /></bdi></Spec>}
    </>
  );
  if (part === 'rest') return <><Snaps w={w} n={BARE_LIMITS.snapshots} /><Flags w={w} places={machines.flatMap((o) => o.places)} /></>;
  return (
    <>
      {disk !== null && <Spec sign="disk">{from}<b>{formatStorage(disk)}</b> <Storage w={w} fast={ssdOnly((one ? [one] : machines).map((o) => o.listing))} /></Spec>}
      <Net w={w} mbps={one ? one.netMbps : least(machines, 'netMbps')} from={from} />
      <Spec sign="shield"><SafeLine w={w} /></Spec>
      <Links w={w} n={BARE_LIMITS.boturls} />
      {FREE_SITES.bare !== undefined && <Sites w={w} n={FREE_SITES.bare} />}
      <Mail w={w} limits={mail.data?.server_rental} />
      <Ai w={w} n={BARE_AI} />
    </>
  );
}
