// Plus, Pro and Bare metal side by side, open to read. What the cards above do not say stands open; the cards' own figures
// come with one press, so that the table is whole. Every figure is the page's own read or a public plan term; a figure nothing gives is
// "Not listed", never a guess. The machines' head stays in sight while one scrolls.
import { Icon, InfoTip, TextButton, formatMemory, formatNumber, formatStorage, useStrings } from '@kit';
import { PLAN_REALMS, listingRules } from '@core';
import { Area } from '@kit/look';
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { useMailPlans } from '../../data';
import type { PlanCard } from '../../logic';
import { emailTip, ownDomainsIncluded, paidPlanLimits, type MailPlanLimits } from '../../mail-plans';
import { BARE_LIMITS } from '../../plans-compare-logic';
import billing from '../../strings.en.json';
import { money } from '../../servers/logic';
import { say } from '../Bits';
import { kindOf, type IncludedProps } from './Included';
import strings from './strings.en.json';
import s from './included.module.css';

/** Bare metal's share of Hoody AI: a public plan term (the platform's default), which no read gives before one buys. */
const BARE_AI = 10;

/** What every column has alike: one line, not a row of ticks each. */
const EVERY = ['linux', 'docker', 'ssh', 'encryption'] as const;

/** The words that take no value. */
type Words = Exclude<keyof typeof strings, 'compare' | 'names.and' | 'vcpu' | 'sends.upTo' | 'sends.start' | 'vs.server' | 'vs.upTo_one' | 'vs.upTo_other'>;
interface Row {
  label: Words;
  tip?: Words;
  /** One value for each plan, then Bare metal's; null: nothing gives it. */
  cells: ReactNode[];
}

