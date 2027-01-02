// Buying a plan in the terminal, where nothing can be paid: one table instead of the web's plates.
// - Each line is a label and its value, all values in one column, no blank row between them.
// - "What you get" stands open under it, two facts a row where the room holds them, one below that. A fact too long for
//   half a row has a row of its own, after the others.
// - The wallet is one line: now and after, or now and what is missing with the way to add it.
// - Every amount is the price answer's own (its charge, its wallet lines); nothing is worked out here but the balance
//   after, by the web's own rule (walletAfter), which stays out while the answer's numbers don't agree.
import { Button, StatusLine, useStrings } from '@kit';
import { Box, Text, cellWidth, padCells, useBoxSize, widestCells } from '@term/prim';
import type { ReactNode } from 'react';
import type { CheckoutQuote, QuoteLine } from '../checkout-logic';
import { cents } from '../logic';
import strings from '../strings.en.json';
import { say } from './Bits';
import { paidForMonths, walletAfter, walletNow } from './BuyPlan';
import { usePlaceAtCheckout } from './LocationField';
import type * as Web from './PlanTable';
import words from './PlanTable.term.strings.en.json';

export type { PlanTableProps } from './PlanTable';

/** The label column's widest; a longer label wraps in it. */
const LABEL_MAX = 24;
/** Two facts a row only while each value has this many cells ("200 Mbit/s"). */
const VALUE_MIN = 10;
/** Cells between a label and its value, and between two facts of a row. */
const GAP = 2;

interface Line {
  label: string;
  value: ReactNode;
  /** A quieter line under the value. */
  under?: string | null;
}

const money = (c: number | null | undefined): string => (c === null || c === undefined ? '—' : cents(c));

/** One line of the table. A label that fits is padded, so a selection reads "You pay  $10.00 each month". */
function Row({ line, labelW }: { line: Line; labelW: number }) {
  return (
    <Box dir="row" gap={GAP} shrink={0} sem={{ role: 'group', name: line.label }}>
      <Text colour="muted" width={labelW} shrink={0}>{cellWidth(line.label) <= labelW ? padCells(line.label, labelW) : line.label}</Text>
      <Box dir="column" grow={1} basis={0} shrink={1} minWidth={0}>
        {typeof line.value === 'string' ? <Text bold>{line.value}</Text> : line.value}
        {line.under && <Text colour="muted">{line.under}</Text>}
      </Box>
    </Box>
  );
}

