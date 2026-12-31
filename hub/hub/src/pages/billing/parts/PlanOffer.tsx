// One shared plan: its server and name with how many the account has, the price and how it is paid, four hardware
// figures, the single plan action, what it is good for, then the included limits and locations. What it says is worked
// out in PlanOffer.pure.ts, which the terminal's offer reads too.
import { CountryFlag, Disclosure, SR_ONLY, SignText, InfoTip } from '@kit';
import { Illustration } from '@kit/illus/Illustration';
import { links as mailLinks } from '../../mail/links';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import type { PlanRegion } from '../plans-regions';
import type { T } from './Bits';
import { OfferLine } from './OfferLine';
import { offerFacts, offerPlaces, type PlanOfferProps } from './PlanOffer.pure';
import s from './look.module.css';

export type { PlanOfferProps } from './PlanOffer.pure';

export function PlanOffer({ t, plan, pick, owned, price, purpose, action, actionNote, warning, reason, places, email }: PlanOfferProps) {
  const { title, eyebrow, figures, computers, ai, limits } = offerFacts(t, plan, { pick, owned: null });
  return (
    <div role="group" aria-label={title} className={s.plan} data-plan-id={plan.id}>
      <div className={s.planHead}>
        <Illustration name="server" px={44} />
        <div className={s.planTitle}>
          <span className={s.lead} data-pick={pick ? '' : undefined}><bdi>{eyebrow}</bdi></span>
          <span className={s.planName} role="heading" aria-level={3}><bdi>{title}</bdi></span>
        </div>
      </div>
      <div className={s.price}>
        <bdi className={s.amount} dir="ltr">{price.amount}</bdi>
        <bdi className={s.small}>{price.per}</bdi>
      </div>
      <div className={s.billed}>
        {price.note && <bdi>{price.note}</bdi>}
        <OfferLine price={price} />
      </div>
      <dl className={s.specs} aria-label={t('spec.label')}>
        {figures.map((c) => (
          <div key={c.id} className={s.spec}>
            <dt>{c.label}</dt>
            {/* "Up to" is a word of the page's language: it stands on that language's side of the figure, never inside its run. */}
            <dd>{c.prefix && `${c.prefix} `}<bdi dir="ltr"><strong>{c.figure}</strong>{c.unit && ` ${c.unit}`}</bdi></dd>
          </div>
        ))}
      </dl>
      <div className={s.why}>
        <bdi className={s.use}>{purpose}</bdi>
        {reason && <bdi className={s.sentence}>{reason}</bdi>}
        {warning && <bdi className={s.sentence}>{warning}</bdi>}
      </div>
      <div>{action ?? <bdi className={s.sentence}>{actionNote ?? t('plans.notListed')}</bdi>}</div>
      <div className={s.within}>
        {computers !== null && <SignText sign={{ pixel: 'computer' }}><bdi>{computers}</bdi></SignText>}
        {ai !== null && <SignText sign={{ pixel: 'ai' }}><bdi>{ai}</bdi></SignText>}
        {!!places?.length && <Places t={t} places={places} />}
        {owned && <SignText sign={{ pixel: 'server' }}><bdi>{owned}</bdi></SignText>}
        <Disclosure title={t('offer.more')} level={3}>
          <div className={s.moreLines}>
            {email && <EmailLine t={t} limits={email.limits} />}
            {limits.map((l) => <SignText key={l.id} sign={{ pixel: l.id === 'boturls' ? 'bot' : l.id === 'aliases' ? 'web' : 'disk' }}><bdi>{l.text}</bdi></SignText>)}
          </div>
        </Disclosure>
      </div>
    </div>
  );
}

/** Where a plan can run: one flag per country (the place names on hover and for screen readers), then the count. */
export function Places({ t, places }: { t: T; places: readonly PlanRegion[] }) {
  const { countries, label, count } = offerPlaces(t, places);
  return (
    <SignText sign={{ pixel: 'map' }}>
      <span className={s.flags} role="img" aria-label={label}>
        {countries.map((c) => c.code && <CountryFlag key={c.code} code={c.code} label={c.names} />)}
      </span>{' '}
      <bdi aria-hidden="true">{count}</bdi>
    </SignText>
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
        <SignText sign={{ pixel: 'mail' }}>
          <span role="img" aria-label={t('plans.email')} className={SR_ONLY} />
          <bdi data-fact-value="">
            {limits ? (
              <InfoTip text={emailTip(limits, t)} subject={t('plans.email')} link={{ href: mailLinks.usage, label: t('plans.emailUsage') }}>
                {emailValue(limits, t)}
              </InfoTip>
            ) : (
              '—'
            )}
          </bdi>
        </SignText>
      </div>
      {limits && ownDomainsIncluded(limits) && (
        <div data-fact="ownDomain">
          <SignText sign={{ pixel: 'web' }}>
            <bdi>{t('plans.emailOwnDomain')}</bdi>
          </SignText>
        </div>
      )}
    </>
  );
}
