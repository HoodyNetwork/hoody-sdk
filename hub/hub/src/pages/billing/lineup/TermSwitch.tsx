// "Monthly | 6 months 5% off | Yearly 10% off": how long one pays ahead, once, over the cards; the list of machines follows it. The
// terms and what they save are the plans' own (the API's billing_terms); where only one is sold there is nothing to choose. It
// stands in the address.
import { SegmentedControl, useContainerNarrow, useSearchParam, useStrings } from '@kit';
import type { PlanCard } from '../logic';
import { termBadge, termUnion } from '../logic';
import { useState } from 'react';
import { Announced } from '../parts/Announced';
import { say } from '../parts/Bits';
import billing from '../strings.en.json';
import strings from './strings.en.json';
import s from './lineup.module.css';

export function TermSwitch({ plans, months }: { plans: readonly PlanCard[]; months: number | null }) {
  const w = useStrings(strings);
  const t = useStrings(billing);
  const [, set] = useSearchParam('term');
  // The prices below change with it, which only a screen reader has to be told.
  const [said, setSaid] = useState<number | null>(null);
  // Only there it has a line of its own to be measured against (lineup.module.css, the same width).
  const phone = useContainerNarrow(560);
  const terms = termUnion(plans);
  if (months === null || terms.length < 2) return null;
  return (
    <div className={s.term}><Announced words={said === null ? null : said === 3 ? t('term.announcedQuarterly') : said === 12 ? t('term.announcedYearly') : t('term.announced', { count: said })} />
    <SegmentedControl<string> variant="pricing" {...(phone ? { fit: 'content' as const } : {})} label={w('term')} value={String(months)}
      onChange={(v) => { setSaid(Number(v)); set(v === String(terms[0]) ? undefined : v, { replace: true }); }}
      items={terms.map((n) => {
        const badge = termBadge(plans, n);
        return { id: String(n), label: n === 1 ? w('term.month') : n === 12 ? w('term.year') : w('term.months', { count: n }), ...(badge ? { badge: say(t, badge) } : {}) };
      })} /></div>
  );
}
