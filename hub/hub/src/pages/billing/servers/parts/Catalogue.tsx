// Bare metal benefits and the catalogue's machine cards.
import { type ReactNode } from 'react';
import { listingRules, PLAN_REALMS, useFreePlanStatus } from '@core';
import { cx, CutFrame, FeaturePlate, formatNumber, SignText, type PixelSignName, InfoTip, keepUnits, PlateSentence, Row, RowNote, Stack, StatusPill, SR_ONLY, useStrings } from '@kit';
import { links as mailLinks } from '../../../mail/links';
import { Rack } from '../../concept/Rack';
import { useMailPlans, usePlans } from '../../data';
import { pageFaq } from '../../faq';
import { emailTip, emailValue, ownDomainsIncluded } from '../../mail-plans';
import billingStrings from '../../strings.en.json';
import { deliveryOf, factsOf, fromTerm, money, splitTerm, type Listing } from '../logic';
import strings from '../strings.en.json';
import { nameCell } from './NameCell';
import { placeCell } from './PlaceCell';
import { countryName, cpuTip, deliveryCell, localCountryName, placeTip, type T } from './words';
import s from './Catalogue.module.css';

interface IntroProps {
  compact: boolean;
  delivery: ReactNode;
  notice: ReactNode;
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

function Benefit({ icon, title, children }: { icon: PixelSignName; title: string; children: ReactNode }) {
  return (
    <div className={icon === 'mail' ? s.email : undefined}>
      <dt><SignText sign={{ pixel: icon }}>{title}</SignText></dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The seven by name, each with its line in its own tip: keep the list usable beside an open machine. */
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
      <SignText sign={{ pixel: 'lock' }}><InfoTip text={t('show.privateLine')} subject={t('show.private')}>{t('show.private')}</InfoTip></SignText>
      <SignText sign={{ pixel: 'server' }}><InfoTip text={t('show.powerLine')} subject={t('show.power')}>{t('show.power')}</InfoTip></SignText>
      <SignText sign={{ pixel: 'vm' }}><InfoTip text={t('show.isolationLine')} subject={t('show.isolation')}>{t('show.isolation')}</InfoTip></SignText>
      <SignText sign={{ pixel: 'shield' }}><InfoTip text={t('show.managedLine')} subject={t('why.managed')}>{t('why.managed')}</InfoTip></SignText>
      <SignText sign={{ pixel: 'ai' }}>
        {plans.isError || !plans.data ? `${ai} ${t('res.dash')}` : (
          <InfoTip title={t('show.aiShared')} text={bt('plans.aiTip')} subject={ai} faq={{ item: pageFaq(bt, status?.policy === 'legacy').byId.aiAllowance, label: bt('aiu.allowanceMore') }}>{ai}</InfoTip>
        )}
      </SignText>
      <SignText sign={{ pixel: 'mail' }}>
        {!limits ? `${email} ${t('res.dash')}` : (
          <InfoTip title={emailValue(limits, bt)} text={emailTip(limits, bt)} subject={email} link={{ href: mailLinks.usage, label: bt('plans.emailUsage') }}>{email}</InfoTip>
        )}
      </SignText>
      <SignText sign={{ pixel: 'office' }}><InfoTip text={t('show.realmsLine', { n: formatNumber(PLAN_REALMS.bareMetal) })} subject={t('show.realms')}>{t('show.realms')}</InfoTip></SignText>
    </Row>
  );
}

// The full explanation follows the results. Beside an inspector the same benefits fit in tips.
export function CatalogueIntro({ compact, delivery, notice }: IntroProps) {
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  if (compact) {
    return (
      <FeaturePlate label={t('why.label')}>
        <Stack gap={2}>
          <BenefitNames />
          {delivery && <Row>{delivery}</Row>}
          {notice}
        </Stack>
      </FeaturePlate>
    );
  }
  const explained = (
    <dl className={s.benefits}>
      <Benefit icon="lock" title={t('show.private')}>{t('show.privateLine')}</Benefit>
      <Benefit icon="server" title={t('show.power')}>{t('show.powerLine')}</Benefit>
      <Benefit icon="vm" title={t('show.isolation')}>{t('show.isolationLine')}</Benefit>
      <Benefit icon="shield" title={t('why.managed')}>{t('show.managedLine')}</Benefit>
      <Benefit icon="ai" title={t('show.includedAi')}><AiAllowance /></Benefit>
      <Benefit icon="mail" title={bt('plans.email')}><RentalEmail /></Benefit>
      <Benefit icon="office" title={t('show.realms')}>{t('show.realmsLine', { n: formatNumber(PLAN_REALMS.bareMetal) })}</Benefit>
    </dl>
  );
  return (
    <FeaturePlate
      label={t('why.label')}
      identity={
        <Row gap={3}>
          <div className={s.rack}><Rack graphite /></div>
          <Stack gap={1}>
            <PlateSentence hero>{t('show.bare')}</PlateSentence>
            <RowNote>{t('show.vms')}</RowNote>
          </Stack>
        </Row>
      }
      footer={explained}
    />
  );
}

/** Few are left, or the row stands for several equal machines. */
function stockNotice(t: T, { stockLeft, same }: Listing) {
  return stockLeft !== null && stockLeft > 0 && (stockLeft <= 3 || same)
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
  const eta = deliveryCell(t, deliveryOf(l));
  const memory = listingRules.ramLine(facts);
  const specs = [
    [t('stat.cpu'), l.cores !== null && l.threads === null ? keepUnits(t('cores.n', { n: l.cores })) : listingRules.coresLine(facts)],
    [t('stat.memory'), memory && !l.ramType ? t('show.ram', { size: memory }) : memory],
    [t('stat.storage'), listingRules.disksLine(facts)],
  ] as const;
  return (
    <div className={s.frame}>
      <CutFrame>
        <div className={cx(s.machine, s.card)} data-featured={featured || undefined} data-unavailable={!first || undefined}>
          <div className={s.identity}>
            {nameCell({ name: l.cpu || missing, tags: [], hero: true, tip: cpuTip(t, facts) })}
            {featured && <bdi className={s.feature}>{t('chip.featured')}</bdi>}
          </div>
          <div className={s.location}>
            {listingPlace(t, l)}
            {first && <SignText sign={{ pixel: 'clock' }}>
              <bdi>{l.kind === 'offer' ? t('show.preorder', { time: eta }) : eta}</bdi>
            </SignText>}
            {first && left && <bdi className={s.left}>{left}</bdi>}
          </div>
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
    </div>
  );
}
