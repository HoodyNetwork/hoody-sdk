// An opened machine: what one pays (today, then, longer terms), its hardware, and what is good to know, side by side.
import { Button, Icon, InfoTip, PixelSign, SR_ONLY, SignText, useStrings, type PixelSignName } from '@kit';
import { PickTiles } from '@kit/pick';
import { listingRules } from '@core';
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { useBalance } from '../data';
import { useMustKnow } from '../getserver/MustKnow';
import { openHref } from '../getserver/offers.pure';
import { useOpensWindow } from '../late';
import { links } from '../links';
import { spendOf } from '../logic';
import { factsOf, money, moneyIn, shortfall, splitTerm, termFor, termRates, withoutCode, type Listing } from '../servers/logic';
import { deliveryLine, specGroups, type SpecGroup, type SpecRow } from '../servers/parts/Detail.pure';
import marketStrings from '../servers/strings.en.json';
import billingStrings from '../strings.en.json';
import { CannotBuy, useMayBuy } from './MayBuy';
import { few, machineOffer } from './offers.pure';
import { codeLine, diskLine, isInstant, readyWords } from './words';
import strings from './strings.en.json';
import s from './lineup.module.css';

/** `days`: the term its row shows, which it opens on. */
export function Opened({ listing: l, banned, from, days }: { listing: Listing; banned: boolean; from: string; days: number | null }) {
  const w = useStrings(strings);
  const m = useStrings(marketStrings);
  const t = useStrings(billingStrings);
  const opens = useOpensWindow();
  const fills = useOpensWindow();
  const wallet = useBalance();
  const may = useMayBuy().machine;
  const [asked, setAsked] = useState<string | null>(null);
  const term = termFor(l, asked ?? (days === null ? undefined : String(days)));
  const must = useMustKnow({ kind: 'machine', holdDays: term?.holdDays ?? null, listing: l });
  const rates = termRates(l.terms);
  const parts = term ? splitTerm(term) : null;
  const today = term?.totalCents ?? null;
  const code = term?.code;
  const was = term && withoutCode(term);
  const sums = [parts?.rental ?? null, parts?.setup ?? null, today, was];
  // The wallet's amount is the one of the page's head; Referral credit pays first and has its own row.
  const { generalCents, referralCents, spendableCents } = spendOf(wallet.data);
  const spend = wallet.isError ? null : spendableCents;
  const gap = shortfall(spend, today);
  const short = !!gap && !gap.ok;
  const terms = [...l.terms].sort((a, b) => a.days - b.days);
  const renewal = parts?.rental ?? today;
  const raid = must.find((x) => x.id === 'raid');
  const offer = machineOffer(l);
  const instant = isInstant(offer);

  // A line for each fact that decides; under it, small, only what belongs to that same fact. What its row above says already
  // (the cores, that few are left) and what is true of every machine (only yours, for general use) is not said again.
  const groups = specGroups(m, l);
  const rows = (id: SpecGroup['id']): readonly SpecRow[] => groups.find((g) => g.id === id)?.items ?? [];
  const words = (r: SpecRow): string => (typeof r.value === 'string' ? r.value : r.value.join(' + '));
  const named = (xs: readonly SpecRow[]): string[] => xs.map((r) => `${r.label}: ${words(r)}`);
  const ram = rows('memory').find((r) => r.label === m('row.ram'));
  const disks = rows('storage').find((r) => r.label === m('row.disks'));
  const network = rows('network');
  const ip = network.find((r) => r.label === listingRules.listingFactWords['fact.ipv4']);
  const is = listingRules.listingFactWords;
  const speed = network.find((r) => r.label === is['fact.bandwidth']);
  const traffic = named(network.filter((r) => r !== ip && r !== speed));
  const built = rows('machine').filter((r) => (r.label === is['fact.machine'] && l.isVm) || (r.label === is['fact.category'] && l.category !== 'general'));
  const said = (xs: readonly Fact[]): Fact[] => xs.filter((x) => x.yes || x.main.some(Boolean));
  const inside = said([
    // Without a benchmark the cores after all: a machine's facts begin with its processor.
    { label: m('group.processor'), main: rows('processor').length ? named(rows('processor')) : [listingRules.coresLine(factsOf(l))] },
    { label: m('group.memory'), main: ram ? [words(ram)] : [], more: named(rows('memory').filter((r) => r !== ram)) },
    // One drive that is the whole storage has no row of its own in specGroups: its line is the offer's.
    { label: w('table.disk'), main: disks ? (typeof disks.value === 'string' ? [disks.value] : disks.value) : [diskLine(offer)], more: rows('storage').filter((r) => r !== disks && !(raid && r.layout)).map(words), ...(l.isVm ? {} : { tip: m('storage.tip') }),
      ...(raid ? { note: <small>{raid.text}. {raid.more} <InfoTip text={raid.tip} subject={raid.name} {...(raid.link ? { link: raid.link } : {})} /></small> } : {}) },
  ]);
  const around = said([
    { label: m('group.network'), main: speed ? [words(speed)] : traffic, more: speed ? traffic : [] },
    // Not how many: that one has an address of one's own is what counts.
    ...(l.ipv4 ? [{ label: w('open.ownIp'), main: [], yes: t('plans.cmp.included') }] : []),
    { label: w('open.place'), main: [listingRules.locationLine(l) || '-'] },
    ...built.map((r) => ({ label: r.label, main: [words(r)] })),
    { label: w('open.stock'), main: l.stockLeft !== null && l.stockLeft > 0 && !few(offer) ? [w('left', { count: l.stockLeft })] : [] },
  ]);
  const most = Math.max(inside.length, around.length);
  const unpaid = must.find((x) => x.id === 'unpaid');
  const arrives = deliveryLine(m, l).replace('*', '');

  return (
    <div className={s.openBox}><div className={s.open}>
      <Block title={w('open.pay')}>
        {!term || today === null ? <p className={s.quiet}>{w('tag.soldOut')}</p> : (
          <>
            {terms.length > 1 && (
              <div className={s.terms}><PickTiles<string> label={w('open.pay')} value={String(term.days)} onChange={setAsked}
                options={terms.map((x) => {
                  // What the term costs, as the order window says it; a price per month would be a second number for it.
                  const pct = rates.get(x.days)?.savePercent;
                  return { value: String(x.days), label: w('open.termDays', { count: x.days }), aside: { text: moneyIn(x.totalCents, terms.map((y) => y.totalCents)), ...(pct ? { tag: w('open.less', { pct }) } : {}) } };
                })} /></div>
            )}
            <dl className={s.bill}>
              {parts?.setup ? <><div><dt>{w('open.rental')}</dt><dd>{moneyIn(parts.rental, sums)}</dd></div><div><dt>{w('open.setup')}</dt><dd>{moneyIn(parts.setup, sums)}</dd></div></> : null}
              <div data-sum=""><dt>{w('open.today')}</dt><dd>{was !== null && <><del>{moneyIn(was, sums)}</del> </>}{moneyIn(today, sums)}{code?.today && <em>{codeLine(w, code)}</em>}</dd></div>
              {/* Where the machine's own offer is cheaper today, the code is what makes the renewal cheaper. */}
              <div><dt>{w('open.then')}</dt><dd>{term.sale && !code ? w('open.sale') : w('open.more', { count: term.days, amount: money(code?.renewCents ?? renewal) })}{code && !code.today && <em>{codeLine(w, code)}</em>}</dd></div>
              {spend !== null && <div data-line=""><dt>{w('open.wallet')}</dt><dd>{money(generalCents ?? 0)}</dd></div>}
              {spend === null && !wallet.isPending && <div data-line=""><dt>{w('open.wallet')}</dt><dd>{w('open.wallet.unread')}</dd></div>}
              {spend !== null && referralCents > 0 && <div><dt>{w('open.credit')}</dt><dd>{money(referralCents)}</dd></div>}
              {gap && !gap.ok && <div data-missing=""><dt>{w('open.missing')}</dt><dd>{money(gap.shortBy)}</dd></div>}
            </dl>
            <div className={s.openDo}>
              {may ? <Button variant="primary" isDisabled={banned} {...(banned ? { disabledReason: w('banned') } : {})} busy={opens.busy} onPress={() => opens.go(openHref({ kind: 'machine', id: l.id }, { from, days: term.days }))}>{w(l.kind === 'offer' ? 'reserve' : 'getThis')}</Button> : <CannotBuy of="machine" />}
              {instant && may && <span className={s.soon}><SignText sign={{ icon: 'bolt' }} tone="note">{w('ready.now')}</SignText></span>}
              {short && !banned && may && <Button variant="ghost" icon="plus" busy={fills.busy} onPress={() => fills.go(links.funds(from))}>{w('open.fill')}</Button>}
            </div>
            <p className={s.prepaid}>{w('open.prepaid')}</p>
          </>
        )}
      </Block>
      <Block title={w('open.machine')}>
        {/* Side by side where there is room: what is in it, and where and how it is connected. The longer list sets the rows,
            the last fact of the shorter one takes what is left. */}
        <dl className={s.facts} style={{ '--rows': most } as CSSProperties}>
          {inside.map((x, i) => <FactRow key={x.label} {...x} span={i === inside.length - 1 ? most - i : 1} />)}
          {around.map((x, i) => <FactRow key={x.label} {...x} span={i === around.length - 1 ? most - i : 1} beside />)}
        </dl>
      </Block>
      <Block title={w('open.after')}>
        <ul className={s.notes}>
          <Note sign={instant ? 'bolt' : 'clock'} title={<InfoTip text={arrives} subject={w('open.delivery')} {...(l.kind === 'offer' ? { definition: <>{arrives}<br /><br />{m('perk.offer')}</> } : {})}>{w('open.delivery')}</InfoTip>}>
            {!offer.onSale ? w('tag.soldOut') : instant ? `${readyWords(w, offer)}. ${w('ready.instant.line')}` : readyWords(w, offer)}
          </Note>
          {/* A rental never goes on by itself: the end first, then what the days after it mean. */}
          {unpaid && term && <Note sign="schedule" title={<InfoTip text={unpaid.tip} subject={w('open.end', { count: term.days })}>{w('open.end', { count: term.days })}</InfoTip>}>{w('open.end.text')} {unpaid.text}</Note>}
          <Note sign="shield" title={<InfoTip text={m('show.protection')} subject={w('open.managed')} definition={<>{m('show.protection')}<br /><br />{m('show.encryption')}</>}>{w('open.managed')}</InfoTip>}>{w('open.managed.text')}</Note>
        </ul>
      </Block>
    </div></div>
  );
}

