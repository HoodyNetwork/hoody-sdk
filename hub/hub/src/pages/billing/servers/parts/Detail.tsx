// The listing inspector: a four-fact summary (CPU, memory, storage, bandwidth), the full detail in groups (Processor,
// Memory, Storage, Network, Machine) with "Not listed" rows left out, the order as one block (term, the ledger, delivery
// and what happens after the term), then "Good to know", in the order DetailSections gives them; and the sticky footer
// with what the balance says above the buy button. The title is the processor and the line under it the place and
// the delivery (View.tsx, placeMeta); the listing's server name is not shown.
// The buy button is a link to billing's checkout drawer; nothing is bought from here.
import { type FormTile, FormTiles } from '../../parts/FormTiles';
import { type SpecRow, deliveryLine, machineLine, specGroups, stockLeftFact, summaryStats } from './Detail.pure';
import { RaidValue } from './Raid';
import { OVERVIEW_FIRST } from './overviewOrder';
import { DetailSections, ORDER_GAP } from './DetailSections';
import { Button, DetailBody, DetailFooter, Facts, InfoTip, Ledger, Notice, RadioGroup, Row, RowNote, Stack, StatStrip, StatusPill, SubSection, followPageLink, useGo, usePageLink, useStrings, type Fact } from '@kit';
import { links as billing } from '../../links';
import lineupStrings from '../../lineup/strings.en.json';
import { codeSaid } from '../../lineup/words';
import billingStrings from '../../strings.en.json';
import { type Listing, type Term, buyable, money, moneyIn, shortfall, splitTerm, termRates } from '../logic';
import strings from '../strings.en.json';
import type { T } from './words';
import s from './Detail.module.css';

export interface DetailProps {
  listing: Listing;
  term: Term | null;
  onDays: (days: string) => void;
}

/** What the order says besides its money: how many are left when the listing counts them, how it is delivered and,
 * when the term says, what happens after it (a 0-day hold too: the data is deleted). */
function orderFacts(t: T, l: Listing, term: Term | null): Fact[] {
  const left = buyable(l) ? stockLeftFact(l) : null;
  return [
    ...(left ? [left] : []),
    { label: t('detail.delivery'), value: deliveryLine(t, l) },
    ...(term && term.holdDays !== null ? [{ label: t('term.after'), value: term.holdDays > 0 ? t('term.hold', { count: term.holdDays }) : t('term.hold.none') }] : []),
  ];
}

