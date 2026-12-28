// Bare metal benefits and the catalogue's machine cards.
import { type ReactNode } from 'react';
import { listingRules, PLAN_REALMS, useFreePlanStatus } from '@core';
import { CutFrame, FeaturePlate, formatNumber, Icon, type IconName, InfoTip, keepUnits, PlateSentence, Row, RowNote, Stack, StatusPill, SR_ONLY, useContainerNarrow, useStrings } from '@kit';
import { links as mailLinks } from '../../../mail/links';
import { Rack } from '../../concept/Rack';
import { useMailPlans, usePlans } from '../../data';
import { pageFaq } from '../../faq';
import { emailTip, emailValue, ownDomainsIncluded } from '../../mail-plans';
import billingStrings from '../../strings.en.json';
import { delivery, factsOf, fromTerm, money, splitTerm, type Listing } from '../logic';
import strings from '../strings.en.json';
import { nameCell } from './NameCell';
import { placeCell } from './PlaceCell';
import { countryName, cpuTip, deliveryCell, localCountryName, placeTip, type T } from './words';
import s from './Catalogue.module.css';

interface IntroProps {
  instant: boolean;
  compact: boolean;
  notice?: ReactNode;
}

// Bare metal has its own tier in Compare. A shared plan's multiple says nothing about this tier.
function AiAllowance() {
  const { status } = useFreePlanStatus();
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const plans = usePlans();
  if (plans.isError || !plans.data) return t('res.dash');
  return (
    <InfoTip text={bt('plans.aiTip')} subject={t('show.includedAi')} faq={{ item: pageFaq(bt, status?.policy === 'legacy').byId.aiAllowance, label: bt('aiu.allowanceMore') }}>
      {t('show.aiShared')}
    </InfoTip>
  );
}

function RentalEmail() {
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const mail = useMailPlans();
  const limits = mail.data?.server_rental;
  if (mail.isError || !limits) return t('res.dash');
  const value = emailValue(limits, bt);
  const domains = limits.max_custom_domains;
  return (
    <>
      <InfoTip text={emailTip(limits, bt)} subject={bt('plans.email')} link={{ href: mailLinks.usage, label: bt('plans.emailUsage') }}>
        {limits.custom_domains_allowed && typeof domains === 'number' && domains > 0
          ? t('show.emailLine', { value, count: domains, n: formatNumber(domains) })
          : value}
      </InfoTip>
      {/* The plans' own words for email on the account's own domains, in plain sight under the value. */}
      {ownDomainsIncluded(limits) && <div data-fact="ownDomain">{bt('plans.emailOwnDomain')}</div>}
    </>
  );
}

