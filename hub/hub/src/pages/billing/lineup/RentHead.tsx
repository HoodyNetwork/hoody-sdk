// The head of "Bare metal for rent": what it is in one line, then one even row of what is more here than on the largest plan. The
// rest stands in the fold below it.
import { Disclosure, InfoTip, PixelSign, TextButton, formatNumber, type PixelSignName } from '@kit';
import { PLAN_REALMS, listingRules } from '@core';
import type { ReactNode } from 'react';
import { useMailPlans } from '../data';
import { paidPlanLimits } from '../mail-plans';
import { BARE_LIMITS } from '../plans-compare-logic';
import { Machine } from './Machine';
import { BARE_AI, FREE_SITES, planFigure, type Offer } from './offers.pure';
import type { W } from './words';
import s from './rent.module.css';

export interface RentHeadProps {
  w: W;
  /** A machine in stock can be rented now: only then is instant delivery named, and only for the ones that say so. */
  instant: boolean;
  /** One of the machines has its drives as one. */
  raid: boolean;
  /** The largest shared plan, whose numbers stand under ours; null: not read. */
  plan: Offer | null;
}

interface Fact { id: string; sign: PixelSignName; name: ReactNode; sub: string }
interface Better { id: string; sign: PixelSignName; name: string; text: string; plan?: number | null | undefined }

const EVERY = [
  ['disks', 'disk', 'safe.disks.tip'], ['firewall', 'shield', 'every.firewall'], ['https', 'web', 'safe.https.tip'],
  ['open', 'key', 'every.open'], ['ssh', 'terminal', 'every.ssh'],
] as const satisfies readonly (readonly [string, PixelSignName, string])[];

export function RentHead({ w, instant, raid, plan }: RentHeadProps) {
  const mail = useMailPlans().data;
  const tip = (name: string, text: string) => <InfoTip text={text} subject={name}>{name}</InfoTip>;
  const on = (n: number | string | null | undefined) => (plan && n ? w('more.on', { plan: plan.name, n: String(n) }) : '');
  const links = plan?.plan ? planFigure(plan.plan, 'boturls') : null;
  const facts: Fact[] = [
    { id: 'alone', sign: 'lock', name: tip(w('more.alone'), w('more.alone.tip')), sub: w('more.alone.sub') },
    { id: 'computers', sign: 'computer', name: tip(w('more.computers'), w('more.computers.tip')), sub: on(plan?.computers) },
    { id: 'vms', sign: 'vm', name: tip(w('more.vms'), w('more.vms.tip')), sub: w('more.vms.sub') },
    { id: 'ai', sign: 'ai', name: `Hoody AI ${BARE_AI}x`, sub: on(plan?.plan?.mult ? `${plan.plan.mult}x` : null) },
    ...(instant ? [{ id: 'ready', sign: 'clock' as const, name: tip(w('ready.now'), listingRules.listingFactWords['promise.body']), sub: w('more.ready.sub') }] : []),
    { id: 'links', sign: 'bot', name: `${formatNumber(BARE_LIMITS.boturls)} ${w('line.links')}`, sub: on(links ? formatNumber(links) : null) },
  ];
  // What the row above does not say yet. A figure no read gives leaves its line out; the plan's own number stands beside ours.
  const of = plan?.plan ?? null;
  const count = (n: number | 'none' | null | undefined) => (typeof n === 'number' && n > 0 ? n : null);
  const boxes = count(mail?.server_rental?.max_mailboxes);
  const better: Better[] = [
    { id: 'power', sign: 'bolt', name: w('better.power'), text: w('better.power.text') },
    ...(raid ? [{ id: 'drives', sign: 'disk' as const, name: w('better.drives'), text: w('better.drives.text') }] : []),
    { id: 'sites', sign: 'web', name: w('better.sites', { n: formatNumber(FREE_SITES.bare ?? 0) }), text: w('better.sites.text'), plan: of && FREE_SITES[of.tier ?? ''] },
    ...(boxes ? [{ id: 'mail', sign: 'mail' as const, name: w('better.mail', { n: formatNumber(boxes) }), text: w('better.mail.text'), plan: of && count(paidPlanLimits(mail, of.tier)?.max_mailboxes) }] : []),
    { id: 'snaps', sign: 'clock', name: w('better.snaps', { n: formatNumber(BARE_LIMITS.snapshots) }), text: w('better.snaps.text'), plan: of && planFigure(of, 'snapshots') },
    { id: 'realms', sign: 'office', name: w('better.realms', { n: formatNumber(PLAN_REALMS.bareMetal) }), text: w('better.realms.text'), plan: of && PLAN_REALMS.paid },
  ];
  return (
    <div className={s.same}>
      <span className={s.object}><Machine kind="bare" /></span>
      <div className={s.said}>
        <h3>{w('same')}</h3>
        <p>{w('same.line')}</p>
      </div>
      <ul className={s.all} aria-label={w('more')}>
        {facts.map((f) => <li key={f.id}><PixelSign name={f.sign} size={32} /><div><b>{f.name}</b>{f.sub && <p>{f.sub}</p>}</div></li>)}
      </ul>
      <div className={s.fold}>
        <Disclosure level={4} title={w('better')}>
          <div className={s.both}>
            <dl aria-label={w('better.here')}>
              <dt>{w('better.here')}</dt>
              {better.map((x) => <dd key={x.id} data-sign=""><PixelSign name={x.sign} size={24} /><div><b>{x.name}</b> {x.text}{x.plan ? ` ${w('better.on', { plan: plan!.name, n: formatNumber(x.plan) })}` : ''}</div></dd>)}
            </dl>
            <dl aria-label={w('better.every')}>
              <dt>{w('better.every')}</dt>
              {EVERY.map(([id, sign, text]) => <dd key={id} data-sign=""><PixelSign name={sign} size={24} /><div><b>{w('safe.named', { name: w(`safe.${id}`) })}</b> {w(text)}</div></dd>)}
              <dd><TextButton onPress={() => document.getElementById('included')?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>{w('brief.all')}</TextButton></dd>
            </dl>
          </div>
        </Disclosure>
      </div>
    </div>
  );
}
