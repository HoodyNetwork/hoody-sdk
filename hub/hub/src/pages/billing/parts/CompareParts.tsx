// What Compare plans says of each plan itself: its name, price and button. In a table they are the head of the plan's column,
// which stays in sight while the page scrolls; in less room, where no head is drawn, the price is the first row and holds the
// button. The terminal's head is one line of words, so there the price is always a row (CompareParts.term.tsx).
import { CellLines, RowNote, SignText } from '@kit';
import type { ReactNode } from 'react';
import { Illustration } from '../../../kit/illus/Illustration';
import s from '../concept/Showroom.module.css';
import type { CmpCell } from '../plans-compare-logic';
import { say, type T } from './Bits';
import { priceParts } from './Bits.pure';

/** What a plan's card above offers, made once by the page for both: its action, or the words in the action's place, and
 *  the page's recommendation. */
export interface CompareChoice {
  action?: ReactNode;
  actionNote?: string;
  /** "Recommended", "Suggested for you": only on the plan the page recommends. */
  pick?: string;
  /** How many of the account's servers run on it, or that it is the picked server's own. */
  owned?: string;
  /** What it is good for, in a few words. */
  purpose?: string;
}

export interface ComparePlan {
  t: T;
  title: string;
  /** The plan's price for the term shown, with its lines (how it is billed, what it saves). */
  price: CmpCell | undefined;
  /** In the price's place where it is said later: that it is. */
  later?: string | undefined;
  choice?: CompareChoice;
}

/** True where a table's head holds each plan's price and button, so the table needs no price row. */
export const HEAD_LEADS: boolean = true;

/** The price in words and the lines under it; "Not listed" while no read gives one. */
function priceLines(t: T, price: CmpCell | undefined): { price: string; notes: string[] } {
  if (price?.kind === 'priced') return { price: say(t, price.word), notes: price.notes.map((n) => say(t, n)) };
  return { price: price?.kind === 'word' ? say(t, price.word) : t('plans.notListed'), notes: [] };
}

/** The head of the label column, on one line with the plans' names. */
export function compareWhat(t: T): ReactNode {
  return (
    <div className={s.headFirst}>
      <Illustration name="server" px={64} />
      <bdi>{t('plans.cmp.what')}</bdi>
    </div>
  );
}

/** The head of one plan's column: name and recommendation, price and its lines, then the card's own action or its words. */
export function compareHead({ t, title, price, later, choice }: ComparePlan): ReactNode {
  const words = priceLines(t, price);
  const [big, per] = priceParts(words.price);
  return (
    <div className={s.head}>
      <div className={s.headWords}>
        <bdi className={s.headPick}>{choice?.pick}</bdi>
        <bdi className={s.headTitle}>{title}</bdi>
        {later ? <bdi className={s.per}>{later}</bdi> : <bdi className={s.headPrice}>{big}{per && <>{per.startsWith('/') ? <wbr /> : ' '}<small>{per.trimStart()}</small></>}</bdi>}
        {words.notes.map((n) => <bdi key={n} className={s.per}>{n}</bdi>)}
        {choice?.purpose && <bdi className={s.headUse}>{choice.purpose}</bdi>}
        {choice?.owned && <span className={s.headOwned}><SignText sign={{ pixel: 'server' }}><bdi>{choice.owned}</bdi></SignText></span>}
      </div>
      {choice?.action ? <div className={s.headAct}>{choice.action}</div> : choice?.actionNote && <bdi className={s.per}>{choice.actionNote}</bdi>}
    </div>
  );
}

/** One plan's value in the price row, where no head is drawn: the same words, then the same action. */
export function comparePrice({ t, price, later, choice }: ComparePlan): ReactNode {
  const words = priceLines(t, price);
  return (
    <>
      <CellLines>
        {later ? <RowNote>{later}</RowNote> : words.price}
        {words.notes.map((n) => <RowNote key={n}>{n}</RowNote>)}
        {choice?.pick && <RowNote>{choice.pick}</RowNote>}
        {choice?.owned && <RowNote>{choice.owned}</RowNote>}
        {!choice?.action && choice?.actionNote && <RowNote>{choice.actionNote}</RowNote>}
      </CellLines>
      {choice?.action}
    </>
  );
}