function Benefit({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className={icon === 'mail' ? s.email : undefined}>
      <dt><Icon name={icon} size="md" />{title}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The seven by name, each with its line in its own tip: beside an open server and on a phone the servers come first. */
function BenefitNames() {
  const { status } = useFreePlanStatus();
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const plans = usePlans();
  const mail = useMailPlans();
  const limits = mail.isError ? undefined : mail.data?.server_rental;
  const ai = t('show.includedAi');
  const email = bt('plans.email');
  return (
    <Row wrap gap={3}>
      <Row gap={1}><Icon name="lock" size="sm" /><InfoTip text={t('show.privateLine')} subject={t('show.private')}>{t('show.private')}</InfoTip></Row>
      <Row gap={1}><Icon name="server" size="sm" /><InfoTip text={t('show.powerLine')} subject={t('show.power')}>{t('show.power')}</InfoTip></Row>
      <Row gap={1}><Icon name="hoody-kit" size="sm" /><InfoTip text={t('show.isolationLine')} subject={t('show.isolation')}>{t('show.isolation')}</InfoTip></Row>
      <Row gap={1}><Icon name="shield" size="sm" /><InfoTip text={t('show.managedLine')} subject={t('why.managed')}>{t('why.managed')}</InfoTip></Row>
      <Row gap={1}>
        <Icon name="sparkle" size="sm" />
        {plans.isError || !plans.data ? `${ai} ${t('res.dash')}` : (
          <InfoTip title={t('show.aiShared')} text={bt('plans.aiTip')} subject={ai} faq={{ item: pageFaq(bt, status?.policy === 'legacy').byId.aiAllowance, label: bt('aiu.allowanceMore') }}>{ai}</InfoTip>
        )}
      </Row>
      <Row gap={1}>
        <Icon name="mail" size="sm" />
        {!limits ? `${email} ${t('res.dash')}` : (
          <InfoTip title={emailValue(limits, bt)} text={emailTip(limits, bt)} subject={email} link={{ href: mailLinks.usage, label: bt('plans.emailUsage') }}>{email}</InfoTip>
        )}
      </Row>
      <Row gap={1}><Icon name="realm" size="sm" /><InfoTip text={t('show.realmsLine', { n: formatNumber(PLAN_REALMS.bareMetal) })} subject={t('show.realms')}>{t('show.realms')}</InfoTip></Row>
    </Row>
  );
}

/** The list pane keeps the benefits and delivery condition while the inspector is open. */
export function CatalogueIntro({ compact, instant, notice }: IntroProps) {
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const deliveryNote = instant && <StatusPill icon="clock" wrap>{t('why.instant')}</StatusPill>;
  const phone = useContainerNarrow(600);
  const explained = (
    <dl className={s.benefits}>
      <Benefit icon="lock" title={t('show.private')}>{t('show.privateLine')}</Benefit>
      <Benefit icon="server" title={t('show.power')}>{t('show.powerLine')}</Benefit>
      <Benefit icon="hoody-kit" title={t('show.isolation')}>{t('show.isolationLine')}</Benefit>
      <Benefit icon="shield" title={t('why.managed')}>{t('show.managedLine')}</Benefit>
      <Benefit icon="sparkle" title={t('show.includedAi')}><AiAllowance /></Benefit>
      <Benefit icon="mail" title={bt('plans.email')}><RentalEmail /></Benefit>
      <Benefit icon="realm" title={t('show.realms')}>{t('show.realmsLine', { n: formatNumber(PLAN_REALMS.bareMetal) })}</Benefit>
    </dl>
  );
  if (compact) {
    return (
      <FeaturePlate label={t('why.label')}>
        <Stack gap={2}>
          <BenefitNames />
          {/* No hero line to sit beside: the delivery condition is a row of its own, not part of a benefit. */}
          {deliveryNote ? <Row>{deliveryNote}</Row> : null}
          {notice}
        </Stack>
      </FeaturePlate>
    );
  }
  const points = (
    <Stack gap={2}>
      {phone ? <BenefitNames /> : explained}
      {notice}
    </Stack>
  );
  return (
    <FeaturePlate
      label={t('why.label')}
      identity={
        <Row gap={3}>
          <div className={s.rack}><Rack graphite /></div>
          <Stack gap={1}>
            <PlateSentence hero>{t('show.bare')}</PlateSentence>
            <Row wrap gap={2}>
              <RowNote>{t('show.vms')}</RowNote>
              {deliveryNote}
            </Row>
          </Stack>
        </Row>
      }
      footer={points}
    />
  );
}

function stockNotice(t: T, { stockLeft }: Listing) {
  return stockLeft !== null && stockLeft > 0 && stockLeft <= 3
    ? t('chip.left', { n: stockLeft, count: stockLeft })
    : null;
}

export function listingTags(t: T, l: Listing) {
  const left = stockNotice(t, l);
  return [
    l.kind === 'offer' ? <StatusPill key="offer" tone="neutral">{t('kind.offer')}</StatusPill> : null,
    l.featured ? <StatusPill key="featured" tone="ok">{t('chip.featured')}</StatusPill> : null,
    left ? <StatusPill key="left" tone="warn">{left}</StatusPill> : null,
  ].filter(Boolean);
}

export function listingPlace(t: T, l: Listing) {
  return placeCell({ code: l.country ?? '', country: localCountryName(l.country), text: l.city || countryName(l.country), tip: placeTip(t, l) });
}

/** A decorative processor package on the featured offer. Copper traces, contacts and a heat spreader. */
function Processor() {
  return (
    <svg className={s.processor} aria-hidden="true" viewBox="0 0 180 100" fill="none" stroke="currentColor" strokeLinejoin="round">
      {[1, -1].map((side) => (
        <g key={side} transform={`translate(90 50) scale(${side} 1)`}>
          <path opacity=".36" d="M28 0h30l14-14h14M31-5h23l16-16h8M25-10h23l17-17v-9M26 7h33l12 12h9M22 12h31l14 14v12M24 18h26l10 10v4" />
          <path d="M78-21h2M65-36v-2M79 19h2M60 31v2" strokeWidth="3" />
        </g>
      ))}
      <path d="m36 50 54-29 54 29v9L90 88 36 59Z" fill="var(--hx-verdict-bg)" />
      <path d="m36 50 54 29 54-29M90 79v9M40 55l50 27 50-27" />
      <path strokeWidth="3" d="m41 65 46 25m6 0 46-25" />
      <path d="M48 41 90 18l42 23v9L90 73 48 50Z" fill="var(--hx-verdict-seg)" />
      <path d="M48 41 90 18l42 23-42 23Z" fill="var(--hx-verdict-next)" />
      <path d="m51 41 39 21 39-21M90 64v9" stroke="var(--hx-verdict-ink)" />
      <path d="m64 40 23-12m-18 15 12-6m17 15 16-9" stroke="var(--hx-verdict-hatch)" strokeWidth="2" />
    </svg>
  );
}

/** Emphasize the quantity in each drive group or spec. Keep the formatted units,
 * thread count and memory generation in the quieter type. */
function SpecValue({ text }: { text: string }) {
  return (
    <bdi>
      {text.split(/(\s\+\s)/u).map((group, index) => {
        const figure = /^[\p{N}.,٫٬]+(?:\s×\s[\p{N}.,٫٬]+)?/u.exec(group)?.[0];
        return figure ? <span key={index}><strong>{figure}</strong>{group.slice(figure.length)}</span> : group;
      })}
    </bdi>
  );
}

/** The kit owns the whole focusable row, including selection, Back, arrow keys and the sort menu. */
export function MachineCard({ listing: l }: { listing: Listing }) {
  const t = useStrings(strings);
  const first = fromTerm(l);
  const setup = first && splitTerm(first).setup;
  const facts = factsOf(l);
  const missing = listingRules.factText(listingRules.NOT_LISTED);
  const featured = !!first && l.featured;
  const left = stockNotice(t, l);
  const eta = deliveryCell(t, delivery(l.deliveryHours));
  const memory = listingRules.ramLine(facts);
  const specs = [
    [t('stat.cpu'), l.cores !== null && l.threads === null ? keepUnits(t('cores.n', { n: l.cores })) : listingRules.coresLine(facts)],
    [t('stat.memory'), memory && !l.ramType ? t('show.ram', { size: memory }) : memory],
    [t('stat.storage'), listingRules.disksLine(facts)],
    [t('stat.bandwidth'), l.bandwidthMbps !== null ? listingRules.bandwidthLine(l.bandwidthMbps) : ''],
  ] as const;
  return (
    <CutFrame className={s.frame} innerClassName={s.card}>
      <div className={s.machine} data-featured={featured || undefined} data-unavailable={!first || undefined}>
        <div className={s.identity}>
          {nameCell({ name: l.cpu || missing, tags: [], hero: true, tip: cpuTip(t, facts) })}
          {featured && <bdi className={s.feature}>{t('chip.featured')}</bdi>}
        </div>
        <div className={s.location}>
          {listingPlace(t, l)}
          {first && <bdi className={s.eta}>
            <Icon name="clock" size="sm" />
            {l.kind === 'offer' ? t('show.preorder', { time: eta }) : eta}
          </bdi>}
          {first && left && <bdi className={s.left}>{left}</bdi>}
        </div>
        {featured && <Processor />}
        <div className={s.cost}>
          {first ? (
            <>
              <bdi className={s.amount}>{t('col.from')} <strong className={s.price}>{money(first.totalCents)}</strong></bdi>
              <span className={s.duration}>
                <bdi>{t('show.term', { count: first.days })}</bdi>
                {!!setup && <bdi>{t('show.setup', { amount: money(setup) })}</bdi>}
              </span>
            </>
          ) : <bdi className={s.unavailable}>{t('price.none')}</bdi>}
        </div>
        <dl className={s.specs}>
          {specs.map(([label, value]) => value && (
            <div key={label} className={s.spec}>
              <dt className={SR_ONLY}>{label}</dt>
              <dd><SpecValue text={value} /></dd>
            </div>
          ))}
        </dl>
      </div>
    </CutFrame>
  );
}
