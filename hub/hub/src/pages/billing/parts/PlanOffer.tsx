// One shared-plan offer card: header meta (recommendation or shared-server label plus ownership count), price and
// billing note, 4-figure hardware strip (2x2 on phone), included limits, locations, and the single plan action.
import { CountryFlag, CutFrame, Icon, InfoTip, type PlanCardProps, Row, Stack } from '@kit';
import type { ReactNode } from 'react';
import { links as mailLinks } from '../../mail/links';
import { Machine } from '../concept/Machine';
import type { PlanCard } from '../logic';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import type { PlanRegion } from '../plans-regions';
import { aiMultiple } from '../plans-compare-logic';
import { say, type T } from './Bits';
import s from '../concept/Showroom.module.css';

interface OfferProps {
  t: T;
  plan: PlanCard;
  purpose: string;
  pick?: string;
  reason?: string;
  owned: string | null;
  warning?: string;
  price: NonNullable<PlanCardProps['price']>;
  action?: ReactNode;
  actionNote?: string;
  layers: number;
  /** The locations with room for this plan now (buying only); null hides the row. */
  places?: readonly PlanRegion[] | null;
  /** The email the plan includes (an EmailLine), just before its Free AI line. */
  email?: ReactNode;
}

export function PlanOffer({ t, plan, pick, owned, price, purpose, action, actionNote, layers, warning, reason, places, email }: OfferProps) {
  const title = plan.title || t('buy.kicker');
  // The plan's own limits as plain lines: Bot links, custom URLs (sites and domains), snapshots; a fact the API left out
  // is left out. The network is "up to": shared plans never guarantee it.
  const num = (id: string) => {
    const r = plan.rows.find((v) => v.id === id);
    const n = r && typeof r.value === 'string' ? Number(r.value.replace(/[^0-9.]/g, '')) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  // The hardware as a strip of four figures under the price (an expert's first check): the number large, its unit
  // small, a label under it. A value the API left out is left out.
  const cells = ([
    ['cores', 'spec.cores'],
    ['ram', 'spec.ram'],
    ['disk', 'spec.disk'],
    ['net', 'spec.net'],
  ] as const).flatMap(([id, label]) => {
    const r = plan.rows.find((v) => v.id === id);
    if (!r) return [];
    const text = typeof r.value === 'string' ? r.value : say(t, r.value);
    const m = /^([\d.,]+)\s*(.*)$/.exec(text);
    return [{ id, label: t(label), prefix: id === 'net' ? t('spec.upToPrefix') : '', figure: m ? m[1]! : text, unit: m ? m[2]! : '' }];
  });
  const limits = [
    { id: 'boturls', icon: 'bot', key: 'story.bots' },
    { id: 'aliases', icon: 'link', key: 'story.urls' },
    { id: 'snapshots', icon: 'camera', key: 'story.snaps' },
  ] as const;
  const multiple = aiMultiple(plan.tier, plan.mult);
  const lead = pick ?? (plan.label || t('story.shared'));
  const eyebrow = owned ? t('story.eyebrowOwned', { lead, owned }) : lead;
  return (
    <CutFrame role="group" aria-label={title} className={pick ? s.feature : s.model} innerClassName={s.body} data-plan-id={plan.id}>
      <div className={s.product}>
        <div className={s.machine}><Machine layers={layers} lit={!!pick} /></div>
        <div className={s.copy}>
          <div className={s.eyebrow}>{pick && <Icon name="sparkle" size="sm" />}<bdi>{eyebrow}</bdi></div>
          <div className={s.name} role="heading" aria-level={3}><bdi>{title}</bdi></div>
          <div className={s.rate}>
            <bdi className={s.amount} dir="ltr">{price.amount}</bdi>
            <bdi className={s.per}>{price.per}</bdi>
          </div>
        </div>
      </div>
      <div className={s.billing}>
        {price.note && <div className={s.noteLine}><bdi>{price.note}</bdi></div>}
        {(price.offer || price.was || price.band) && (
          <Row wrap gap={2}>
            {price.was && <del dir="ltr">{price.was}</del>}
            <bdi className={price.offer ? s.saving : undefined}>{price.offer?.label ?? price.band}</bdi>
            <bdi>{price.offer?.amount}</bdi>
          </Row>
        )}
      </div>
      {cells.length > 0 && (
        <dl className={s.specStrip} aria-label={t('spec.label')}>
          {cells.map((c) => (
            <div key={c.id} className={s.specCell}>
              <dt className={s.specLabel}>{c.label}</dt>
              <dd className={s.specValue}>
                <bdi dir="ltr">
                  {c.prefix && <span className={s.specUnit}>{c.prefix} </span>}
                  <span className={s.specFigure}>{c.figure}</span>
                  {c.unit && <span className={s.specUnit}> {c.unit}</span>}
                </bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className={s.details}>
        <Stack gap={2}>
          <bdi className={s.use}>{purpose}</bdi>
          {plan.computers !== null && <Row gap={2}><Icon name="computer" size="sm" /><bdi>{t('story.capacity', { count: plan.computers })}</bdi></Row>}
          {email}
          {multiple !== null && <Row gap={2}><Icon name="sparkle" size="sm" /><bdi>{t('story.ai', { count: multiple })}</bdi></Row>}
          {limits.map((l) => {
            const n = num(l.id);
            return n === null ? null : <Row key={l.id} gap={2}><Icon name={l.icon} size="sm" /><bdi>{t(l.key, { count: n })}</bdi></Row>;
          })}
          {!!places?.length && <Places t={t} places={places} />}
        </Stack>
      </div>
      <div className={s.rationale}>
        {reason && <bdi>{reason}</bdi>}
        {warning && <bdi>{warning}</bdi>}
      </div>
      <div className={s.cta}>
        {action ?? <bdi className={s.nonAction}>{actionNote ?? t('plans.notListed')}</bdi>}
      </div>
    </CutFrame>
  );
}

/** Where a plan can run: one flag per country (the place names on hover and for screen readers), then the count. */
export function Places({ t, places }: { t: T; places: readonly PlanRegion[] }) {
  const byCountry = new Map<string, string[]>();
  for (const p of places) byCountry.set(p.country, [...(byCountry.get(p.country) ?? []), p.name]);
  const names = places.map((p) => p.name).join(', ');
  return (
    <Row gap={2} wrap>
      <Icon name="globe" size="sm" />
      <span className={s.flags} role="img" aria-label={t('story.placesIn', { list: names })}>
        {[...byCountry].map(([c, n]) => c && <CountryFlag key={c} code={c} label={n.join(', ')} />)}
      </span>
      <bdi aria-hidden="true">{t('story.places', { count: places.length })}</bdi>
    </Row>
  );
}

/**
 * The email a plan includes, as GET /mail/plans gives it for that kind of purchase (the API's numbers, never the Hub's):
 * one line of the offer (the mail glyph, named Email, then mailboxes and sending in words), the rest in its tip with a
 * way to the account's own limits. A dash while the read is on its way or when it failed: it never holds an offer back
 * and raises nothing. `data-fact="email"` marks the line, `data-fact-value` its value. When the plan's email may use the
 * account's own domains, a second line says so in plain sight (`data-fact="ownDomain"`); a plan without them adds
 * nothing (its tip already says "not included").
 */
export function EmailLine({ t, limits }: { t: T; limits: MailPlanLimits | undefined }) {
  return (
    <>
      <div data-fact="email">
        <Row gap={2}>
          <Icon name="mail" size="sm" label={t('plans.email')} />
          <bdi data-fact-value="">
            {limits ? (
              <InfoTip text={emailTip(limits, t)} subject={t('plans.email')} link={{ href: mailLinks.usage, label: t('plans.emailUsage') }}>
                {emailValue(limits, t)}
              </InfoTip>
            ) : (
              '—'
            )}
          </bdi>
        </Row>
      </div>
      {limits && ownDomainsIncluded(limits) && (
        <div data-fact="ownDomain">
          <Row gap={2}>
            <Icon name="check" size="sm" tone="ok" />
            <bdi>{t('plans.emailOwnDomain')}</bdi>
          </Row>
        </div>
      )}
    </>
  );
}
