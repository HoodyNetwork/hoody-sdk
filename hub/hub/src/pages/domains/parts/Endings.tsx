// The endings on offer under the search of Find a domain (web): each with its price right beside it. A press starts a name
// with that ending. The fees after expiry, the terms and a search over them are on the full price list (See all prices).
import { AnatomySection, EmptyState, Link, PageLinkTo, PixelSign, SrOnly, Tag, formatShortDate, hubLocale, useStrings } from '@kit';
import { useHoverTip } from '@kit/overlays/hoverTip';
import type { CSSProperties } from 'react';
import { useAddressesShown } from '../addresses/limits';
import addressStrings from '../addresses/strings.en.json';
import { noDomainText } from '../addresses/words';
import { Surface as Card } from '@kit/look';
import { Surface } from './Frame';
import { firstYearCents, lowestFirstYear, priceWords, rankByFirstYear, renewJumps, type EndingMode, type Tld } from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import words from './endings.strings.en.json';
import s from './Endings.module.css';

/** The most endings shown here; the price list has every one. */
const MOST = 48;
/** How many rows a list has in two and in three columns: it reads down the first one, then the next. */
const rowsOf = (n: number) => ({ '--in-two': Math.ceil(n / 2), '--in-three': Math.ceil(n / 3) }) as CSSProperties;

/** What an offer takes off the usual first year, in whole percent and never rounded up; null: nothing worth a sign. */
function percentOff({ discount }: Tld): string | null {
  if (!discount || !(discount.listRegisterCents > discount.registerCents)) return null;
  const off = Math.floor((1 - discount.registerCents / discount.listRegisterCents) * 100);
  return off < 1 ? null : new Intl.NumberFormat(hubLocale(), { style: 'percent' }).format(off / 100);
}

function Ending({ offer, lowest, chosen, onPick }: { offer: Tld; lowest: boolean; chosen: boolean; onPick: (ending: string) => void }) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const { first, then, discountEnds } = priceWords(offer);
  const least = offer.minYears ?? 1;
  // Where the row has no room for the day the offer ends, its mark says it on hover and the chosen row shows it.
  const until = discountEnds ? w('until', { date: formatShortDate(discountEnds) }) : undefined;
  const ending = offer.tld.toLowerCase();
  const off = percentOff(offer);
  const shown = `.${ending}`;
  // For a screen reader: the renewal costs far more than the first year.
  const jump = ` (${t('price.renewJump')})`;
  const day = until ? ` · ${until}` : null;
  const { on, tip } = useHoverTip<HTMLSpanElement>(until && w('ends', { until }), { host: true });
  return (
    <li>
      <button type="button" className={s.ending} aria-pressed={chosen} onClick={() => onPick(ending)}>
        <b><bdi>{shown}</bdi></b>
        <bdi className={s.price}>{first}</bdi>
        <span className={s.says}>
          {then === null ? t('price.renewUnknown') : then === first ? w('year')
            : renewJumps(firstYearCents(offer), offer.renewCents) ? <span className={s.dear}>{w('then', { price: then })}<SrOnly>{jump}</SrOnly></span>
              : w('then', { price: then })}
          {least > 1 ? ` · ${t('find.minimum', { count: least })}` : null}
          {day ? <span className={s.until}>{day}</span> : null}
        </span>
        <span {...on} className={s.mark}>{lowest ? <Tag tone="accent">{t('price.lowest')}</Tag> : off ? <Tag>{w('off', { percent: off })}</Tag> : null}</span>
      </button>
      {tip}
    </li>
  );
}

export interface EndingsProps {
  /** The endings with the offers running now; undefined while they are read. */
  offers: readonly Tld[] | undefined;
  /** The most wanted endings, best first. */
  popular: readonly string[];
  /** Suggested: popular ones, then the rest. Cheapest: one list, the lowest first year first. */
  mode: EndingMode;
  /** The ending that waits in the field for its name ("dev"). */
  chosen: string | undefined;
  error: unknown;
  onRetry: () => void;
  onPick: (ending: string) => void;
}

/** Without buying one: a domain registered elsewhere, and a free address where the account may have one. */
export function OtherWays() {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const free = useAddressesShown();
  const ways = [
    { id: 'own', href: links.own, sign: 'key' as const, title: t('own.title'), why: t('new.own.why') },
    ...(free.shown && noDomainText(a, free.limits?.domains ?? []) === undefined ? [{ id: 'free', href: links.newAddress, sign: 'sign' as const, title: a('get'), why: a('help') }] : []),
  ];
  return (
    <div className={s.ways}>
      {ways.map((x) => (
        <Card key={x.id}>
          <Link href={x.href} variant="plain" className={s.way}>
            <PixelSign name={x.sign} size={24} />
            <b>{x.title}</b>
            <span>{x.why}</span>
          </Link>
        </Card>
      ))}
    </div>
  );
}

export function Endings({ offers, popular, mode, chosen, error, onRetry, onPick }: EndingsProps) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const sale = (offers ?? []).filter((r) => r.registerCents !== null);
  const of = (ending: string) => sale.filter((r) => r.tld.toLowerCase() === ending).slice(0, 1);
  // Offers first, the rest in the catalogue's order.
  const wanted = new Set(popular);
  const rest = sale.filter((r) => !wanted.has(r.tld.toLowerCase())).sort((a, b) => Number(b.discount !== null) - Number(a.discount !== null));
  const blocks = (mode === 'cheapest'
    ? [{ id: 'cheapest', title: t('find.cheapest'), rows: rankByFirstYear(sale).flatMap(of) }]
    : [{ id: 'popular', title: t('prices.popular'), rows: popular.flatMap(of) }, { id: 'rest', title: t('prices.all'), rows: rest }]
  ).filter((b) => b.rows.length > 0);
  const lowest = lowestFirstYear(sale, (r) => r);
  return (
    <Surface title={t('prices.listTitle')} sign="web" note={sale.length > 0 ? w('help') : undefined} action={<PageLinkTo href={links.prices}>{t('find.explore')}</PageLinkTo>}>
      <AnatomySection
        id="domains-endings"
        headless
        title={t('prices.listTitle')}
        state={offers ? { kind: 'ready' } : error ? { kind: 'failed', error, onRetry, title: w('failed') } : { kind: 'loading', rows: 6, variant: 'rows' }}
        flush
      >
        {sale.length === 0 ? <EmptyState icon="globe" title={t('prices.empty.title')} body={t('prices.empty.body')} /> : (
          <div>
            {blocks.map((b) => (
              <section key={b.id} className={s.block} aria-label={b.title}>
                <h3 className={s.head}>{b.title}</h3>
                <ul className={s.list} style={rowsOf(Math.min(b.rows.length, MOST))}>
                  {b.rows.slice(0, MOST).map((r) => <Ending key={r.tld} offer={r} lowest={r === lowest} chosen={r.tld.toLowerCase() === chosen} onPick={onPick} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </AnatomySection>
    </Surface>
  );
}
