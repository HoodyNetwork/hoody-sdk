// The way to more, under the servers the account has: each plan on sale and a whole machine, with its real price. Nothing
// is bought here: a press opens the choice.
import { useMemo } from 'react';
import { Area, Rows, ThingRow } from '@kit/look';
import { usePlans } from '../data';
import { links } from '../links';
import { checkoutPlan, comparison, priceShort } from '../logic';
import { usePlace } from '../pagelinks';
import { money } from '../servers/logic';
import type { T } from './Bits';
import s from './look.module.css';
import { BareFactsRead, useBareFactsCell, useReadBareFacts } from './PlansExtras';

export function MoreRoom({ t }: { t: T }) {
  const plans = usePlans();
  const market = usePlace('market');
  const cell = useBareFactsCell();
  const bare = useReadBareFacts(cell);
  const raw = plans.isError ? undefined : plans.data;
  const onSale = useMemo(() => (raw ? comparison(raw).plans.filter((c) => checkoutPlan(c, raw)) : []), [raw]);
  if (!onSale.length && !market) return null;
  return (
    <Area sign="server" title={t('more.title')} note={t('more.note')}>
      {market && <BareFactsRead cell={cell} />}
      <div className={s.more}>
        {onSale.map((c) => {
          const ram = c.rows.find((r) => r.id === 'ram')?.gb;
          const line = [ram ? t('more.memory', { ram }) : null, c.computers !== null ? t('more.computers', { count: c.computers }) : null].filter(Boolean).join(', ');
          return (
            <Rows key={c.id}>
              <ThingRow sign="server" name={c.title} line={line || undefined} href={links.plansFor(c.family)}
                end={c.priceCents === null ? undefined : t('buy.perMonthShort', { price: priceShort(c.priceCents) })} />
            </Rows>
          );
        })}
        {market && (
          <Rows>
            <ThingRow sign="lock" name={t('bare.title')} line={bare ? t('bare.lowest') : t('more.whole')} onPress={market.open}
              end={bare ? t('buy.perMonthShort', { price: money(bare.fromCents) }) : undefined} />
          </Rows>
        )}
      </div>
    </Area>
  );
}
