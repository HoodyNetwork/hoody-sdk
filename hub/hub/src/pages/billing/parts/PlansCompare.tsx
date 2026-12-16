// Compare plans opens one table of the paid plans and Bare metal. The Free disclosure holds its own limits.
// Each row compares a price, a catalogue fact or a service (hardware, regions, email, virtual machines). Every
// price and limit is the page's own read (the catalogue, one whole market read, GET /mail/plans); a value no read gives
// is a dash named "Not listed", never a number. The table buys nothing: the cards above hold each plan's one action.
// While every column fits it is a table; in less room the kit draws one card per row, each plan's value on its own
// named line, so no plan is ever dropped and nothing scrolls sideways.
import { CellLines, RowNote, createColumnHelper, DataTable, Icon, flagged, formatNumber, useContainerNarrow } from '@kit';
import { useMemo } from 'react';
import { useMailPlans, usePlans } from '../data';
import { comparison, refusedHere } from '../logic';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded } from '../mail-plans';
import { CMP_COLUMN_MIN, CMP_LABEL_MIN, aiMultiple, compareMinWidth, compareTable, type CmpCell, type CmpColumn, type CmpRow, type CmpTip } from '../plans-compare-logic';
import type { BareFacts } from '../plans-next';
import type { PlanRegion, PlanRegions } from '../plans-regions';
import { say, type T } from './Bits';

export interface PlansCompareProps {
  t: T;
  /** The Bare metal facts of one whole market read (useBareFacts); null without one, and no number shows in that column. */
  bare: BareFacts | null;
  /** Where each plan on sale can run now, by plan column id (the API's list per plan); a plan without an entry reads
   *  "not readable", never a location. */
  regions: Readonly<Record<string, PlanRegions>>;
  /** The billing term the cards above show (months); null: each plan's shortest. */
  term?: number | null;
}

const col = createColumnHelper<CmpRow>();

/** A location as one string: its flag, then its name (kit flagged: the en space between them). */
export const regionText = (r: PlanRegion): string => flagged(r.country, r.name);

/** The table's regions line: each flag and name held together (no break inside a pair, a long one still breaks
 *  anywhere in a wrapping cell rather than being cut), and a line breaks only after a separator, never before it. The
 *  flag's en space stays (a word joiner after it holds the pair together). */
export const regionsLine = (regions: readonly PlanRegion[]): string =>
  regions.map((r) => regionText(r).replace(/ /g, '\u00a0').replace(/\u2002/g, '\u2002\u2060')).join('\u00a0· ');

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

