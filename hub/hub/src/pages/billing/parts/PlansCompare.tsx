// Compare plans opens one table of the paid plans and Bare metal. The Free disclosure holds its own limits.
// Each row compares a catalogue fact or a service (hardware, regions, email, virtual machines), under four headings. Every
// price and limit is the page's own read (the catalogue, one whole market read, GET /mail/plans), save the public terms
// plans-compare-logic.ts names; a value no read gives is "Not listed", never a number.
// A plan's name, price and button lead its column and stay in sight. The button is the plan card's own, made once by the
// page for both places (`choices`): this table has no second way to buy.
// While every column fits it is a table, its label column as wide as the first tile above it; in less room the kit draws
// one list, each plan's value on its own named line and the price as its first row, so no plan is ever dropped and nothing
// scrolls sideways.
import { CellLines, RowNote, createColumnHelper, DataTable, Icon, flagged, formatNumber, hubDir, keepUnits, useContainerNarrow } from '@kit';
import { useMemo, useRef } from 'react';
import { useMailPlans, usePlans } from '../data';
import { atListPrice, comparison, refusedHere } from '../logic';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import type { OwnPrice } from '../order/upgrade.pure';
import { aiMultiple, CMP_BARE_MIN, CMP_BARE_WINDOW, CMP_COLUMN_MIN, CMP_GROUPS, CMP_LABEL_MIN, compareMinWidth, compareTable, compareWindowWidth, groupOfRow, oneColumn, sharedSpan, type CmpCell, type CmpColumn, type CmpRow, type CmpTip } from '../plans-compare-logic';
import type { BareFacts } from '../plans-next';
import type { PlanRegion, PlanRegions } from '../plans-regions';
import type { Key, RawPlan } from '../types';
import { say, type T } from './Bits';
import { type CompareChoice, compareHead, comparePrice, compareWhat, HEAD_LEADS } from './CompareParts';

export interface PlansCompareProps {
  t: T;
  /** The Bare metal facts of one whole market read (useBareFacts); null without one, and no number shows in that column. */
  bare: BareFacts | null;
  /** Where each plan on sale can run now, by plan column id (the API's list per plan); a plan without an entry reads
   *  "not readable", never a location. */
  regions: Readonly<Record<string, PlanRegions>>;
  /** The billing term the cards above show (months); null: each plan's shortest. */
  term?: number | null;
  /** The plans at their normal price, without the account's discount code (the cards speak of an upgrade). */
  listPrices?: boolean;
  /** An upgrade: what this server costs on a plan (by plan id); null: only its quote can say, so `later` stands there,
   *  never the price of another. */
  prices?: Readonly<Record<string, OwnPrice | null>>;
  /** That the exact price is seen before one pays. */
  later?: string;
  /** The plan (its id) the server that is upgraded is on now: its head says so. */
  mine?: string | undefined;
  /** What each plan's card above offers, by column id (`plan:<plan id>`, `bare`): the same action, words and
   *  recommendation. */
  choices?: Readonly<Record<string, CompareChoice>>;
  /** One column alone, by its id: everything one plan (or Bare metal) includes, and what it does not. */
  only?: string;
  /** Rows said elsewhere in the same place. */
  skip?: readonly CmpRow['id'][];
}

const NO_CHOICES: Readonly<Record<string, CompareChoice>> = {};
const NO_PRICES: Readonly<Record<string, OwnPrice | null>> = {};
const col = createColumnHelper<CmpRow>();

/** A location on its own line: its flag, then its name (kit flagged). A narrow column breaks it between words ("Frankfurt, /
 *  Germany"): held together whole, a word of it was cut in two. The flag's en space stays: a word joiner after it holds the
 *  flag to the first word. In a right-to-left language a mark follows the flag, which counts as Latin letters: without it a
 *  Latin city ("Frankfurt") and its flag are one left-to-right run, and the flag lands in the middle of the line. */
export const regionLine = (r: PlanRegion): string =>
  flagged(r.country, r.name).replace(/\u2002/g, `\u2002\u2060${hubDir() === 'rtl' ? '\u200f' : ''}`);

/** The cards' email value in its two parts, mailboxes and sending, as emailValue words them (the slots it gives
 *  `plans.emailValue`). The table puts each on its own line, so a long sending limit wraps in a narrow column instead of
 *  being cut. Null when emailValue words the value otherwise: the cell then shows it whole. */
function emailParts(l: MailPlanLimits, t: T): { mailboxes: string; sending: string } | null {
  let parts: { mailboxes: string; sending: string } | null = null;
  emailValue(l, (key, vars) => {
    if (key === 'plans.emailValue' && typeof vars?.mailboxes === 'string' && typeof vars.sending === 'string') {
      parts = { mailboxes: vars.mailboxes, sending: vars.sending };
    }
    return t(key, vars);
  });
  return parts;
}

