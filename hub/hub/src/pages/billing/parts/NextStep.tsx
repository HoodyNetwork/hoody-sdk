// The one step that fits a server now, and only where it helps: more room when its AI runs out, the longer term when that
// is cheaper, or nothing to do because it simply ends. Every figure is the plan's or the subscription's own.
import { Link } from '@kit';
import { usePlans, useSubs } from '../data';
import type { ServerRow } from '../inventory';
import { links } from '../links';
import { atListPrice, cents, checkoutPlan, comparison, day, laneLevel, priceShort, type UsageRow, utcMoment } from '../logic';
import { usePlace } from '../pagelinks';
import type { T } from './Bits';
import s from './look.module.css';

/** `said`: the sheet above speaks for this server. `beside`: what stands as a button next to it, so the sentence needs no link for it. */
export function NextStep({ t, row, usage, banned, said, beside }: { t: T; row: ServerRow; usage: UsageRow | undefined; banned: boolean; said?: boolean; beside?: readonly string[] }) {
  const plans = usePlans();
  const subs = useSubs();
  const market = usePlace('market');
  if (banned) return null;
  if (row.kind === 'plan' && row.pay) {
    const by = !said && row.pay === 'pay' && row.deleteAt ? utcMoment(row.deleteAt) : null;
    return by ? <span className={s.step}>{t('step.keep', { date: by })}</span> : null;
  }
  const raw = plans.isError ? undefined : plans.data;
  const full = !!usage?.ok && usage.lanes.some((l) => !l.off && l.pct !== null && laneLevel(l.pct) !== 'low');
  const top = Math.max(0, ...(usage?.ok ? usage.lanes : []).map((l) => (l.off ? 0 : l.pct ?? 0)));
  if (row.kind === 'free') {
    const next = full && raw ? comparison(raw).plans.find((c) => c.family === usage?.suggest && checkoutPlan(c, raw)) : undefined;
    if (!next || next.priceCents === null || next.computers === null) return null;
    return <Step href={links.plansFor(next.family)} act={t('aiu.more')}>{t('step.first', { plan: next.title, count: next.computers, price: priceShort(next.priceCents) })}</Step>;
  }
  if (row.kind !== 'plan') return null;
  const sub = subs.data?.subs.find((x) => x.id === row.id);
  if (full && row.upgrade === 'ok') {
    const next = usage?.sub ? raw?.map(atListPrice).find((p) => p.id === usage.upPlan) : undefined;
    const now = sub?.plan?.resources?.max_computers, then = next?.resources?.max_computers;
    if (next) {
      const plan = next.text?.title ?? t('buy.kicker'), price = priceShort(next.price_cents_per_month);
      return (
        <Step href={links.checkout('upgrade', { sub: row.id, plan: next.id, exact: true, family: next.family_id, view: 'plans' })} act={beside?.includes('upgrade') ? null : t('up.button')} label={t('up.buttonNamed', { server: row.host })}>
          {now && then && then > now ? t(top >= 100 ? 'step.roomNow' : 'step.room', { plan, count: then - now, price }) : t(top >= 100 ? 'step.aiNow' : 'step.ai', { plan, price })}
        </Step>
      );
    }
  }
  if (row.renewable && !row.renewOn && !row.stopSoon && row.paidThrough) return <span className={s.step}>{t('step.end', { date: day(row.paidThrough) ?? '' })}</span>;
  if (full && usage.bareNext && market) return <Step href={market.href} act={t('aiu.bare')} label={t('aiu.bareNamed')}>{t('step.whole')}</Step>;
  const longer = sub?.terms?.planTerms.filter((x) => row.switchable.includes(x.termMonths) && x.termMonths > (row.termMonths ?? 1) && x.savingsCents > 0).at(-1);
  if (longer && row.nextTermMonths === null && row.renewOn) {
    return <Step href={links.termSwitch(row.id)} act={beside?.includes('term') ? null : t('subs.changeTerm')}>{t('step.longer', { count: longer.termMonths, amount: cents(longer.savingsCents) })}</Step>;
  }
  return null;
}

function Step({ children, href, act, label }: { children: string; href: string; act: string | null; label?: string }) {
  return <span className={s.step}><bdi>{children}</bdi> {act && <Link href={href} variant="nav" aria-label={label}>{act}</Link>}</span>;
}