export function PlansCompare({ t, bare, regions, term = null }: PlansCompareProps) {
  const plans = usePlans();
  // The email read as the cards above read it: its answer when there is one, a dash in each cell while it is on its way
  // or when it failed (it raises nothing: the table is drawn as ever).
  const mail = useMailPlans().data ?? null;
  // A failed read shows no plan, even one an earlier read had (as the cards above).
  const failed = plans.isError || (!plans.isPending && !plans.data);
  const table = useMemo(
    () => {
      const data = compareTable({ cmp: plans.data && !failed ? comparison(plans.data) : null, bare, regions, term, mail });
      const order = ['price', 'computers', 'ai', 'email', 'snapshots', 'boturls', 'aliases', 'realms', 'hardware', 'cores', 'ram', 'disk', 'io', 'net', 'vms', 'regions'];
      data.rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      return data;
    },
    [plans.data, failed, bare, regions, term, mail],
  );
  const narrow = useContainerNarrow(compareMinWidth(table.columns.length));

  // No value: one faint dash, named for a screen reader ("Not included": the plan has none; "Not listed": no read gives
  // a value), never the words repeated down a column.
  const dash = (why: 'notIncluded' | 'notListed') => <Icon name="minus" size="sm" tone="faint" label={t(why === 'notIncluded' ? 'plans.notIncluded' : 'plans.notListed')} />;
  // A value with a tip (Disk: the plan's disk speed; Network: what its speed means) is the tip's trigger: the value
  // underlined, the sentence on hover, focus or a tap. The kit cell part carries the tip (a cell holds no InfoTip of its own).
  const tipped = (shown: string, tip: CmpTip | undefined, subject: string) =>
    tip ? <CellLines tip={{ subject, text: t(tip.k, { speed: typeof tip.speed === 'string' ? tip.speed : say(t, tip.speed) }) }}>{shown}</CellLines> : shown;
  const cell = (c: CmpCell | undefined, subject: string) => {
    if (!c) return dash('notListed');
    switch (c.kind) {
      case 'text':
        return tipped(c.text, c.tip, subject);
      case 'word':
        if (c.word.k === 'plans.cmp.shared') {
          return <CellLines tip={{ subject, text: t('plans.sharedTipPaid') }}>{say(t, c.word)}</CellLines>;
        }
        return tipped(say(t, c.word), c.tip, subject);
      case 'priced':
        // The price, then how the term is billed and what it saves, each on its own line.
        return (
          <CellLines>
            {say(t, c.word)}
            {c.notes.map((n, i) => (
              <RowNote key={i}>{say(t, n)}</RowNote>
            ))}
          </CellLines>
        );
      case 'none':
        return dash(c.why);
      case 'regions':
        return <CellLines>{regionsLine(c.regions)}</CellLines>;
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
        // The tier and its multiple in plain words ("Plus 2×"). Never a limit. The tip carries the availability caveat.
        const tierName = c.tier ? t(`aiu.tier.${c.tier}`) : null;
        const n = aiMultiple(c.tier, c.mult);
        const line = tierName && n !== null ? t('plans.aiTierMult', { tier: tierName, n }) : tierName ?? (n !== null ? t('plans.aiMult', { n }) : '');
        if (!line) return dash('notListed');
        return <CellLines tip={{ subject, text: t('plans.aiTip') }}>{line}</CellLines>;
      }
    }
  };
  const titleOf = (c: CmpColumn): string => (c.kind === 'bare' ? t('plans.bareMetal') : c.title || t('buy.kicker'));

  const columns = [
    col.display({
      id: 'what',
      header: t('plans.cmp.what'),
      meta: { pinned: true, list: 'primary', minWidth: CMP_LABEL_MIN, label: t('plans.cmp.what'), wraps: true },
      cell: (c) => {
        const row = c.row.original;
        const hint = row.id === 'cores' ? t('fit.vcpu') : row.id === 'ai' ? t('fit.mult')
          : row.id === 'price' || row.id === 'hardware' || row.id === 'regions' || row.id === 'email' || row.id === 'realms' || row.id === 'vms'
            ? null : t(`plans.hint.${row.id}`);
        return hint ? <CellLines tip={{ subject: t(row.label), text: hint }}>{t(row.label)}</CellLines> : t(row.label);
      },
    }),
    ...table.columns.map((column, i) =>
      col.display({
        id: column.id,
        header: titleOf(column),
        // wraps: a value (hardware, IO rates, regions, the AI allowance) takes the lines it needs in the table, never cut
        // with an ellipsis (fit.spec 'no text on the Plans view is cut' at 1350: plan cells 162 wide, the AI line 237).
        meta: { priority: 1, minWidth: CMP_COLUMN_MIN, label: titleOf(column), listLabel: true, listWraps: true, wraps: true },
        cell: (c) => cell(c.row.original.cells[i], t(c.row.original.label)),
      }),
    ),
  ];

  return (
    <DataTable<CmpRow>
      bare
      fill={false}
      label={t('plans.cmp.title')}
      data={plans.isPending || failed ? undefined : table.rows}
      isLoading={plans.isPending}
      error={failed ? (plans.error ?? true) : undefined}
      onRetry={refusedHere(plans.error) ? undefined : () => void plans.refetch()}
      columns={columns}
      getRowId={(r) => r.id}
      presentation={narrow ? 'cards' : 'table'}
      onRowAction={false}
      sortParam={false}
      noViewMenu
    />
  );
}