/** A detail row as a fact: several disk groups go one per line; the disk layout carries its info tip. */
function specFact(r: SpecRow, l: Listing): Fact {
  return {
    label: r.label,
    value: r.layout ? (
      <RaidValue layout={r.layout} server={l.name.trim() || machineLine(l)} machine={machineLine(l)} />
    ) : typeof r.value === 'string' ? (
      r.value
    ) : (
      <ul className={s.lines}>
        {r.value.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    ),
  };
}

export function Detail({ listing: l, term, onDays }: DetailProps) {
  const t = useStrings(strings);
  const w = useStrings(lineupStrings);
  const b = useStrings(billingStrings);
  const parts = term ? splitTerm(term) : { rental: null, setup: null };
  // The summary's lines add up: one has cents, all show cents.
  const sumLines = [parts.rental, parts.setup, term?.totalCents ?? null];
  const stats = summaryStats(t, l);
  const groups = specGroups(t, l);
  const rates = termRates(l.terms);
  const sortedTerms = [...l.terms].sort((a, b) => a.days - b.days);
  const priceLedger = term ? (
    <>
      <Ledger
        label={t('buy.title')}
        // The rental on its own is the total: a sum only beside a setup fee, else its one line.
        {...(parts.setup
          ? {
              rows: [
                ...(parts.rental !== null ? [{ id: 'rental', label: t('buy.rental'), amount: moneyIn(parts.rental, sumLines) }] : []),
                { id: 'setup', label: t('buy.setup'), amount: moneyIn(parts.setup, sumLines) },
              ],
              total: { label: t('buy.total'), amount: moneyIn(term.totalCents, sumLines) },
            }
          : { rows: [{ id: 'total', label: t('buy.total'), amount: moneyIn(term.totalCents, sumLines) }] })}
      />
      {/* A "/mo" price means 30 days; only a rental of that length is billed so. Another length is paid whole. */}
      {term.days === 30 && <RowNote>{t('show.billed')}</RowNote>}
      {term.code && <RowNote>{codeSaid(w, b('fit.usually'), term)}</RowNote>}
      {term.sale ? !term.code && <RowNote>{t('show.sale')}</RowNote> : term.days !== 30 && rates.size > 0 && <RowNote>{t('show.extension')}</RowNote>}
      {!!parts.setup && <RowNote>{t('show.renewal')}</RowNote>}
    </>
  ) : null;
  const termOptions: FormTile<string>[] = sortedTerms.map((x) => {
    const rate = rates.get(x.days);
    const selected = term?.days === x.days;
    return {
      value: String(x.days),
      name: t('term.perDays', { days: x.days, amount: money(x.totalCents) }),
      // 30 days without a setup fee are the month: its rate is the price above it, said once.
      line: rate && rate.perMonthCents !== x.totalCents ? t('term.perMonth', { amount: money(rate.perMonthCents) }) : undefined,
      aside: rate && rate.savePercent !== null ? { text: t('term.saving', { percent: rate.savePercent }) } : undefined,
      cue:
        rate && rate.savePercent !== null ? (
          <StatusPill tone="ok" dot={false}>
            {t('term.saving', { percent: rate.savePercent })}
          </StatusPill>
        ) : undefined,
      detailWide: true,
      detail: selected ? priceLedger ?? undefined : undefined,
    };
  });
  return (
    <DetailBody>
      <div className={s.inspector}>
        <DetailSections
          summary={stats.length === 0 ? null : OVERVIEW_FIRST ? (
            <dl className={s.hardware} data-narrow={stats.length % 2 === 0 ? 'pairs' : 'rows'} aria-label={t('detail.summary')}>
              {stats.map(({ label, value, detail }) => {
                const hint = label === t('stat.cpu') ? t('show.coreHint')
                  : label === t('stat.memory') ? t('show.ramHint')
                  : t('show.diskHint');
                return (
                  <div key={label} className={s.metric}>
                    <dt className={s.term}>
                      <InfoTip text={hint} subject={label}><bdi className={s.hit}>{label}</bdi></InfoTip>
                    </dt>
                    <dd className={s.fact}>
                      <bdi className={s.figure}>{value}</bdi>
                      {detail && <bdi>{detail}</bdi>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : <StatStrip items={stats} label={t('detail.summary')} narrow={stats.length % 2 === 0 ? 'pairs' : 'rows'} appearance="quiet-ledger" />}
          specs={
            // No group to show (every fact is in the summary): no empty block, so no doubled gap.
            groups.length === 0 ? null : (
              // Each group names itself: no title over the titles, which drew an empty band.
              <Stack gap={4}>
                {groups.map((g) => (
                  <SubSection key={g.id} title={g.title} state={{ kind: 'ready' }}>
                    <Facts items={g.items.map((r) => specFact(r, l))} columns={1} layout="spec" label={g.title} />
                  </SubSection>
                ))}
              </Stack>
            )
          }
          order={
            // A listing with no terms has nothing to order: no empty "Your order", only its delivery fact.
            l.terms.length === 0 ? (
              <Facts items={orderFacts(t, l, term)} columns={1} layout="spec" label={t('detail.delivery')} />
            ) : (
              <SubSection title={t('buy.title')} state={{ kind: 'ready' }}>
                <Stack gap={ORDER_GAP}>
                  {OVERVIEW_FIRST ? (
                    <FormTiles<string>
                      label={t('detail.terms')}
                      value={term ? String(term.days) : undefined}
                      onChange={onDays}
                      options={termOptions}
                    />
                  ) : (
                    <>
                      <RadioGroup<string>
                        label={t('detail.terms')}
                        value={term ? String(term.days) : undefined}
                        onChange={onDays}
                        options={sortedTerms.map((x) => {
                          const rate = rates.get(x.days);
                          return {
                            value: String(x.days),
                            label: t('term.perDays', { days: x.days, amount: money(x.totalCents) }),
                            aside: rate
                              ? {
                                  text: t('term.perMonth', { amount: money(rate.perMonthCents) }),
                                  ...(rate.savePercent !== null ? { tag: t('term.saving', { percent: rate.savePercent }) } : {}),
                                }
                              : undefined,
                          };
                        })}
                      />
                      {priceLedger}
                    </>
                  )}
                  <Facts items={orderFacts(t, l, term)} columns={1} layout="spec" label={t('detail.delivery')} />
                </Stack>
              </SubSection>
            )
          }
          perks={<GoodToKnow listing={l} />}
        />
      </div>
    </DetailBody>
  );
}

/** "Good to know": what is always true of a purchase, then what a pre-order adds. Short sentences in the open, read
 * before the buy button (never behind a question), as a quiet list under a heading. */
function GoodToKnow({ listing: l }: { listing: Listing }) {
  const t = useStrings(strings);
  return (
    <SubSection title={t('detail.perks')} state={{ kind: 'ready' }}>
      <ul className={s.perks} aria-label={t('detail.perks')}>
        <li>
          <RowNote sign={OVERVIEW_FIRST ? { pixel: 'wallet' } : undefined}>{t('perk.prepaid')}</RowNote>
        </li>
        <li>
          <RowNote sign={OVERVIEW_FIRST ? { pixel: 'computer' } : undefined}>{t('perk.unlimited')}</RowNote>
        </li>
        {l.kind === 'offer' ? (
          <li>
            <RowNote sign={OVERVIEW_FIRST ? { pixel: 'clock' } : undefined}>{t('perk.offer')}</RowNote>
          </li>
        ) : null}
        <li><RowNote sign={OVERVIEW_FIRST ? { pixel: 'shield' } : undefined}>{t('show.protection')}</RowNote></li>
        <li><RowNote sign={OVERVIEW_FIRST ? { pixel: 'lock' } : undefined}>{t('show.encryption')}</RowNote></li>
      </ul>
    </SubSection>
  );
}

export interface OrderProps {
  listing: Listing;
  term: Term | null;
  /** What a server purchase can spend in cents (general + Referral credit), or null while loading or unreadable. */
  balance: number | null;
  /** Referral credit in cents (0 when none): when above 0 the footer names both parts. */
  referral?: number;
  /** The general wallet in cents, or null. */
  general?: number | null;
  balanceFailed: boolean;
  banned: boolean;
  /** The page's own address, so checkout returns here. */
  from: string;
  onSimilar: () => void;
}

/** The inspector's sticky footer: what the balance says as its reason line, then the one primary button. A listing
 * that cannot be bought here draws no order button at all, only the reason, and no action row under it. */
export function OrderFooter({ listing: l, term, balance, referral = 0, general = null, balanceFailed, banned, from, onSimilar }: OrderProps) {
  const t = useStrings(strings);
  const go = useGo();
  // Checkout lives on the billing page, which takes the order itself; a load that hides Billing has no link, so no
  // control.
  const billingLink = usePageLink('billing');
  const toBilling = (href: string) => (billingLink?.kind === 'hub' ? go(href) : billingLink ? followPageLink(billingLink, go) : undefined);
  if (!buyable(l) || term === null) {
    // Nothing here can be bought, so no order button and no Add funds.
    return (
      <DetailFooter notice={t('buy.unbuyable')}>
        <Button onPress={onSimilar}>{t('buy.similar')}</Button>
      </DetailFooter>
    );
  }
  if (banned) return <DetailFooter notice={t('buy.banned')} />;
  if (!billingLink) return <DetailFooter notice={t('buy.unavailable')} />;
  // A Billing link that is not the Hub's own page cannot take the listing and term: only Add funds.
  if (billingLink.kind !== 'hub') {
    return (
      <DetailFooter notice={t('buy.classic')}>
        <Button variant="secondary" icon="plus" onPress={() => toBilling(billing.funds(from))}>
          {t('buy.addFunds')}
        </Button>
      </DetailFooter>
    );
  }
  const gap = shortfall(balance, term.totalCents);
  const href = l.kind === 'offer' ? billing.reserve(l.id, term.days, from) : billing.rent(l.id, term.days, from);
  // What the balance says is the footer's reason line beside the total. A shortfall is a sentence, never a status pill
  // (a pill is one state word): it takes the kit's warn notice, in its inline size so the footer stays one line.
  const reason = gap ? (
    gap.ok ? (
      t('buy.enough')
    ) : (
      <Notice level="warn" inline>{t('buy.short', { amount: money(gap.shortBy) })}</Notice>
    )
  ) : balanceFailed ? (
    t('buy.noBalance')
  ) : undefined;
  // With Referral credit the footer says what each part holds; it is spent first on servers.
  const notice =
    gap && referral > 0 && general !== null ? (
      <Stack gap={1}>
        {reason}
        <span data-order-split="">
          {t('bal.wallet', { amount: money(general) })} · {t('bal.referral', { amount: money(referral) })}
        </span>
      </Stack>
    ) : (
      reason
    );
  return (
    <DetailFooter notice={
      <Row wrap justify="between" gap={2}>
        <bdi className={s.figure}>{t('term.perDays', { days: term.days, amount: money(term.totalCents) })}</bdi>
        {notice}
      </Row>
    }>
      {gap && !gap.ok ? (
        <Button variant="secondary" icon="plus" onPress={() => toBilling(billing.funds(from))}>
          {t('buy.addFunds')}
        </Button>
      ) : null}
      <Button variant="primary" onPress={() => toBilling(href)}>
        {l.kind === 'offer' ? t('buy.reserve') : t('buy.rent')}
      </Button>
    </DetailFooter>
  );
}
