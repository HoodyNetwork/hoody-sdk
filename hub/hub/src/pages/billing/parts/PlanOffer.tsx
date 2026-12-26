// One shared-plan offer card: header meta (recommendation or shared-server label plus ownership count), price and
// billing note, 4-figure hardware strip (2x2 on phone), included limits, locations, and the single plan action. What it
// says is worked out in PlanOffer.pure.ts, which the terminal's offer reads too.
import { CountryFlag, CutFrame, Icon, InfoTip, Row, Stack } from '@kit';
import { links as mailLinks } from '../../mail/links';
import { Machine } from '../concept/Machine';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import type { PlanRegion } from '../plans-regions';
import type { T } from './Bits';
import { OfferLine } from './OfferLine';
import { offerFacts, offerPlaces, type PlanOfferProps } from './PlanOffer.pure';
import s from '../concept/Showroom.module.css';

export type { PlanOfferProps } from './PlanOffer.pure';

export function PlanOffer({ t, plan, pick, owned, price, purpose, action, actionNote, layers, warning, reason, places, email }: PlanOfferProps) {
  // The hardware is a strip of four figures under the price (an expert's first check): the number large, its unit
  // small, a label under it.
  const { title, eyebrow, figures, computers, ai, limits } = offerFacts(t, plan, { pick, owned });
  return (
    <CutFrame role="group" aria-label={title} className={pick ? s.feature : s.model} innerClassName={s.body} data-plan-id={plan.id}>
      <div className={s.product}>
        <div className={s.machine}><Machine layers={layers} lit={!!pick} /></div>
        <div className={s.copy}>
          <div className={s.eyebrow}><bdi>{eyebrow}</bdi></div>
          <div className={s.name} role="heading" aria-level={3}><bdi>{title}</bdi></div>
          <div className={s.rate}>
            <bdi className={s.amount} dir="ltr">{price.amount}</bdi>
            <bdi className={s.per}>{price.per}</bdi>
          </div>
        </div>
      </div>
      <div className={s.billing}>
        {price.note && <div className={s.noteLine}><bdi>{price.note}</bdi></div>}
        <OfferLine price={price} />
      </div>
      {figures.length > 0 && (
        <dl className={s.specStrip} aria-label={t('spec.label')}>
          {figures.map((c) => (
            <div key={c.id} className={s.specCell}>
              <dt className={s.specLabel}>{c.label}</dt>
              {/* "Up to" is a word of the page's language: it stands on that language's side of the figure, never inside its run. */}
              <dd className={s.specValue}>
                {c.prefix && <span className={s.specUnit}>{c.prefix} </span>}
                <bdi dir="ltr">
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
          {computers !== null && <Row gap={2}><Icon name="computer" size="sm" /><bdi>{computers}</bdi></Row>}
          {email && <EmailLine t={t} limits={email.limits} />}
          {ai !== null && <Row gap={2}><Icon name="sparkle" size="sm" /><bdi>{ai}</bdi></Row>}
          {limits.map((l) => <Row key={l.id} gap={2}><Icon name={l.icon} size="sm" /><bdi>{l.text}</bdi></Row>)}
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
  const { countries, label, count } = offerPlaces(t, places);
  return (
    <Row gap={2} wrap>
      <Icon name="place" size="sm" />
      <span className={s.flags} role="img" aria-label={label}>
        {countries.map((c) => c.code && <CountryFlag key={c.code} code={c.code} label={c.names} />)}
      </span>
      <bdi aria-hidden="true">{count}</bdi>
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
            <Icon name="at" size="sm" />
            <bdi>{t('plans.emailOwnDomain')}</bdi>
          </Row>
        </div>
      )}
    </>
  );
}
