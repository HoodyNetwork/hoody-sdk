// What costs data later and is known before paying: a renewal that is not paid, how the drives are set up, an upgrade that has
// no way back. One short sentence each, the details behind its name. The days are the plan's or the term's own
// (`hold_days`), counted from the end of the paid time; a number the API leaves out is never guessed.
import { InfoTip, usePageLink, useStrings } from '@kit';
import { listingRules } from '@core';
import { links as support, putPrefill } from '../../support/links';
import { factsOf, type Listing } from '../servers/logic';
import { raidTicket } from '../servers/parts/Raid';
import serverStrings from '../servers/strings.en.json';
import { type Bought, mustKnow } from './mustKnow.pure';
import s from './getserver.module.css';
import strings from './strings.en.json';

export type MustKnowOf =
  | { kind: 'plan' | 'up'; holdDays: number | null }
  | { kind: 'machine'; holdDays: number | null; listing: Listing }
  /** The checkout's listing, which holds the layout and the machine's words already. */
  | { kind: 'machine'; holdDays: number | null; layout: listingRules.DiskLayout | null; server: string; machine: string };

const machineOf = (of: MustKnowOf): { layout: listingRules.DiskLayout | null; server: string; machine: string } | null => {
  if (of.kind !== 'machine') return null;
  if (!('listing' in of)) return of;
  const facts = factsOf(of.listing);
  return { layout: listingRules.diskLayout(facts), server: of.listing.name.trim(), machine: listingRules.machineLine(facts) };
};

export interface MustKnowLine {
  id: 'back' | 'raid' | 'unpaid';
  name: string;
  text: string;
  /** A quiet second line under it. */
  more?: string;
  tip: string;
  link?: { href: string; label: string; onPress: () => void };
}

/** The sentences, for a page that places them itself. */
export function useMustKnow(of: MustKnowOf | null): MustKnowLine[] {
  const w = useStrings(strings);
  const st = useStrings(serverStrings);
  const supportLink = usePageLink('support');
  if (!of) return [];
  const about = machineOf(of);
  const layout = about?.layout ?? null;
  const bought: Bought = { kind: of.kind, holdDays: of.holdDays, raid: !!layout };
  return mustKnow(bought).map((id): MustKnowLine => {
    if (id === 'back') return { id, name: w('must.back'), text: w('must.back.text'), tip: w('must.back.tip') };
    if (id === 'raid' && layout && about) {
      const { server, machine } = about;
      const link = { href: support.newTicket, label: st('raid.ask'), onPress: () => putPrefill(raidTicket(st, server || machine, machine)) };
      return { id, name: w('must.raid'), text: st('raid.zero'), more: w('must.raid.text'), tip: w('must.raid.tip'), ...(supportLink ? { link } : {}) };
    }
    // A plan renews by itself; a rental ends unless someone extends it.
    const name = w(of.kind === 'machine' ? 'must.unpaid.machine' : 'must.unpaid');
    const days = of.holdDays;
    if (days === null) return { id: 'unpaid', name, text: w('must.unpaid.some'), tip: w('must.unpaid.some.tip') };
    if (days < 1) return { id: 'unpaid', name, text: w('must.unpaid.none'), tip: w('must.unpaid.none.tip') };
    if (days === 1) return { id: 'unpaid', name, text: w('must.unpaid.day'), tip: w(of.kind === 'machine' ? 'must.unpaid.day.tip.machine' : 'must.unpaid.day.tip') };
    return { id: 'unpaid', name, text: w('must.unpaid.days', { count: days }), tip: w(of.kind === 'machine' ? 'must.unpaid.days.tip.machine' : 'must.unpaid.days.tip') };
  });
}

/** `plain`: on a page's own surface (the checkout), without the plate's edge and inset. */
export function MustKnow({ of, plain = false }: { of: MustKnowOf; plain?: boolean }) {
  const w = useStrings(strings);
  const lines = useMustKnow(of);
  return (
    <dl className={s.must} data-plain={plain ? '' : undefined} aria-label={w('must')}>
      {lines.map((l) => (
        <div key={l.id}>
          <dt><InfoTip text={l.tip} subject={l.name} {...(l.link ? { link: l.link } : {})}>{l.name}</InfoTip></dt>
          <dd>{l.text}{l.more && `. ${l.more}`}</dd>
        </div>
      ))}
    </dl>
  );
}