/** A plan's email on the account's own domains, as the row's note: up to the API's count, no limit, or not included
 *  (the address form you@yourdomain.com is the cards' line). */
const ownDomains = (l: MailPlanLimits, t: T): string =>
  !ownDomainsIncluded(l)
    ? t('plans.cmp.emailDomainsNone')
    : l.max_custom_domains === 'none' ? t('plans.cmp.emailDomainsAny') : t('plans.cmp.emailDomainsUpTo', { n: formatNumber(l.max_custom_domains) });

/** What a row's label means, on hover, focus or a tap; a row without one says it all in its label. */
const HINT: Partial<Record<CmpRow['id'], Key>> = {
  computers: 'plans.hint.computers',
  cores: 'fit.vcpu',
  ram: 'plans.hint.ram',
  disk: 'plans.hint.disk',
  io: 'plans.hint.io',
  net: 'plans.hint.net',
  snapshots: 'plans.hint.snapshots',
  vms: 'plans.hint.vms',
  ai: 'ai.shared',
  boturls: 'plans.hint.boturls',
  aliases: 'plans.hint.aliases',
};

export function PlansCompare({ t, bare, regions, term = null, listPrices = false, prices = NO_PRICES, later, mine, choices = NO_CHOICES, only, skip }: PlansCompareProps) {
  const plans = usePlans();
  // The email read as the cards above read it: its answer when there is one, "Not listed" in each cell while it is on its
  // way or when it failed (it raises nothing: the table is drawn as ever).
  const mail = useMailPlans().data ?? null;
  // A failed read shows no plan, even one an earlier read had (as the cards above).
  const failed = plans.isError || (!plans.isPending && !plans.data);
  const whole = useMemo(
    () => {
      const priced = (p: RawPlan): RawPlan => {
        const own = prices[p.id];
        return own ? { ...p, price_cents_per_month: own.month, terms: own.terms, sale: null } : listPrices ? atListPrice(p) : p;
      };
      return compareTable({ cmp: plans.data && !failed ? comparison(plans.data.map(priced)) : null, bare, regions, term, mail });
    },
    [plans.data, failed, listPrices, prices, bare, regions, term, mail],
  );
  const table = useMemo(() => oneColumn(whole, only, skip), [whole, only, skip]);
  // Without buttons in the heads ("Get a server") the columns need only the room of their values, and the room is the
  // window's own, not the page's behind it: the kit's table would drop a column that does not fit without a word.
  const inWindow = HEAD_LEADS && choices === NO_CHOICES;
  const room = useRef<HTMLDivElement>(null);
  const columnCount = table.columns.length;
  const narrow = useContainerNarrow(
    inWindow ? compareWindowWidth(columnCount) : compareMinWidth(columnCount, HEAD_LEADS),
    inWindow ? room : undefined,
  );
  const bareMin = inWindow ? CMP_BARE_WINDOW : CMP_BARE_MIN;
  // One column stands in a place that has said its name and its price: no head with both.
  const leads = HEAD_LEADS && !narrow && !only;
  const price = table.rows.find((r) => r.id === 'price');
  const rows = useMemo(() => (leads ? table.rows.filter((r) => r.id !== 'price') : table.rows), [leads, table]);
  const planCount = table.columns.filter((c) => c.kind === 'plan').length;

  // The plan has none: one faint dash, named for a screen reader, never the words repeated down a column.
  const none = <Icon name="minus" size="sm" tone="faint" label={t('plans.notIncluded')} />;
  // No read gives a value: said in words, so it never reads as "you get none".
  const unknown = <RowNote>{t('plans.notListed')}</RowNote>;
  // A value with a tip (Disk: the plan's disk speed; Network: what its speed means) is the tip's trigger: the value
  // underlined, the sentence on hover, focus or a tap. The kit cell part carries the tip (a cell holds no InfoTip of its own).
  const tipText = (tip: CmpTip): string =>
    tip.speed === undefined ? t(tip.k) : t(tip.k, { speed: typeof tip.speed === 'string' ? tip.speed : say(t, tip.speed) });
  const tipped = (shown: string, tip: CmpTip | undefined, subject: string) =>
    tip ? <CellLines tip={{ subject, text: tipText(tip) }}>{shown}</CellLines> : shown;
  const cell = (c: CmpCell | undefined, subject: string) => {
    if (!c) return unknown;
    switch (c.kind) {
      case 'text':
        return tipped(c.text, c.tip, subject);
      case 'word':
        if (c.word.k === 'plans.cmp.shared') {
          return <CellLines tip={{ subject, text: t('plans.sharedTipPaid') }}>{say(t, c.word)}</CellLines>;
        }
        return tipped(keepUnits(say(t, c.word)), c.tip, subject);
      case 'priced':
        // The value, then each of its lines.
        return (
          <CellLines>
            {say(t, c.word)}
            {c.notes.map((n) => <RowNote key={n.k}>{say(t, n)}</RowNote>)}
          </CellLines>
        );
      case 'none':
        return c.why === 'notIncluded' ? none : unknown;
      case 'regions':
        return <CellLines>{c.regions.map(regionLine)}</CellLines>;
      case 'email': {
        // The cards' words: the mailboxes (the trigger of the cards' tip), then the sending and own domains as lines
        // that wrap (a cell's first line is cut at its edge, a RowNote is not).
        const parts = emailParts(c.limits, t);
        return (
          <CellLines tip={{ subject, text: emailTip(c.limits, t) }}>
            {parts ? parts.mailboxes : emailValue(c.limits, t)}
            {parts && <RowNote>{parts.sending}</RowNote>}
            <RowNote>{ownDomains(c.limits, t)}</RowNote>
          </CellLines>
        );
      }
      case 'ai': {
        // The allowance as a multiple of the standard one, never a number of messages or tokens; a tier the catalogue
        // gives no multiple for says that it is included. The tip carries the availability caveat.
        const mult = aiMultiple(c.tier, c.mult);
        const line = mult !== null ? t('plans.aiMultStandard', { n: formatNumber(mult) }) : c.tier ? t('plans.cmp.included') : null;
        return line === null ? unknown : <CellLines tip={{ subject, text: t('plans.aiTip') }}>{line}</CellLines>;
      }
    }
  };
  const titleOf = (c: CmpColumn): string => (c.kind === 'bare' ? t('plans.bareMetal') : c.title || t('buy.kicker'));

  const columns = [
    col.display({
      id: 'what',
      header: leads ? () => compareWhat(t) : t('plans.cmp.what'),
      meta: { pinned: true, list: 'primary', minWidth: CMP_LABEL_MIN, label: t('plans.cmp.what'), wraps: true },
      cell: (c) => {
        const { id, label } = c.row.original;
        const hint = HINT[id];
        return hint ? <CellLines tip={{ subject: t(label), text: t(hint) }}>{t(label)}</CellLines> : t(label);
      },
    }),
    ...table.columns.map((column, i) => {
      const title = titleOf(column);
      const unsaid = prices[column.id.replace('plan:', '')] === null;
      const has = mine !== undefined && column.id === `plan:${mine}`;
      const plan = { t, title, price: unsaid ? undefined : price?.cells[i], later: unsaid && !has ? later : undefined, choice: has ? { ...choices[column.id], owned: t('yourPlan') } : choices[column.id] };
      return col.display({
        id: column.id,
        header: leads ? () => compareHead(plan) : title,
        // wraps: a value (hardware, IO rates, regions, the AI allowance) takes the lines it needs in the table, never cut
        // with an ellipsis (fit.spec 'no text on the Plans view is cut' at 1350: plan cells 162 wide, the AI line 237).
        meta: { priority: 1, minWidth: column.kind === 'bare' ? bareMin : CMP_COLUMN_MIN, label: title, listLabel: true, listWraps: true, wraps: true },
        cell: (c) => (c.row.original.id === 'price' ? comparePrice(plan) : cell(c.row.original.cells[i], t(c.row.original.label))),
      });
    }),
  ];
  const firstPlan = table.columns[0]?.id;

  const shown = (
    <DataTable<CmpRow>
      bare
      fill={false}
      label={t('plans.cmp.title')}
      data={plans.isPending || failed ? undefined : rows}
      isLoading={plans.isPending}
      error={failed ? (plans.error ?? true) : undefined}
      onRetry={refusedHere(plans.error) ? undefined : () => void plans.refetch()}
      columns={columns}
      getRowId={(r) => r.id}
      groupBy={(r) => groupOfRow(r.id)}
      groups={CMP_GROUPS.map((g) => ({ id: g.id, label: t(g.label) }))}
      // As a list the same places are said once, under both names. A table's column has its own: one list over two columns
      // stood under the first, and the other looked empty.
      sheet={{ spanOf: (r, id) => (narrow && id === firstPlan ? sharedSpan(r, planCount) : 1) }}
      presentation={narrow ? 'cards' : 'table'}
      onRowAction={false}
      sortParam={false}
      noViewMenu
    />
  );
  return inWindow ? <div ref={room}>{shown}</div> : shown;
}