/** `main`: what decides. `yes`: a check in its place, with its word for a screen reader. `more`, `note`: what belongs to it, small under it. */
interface Fact { label: string; main: readonly string[]; yes?: string; more?: readonly string[]; tip?: string; note?: ReactNode }

function FactRow({ label, main, yes, more = [], tip, note, span, beside }: Fact & { span: number; beside?: boolean }) {
  return (
    <div data-beside={beside ? '' : undefined} style={{ '--span': span } as CSSProperties}>
      <dt>{tip ? <InfoTip text={tip} subject={label}>{label}</InfoTip> : label}</dt>
      <dd>{yes && <span className={s.yes}><Icon name="check" size="sm" /><span className={SR_ONLY}>{yes}</span></span>}{main.filter(Boolean).map((v) => <b key={v}>{v}</b>)}{more.length > 0 && <small>{more.map((v, i) => <Fragment key={v}><span>{v}{i < more.length - 1 && ','}</span> </Fragment>)}</small>}{note}</dd>
    </div>
  );
}

function Note({ sign, title, children }: { sign: PixelSignName; title: ReactNode; children: ReactNode }) {
  return <li><PixelSign name={sign} size={24} /><b>{title}</b><p>{children}</p></li>;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className={s.block}><h3>{title}</h3><div className={s.inBlock}>{children}</div></section>;
}