/** Terminal PlanTable: the whole purchase on one small screen. */
export const PlanTable: typeof Web.PlanTable = ({ plan, freeServer, places, price, months, short, onFunds, specs, children }) => {
  const t = useStrings(strings);
  const w = useStrings(words);
  const where = usePlaceAtCheckout(places);
  const [size, onSize] = useBoxSize();
  const room = size?.width ?? 0;

  /** The price and the wallet, as the answer gives them. */
  const paid = (q: CheckoutQuote): Line[] => {
    const amount = cents(q.chargeCents);
    const term = paidForMonths(q, months);
    const until = q.notes.find((n) => n.k === 'buy.paidUntilEff');
    const now = walletNow(q);
    const credit = q.lines.find((l) => l.label === 'buy.referral');
    const after = walletAfter(q);
    // What the amount is made of, when that is more than the one price.
    const at = q.lines.findIndex((l) => l.strong);
    const parts = q.lines.slice(0, Math.max(0, at));
    const plain = parts.length === 1 && parts[0]!.cents === q.chargeCents && !parts[0]!.note;
    const sum = (l: QuoteLine): string => `${l.tone === 'ok' && l.cents ? '\u2212' : ''}${money(l.cents)}${l.note ? ` (${say(t, l.note)})` : ''}`;
    // A saving stands on the line it is taken from: "$120.00 −$20.00 (2 months free)".
    const partRows: { label: string; sums: string[] }[] = [];
    for (const l of parts) {
      const from = partRows.at(-1);
      if (from && l.tone === 'ok') from.sums.push(sum(l));
      else partRows.push({ label: t(l.label, l.vars), sums: [sum(l)] });
    }
    // How often it is paid. A longer term says its price is today's (the next one may differ); a month says where the
    // money comes from, unless Referral credit pays first: the lines under it say that then.
    const often = term === null ? amount : term === 1 ? w('table.month', { amount }) : term === 12 ? w('table.eachYear', { amount }) : w('table.each', { count: term, amount });
    const pays = (term ?? 1) > 1 || credit ? often : w('table.fromWallet', { price: often });
    const missing = (said: string) => (
      <Box dir="row" wrap gapX={GAP} shrink={0}>
        <Text bold colour="warn">{`! ${said}`}</Text>
        {onFunds && <Button variant="secondary" size="sm" onPress={onFunds}>{t('addFunds')}</Button>}
      </Box>
    );
    // On the wallet's own line, unless Referral credit stands between the two amounts.
    const shortHere = short > 0 && now !== null && !credit;
    return [
      ...(plain ? [] : partRows.map((p) => ({ label: p.label, value: <Text>{p.sums.join(' ')}</Text> }))),
      {
        label: w('table.pay'),
        value: pays,
        under: until ? say(t, until) : null,
      },
      ...(now !== null
        ? [{
            label: w('table.wallet'),
            value: shortHere
              ? missing(w('table.nowShort', { now: cents(now), short: cents(short) }))
              : after !== null && short <= 0
                ? w('table.nowAfter', { now: cents(now), after: cents(after) })
                : w('table.now', { now: cents(now) }),
          }]
        : []),
      ...(credit && now !== null ? [{ label: w('table.credit'), value: w('table.creditFirst', { amount: money(credit.cents) }) }] : []),
      ...(short > 0 && !shortHere ? [{ label: w('table.short'), value: missing(cents(short)) }] : []),
    ];
  };

  const lines: Line[] = [
    { label: w('table.buy'), value: w('table.item', { plan }), under: freeServer ? t('keepsFree', { server: freeServer }) : null },
    { label: where.label, value: where.name, under: where.note },
    ...(price === 'reading' ? [{ label: w('table.pay'), value: <StatusLine>{t('buy.checking')}</StatusLine> }] : price ? paid(price) : []),
  ];
  const facts = specs.map((r) => ({ label: t(r.label), value: typeof r.value === 'string' ? r.value : say(t, r.value) }));

  // One label column for the whole table: a third of a narrow terminal, never more than its longest label.
  const labelW = Math.min(widestCells([...lines, ...facts].map((l) => l.label)), room > 0 ? Math.min(LABEL_MAX, Math.floor(room / 3)) : LABEL_MAX);
  const half = Math.floor((room - GAP) / 2);
  const valueW = half - labelW - GAP;
  const two = valueW >= VALUE_MIN;
  const beside = two ? facts.filter((f) => cellWidth(f.value) <= valueW) : [];
  const alone = facts.filter((f) => !beside.includes(f));
  const rows = Math.ceil(beside.length / 2);

  return (
    <Box dir="column" shrink={0} width="100%" onSize={onSize}>
      {lines.map((l) => <Row key={l.label} line={l} labelW={labelW} />)}
      {children ? <Box dir="column" shrink={0} pad={{ top: 1 }}>{children}</Box> : null}
      {facts.length > 0 && (
        <Box dir="column" shrink={0} pad={{ top: 1 }} sem={{ role: 'group', name: t('co.whatYouGet') }}>
          {/* The title stands in a rule, as on every open card (the kit's CardFrame): it never reads as one more line of
              the list, and it costs no row of a small screen. */}
          <Box dir="row" gap={1} shrink={0}>
            <Text colour="line" shrink={0}>──</Text>
            <Text bold sem={{ role: 'heading', level: 3 }}>{t('co.whatYouGet')}</Text>
            <Box grow={1} shrink={1} minWidth={1} height={1} border={['top']} borderColour="line" />
          </Box>
          {beside.slice(0, rows).map((f, i) => {
            const next = beside[rows + i];
            return (
              <Box key={f.label} dir="row" gap={GAP} shrink={0}>
                <Box dir="column" width={half} shrink={0}><Row line={f} labelW={labelW} /></Box>
                {next && <Box dir="column" width={half} shrink={0}><Row line={next} labelW={labelW} /></Box>}
              </Box>
            );
          })}
          {alone.map((f) => <Row key={f.label} line={f} labelW={labelW} />)}
        </Box>
      )}
    </Box>
  );
};