export function Compare({ plans, bare, draw, prices = {} }: IncludedProps) {
  const w = useStrings(strings);
  const t = useStrings(billing);
  const mail = useMailPlans().data;
  const [whole, setWhole] = useState(false);
  if (!plans.length) return null;

  const across = (plan: (p: PlanCard) => ReactNode, last: ReactNode): ReactNode[] => [...plans.map(plan), last];
  const fact = (p: PlanCard, id: PlanCard['rows'][number]['id']): string | null => {
    const v = p.rows.find((r) => r.id === id)?.value;
    return v === undefined ? null : typeof v === 'string' ? v.replace(/(?<![\d.,])\d{4,}(?![\d.,])/g, (d) => formatNumber(Number(d))) : say(t, v);
  };
  const least = (span: readonly [number, number] | null | undefined, f: (n: number) => string): string | null => (span ? `${w('from')} ${f(span[0])}` : null);
  const byMail = (f: (l: MailPlanLimits) => ReactNode): ReactNode[] => {
    const of = (l: MailPlanLimits | undefined) => (l ? f(l) : null);
    return across((p) => of(paidPlanLimits(mail, p.tier)), of(mail?.server_rental));
  };
  const count = (n: number | 'none'): string => (n === 'none' ? w('sends.any') : formatNumber(n));
  // What a new account may send at first is a condition of the offer: it stands in the cell. Storage, forwarding and how long
  // mail is kept come on hover.
  const sends = (l: MailPlanLimits): ReactNode => {
    const max = l.sends_per_account_per_day;
    const start = l.send_ramp_start;
    const only = l.sending_mode === 'none' || max === 0 ? 'sends.none' : l.sending_mode === 'internal_only' ? 'sends.hoody' : l.sending_mode === 'reply_only' ? 'sends.reply' : null;
    const slow = !only && start !== null && (max === 'none' || start < max);
    return (
      <>
        <InfoTip text={emailTip(l, t)} subject={w('sends')}>{only ? w(only) : slow && max !== 'none' ? w('sends.upTo', { n: formatNumber(max) }) : count(max)}</InfoTip>
        {slow && <span className={s.start}>{w('sends.start', { n: formatNumber(start) })}</span>}
      </>
    );
  };
  const no = <Icon name="minus" size="sm" tone="faint" label={w('no')} />;

  const groups: { id: Words; rows: Row[] }[] = [
    { id: 'group.more', rows: [
      { label: 'hardware', tip: 'hardware.tip', cells: across(() => w('hardware.shared'), w('hardware.whole')) },
      { label: 'vms', tip: 'vms.tip', cells: across(() => no, w('vms.bare')) },
      { label: 'io', tip: 'io.tip', cells: across((p) => fact(p, 'io'), w('io.bare')) },
      { label: 'net', cells: across((p) => { const n = fact(p, 'net')?.replace('Mbps', 'Mbit/s').replace(/^up to /i, ''); return n ? w('sends.upTo', { n }) : null; }, least(bare?.netMbps, listingRules.bandwidthLine) ?? w('hardware.whole')) },
      { label: 'realms', tip: 'realms.tip', cells: across((p) => (p.priceCents ? formatNumber(PLAN_REALMS.paid) : null), formatNumber(PLAN_REALMS.bareMetal)) },
    ] },
    { id: 'group.web', rows: [
      { label: 'sends', cells: byMail(sends) },
      { label: 'domains', cells: byMail((l) => (ownDomainsIncluded(l) ? count(l.max_custom_domains) : no)) },
      { label: 'aliases', tip: 'aliases.tip', cells: across((p) => fact(p, 'aliases'), formatNumber(BARE_LIMITS.aliases)) },
    ] },
  ];
  const onCards: Row[] = [
    { label: 'computers', cells: across((p) => p.computers, w('computers.bare')) },
    { label: 'cores', tip: 'cores.tip', cells: across((p) => { const n = /\d+(?:\.\d+)?/.exec(fact(p, 'cores') ?? '')?.[0]; return n && w('vcpu', { n }); }, least(bare?.cores, String)) },
    { label: 'ram', cells: across((p) => fact(p, 'ram'), least(bare?.ramGb, (n) => formatMemory(n))) },
    { label: 'disk', cells: across((p) => fact(p, 'disk'), least(bare?.diskGb, (n) => formatStorage(n))) },
    { label: 'allowance', tip: 'allowance.tip', cells: across((p) => (p.mult ? `${p.mult}x` : null), `${BARE_AI}x`) },
    { label: 'links', tip: 'links.tip', cells: across((p) => fact(p, 'boturls'), formatNumber(BARE_LIMITS.boturls)) },
    { label: 'mailboxes', cells: byMail((l) => count(l.max_mailboxes)) },
    { label: 'snaps', cells: across((p) => fact(p, 'snapshots'), formatNumber(BARE_LIMITS.snapshots)) },
  ];
  const heads = [
    ...plans.map((p) => ({ key: p.id, kind: kindOf(p), name: p.title, price: p.priceCents === null ? null : <><b>{money(prices[p.id] ?? p.priceCents)}</b> {w('month')}</> })),
    { key: 'bare', kind: 'bare' as const, name: w('bare'), price: bare ? <>{w('from')} <b>{money(prices.bare ?? bare.fromCents)}</b> {w('month')}</> : null },
  ];
  const names = heads.map((h) => h.name);
  const title = w('compare', { names: w('names.and', { first: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' }) });
  const line = (r: Row) => (
    <tr key={r.label} className={s.row}>
      <th scope="row">{r.tip ? <InfoTip text={w(r.tip)} subject={w(r.label)}>{w(r.label)}</InfoTip> : w(r.label)}</th>
      {r.cells.map((c, i) => <td key={heads[i]!.key}>{c ?? <span className={s.unread}>{w('unread')}</span>}</td>)}
    </tr>
  );
  return (
    <Area id="compare" className={s.block!} title={title}>
      <table className={s.table} aria-label={title} style={{ '--machines': heads.length } as CSSProperties}>
        <colgroup><col className={s.what} />{heads.map((h) => <col key={h.key} />)}</colgroup>
        <thead>
          <tr>
            <td />
            {heads.map((h) => (
              <th key={h.key} scope="col">
                <span className={s.head}>
                  <span className={s.pic}>{draw(h.kind)}</span>
                  <span className={s.named}><span className={s.name}>{h.name}</span>{h.price && <span className={s.price}>{h.price}</span>}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.id}>
            <tr className={s.group}><th scope="colgroup" colSpan={heads.length + 1}>{w(g.id)}</th></tr>
            {g.rows.map(line)}
          </tbody>
        ))}
        <tbody>
          <tr className={s.all}>
            <td colSpan={heads.length + 1}>
              <b>{w(heads.length === 3 ? 'every.three' : 'every')}</b>{' '}
              {EVERY.map((id, i) => <Fragment key={id}>{i > 0 && ', '}<InfoTip text={w(`${id}.tip`)} subject={w(id)}>{w(id)}</InfoTip></Fragment>)}
            </td>
          </tr>
          <tr className={s.fold}><td colSpan={heads.length + 1}><TextButton aria-expanded={whole} onPress={() => setWhole(!whole)}>{w(whole ? 'cards.hide' : 'cards.show')}</TextButton></td></tr>
          {whole && onCards.map(line)}
        </tbody>
      </table>
    </Area>
  );
}
