// Addresses: mailboxes, aliases and throwaways in one table, then the subdomain card, with the create drawers (mailbox,
// alias, throwaway, subdomain). Each create carries its own key; an answer that never came is held and Check again reads
// the create's receipt. Retiring an address and deleting a mailbox ask first: an address is never used again.
import { useSectionSlot } from './SectionStrip';
import {
  ActionBar, AnatomySection, artTray, Band, Beside, Button, CardScope, CellLines, ConfirmDialog, CopyField, DataTable, Dialog, Drawer, Drawing, EmptyState, FormSection, Link, Notice, Row, RowNote, SettingGroup, SettingRow, SettingSwitch,
  Stack, StatStrip, StatusPill, Tag, TextField, createColumnHelper, fitWidth, formatBinaryBytes, formatDate, formatNumber, showToast, softBreaks, statusPillMetrics, tagMetrics, textWidth, compareNatural, useDataView, useDrawerParam, useDrawnType, useGo, useSearchParam, useShellData, useStrings, type RowActionEntry, type Stat,
} from '@kit';
import { WindowTiles } from '@kit/overlays/WindowTiles';
import { RadioGroup, Select } from './Choose';
import { hostEnv } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import desk from './MailDesk.module.css';
import { source, useAllPages, useWrite, type WriteResult } from '../data';
import {
  ROUTING_DOMAIN_STATES, addressRows, defaultPlatformDomain, limitState, localPartProblem, type Address, type AddressRow, type Domain, type DomainState, type Mailbox, type NameVerdict, type PlatformDomain,
} from '../logic';
import { links } from '../links';
import { LeadPage } from './MailLead';
import { ActionMenu, useIsPhone } from '@kit';
import { Area, Bar, Gauges, Rows, ThingRow } from '@kit/look';
import own from './Addresses.module.css';
import lanes from './Lanes.strings.en.json';
import strings from '../strings.en.json';
import { manageOff } from './access.pure';
import { useNewMailbox } from './beside';
import { DomainsFailed, FreeServerButton, HeldWrites, LimitBand, NEW_PARAM, NotYetState, ShowAllRealms, StoppedBand, Upgrade, boxesElsewhere, domainsDown, freeMailboxesRefusal, limitReason, mailNotYet, mailboxCapRefused, mailboxesOn, noServerRefusal, sameSet, tell, useFreeServerWay, useMailCtx, usePurpose, useRestoreMailbox, when } from './common';
import { Breakable } from './Breakable';
import { OwnProgram } from './OwnProgram';
import { SubdomainFold } from './SubdomainFold';
import { useUpgrade } from './upgrade';

const col = createColumnHelper<AddressRow>();
type T = ReturnType<typeof useStrings<typeof strings>>;
/** The table's first order: mailboxes, then aliases, then throwaways (a second mailbox is never buried among them). */
const KIND_RANK: Record<AddressRow['kind'], number> = { mailbox: 0, alias: 1, throwaway: 2, other: 3 };

/** The last day of an address with an end that still works; '' for every other one. */
const untilWords = (t: T, r: AddressRow): string => (r.state === 'active' && r.entry?.expiresAt ? t('addr.until', { date: formatDate(r.entry.expiresAt) }) : '');
/** A row's state in words: an address with an end that still works says until which day. */
const stateWords = (t: T, r: AddressRow): string => untilWords(t, r) || t(`addr.state.${r.state}` as never);
const stateTone = (r: AddressRow) => (r.state === 'active' ? 'ok' : r.state === 'deleting' ? 'warn' : 'neutral');
/** The least the Kind, Delivers to, Label and State columns take: the words these rows show, whole ("Throwaway", "Until Dec
 *  25, 2026"). In a narrow table another column gives way before a state is cut. The kit measures a pill and a tag at 12 px
 *  and the look draws them at 13 px (Japanese and Chinese words grow by all of it); then the cell's own padding (12 px each
 *  side). Label and storage are plain cell text, measured in the type the look draws it in: a label is whole up to 112 px,
 *  and how full a mailbox is ("182 MB of 2.1 GB") stays on one line. A terminal wraps no cell: there the words above the
 *  amount need their line too, and the other three keep a fixed least. */
function leastWidths(t: T, rows: readonly AddressRow[], drawn: ReturnType<typeof useDrawnType>, web: boolean): { readonly kind: number; readonly label: number; readonly state: number; readonly lands: number } {
  const room = (width: number) => Math.max(web ? 0 : 104, Math.ceil((width * 13) / 12) + 24);
  return {
    kind: room(textWidth(rows.map((r) => t(`addr.kind.${r.kind}`)), tagMetrics())),
    label: web ? Math.max(88, Math.min(112, fitWidth(rows.map((r) => r.label ?? ''), { drawn }))) : 88,
    state: room(textWidth(rows.map((r) => stateWords(t, r)), statusPillMetrics(true))),
    lands: Math.max(web ? 140 : 150, fitWidth([...(web ? [] : [t('col.ownStorage')]), ...rows.map((r) => storageWords(t, r))], { drawn })),
  };
}
/** The moment behind it: until when a mailbox being deleted can be restored, or when an address stops working. */
function stateTip(t: T, r: AddressRow): string | undefined {
  if (r.state === 'deleting') return r.mailbox?.restorable && r.mailbox.restoreUntil ? t('box.restoreUntil', { when: when(r.mailbox.restoreUntil) }) : undefined;
  return (r.state === 'active' || r.state === 'paused') && r.entry?.expiresAt ? t('addr.stopsOn', { when: when(r.entry.expiresAt) }) : undefined;
}

/** An amount as one piece on the web: words that wrap never break between its number and its unit. */
const amount = (bytes: number): string => (hostEnv().browserPage === true ? formatBinaryBytes(bytes).replaceAll(' ', '\u00a0') : formatBinaryBytes(bytes));
/** A mailbox's storage in words ("182 MB of 2.1 GB"); '' for an alias or a throwaway, which have none of their own. */
function storageWords(t: T, { mailbox: m }: AddressRow): string {
  if (!m) return '';
  if (m.storageUsed === null) return m.storageMax > 0 ? t('usage.upTo', { max: amount(m.storageMax) }) : t('usage.unknown');
  return m.storageMax > 0 ? t('usage.of', { used: amount(m.storageUsed), max: amount(m.storageMax) }) : amount(m.storageUsed);
}

/** What a create drawer held when its Show all realms was pressed: the realm switch mounts the page again, and the
 *  drawer its ?new= opens again starts from these fields. Dropped when a create drawer closes. */
let carried: { kind: string; fields: Readonly<Record<string, string>> } | null = null;
const carry = (kind: string, fields: Readonly<Record<string, string>>) => {
  carried = { kind, fields };
};
/** The fields carried to this drawer kind, read once as it mounts. */
function useCarried(kind: string): Readonly<Record<string, string | undefined>> {
  const [fields] = useState(() => (carried?.kind === kind ? carried.fields : {}));
  useEffect(() => {
    if (carried?.kind === kind) carried = null;
  }, [kind]);
  return fields;
}

/** The list in a card with its title, as the mailboxes above it have one; without a title it is the page's one section. */
function Titled({ title, note, tools, children }: { title: string | undefined; note: ReactNode; tools: ReactNode; children: ReactNode }) {
  const t = useStrings(strings);
  if (title !== undefined) return <Area id="mail-addresses" title={title} note={note} tools={tools} flush><CardScope>{children}</CardScope></Area>;
  return <AnatomySection id="mail-addresses" title={t('addr.listTitle')} state={{ kind: 'ready' }} flush>{children}</AnatomySection>;
}

/** Manage this realm’s mailboxes, aliases, throwaways and subdomain. */
export function Addresses() {
  const context = useSectionSlot();
  const t = useStrings(strings);
  const tl = useStrings(lanes);
  const purpose = usePurpose(t('addr.subtitle'));
  const go = useGo();
  const ctx = useMailCtx();
  const allRealms = useShellData().realmId === 'all';
  const addrs = useAllPages<Address, undefined>('addresses', undefined);
  const [newKind, openNew, closeParam] = useDrawerParam('new');
  // A create drawer closed by the person: what it carried to All realms goes too.
  const closeNew = useCallback(() => {
    carried = null;
    closeParam();
  }, [closeParam]);
  const [retireId, askRetire, closeRetire] = useDrawerParam('retire');
  const [removeId, askRemove, closeRemove] = useDrawerParam('remove');
  const [labelId, askLabel, closeLabel] = useDrawerParam('label');
  const [programId, openProgram, closeProgram] = useDrawerParam('program');
  const setAddr = useWrite<{ id: string; state?: 'active' | 'paused'; note?: string | null }>('addressSet');
  const burnW = useWrite<{ id: string; mailbox: string }>('addressBurn');
  const removeW = useWrite<{ id: string }>('mailboxRemove');
  const restoreBox = useRestoreMailbox();
  const exportW = useWrite<{ mb: string }>('exportStart');
  const rows = useMemo(() => (ctx.mailboxes && addrs.data ? addressRows(ctx.mailboxes, addrs.data) : undefined), [ctx.mailboxes, addrs.data]);
  const drawn = useDrawnType();
  const web = hostEnv().browserPage === true;
  const least = useMemo(() => leastWidths(t, rows ?? [], drawn, web), [t, rows, drawn, web]);
  const columns = useMemo(() => {
    // Only aliases and throwaways have a separate delivery address.
    const landsOn = (r: AddressRow): string => (r.kind === 'mailbox' ? '' : ctx.mailboxes?.find((m) => m.id === r.mailboxId)?.address ?? '');
    const mailboxOf = (r: AddressRow): string => (r.kind === 'mailbox' ? r.address : landsOn(r));
    return [
      // A throwaway is the longest address (two words, a number, the subdomain): the column keeps room for a whole one,
      // so a narrower table drops Created, then Label, before it cuts the address.
      // A mailbox opens its settings: its address is a link at rest (an alias or a throwaway opens nothing, plain text).
      col.accessor('address', {
        header: t('col.address'), meta: { pinned: true, listWraps: true, minWidth: 290 },
        cell: (c) => { const r = c.row.original; return r.kind === 'mailbox' && r.mailbox ? <Link href={`/mail/addresses/${encodeURIComponent(r.mailbox.id)}`} variant="nav">{r.address}</Link> : web ? <Breakable text={r.address} email /> /* a phone's row: two lines, never cut */ : r.address; },
      }),
      col.accessor('kind', {
        header: t('col.kind'), meta: { size: 'fit', minWidth: least.kind, priority: 1, list: 'meta', fitMetrics: tagMetrics(), fitText: (r) => t(`addr.kind.${r.kind}`) }, cell: (c) => <Tag>{t(`addr.kind.${c.getValue()}`)}</Tag>,
        sortingFn: (a, b) => KIND_RANK[a.original.kind] - KIND_RANK[b.original.kind] || compareNatural(a.original.address, b.original.address),
      }),
      // Where its mail ends up: an alias's or a throwaway's mailbox; a mailbox's own storage, with how full it is.
      // Sorted by mailbox: each one first, then the addresses that deliver to it.
      col.accessor(mailboxOf, {
        id: 'lands', header: t('col.lands'),
        // The web's column asks for the whole address on one line. In a terminal too narrow for it, it goes on two lines, never
        // cut: the space tells the kit where it may break.
        meta: { size: 'fit', minWidth: least.lands, priority: 2, list: false, wraps: true, fitText: (r) => (r.kind === 'mailbox' ? storageWords(t, r) : web ? landsOn(r) : landsOn(r).replace('@', ' @')) },
        sortingFn: (a, b) => compareNatural(mailboxOf(a.original), mailboxOf(b.original)) || KIND_RANK[a.original.kind] - KIND_RANK[b.original.kind] || compareNatural(a.original.address, b.original.address),
        cell: ({ row: { original: r } }) => {
          if (!r.mailbox) return landsOn(r) ? <Breakable text={landsOn(r)} email /> : null;
          return <CellLines>{t('col.ownStorage')}<RowNote>{storageWords(t, r)}</RowNote></CellLines>;
        },
      }),
      // A list row keeps the two apart: the mailbox an address delivers to with its label, one text on the web
      // (too long for a line, it breaks before the @), a mailbox's storage as it is.
      col.display({
        id: 'landsShort', header: t('col.lands'), meta: { table: false, list: 'meta', listLabel: !web, listWraps: true },
        cell: ({ row }) => {
          const to = landsOn(row.original);
          return !to ? null : web ? <RowNote>{t('col.lands')} <Breakable text={to} email /></RowNote> : softBreaks(to);
        },
      }),
      col.accessor((r) => r.label ?? '', {
        id: 'label', header: t('col.label'),
        meta: { size: 'fit', minWidth: least.label, maxWidth: 160, priority: 2, list: 'meta', fitText: (r) => r.label ?? '' },
        cell: (c) => c.getValue() || null,
      }),
      col.accessor((r) => r.createdAt ?? 0, { id: 'created', header: t('col.created'), meta: { width: '120px', priority: 4 }, cell: (c) => (c.getValue() ? formatDate(c.getValue()) : '') }),
      col.accessor('state', {
        // Kept with the kind (priority 1): a paused alias or a mailbox being deleted must read at a glance.
        // As wide as its longest words in every language ("Being deleted", "Until Dec 25, 2026"): never cut.
        header: t('col.state'), meta: { size: 'fit', minWidth: least.state, priority: 1, list: false, fitMetrics: statusPillMetrics(true), fitText: (r) => stateWords(t, r) },
        cell: (c) => <StatusPill tone={stateTone(c.row.original)} dot tip={stateTip(t, c.row.original)}>{stateWords(t, c.row.original)}</StatusPill>,
      }),
      // A list row has the state beside the address, so there it stays the short word and the last day stands on line 2:
      // a dated state took the room of the address, which then broke inside a word.
      col.display({
        id: 'stateShort', meta: { table: false, list: 'status', statusOf: 'state' },
        cell: ({ row: { original: r } }) => <StatusPill tone={stateTone(r)} dot tip={stateTip(t, r)}>{t(`addr.state.${r.state}` as never)}</StatusPill>,
      }),
      col.display({ id: 'until', meta: { table: false, list: 'meta', listWraps: true }, cell:({ row }) => untilWords(t, row.original) || null }),
      col.display({ id: 'storage', meta: { table: false, list: 'meta' }, cell: ({ row }) => storageWords(t, row.original) || null }),
    ];
  }, [t, ctx.mailboxes, least, web]);
  // On the web the mailboxes, a handful, stand as rows of their own above the table of what delivers to them; many of
  // them are searched, so they stay in the table.
  const boxRows = web && rows ? rows.filter((r) => r.kind === 'mailbox') : [];
  // What asks about mailboxes too (a filter by their kind or a state, a chosen order, a search) is answered by one table that
  // holds them.
  const [kindAsked] = useSearchParam('kind');
  const [stateAsked] = useSearchParam('state');
  const [sortAsked] = useSearchParam('sort');
  const [searched, setSearched] = useState(false);
  // `few`: the table keeps its frame and its buttons while such a filter comes and goes, so it is never made anew under the hand.
  const few = boxRows.length > 0 && boxRows.length <= 8;
  const split = few && !searched && !sortAsked && !stateAsked && !kindAsked?.split(',').includes('mailbox');
  const others = useMemo(() => (split ? rows?.filter((r) => r.kind !== 'mailbox') : rows), [split, rows]);
  const view = useDataView<AddressRow>({
    rows: others,
    columns,
    getRowId: (r) => r.id,
    // The mailbox an alias or throwaway delivers to is searched too (its Delivers to column).
    search: (r) => [r.address, r.label ?? '', r.kind === 'mailbox' ? '' : (ctx.mailboxes?.find((m) => m.id === r.mailboxId)?.address ?? '')],
    filters: [
      { id: 'kind', label: t('filter.kind'), value: (r) => r.kind, options: (split ? ['alias', 'throwaway'] as const : ['mailbox', 'alias', 'throwaway'] as const).map((k) => ({ value: k, label: t(`addr.kind.${k}`) })) },
      { id: 'state', label: t('filter.state'), value: (r) => r.state, options: (['active', 'paused', 'deleting', 'expired'] as const).map((s) => ({ value: s, label: t(`addr.state.${s}`) })) },
    ],
    // Mailboxes first, then aliases, then throwaways (each by address).
    sort: 'kind',
    pageSize: 8,
    more: true,
    isLoading: rows === undefined && !addrs.error,
    error: addrs.error ?? ctx.mailboxesError ?? undefined,
  });
  // The search text lives in the view, never in the address.
  const asksText = view.query.q.trim() !== '';
  useEffect(() => { setSearched(asksText); }, [asksText]);
  const readAgain = () => { void addrs.refetch(); void ctx.refetchMailboxes(); };
  const manage = ctx.canManage;
  // Why a change is off: the account's pause first (the person's sign-in is fine), then the key.
  const mOff = manageOff(t, ctx);
  const owns = (r: AddressRow) => ctx.mailboxes?.find((m) => m.id === r.mailboxId)?.role === 'owner';
  const burn = manage && !newKind ? rows?.find((r) => r.id === retireId && r.entry && r.kind !== 'mailbox' && owns(r)) ?? null : null;
  const labelled = manage && !newKind && !retireId ? rows?.find((r) => r.id === labelId && r.entry && r.kind !== 'mailbox' && owns(r)) ?? null : null;
  const remove = manage && !newKind && !retireId
    ? rows?.find((r) => r.mailbox?.id === removeId && r.kind === 'mailbox' && r.mailbox?.state !== 'deleting' && owns(r))?.mailbox ?? null
    : null;
  const program = !newKind && !retireId && !removeId && !labelId ? ctx.mailboxes?.find((m) => m.id === programId && m.state !== 'deleting') : undefined;
  const actions = (r: AddressRow): readonly RowActionEntry[] => {
    // Only the mailbox's owner changes its addresses; a shared mailbox's member reads them.
    const own = owns(r);
    const offOwn = !own ? t('addr.notOwner') : undefined;
    const out: RowActionEntry[] = [
      { id: 'copy', label: t('addr.copy'), icon: 'copy', copy: r.address, onAction: () => undefined },
    ];
    if (r.kind === 'mailbox' && r.mailbox) {
      const m = r.mailbox;
      // The row's own open: only a mailbox row opens (its settings), so only it looks and acts openable.
      out.push({ id: 'open', label: t('addr.settings'), icon: 'settings', rowOpen: true, onAction: () => go(`/mail/addresses/${encodeURIComponent(m.id)}`) });
      // This page lists no exports (they are in the mailbox's Storage and data settings): a started one says where it
      // will be, with the way there.
      const data = `/mail/addresses/${encodeURIComponent(m.id)}?section=data`;
      const exportIt: RowActionEntry = {
        id: 'export', label: t('export.start'), icon: 'download', isDisabled: !ctx.canRead || !own, disabledReason: offOwn ?? t('tok.read'),
        onAction: async () => {
          const r = await exportW.run({ mb: m.id });
          if (!tell(t, t('export.failed'), r, () => exportW.check())) return;
          showToast({ title: t('export.started', { address: m.address ?? '' }), body: t('export.startedBody'), tone: 'ok', id: 'mail-export-started', action: { ...(r.from ? { from: r.from } : {}), label: t('export.openData'), onAction: () => go(data) } });
        },
      };
      if (m.state === 'deleting') {
        const restoreOff = offOwn ?? (m.restorable === false ? t('addr.restoreGone') : !manage ? mOff : undefined);
        out.push({ id: 'restore', label: t('addr.restore'), icon: 'reload', isDisabled: restoreOff !== undefined, disabledReason: restoreOff, onAction: async () => void await restoreBox.restore(m.id) });
        out.push(exportIt);
      } else {
        // Export comes first: a deleted mailbox's email is erased once the restore window ends.
        out.push(exportIt);
        out.push({ id: 'program', label: t('own.open'), icon: 'file-code', isDisabled: !ctx.canRead, disabledReason: t('tok.read'), onAction: () => openProgram(m.id) });
        out.push({ id: 'delete', label: t('addr.delete'), icon: 'trash', tone: 'danger', opens: true, isDisabled: !manage || !own, disabledReason: offOwn ?? mOff, onAction: () => askRemove(m.id) });
      }
    } else if (r.entry) {
      const a = r.entry;
      out.push({ id: 'label', label: tl('label.title'), icon: 'pen', opens: true, isDisabled: !manage || !own, disabledReason: offOwn ?? mOff, onAction: () => askLabel(r.id) });
      if (a.state === 'active' || a.state === 'paused')
        out.push({
          id: 'pause', label: t(a.state === 'active' ? 'addr.pause' : 'addr.resume'), icon: a.state === 'active' ? 'pause' : 'play', isDisabled: !manage || !own, disabledReason: offOwn ?? mOff,
          onAction: async () => void tell(t, t('addr.setFailed'), await setAddr.run({ id: a.id, state: a.state === 'active' ? 'paused' : 'active' }), () => setAddr.check()),
        });
      out.push({ id: 'burn', label: t('addr.burn'), icon: 'trash', tone: 'danger', opens: true, isDisabled: !manage || !own, disabledReason: offOwn ?? mOff, onAction: () => askRetire(r.id) });
    }
    return out;
  };
  const u = ctx.usage;
  const phone = useIsPhone();
  /** What a mailbox sent today (nothing for one that cannot send, and while it is not known) and the space it uses. */
  const sentOf = (r: AddressRow) => {
    const m = u?.mailboxes.find((x) => x.id === r.mailbox?.id);
    return m && m.sendsMax > 0 ? tl('addr.sentToday', { n: formatNumber(m.sendsToday) }) : '';
  };
  const figuresOf = (r: AddressRow) => [sentOf(r), storageWords(t, r)].filter(Boolean).join(' · ');
  // Account storage: the API sends no account-wide count, so it is the sum of the mailboxes when every one reported
  // it and all of them are seen (never on a realm view or a key limited to one realm). Storage limits are set in MiB.
  const seesAll = allRealms && !ctx.realmLimited;
  const boxes = ctx.mailboxes ?? [];
  const storedMb = seesAll && ctx.mailboxesComplete && boxes.length > 0 && boxes.every((m) => m.storageUsed !== null)
    ? boxes.reduce((n, m) => n + (m.storageUsed ?? 0), 0) / (1024 * 1024)
    : undefined;
  const stat = (k: 'max_mailboxes' | 'max_aliases' | 'max_throwaways' | 'storage_per_account_mb'): Stat => {
    const it = u?.items.get(k);
    const used = k === 'storage_per_account_mb' ? (it?.used ?? storedMb) : it?.used;
    const max = it?.effectiveMax ?? it?.max;
    const unit = k === 'storage_per_account_mb' ? (n: number) => formatBinaryBytes(n * 1024 * 1024) : (n: number) => formatNumber(n);
    const st = limitState(it);
    // The number alone in the value slot, its ceiling as the muted detail ("61", "of 300"). An uncounted use shows its
    // ceiling as the figure, and the label says it is a limit (account storage: "Storage limit"), so the figure is never
    // read as a use and never carries words that a narrow tile would cut. On one realm's view the detail says where the
    // account total is. No ceiling at all: that there is none, never a bare dash.
    const limitOnly = used === undefined && max !== undefined;
    return {
      label: limitOnly && k === 'storage_per_account_mb' ? t('usage.label.storageLimit') : t(`usage.label.${k}`),
      value: used !== undefined ? unit(used) : max !== undefined ? unit(max) : it === undefined ? t('usage.unknown') : t('usage.unlimited'),
      ...(max !== undefined ? { detail: !limitOnly ? t('usage.ofMax', { max: unit(max) }) : k === 'storage_per_account_mb' && !seesAll ? t('usage.inAllRealms') : t('usage.limitWord') } : {}),
      ...(st === 'full' ? { status: 'danger' as const, statusLabel: t('usage.atLimit') } : st === 'near' ? { status: 'warn' as const, statusLabel: t('usage.nearLimit') } : {}),
    };
  };
  // On the web this head carries the account's use too (its page has no place in the menu of its own): what was sent and
  // called today, with the way to all limits. A count the server did not send, or a part the plan leaves out, stands there.
  const today = (k: 'sends_per_account_per_day' | 'hook_calls_per_day'): Stat[] => {
    const it = u?.items.get(k);
    const max = it?.effectiveMax ?? it?.max ?? 0;
    if (it?.used === undefined || !(max > 0)) return [];
    const st = limitState(it);
    return [{
      label: t(`usage.label.${k}`), value: formatNumber(it.used), detail: t('usage.ofMax', { max: formatNumber(max) }),
      ...(st === 'full' ? { status: 'danger' as const, statusLabel: t('usage.atLimit') } : st === 'near' ? { status: 'warn' as const, statusLabel: t('usage.nearLimit') } : {}),
    }];
  };
  /** How much of it is used, where both numbers are known; and the place that shows what is counted. */
  const usedPart = (k: 'sends_per_account_per_day' | 'max_mailboxes' | 'storage_per_account_mb' | 'hook_calls_per_day', used = u?.items.get(k)?.used) => {
    const it = u?.items.get(k), max = it?.effectiveMax ?? it?.max ?? 0;
    return used !== undefined && max > 0 ? { share: (used / max) * 100 } : {};
  };
  const space = u?.items.get('storage_per_account_mb')?.used ?? storedMb;
  const boxMax = u?.items.get('max_mailboxes')?.effectiveMax ?? u?.items.get('max_mailboxes')?.max;
  const onWeb: (Stat & { words: string; share?: number; href?: string })[] = [
    ...today('sends_per_account_per_day').map((x) => ({ ...x, ...usedPart('sends_per_account_per_day'), words: t('usage.count.sends_per_account_per_day'), href: '/mail?box=sent' })),
    { ...stat('max_mailboxes'), ...usedPart('max_mailboxes'), words: t('usage.count.max_mailboxes', { count: boxMax ?? 0 }) },
    // Without the sum the limit stands alone: "10 GB storage for the whole account".
    { ...stat('storage_per_account_mb'), ...(space === undefined ? { detail: undefined } : usedPart('storage_per_account_mb', space)), words: tl(space === undefined ? 'usage.spaceLimit' : 'usage.spaceUsed'), href: links.usage },
    ...today('hook_calls_per_day').map((x) => ({ ...x, ...usedPart('hook_calls_per_day'), words: t('usage.count.hook_calls_per_day'), href: '/mail/hooks' })),
  ];
  // A phone keeps two, so the first mailbox stands high: what is close to its limit first. Usage and limits has the rest.
  const webFigures = phone ? [...onWeb].sort((a, b) => Number(b.status !== undefined) - Number(a.status !== undefined)).slice(0, 2) : onWeb;
  const gauges = webFigures.map((x) => ({ id: x.words, value: x.value, of: x.detail, label: x.words, share: x.share, href: x.href, warns: x.statusLabel, says: [x.value, x.detail, x.words].filter(Boolean).join(' ') }));
  const figures = [stat('max_mailboxes'), stat('max_aliases'), stat('max_throwaways'), stat('storage_per_account_mb')];
  // Aliases and throwaways are counted where they are listed.
  const counts = (
    <span className={own.counts}>
      {(['max_aliases', 'max_throwaways'] as const).map((k) => { const x = stat(k); return <span key={k}>{x.label} <b>{x.value}</b> {x.detail}</span>; })}
    </span>
  );
  const mbOff = !manage ? mOff : limitReason(t, u, 'max_mailboxes');
  const aliasOff = !manage ? mOff : limitReason(t, u, 'max_aliases');
  const throwawayOff = !manage ? mOff : limitReason(t, u, 'max_throwaways');
  const noneYet = rows !== undefined && rows.length === 0;
  // No mailbox in this realm while the account has some in others: said as such, with the way to see them.
  const elsewhere = noneYet && boxesElsewhere(ctx, allRealms);
  // Email not offered to this account yet (mailNotYet): the calm sentence under the title, with nothing to press (no
  // tiles, no create, no subdomain to choose: every one of them would only be refused).
  if (mailNotYet(ctx))
    return (
      <LeadPage header={{ context, sign: 'mail', title: t('tab.addresses') }}>
        <NotYetState />
      </LeadPage>
    );
  return (
    <>
      <LeadPage
        stats={web
          ? (
            <div className={own.figures}>
              <Gauges label={t('tab.addresses')} items={gauges} />
              {/* Beside all four it would take their room: there the storage box and the menu lead to the same place. */}
              {phone && <Link href={links.usage} variant="nav">{tl('usage.title')}</Link>}
            </div>
          )
          : <StatStrip label={t('tab.addresses')} items={figures} />}
        header={{
          context, sign: 'mail', title: t('tab.addresses'),
          ...purpose,
          // Without a mailbox, the empty state offers the only available action.
          // On the web it is the head's own button, which a phone keeps in sight.
          primary: noneYet || !web ? undefined : { label: t('addr.newMailbox'), icon: 'plus' as const, isDisabled: mbOff !== undefined, disabledReason: mbOff, onPress: () => openNew('mailbox') },
          actions: noneYet || few ? undefined : (
            <ActionBar
              label={t('tab.addresses')}
              primary={web ? undefined : { id: 'mailbox', label: t('addr.newMailbox'), icon: 'plus', opens: 'dialog', disabledReason: mbOff, onPress: () => openNew('mailbox') }}
              secondary={[
                { id: 'alias', label: t('addr.newAlias'), icon: 'plus', opens: 'dialog', disabledReason: aliasOff, onPress: () => openNew('alias') },
                { id: 'throwaway', label: t('addr.newThrowaway'), icon: 'plus', opens: 'dialog', disabledReason: throwawayOff, onPress: () => openNew('throwaway') },
              ]}
            />
          ),
        }}
        notice={
          <>
            <HeldWrites write={burnW} text={t('held.burn')} overlay="mail-burn-held" />
            <HeldWrites write={removeW} text={t('held.remove')} overlay="mail-remove-held" />
            <HeldWrites write={restoreBox.write} text={t('held.restore')} overlay="mail-restore-held" />
            <HeldWrites write={setAddr} text={t('held.setting')} overlay="mail-addrset-held" />
            <HeldWrites write={exportW} text={t('held.create')} overlay="mail-export-held" />
            <StoppedBand />
            <LimitBand usage={u} k="max_mailboxes" />
            <LimitBand usage={u} k="max_aliases" />
            <LimitBand usage={u} k="max_throwaways" />
            <SubdomainBand onClaim={() => openNew('subdomain')} />
            {addrs.capped === true || (ctx.mailboxes !== undefined && !ctx.mailboxesComplete) ? <Band tone="neutral" icon="info">{t('list.capped', { count: rows?.length ?? 0 })}</Band> : null}
          </>
        }
      >
        {split && (
          <Area title={tl('addr.boxes')}>
            <div className={own.boxes}><Rows label={tl('addr.boxes')}>
              {boxRows.map((r) => (
                <ThingRow key={r.id} sign="mail" name={r.address} href={r.mailbox ? `/mail/addresses/${encodeURIComponent(r.mailbox.id)}` : undefined}
                  hint={r.createdAt ? tl('addr.createdOn', { when: formatDate(r.createdAt) }) : undefined}
                  // One being deleted says until when it can come back, also to a member who can't open its settings.
                  line={<>{r.state === 'deleting' && stateTip(t, r) ? <span>{stateTip(t, r)}</span> : <span className={own.atEnd}>{r.label}</span>}<span className={own.under}>{figuresOf(r)}</span></>}
                  state={{ tone: r.state === 'active' ? 'on' : r.state === 'deleting' ? 'wait' : 'off', label: stateWords(t, r) }}
                  end={<span className={own.atEnd}><span className={own.use}><span>{sentOf(r)}</span><span>{r.mailbox && r.mailbox.storageUsed !== null && r.mailbox.storageMax > 0 ? <Bar share={(r.mailbox.storageUsed / r.mailbox.storageMax) * 100} says={`${t('col.ownStorage')}: ${storageWords(t, r)}`} /> : null}</span><span>{storageWords(t, r)}</span></span></span>}
                  actions={<ActionMenu size="sm" label={tl('dest.more', { address: r.address })} about={{ name: r.address, sign: 'mail' }} items={actions(r).filter((a) => a === '-' || !a.rowOpen)} />} />
              ))}
            </Rows></div>
          </Area>
        )}
        {web && !few && rows !== undefined && !noneYet && counts}
        {/* The section gives the list its empty and loading states; flush, so the table is not boxed twice. */}
        <Titled title={split ? tl('addr.others') : few ? t('addr.listTitle') : undefined} note={counts} tools={
          <>
            <Button size="sm" variant="secondary" chip={false} icon="plus" isDisabled={aliasOff !== undefined} disabledReason={aliasOff} onPress={() => openNew('alias')}>{t('addr.newAlias')}</Button>
            <Button size="sm" variant="secondary" chip={false} icon="plus" isDisabled={throwawayOff !== undefined} disabledReason={throwawayOff} onPress={() => openNew('throwaway')}>{t('addr.newThrowaway')}</Button>
          </>
        }>        <DataTable
          fill={false}
          label={t('tab.addresses')}
          search={tl('addr.search')}
          columns={columns}
          view={view}
          onRetry={readAgain}
          onRefresh={readAgain}
          noMatch={t('addr.noMatch')}
          countLabel={(n) => t('addr.count', { count: n })}
          actions={actions}
          // Only a mailbox row opens (its Settings action is the row's open); the others open nothing.
          onRowAction={false}
          storageKey="mail-addresses"
          empty={split ? <EmptyState size="sm" icon="mail" title={tl('addr.noOthers')} body={tl('addr.noOthersWhy')} /> :
            <EmptyState
              size="sm"
              icon="mail"
              picture={!elsewhere ? <Drawing art={artTray} /> : undefined}
              title={t(elsewhere ? 'empty.realm.title' : 'empty.addresses.title')}
              body={t(elsewhere ? 'empty.realm.body' : 'empty.addresses.body')}
              action={<Button variant="primary" icon="plus" isDisabled={mbOff !== undefined} disabledReason={mbOff} onPress={() => openNew('mailbox')}>{t('empty.mail.action')}</Button>}
              secondary={elsewhere ? <ShowAllRealms /> : undefined}
            />
          }
        />
        </Titled>
        {/* The addresses first; the list shows eight, so the subdomain's settings stay in reach below it. */}
        <SubdomainSection onClaim={() => openNew('subdomain')} />
      </LeadPage>
      {newKind === 'mailbox' && <NewMailbox onClose={closeNew} />}
      {(newKind === 'alias' || newKind === 'throwaway') && <NewAddress key={newKind} kind={newKind} onClose={closeNew} />}
      {newKind === 'subdomain' && <SubdomainDrawer onClose={closeNew} />}
      {program && <OwnProgram m={program} onClose={closeProgram} />}
      {labelled && <LabelWindow key={labelled.id} row={labelled} write={setAddr} onClose={closeLabel} />}
      {/* Retiring an address or deleting a mailbox is a plain danger confirm: typing a name is kept for a Bot, a
          computer or the account (kit ConfirmDialog). */}
      <ConfirmDialog sign="mail"
        overlayId="mail-addresses-confirm-1"
        tone="danger"
        confirmIcon="trash"
        isOpen={burn !== null}
        onOpenChange={(o) => (o ? undefined : closeRetire())}
        title={t('addr.burnTitle', { address: burn?.address ?? '' })}
        body={t('addr.burnBody')}
        confirmLabel={t('addr.burn')}
        onConfirm={() => {
          const r = burn;
          closeRetire();
          if (r) void burnW.run({ id: r.id, mailbox: r.mailboxId }).then((x) => tell(t, t('addr.burnFailed'), x, () => burnW.check()));
        }}
      />
      <ConfirmDialog sign="mail"
        overlayId="mail-addresses-confirm-2"
        tone="danger"
        confirmIcon="trash"
        isOpen={remove !== null}
        onOpenChange={(o) => (o ? undefined : closeRemove())}
        title={t('addr.deleteTitle', { address: remove?.address ?? '' })}
        body={t('addr.deleteExport')}
        confirmLabel={t('addr.delete')}
        onConfirm={() => {
          const m = remove;
          closeRemove();
          if (m) void removeW.run({ id: m.id }).then((x) => tell(t, t('addr.deleteFailed'), x, () => removeW.check()));
        }}
      />
    </>
  );
}

/** The subdomain while it is not yours to set up here: read-only on a realm key, not in the plan, or not chosen yet. */
function SubdomainBand({ onClaim }: { onClaim: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const upgrade = useUpgrade();
  const granted = ctx.usage?.items.get('subdomain_granted')?.allowed !== false;
  // Email not offered yet: no subdomain to choose (the claim would only be refused).
  if (mailNotYet(ctx)) return null;
  if (ctx.realmLimited) {
    const sd = ctx.mailboxes?.find((m) => m.isDefault)?.subdomain;
    return sd ? <Band tone="neutral" icon="info">{t('subdomain.readOnly', { domain: sd.domainName })}</Band> : null;
  }
  const acc = ctx.account;
  // A subdomain already chosen has its own card below (kept after a plan change): no band about choosing one.
  if (!acc || acc.subdomain) return null;
  // The no-server plan, whose subdomain comes with a free server's plan: the way to the free server (never Get more,
  // which leads to paid plans; nothing to press where this load serves no Home).
  const sub = ctx.usage?.items.get('subdomain_granted');
  if (!granted && ctx.usage?.tier === 'no_server' && sub?.unlockedBy === 'free')
    return <Band tone="neutral" icon="info" actions={<FreeServerButton />}>{t('ent.subdomain_granted.off')}</Band>;
  if (!granted)
    return (
      <Band tone="neutral" icon="info" actions={upgrade ? <Button size="sm" variant="secondary" onPress={upgrade}>{t('usage.upgrade')}</Button> : undefined}>
        {upgrade ? t('ent.subdomain_granted.off') : `${t('ent.subdomain_granted.off')} ${t('ent.next')}`}
      </Band>
    );
  return (
    <Band tone="neutral" icon="mail" actions={<Button size="sm" variant="secondary" isDisabled={!ctx.canManage} disabledReason={manageOff(t, ctx)} onPress={onClaim}>{t('subdomain.choose')}</Button>}>
      {t('subdomain.none')}
    </Band>
  );
}

/** The claimed subdomain: its catch-all address to copy, catch-all on or off, the default mailbox, rename and remove. */
function SubdomainSection({ onClaim }: { onClaim: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const setW = useWrite<{ defaultMailbox?: string; catchAll?: boolean }>('accountSet');
  const removeW = useWrite<{ withMailboxes?: boolean; mailboxIds?: readonly string[] }>('subdomainRemove');
  const [removal, openRemoval, closeRemoval] = useDrawerParam('win');
  const removing = removal === 'mail-remove-subdomain';
  // The addresses the removal confirm was opened (or last refreshed) with; null while it is closed.
  const [asked, setAsked] = useState<readonly string[] | null>(null);
  const [changed, setChanged] = useState(false);
  // Refused once as in use while no mailbox of it was listed: the next confirm takes the hidden ones along.
  const [forceWith, setForceWith] = useState(false);
  // The mailboxes the API named as on the name when it refused (MAIL_DOMAIN_IN_USE): the next confirm sends these.
  const [apiIds, setApiIds] = useState<readonly string[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Back also closes the question. Its server refusal belongs to this opening alone.
  useEffect(() => {
    if (removing) return;
    setAsked(null);
    setChanged(false);
    setForceWith(false);
    setApiIds(null);
  }, [removing]);
  // The subdomain's mailboxes can sit in any realm: renaming or removing it is offered only where all of them show.
  const { realmId, setRealm } = useShellData();
  const allRealms = realmId === 'all';
  const acc = ctx.account;
  const sd = acc?.subdomain;
  // The mailbox made here is picked, and a pick saves at once.
  const adding = useNewMailbox((made) => void setW.run({ defaultMailbox: made }).then((r) => tell(t, t('subdomain.setFailed'), r, () => setW.check())), ctx.canManage);
  if (ctx.realmLimited || !acc || !sd) return null;
  const onBoxes = ctx.mailboxes && ctx.mailboxesComplete ? mailboxesOn(ctx.mailboxes, sd.domainName) : undefined;
  const onIt = onBoxes?.map((m) => m.address ?? '');
  const shownIds = (onBoxes ?? []).map((m) => m.id);
  const wait = acc.subdomainChangedAt !== null && Date.now() - acc.subdomainChangedAt < 30 * 86_400_000 ? acc.subdomainChangedAt + 30 * 86_400_000 : null;
  const subOff = manageOff(t, ctx) ?? (!allRealms ? t('subdomain.allRealmsOnly') : undefined);
  const held = removeW.held.length > 0 ? t('held.setting') : undefined;
  const rename = { id: 'rename', label: t('subdomain.rename'), onPress: onClaim, opens: 'dialog' as const, disabledReason: wait !== null ? t('subdomain.wait', { date: when(wait) }) : subOff ?? held };
  // Accept any name on the subdomain is the account's own setting on every plan (the API never gates it; the plan's
  // catch-all is the custom-domain one, on Domains).
  // Every name before @ reaches a mailbox only with Accept any name on and a mailbox to deliver to.
  const anyName = acc.catchAll && acc.defaultMailboxId !== null;
  // The default mailbox's choices: the person's own live mailboxes in this view. The saved one can be another realm's
  // (said, so the empty picker is not read as none); with none of their own at all, the picker is off with the way to make one.
  const owned = (ctx.mailboxes ?? []).filter((m) => m.role === 'owner' && m.state === 'active');
  const defElsewhere = !allRealms && ctx.mailboxes !== undefined && acc.defaultMailboxId !== null && !owned.some((m) => m.id === acc.defaultMailboxId);
  const noBox = ctx.mailboxes !== undefined && owned.length === 0 && !defElsewhere;
  const defHelp = defElsewhere ? t('subdomain.defaultElsewhere')
    : noBox ? (ctx.canManage ? <Link href={links.newMailbox}>{t('compose.noBoxYet')}</Link> : undefined)
    : ctx.canManage && owned.some((m) => typeof m.projectId === 'string') ? t('subdomain.defaultOtp') : undefined;
  const baseBody = onIt && onIt.length > 0 ? t('subdomain.removeBodyWith', { count: onIt.length }) : t('subdomain.removeBody');
  // Named by the API but not listed here (being deleted): said as such in the confirm.
  const unlisted = forceWith && (apiIds === null || apiIds.some((id) => !shownIds.includes(id)));
  const fullBody = unlisted ? t('remove.hiddenToo', { text: baseBody }) : baseBody;
  const canRemove = subOff === undefined;
  if (removing && canRemove && asked === null && onIt !== undefined) setAsked(onIt);
  const confirmRemove = async () => {
    // The set shown must be the set now: a mailbox that came or went since the confirm opened is shown again first.
    if (onIt === undefined) return;
    if (asked === null || !sameSet(asked, onIt)) {
      setAsked(onIt);
      setChanged(true);
      return;
    }
    // The mailboxes confirmed go along by id: the API removes the name only when they are still the ones on it.
    // An empty confirmed list sends no ids (nothing to compare): mailboxes go along only with a list to compare.
    const ids = apiIds ?? shownIds;
    const r = await removeW.run({ withMailboxes: ids.length > 0 || (forceWith && apiIds === null), mailboxIds: ids });
    if (r.outcome === 'failed' && r.code === 'MAIL_DOMAIN_IN_USE') {
      // The name's mailboxes are not the ones shown (one came, went, or is not listed here): read them again and ask
      // once more; that confirm sends the ones the API named.
      setRefreshing(true);
      setAsked([]);
      setChanged(true);
      setApiIds(r.refusalData?.mailbox_ids ?? null);
      try { await ctx.refetchMailboxes(); } finally { setRefreshing(false); }
      setForceWith(true);
      return;
    }
    setForceWith(false);
    setApiIds(null);
    closeRemoval();
    tell(t, t('subdomain.setFailed'), r, () => removeW.check());
  };
  return (
    // Folded in a terminal (one scroll area there: the list's); the web's card as it is.
    <SubdomainFold title={t('subdomain.title')} domain={sd.domainName}>
    <AnatomySection
      id="mail-subdomain"
      title={t('subdomain.title')}
      // In one realm's view Change name and Remove are off, and in All realms a recent change holds the next one: the card
      // says why at rest (a phone has no hover).
      description={ctx.canManage && !allRealms ? t('subdomain.allRealmsOnly') : ctx.canManage && wait !== null ? t('subdomain.wait', { date: when(wait) }) : undefined}
      state={{ kind: 'ready' }}
      actions={{
        // One action in the header when switching realms is needed; Change name and Remove stay in the frameless ⋯ menu.
        ...(ctx.canManage && !allRealms && setRealm
          ? { secondary: [{ id: 'allRealms', label: t('realm.showAll'), icon: 'realm' as const, onPress: () => setRealm('all') }] }
          : {}),
        menu: [
          { id: 'rename', label: t('subdomain.rename'), icon: 'pen', opens: true, onAction: onClaim, isDisabled: rename.disabledReason !== undefined, disabledReason: rename.disabledReason },
          { id: 'remove', label: t('subdomain.remove'), icon: 'trash', tone: 'danger', opens: true, onAction: () => openRemoval('mail-remove-subdomain'), isDisabled: subOff !== undefined || held !== undefined || onIt === undefined, disabledReason: subOff ?? held ?? t('mailboxes.reading') },
        ],
      }}
      notices={[
        <HeldWrites key="set" write={setW} text={t('held.setting')} />,
        <HeldWrites key="remove" write={removeW} text={t('held.subdomainRemove')} />,
      ]}
    >
      {/* "Any name reaches you" only while it is true: with Accept any name off, mail to a name not created here bounces
          (the switch then says that only created names receive), and the card names the subdomain itself. */}
      {anyName ? <CopyField label={t('subdomain.addr')} value={`anything@${sd.domainName}`} description={t('subdomain.any')} /> : <CopyField label={t('subdomain.domainLabel')} value={sd.domainName} plain />}
      <SettingGroup variant="field">
        <SettingSwitch
          label={t('subdomain.catchAll')}
          help={anyName ? undefined : acc.catchAll ? t('subdomain.needDefault') : t('subdomain.onlyMade')}
          isSelected={acc.catchAll}
          isDisabled={!ctx.canManage || setW.running}
          onChange={async (on) => void tell(t, t('subdomain.setFailed'), await setW.run({ catchAll: on }), () => setW.check())}
        />
        {/* Mail pointed at a mailbox shared with a project asks for the authenticator code: said while one can be chosen. */}
        <SettingRow label={t('subdomain.default')} help={defHelp}>
          <Select
            letters={false}
            aria-label={t('subdomain.default')}
            value={acc.defaultMailboxId ?? undefined}
            isDisabled={!ctx.canManage || noBox || owned.length === 0 || setW.running}
            onChange={async (v: string) => void tell(t, t('subdomain.setFailed'), await setW.run({ defaultMailbox: v }), () => setW.check())}
            options={owned.map((m) => ({ value: m.id, label: m.address ?? '' }))}
            add={adding.add}
          />
        </SettingRow>
      </SettingGroup>
      <ConfirmDialog sign="mail"
        overlayId="mail-addresses-confirm-3"
        tone="danger"
        confirmIcon="trash"
        isOpen={removing && canRemove && asked !== null}
        onOpenChange={(o) => { if (!o) closeRemoval(); }}
        title={t('subdomain.removeTitle', { domain: sd.domainName })}
        body={changed ? t('remove.changedThen', { text: fullBody }) : fullBody}
        consequences={onIt ?? []}
        confirmLabel={t('subdomain.remove')}
        busy={removeW.running || refreshing}
        confirmDisabled={onIt === undefined || refreshing || removeW.held.length > 0}
        confirmDisabledReason={removeW.held.length > 0 ? t('held.subdomainRemove') : t('mailboxes.reading')}
        onConfirm={() => void confirmRemove()}
      />
      <Beside panel={adding.panel} />
    </AnatomySection>
    </SubdomainFold>
  );
}

/** The live verdict for a name, once typing pauses (a read only; the create stays the authority). */
function useNameVerdict(local: string, domain: string, pd?: string, did?: string): NameVerdict | null {
  const [ask, setAsk] = useState(local);
  useEffect(() => {
    const h = setTimeout(() => setAsk(local), 400);
    return () => clearTimeout(h);
  }, [local]);
  const ok = ask !== '' && localPartProblem(ask) === null;
  const q = source.useQuery<NameVerdict, { local: string; domain: string; pd?: string; did?: string }>('addressCheck', { local: ask, domain, pd, did }, { enabled: ok });
  return ok && ask === local ? (q.data ?? null) : null;
}
/** A create refused because the API's rule for new names does not take the name (MAIL_INVALID on local_part): the
 *  whole rule in words. The Hub's own check lets such a name through only when the two rules differ, so it can't tell
 *  which part failed. Any other field keeps the kit's words. */
function nameRule(t: T, r: WriteResult): (code: string) => string | null {
  return (code) => (code === 'MAIL_INVALID' && r.refusalData?.field?.[0] === 'local_part' ? t('addr.problem.rule') : null);
}
function verdictText(t: T, local: string, v: NameVerdict | null): { error?: string; ok: boolean } {
  const p = local ? localPartProblem(local) : null;
  if (p) return { error: t(`addr.problem.${p}`), ok: false };
  if (!v) return { ok: false };
  return v.available ? { ok: true } : { error: verdictError(t, v), ok: false };
}
/** Why the API does not take a name (a mailbox's, an alias's or a subdomain's). */
const verdictError = (t: T, v: Exclude<NameVerdict, { available: true }>): string => (v.reason === 'short' ? t('addr.verdict.short', { min: v.min }) : t(`addr.verdict.${v.reason}`));

/** Where a new address lives: an offered domain (picker hidden when there is one), own subdomain, or a routing domain. */
interface Where {
  readonly kind: 'base' | 'subdomain' | 'custom';
  readonly pd?: string;
  readonly did?: string;
  readonly name: string;
  /** False for an offered domain this account may not use now (shown, off, with its reason). */
  readonly usable: boolean;
  /** A custom domain's state and whether its MX records were found (a setup not done yet is said under it). */
  readonly state?: DomainState | 'other';
  readonly mxOk?: boolean;
}
/** `countsBase`: a chosen name on a Hoody domain counts against the plan's names there (a mailbox, an alias; never a
 *  generated throwaway): with that count full, the first choice is the person's own domain when there is one. */
function useWhereOptions(countsBase: boolean): { options: Where[]; offered: readonly PlatformDomain[]; first: Where | undefined; ownElsewhere: boolean } {
  const ctx = useMailCtx();
  // Every own domain on every page, whatever its state: only the routing ones are offered for new addresses (a key
  // limited to one realm offers none of them).
  const doms = useAllPages<Domain, undefined>('domains', undefined);
  const offered = ctx.domains ?? [];
  const sd = ctx.account?.subdomain;
  // A realm's own host refuses the subdomain and custom domains: they are offered only in the All realms view.
  const own = useShellData().realmId === 'all' && !ctx.realmLimited;
  const options: Where[] = [
    ...offered.map((d) => ({ kind: 'base' as const, pd: d.id, name: d.name, usable: d.usable })),
    ...(sd && own ? [{ kind: 'subdomain' as const, name: sd.domainName, usable: true }] : []),
    ...(own ? (doms.data ?? []).filter((d) => ROUTING_DOMAIN_STATES.includes(d.state)).map((d) => ({ kind: 'custom' as const, did: d.id, name: d.name, usable: true, state: d.state, mxOk: d.mxState === 'ok' })) : []),
  ];
  const def = defaultPlatformDomain(offered);
  const baseItem = ctx.usage?.items.get('max_base_addresses');
  const baseFull = countsBase && (limitState(baseItem) === 'full' || (baseItem?.effectiveMax ?? baseItem?.max) === 0);
  const own0 = baseFull ? options.find((o) => o.kind !== 'base' && o.usable) : undefined;
  const first = own0 ?? (def?.usable ? options.find((o) => o.pd === def.id) : undefined) ?? options.find((o) => o.usable);
  // A realm's view leaves the person's own domains (the subdomain, a working custom domain) out of the choices: true
  // when there is one that the All realms view would offer.
  const ownElsewhere = !own && !ctx.realmLimited && (Boolean(sd) || (doms.data ?? []).some((d) => ROUTING_DOMAIN_STATES.includes(d.state)));
  return { options, offered, first, ownElsewhere };
}
/** The ending inside the name field, only where no picker beside it says it: with one domain, and in the terminal. */
const ending = (w: Where | undefined, options: readonly Where[]): string | undefined => (w && (options.length <= 1 || hostEnv().browserPage !== true) ? `@${w.name}` : undefined);
const whereKey = (w: Where) => `${w.kind}:${w.pd ?? w.did ?? ''}`;

/** The offered-domain picker: the default preselected, hidden with one; domains the account may not use are off with their reason. */
function WherePicker({ value, onChange, options, offered, ownHint, keep, locked, beside, after }: {
  value: string; onChange: (v: string) => void; options: readonly Where[]; offered: readonly PlatformDomain[];
  /** The choice is kept as it is (a create that may have gone through is held with it). */
  locked?: boolean;
  /** One line under the choices, given by the drawer that has room for it (where the person's own domains are offered when this view leaves them out). */
  ownHint?: string;
  /** Saves what the drawer holds before Show all realms opens it again in All realms. */
  keep?: () => void;
  /** The field that shares the domain's line on the web: the name before the @. */
  beside?: ReactNode;
  /** The field that shares the line after the domain: where a throwaway delivers to. */
  after?: ReactNode;
}) {
  const t = useStrings(strings);
  const off = offered.filter((d) => !d.usable);
  // Where the person's own domains are offered, as a quiet footnote right under the Domain choices, with the way there.
  const own = ownHint ? (
    <Row gap={2} wrap align="center">
      <RowNote>{ownHint}</RowNote>
      <ShowAllRealms drawer={{ keep }} quiet />
    </Row>
  ) : null;
  // A custom domain whose setup is not done is offered with what that means for mail sent to the new address.
  const setup = (w: Where): string | undefined => (w.state === 'verified' && !w.mxOk ? t('pdomain.state.verified') : w.state === 'failing' ? t('pdomain.state.failing') : undefined);
  if (options.length <= 1) return <>{beside}{after}{own}</>;
  const choices = options.map((w) => {
    const pd = w.pd ? offered.find((d) => d.id === w.pd) : undefined;
    const said = setup(w);
    return { value: whereKey(w), label: `@${w.name}`, ...(pd && !pd.usable ? { isDisabled: true, description: t(`pdomain.reason.${pd.reason ?? 'unavailable'}`) } : {}), ...(w.kind === 'subdomain' ? { description: t('pdomain.subdomain') } : {}), ...(said ? { description: said } : {}) };
  });
  // What the chosen domain still needs stands under the field, not only in its open list.
  const chosen = options.find((w) => whereKey(w) === value);
  const missing = chosen ? setup(chosen) : undefined;
  return (
    <>
      {hostEnv().browserPage === true ? (
        <div className={desk.pair}>
          {beside}
          <Select label={t('pdomain.label')} value={value} onChange={onChange} isDisabled={locked} options={choices} {...(missing ? { description: missing } : {})} />
          {after}
        </div>
      ) : (
        <>
          {beside}
          <RadioGroup variant="cards" columns={2} label={t('pdomain.label')} value={value} onChange={onChange} isDisabled={locked} options={choices} />
        </>
      )}
      {own}
      {off.some((d) => d.reason === 'tier') && <Upgrade />}
    </>
  );
}
/** Why Create is off for the chosen place, or undefined when it can be used. */
/** `down`: the offered domains did not load (domainsDown), so there is no place because of that read, not "none yet". */
const whereOff = (t: T, w: Where | undefined, down: boolean): string | undefined => (!w ? t(down ? 'domains.failed' : 'pdomain.none') : !w.usable ? t('pdomain.pick') : undefined);
/** A chosen name on a Hoody domain counts against the plan's names there (a generated throwaway does not): full, the
 *  drawer says so before Create, and the person can pick their subdomain or own domain instead. */
const baseOff = (t: T, usage: Parameters<typeof limitReason>[1], w: Where | undefined): string | undefined => (w?.kind === 'base' ? limitReason(t, usage, 'max_base_addresses') : undefined);

/** `onMade`: opened over another form that needs a mailbox (beside.ts): it gets the new one's id, and the drawer just closes, the
 *  first mailbox too. Its address is no part of the page's own then (NEW_PARAM). */
export function NewMailbox({ onClose: shut, onMade }: { onClose: () => void; onMade?: (id: string) => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // Closed on any page: what it carried to All realms goes too, never into the next one.
  const onClose = useCallback(() => {
    carried = null;
    shut();
  }, [shut]);
  // In a realm's view the drawer says where the person's own domains are offered (they are not among its choices).
  const { options, offered, first, ownElsewhere } = useWhereOptions(true);
  const [where, setWhere] = useState<string | null>(null);
  const draft = useCarried('mailbox');
  const [local, setLocal] = useState(draft.local ?? '');
  const [name, setName] = useState(draft.name ?? '');
  const keep = () => carry('mailbox', { local, name });
  // The account's first mailbox ends on its address (to copy) and the way to its Inbox; a later one just closes.
  const [made, setMade] = useState<string | null>(null);
  // Whether the create is the account's first mailbox, as known at the press (once made, the list counts it), and the
  // address it asked for, as pressed (never the fields as they are later).
  const [firstBox, setFirstBox] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const go = useGo();
  const w = options.find((o) => whereKey(o) === where) ?? first;
  const verdict = useNameVerdict(w?.usable ? local : '', w?.kind ?? 'base', w?.pd, w?.did);
  const vt = verdictText(t, local, verdict);
  const activate = useWrite<{ label?: string; pd?: string }>('activate');
  const add = useWrite<{ local: string; domain: 'base' | 'subdomain' | 'custom'; pd?: string; did?: string; name?: string }>('mailboxAdd');
  const freeGo = useFreeServerWay();
  const limitOff = limitReason(t, ctx.usage, 'max_mailboxes') ?? baseOff(t, ctx.usage, w);
  const off = limitOff ?? manageOff(t, ctx) ?? whereOff(t, w, domainsDown(ctx));
  // Why Create is off, said where touch reads it (no hover): the limit in its band, anything else about the account,
  // the key or the domain in a band of its own (never both: the limit comes first), a name not typed yet in the footer.
  const mbHeld = add.held.length > 0 || activate.held.length > 0;
  const mbState = limitOff === undefined ? off : undefined;
  const submit = async () => {
    if (!w || !w.usable || vt.error || !local) return;
    if (ctx.account && !ctx.account.active) {
      const a = await activate.run({});
      if (!tell(t, t('addr.createFailed'), a, () => activate.check())) return;
    }
    const first = !onMade && ctx.mailboxesComplete && ctx.mailboxes?.length === 0;
    setFirstBox(first);
    setAsked(`${local}@${w.name}`);
    const r = await add.run({ local, domain: w.kind, pd: w.pd, did: w.did, name: name || undefined });
    // A mailbox count refusal (the plan read before the press said there was room): the plan is read again whatever
    // the ceiling, so the drawer's band shows the count and Create stays off. Its words: a no-server plan set to no
    // mailbox says a server is needed; the no-server plan at its ceiling with a free server's plan above it says to get
    // the free server for more; any other keeps the plan's general words.
    if (mailboxCapRefused(r)) ctx.refetch();
    const capWords = noServerRefusal(t, r) ?? freeMailboxesRefusal(t, r, freeGo);
    if (!tell(t, t('addr.createFailed'), r, () => add.check(), (code) => nameRule(t, r)(code) ?? capWords)) return;
    const { address: a, id } = (r.data ?? {}) as { address?: unknown; id?: unknown };
    if (typeof id === 'string') onMade?.(id);
    if (first) setMade(typeof a === 'string' && a !== '' ? a : `${local}@${w.name}`);
    else onClose();
  };
  // Check again proved the lost create made: a first mailbox ends on its address as an answered one does (read by the
  // receipt's id once the mailboxes are read again; until then the address as it was pressed, never the fields as they
  // are now), a later one closes.
  const proved = add.lastCheck?.verdict === 'applied';
  const provedId = proved ? add.lastResource : undefined;
  const provedAddr = proved && firstBox ? ((provedId ? ctx.mailboxes?.find((m) => m.id === provedId)?.address : undefined) ?? asked) : null;
  const tellMade = useRef(onMade);
  tellMade.current = onMade;
  useEffect(() => {
    if (!proved) return;
    if (provedId) tellMade.current?.(provedId);
    if (!firstBox) onClose();
    else if (provedAddr) setMade(provedAddr);
  }, [proved, provedId, firstBox, provedAddr, onClose]);
  if (made) {
    // Its own overlay name (one name per overlay on a page); the same size as the create it follows.
    return (
      // No Cancel: the mailbox is made, there is nothing to cancel (× closes).
      <Drawer sign="mail" resizeKey="mail-mailbox-made" overlayId="mail-mailbox-made" size="md" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('addr.newMailbox')} subtitle={t('addr.newMailboxSub')} cancel={false}
        primary={<Button variant="primary" icon="inbox" onPress={() => go('/mail')}>{t('addr.openInbox')}</Button>}
      >
        <CopyField label={t('addr.made')} value={made} description={t('addr.madeMailbox')} />
      </Drawer>
    );
  }
  return (
    <Drawer sign="mail" safe={t('addr.safe')} resizeKey="mail-mailbox-new" overlayId="mail-mailbox-new" size="md" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('addr.newMailbox')} subtitle={t('addr.newMailboxSub')} dirty={local !== '' || name !== '' || (where !== null && where !== (first ? whereKey(first) : null))} busy={add.running || activate.running}
      {...(onMade || add.running || activate.running ? {} : { guardParams: NEW_PARAM })}
      reasonIcon="info" reason={off === undefined && !local ? t('addr.problem.empty') : undefined}
      primary={<Button variant="primary" icon="inbox" busy={add.running || activate.running} isDisabled={off !== undefined || !local || Boolean(vt.error) || mbHeld} disabledReason={off ?? (mbHeld ? t('held.create') : undefined)} onPress={() => void submit()}>{t('addr.create')}</Button>}
    >
      <Stack gap={4}>
      <HeldWrites write={activate} text={t('held.setting')} overlay="mail-act-held" />
      <HeldWrites write={add} text={t('held.create')} overlay="mail-mbx-held" />
      <LimitBand usage={ctx.usage} k="max_mailboxes" />
      {w?.kind === 'base' && <LimitBand usage={ctx.usage} k="max_base_addresses" />}
      {/* The offered domains did not load: said with Try again, in place of "no domain is available". */}
      <DomainsFailed />
      <FormSection>
        {mbState !== undefined && !mbHeld && mbState !== t('domains.failed') ? <Band tone="neutral" icon="info" /* noDetails: a state of the key, account or domain, not a failed request */>{mbState}</Band> : null}
        {/* While the create is held, what it asked for stays as it was pressed (Check again may prove it made). */}
        <WherePicker beside={<TextField label={t('addr.local')} value={local} onChange={(v) => setLocal(v.trim().toLowerCase())} isReadOnly={mbHeld} suffix={ending(w, options)} errorMessage={vt.error} description={vt.ok ? t('addr.verdict.available') : undefined} />} value={w ? whereKey(w) : ''} onChange={setWhere} options={options} offered={offered} ownHint={ownElsewhere ? t('pdomain.ownInAll') : undefined} keep={onMade ? undefined : keep /* over another form nothing opens it again: the switch then asks about what was typed */} locked={mbHeld} />
        <TextField label={t('addr.displayName')} value={name} onChange={setName} isReadOnly={mbHeld} description={t('box.displayNameHelp')} />
      </FormSection>
      {hostEnv().browserPage === true && <WindowTiles title={t('addr.gets')} tiles={[{ sign: 'mail', name: t('box.inbox') }, { sign: 'shield', name: t('path.check') }, { sign: 'ai', name: t('aifilter.title') }]} />}
      </Stack>
    </Drawer>
  );
}

function NewAddress({ kind, onClose }: { kind: 'alias' | 'throwaway'; onClose: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // In a realm's view the drawer says where the person's own domains are offered (they are not among its choices).
  const { options, offered, first, ownElsewhere } = useWhereOptions(kind === 'alias');
  const owned = (ctx.mailboxes ?? []).filter((m) => m.role === 'owner' && m.state === 'active');
  // The account's default mailbox when it is one of this view's own, else the first: never one the picker can't show.
  const ownedId = (id: string | null | undefined) => (owned.some((m) => m.id === id) ? id ?? undefined : undefined);
  const draft = useCarried(kind);
  const [picked, setMb] = useState<string | undefined>(draft.mailbox);
  const mbFirst = ownedId(ctx.account?.defaultMailboxId) ?? owned[0]?.id;
  const mb = ownedId(picked) ?? mbFirst;
  const adding = useNewMailbox(setMb, ctx.canManage);
  const sdFirst = options.find((o) => o.kind === 'subdomain');
  const [where, setWhere] = useState<string | null>(null);
  const [local, setLocal] = useState(draft.local ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  const [days, setDays] = useState<string>(draft.days ?? 'never');
  const keep = () => carry(kind, { local, note, days, ...(picked ? { mailbox: picked } : {}) });
  // The throwaway made, and when it stops working (null: never).
  const [made, setMade] = useState<{ address: string; until: number | null } | null>(null);
  // A throwaway lands on the person's own subdomain when it is offered, also when that is read after the drawer opened.
  const wFirst = (kind === 'throwaway' ? sdFirst : undefined) ?? first;
  const w = options.find((o) => whereKey(o) === where) ?? wFirst;
  // Something was typed, or chosen other than it opened with: another mailbox, another domain, a day it stops working.
  const filled = local !== '' || note !== '' || days !== 'never' || mb !== mbFirst || w !== wFirst;
  const verdict = useNameVerdict(kind === 'alias' && w?.usable ? local : '', w?.kind ?? 'base', w?.pd, w?.did);
  const vt: { error?: string; ok: boolean } = kind === 'alias' ? verdictText(t, local, verdict) : { ok: false };
  const add = useWrite<{ mailbox: string; kind: 'alias' | 'throwaway'; local?: string; domain?: string; pd?: string; did?: string; note?: string; expires?: number }, unknown>('addressAdd');
  // Check again proved a lost create made: an alias is done; a throwaway shows its address, read by the receipt's id.
  const all = useAllPages<Address, undefined>('addresses', undefined);
  const proved = add.lastCheck?.verdict === 'applied' ? (kind === 'alias' ? true : all.data?.find((a) => a.id === add.lastResource)) : undefined;
  useEffect(() => {
    if (proved === true) onClose();
    else if (proved) setMade({ address: proved.address, until: proved.expiresAt });
  }, [proved, onClose]);
  const k = kind === 'alias' ? 'max_aliases' : 'max_throwaways';
  // A chosen alias name on a Hoody domain also counts against the names there (a generated throwaway does not).
  const limitOff = limitReason(t, ctx.usage, k) ?? (kind === 'alias' ? baseOff(t, ctx.usage, w) : undefined);
  const off = limitOff ?? (kind === 'throwaway' ? limitReason(t, ctx.usage, 'throwaways_per_day') : undefined) ?? manageOff(t, ctx) ?? whereOff(t, w, domainsDown(ctx));
  // Why Create is off, said where touch reads it (no hover): the limit in its band; the day's throwaways, the key, the
  // domain or no mailbox of one's own yet in a band of its own; an alias with no name yet in the footer.
  const addState = limitOff === undefined ? off ?? (!mb ? t('compose.noBoxYet') : undefined) : undefined;
  const submit = async () => {
    if (!mb || !w || !w.usable) return;
    const expires = days === 'never' ? undefined : Math.floor(Date.now() / 1000) + Number(days) * 86_400;
    const r = await add.run({ mailbox: mb, kind, local: kind === 'alias' ? local : undefined, domain: w.kind, pd: w.pd, did: w.did, note: note || undefined, expires });
    if (!tell(t, t('addr.createFailed'), r, () => add.check(), nameRule(t, r))) return;
    const a = (r.data as { address?: unknown } | undefined)?.address;
    if (kind === 'throwaway' && typeof a === 'string') setMade({ address: a, until: expires === undefined ? null : expires * 1000 });
    else onClose();
  };
  const delivers = owned.length > (adding.add ? 0 : 1) ? <Select label={t('addr.mailbox')} value={mb} onChange={(v: string) => setMb(v)} options={owned.map((m) => ({ value: m.id, label: m.address ?? '' }))} add={adding.add} /> : null;
  return (
    <>
    <Drawer sign="mail" resizeKey="mail-address-new" overlayId="mail-address-new" size="md" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())}
      title={t(kind === 'alias' ? 'addr.newAlias' : 'addr.newThrowaway')} subtitle={t(kind === 'alias' ? 'addr.newAliasSub' : 'addr.newThrowawaySub')} dirty={!made && filled} busy={add.running}
      {...(add.running ? {} : { guardParams: NEW_PARAM })}
      // Made: Done closes, and no Cancel beside it (there is nothing to cancel).
      cancel={made ? false : undefined}
      // An alias with no name yet: the footer says what Create waits for (touch has no hover).
      reasonIcon="info" reason={!made && off === undefined && kind === 'alias' && !local ? t('addr.problem.empty') : undefined}
      primary={made ? <Button variant="primary" onPress={onClose}>{t('addr.done')}</Button> : (
        <Button variant="primary" busy={add.running} isDisabled={off !== undefined || !mb || (kind === 'alias' && (!local || Boolean(vt.error))) || add.held.length > 0} disabledReason={off ?? (add.held.length > 0 ? t('held.create') : !mb ? t('compose.noBoxYet') : undefined)} onPress={() => void submit()}>
          {t(kind === 'alias' ? 'addr.createAlias' : 'addr.createThrowaway')}
        </Button>
      )}
    >
      <Stack gap={4}>
      <HeldWrites write={add} text={t('held.create')} overlay="mail-addr-held" />
      <LimitBand usage={ctx.usage} k={k} />
      {!made && kind === 'alias' && w?.kind === 'base' && <LimitBand usage={ctx.usage} k="max_base_addresses" />}
      {made ? (
        <CopyField label={t('addr.made')} value={made.address} description={[...(made.until === null ? [] : [t('addr.stopsOn', { when: when(made.until) })]), t('guide.throwaway.body')].join(' ')} />
      ) : (
        <>
        {/* The offered domains did not load: said with Try again, in place of "no domain is available". */}
        <DomainsFailed />
        <FormSection>
          {addState !== undefined && add.held.length === 0 && addState !== t('domains.failed') ? <Band tone="neutral" icon="info" /* noDetails: a state of the key, account or domain, not a failed request */>{addState}</Band> : null}
          {/* A new address on a mailbox shared with a project asks for the authenticator code: said before the press. */}
          {typeof owned.find((m) => m.id === mb)?.projectId === 'string' && <Notice level="calm">{t('addr.otpMay')}</Notice>}
          {/* The new address first, then where its email goes. */}
          {hostEnv().browserPage !== true && delivers}
          <WherePicker beside={kind === 'alias' ? <TextField label={t('addr.local')} value={local} onChange={(v) => setLocal(v.trim().toLowerCase())} suffix={ending(w, options)} errorMessage={vt.error} description={vt.ok ? t('addr.verdict.available') : undefined} /> : undefined} after={kind === 'throwaway' && hostEnv().browserPage === true ? delivers : undefined} value={w ? whereKey(w) : ''} onChange={setWhere} options={options} offered={offered} ownHint={ownElsewhere ? t('pdomain.ownInAll') : undefined} keep={keep} />
          {kind === 'alias' && hostEnv().browserPage === true && delivers}
          <TextField label={t('addr.label')} value={note} onChange={setNote} description={t('addr.labelHelp')} />
          {kind === 'throwaway' && (
            <Select label={t('addr.expires')} value={days} onChange={(v: string) => setDays(v)} options={['never', '1', '7', '30', '90'].map((d) => ({ value: d, label: d === 'never' ? t('addr.never') : t('addr.days', { count: Number(d) }) }))} />
          )}
        </FormSection>
        </>
      )}
      </Stack>
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}

/** The longest label the API takes. */
const LABEL_MAX = 200;

/** Change what an alias or a throwaway is remembered by: one field with the label it has, Enter saves; an empty one clears it.
 *  A refusal, or a press that was never sent, keeps the window with what was typed; an answer that never came is the page's held write (Check again there). */
function LabelWindow({ row, write, onClose }: { row: AddressRow; write: ReturnType<typeof useWrite<{ id: string; note?: string | null }>>; onClose: () => void }) {
  const t = useStrings(strings);
  const tl = useStrings(lanes);
  const [label, setLabel] = useState(row.label ?? '');
  const next = label.trim() || null;
  const same = next === (row.label?.trim() || null);
  const held = write.held.length > 0;
  const save = async () => {
    if (same || held || write.running) return;
    const r = await write.run({ id: row.id, note: next });
    if (tell(t, tl('label.failed'), r, () => write.check()) || (r.outcome === 'pending' && !r.cancelled)) onClose();
  };
  return (
    <Dialog sign="mail" overlayId="mail-address-label" isOpen onOpenChange={(o) => (o ? undefined : onClose())}
      title={tl('label.title')} why={row.address} primaryLabel={tl('label.save')} busy={write.running} dirty={!same} {...(write.running ? {} : { guardParams: ['label', 'new', 'retire'] })}
      primaryDisabled={same || held} primaryDisabledReason={held ? t('held.setting') : undefined}
      onPrimary={() => void save()}
    >
      {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the one field this window is for */}
      <TextField autoFocus label={t('addr.label')} value={label} onChange={(v) => setLabel(v.slice(0, LABEL_MAX))} onEnter={() => void save()} isReadOnly={write.running} description={t('addr.labelHelp')} />
    </Dialog>
  );
}

/** Choose (or rename) the subdomain: the username suggested, a live read-only check, then one press. A rename that takes
 *  mailboxes along lists them first and sends only after that list is confirmed. */
function SubdomainDrawer({ onClose }: { onClose: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const offered = (ctx.domains ?? []).filter((d) => d.subdomains);
  const current = ctx.account?.subdomain;
  // Preselected: the current one, else the default, else the first this account may use now; never one it may not.
  const usable = offered.filter((d) => d.usable);
  const def = usable.find((d) => d.id === current?.platformDomainId) ?? usable.find((d) => d.isDefault) ?? usable[0];
  // Nothing picked yet: the preselected one as it is now (offered domains read after the drawer opened, by Try again).
  const [picked, setPd] = useState<string | undefined>(undefined);
  const pd = picked ?? def?.id;
  const [label, setLabel] = useState(current?.label ?? '');
  const [ask, setAsk] = useState(label);
  // The mailboxes a rename takes along, as confirmed; null while no confirm is open.
  const [asked, setAsked] = useState<readonly string[] | null>(null);
  const [changed, setChanged] = useState(false);
  // Refused once as in use while no mailbox of it was listed: the next confirm takes the hidden ones along.
  const [forceWith, setForceWith] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // A rename retires the old name's mailboxes in every realm: offered only where all of them show.
  const allRealms = useShellData().realmId === 'all';
  useEffect(() => {
    const h = setTimeout(() => setAsk(label), 400);
    return () => clearTimeout(h);
  }, [label]);
  // The name is the label and its offered domain together: the same label on another domain is a change.
  const same = (l: string) => current !== undefined && current !== null && l === current.label && pd === current.platformDomainId;
  const check = source.useQuery<NameVerdict, { label: string; pd?: string }>('subdomainCheck', { label: ask, pd }, { enabled: ask !== '' && !same(ask) });
  const v = ask === label && !same(ask) ? check.data : undefined;
  const activate = useWrite<{ label?: string; pd?: string }>('activate');
  const setW = useWrite<{ label: string; pd?: string; withMailboxes?: boolean; mailboxIds?: readonly string[] }>('subdomainSet');
  // The mailboxes the API named as on the old name when it refused (MAIL_DOMAIN_IN_USE): the next confirm sends these.
  const [apiIds, setApiIds] = useState<readonly string[] | null>(null);
  const domain = offered.find((d) => d.id === pd)?.name ?? '';
  const pdUsable = usable.some((d) => d.id === pd);
  const oldBoxes = current && ctx.mailboxes && ctx.mailboxesComplete ? mailboxesOn(ctx.mailboxes, current.domainName) : undefined;
  const onOld = oldBoxes ? oldBoxes.map((m) => m.address ?? '') : current ? undefined : [];
  const oldIds = (oldBoxes ?? []).map((m) => m.id);
  // The aliases and throwaways on the old name (a mailbox's own address is listed above) stop working too: the confirm lists
  // them after the mailboxes.
  const addrs = useAllPages<Address, undefined>('addresses', undefined, { enabled: current != null });
  const oldAt = current ? `@${current.domainName.toLowerCase()}` : null;
  // The addresses on the old name are not known yet (the read is pending or failed): the confirm waits. A read cut
  // short at its page bound still lists what it has (the warning above the name says every address stops working).
  const addrsOff = current == null ? undefined : addrs.error ? t('subdomain.addressesFailed') : addrs.isPending || !addrs.data ? t('subdomain.addressesReading') : undefined;
  const others = oldAt === null ? [] : (addrs.data ?? []).filter((a) => a.kind !== 'primary' && (a.state === 'active' || a.state === 'paused') && a.address.toLowerCase().endsWith(oldAt)).map((a) => a.address);
  const send = async () => {
    // The mailboxes confirmed go along by id: the API renames only when they are still the ones on the old name.
    // An empty confirmed list sends no ids (nothing to compare): mailboxes go along only with a list to compare. Ids the
    // API named count too when none of them is listed here.
    const ids = apiIds ?? oldIds;
    const r = await setW.run({ label, pd, withMailboxes: ids.length > 0 || (forceWith && apiIds === null), mailboxIds: ids });
    if (r.outcome === 'failed' && r.code === 'MAIL_DOMAIN_IN_USE') {
      // The old name's mailboxes are not the ones shown (one came, went, or is not listed here): read them again and
      // ask once more; that confirm sends the ones the API named.
      setRefreshing(true);
      setAsked([]);
      setChanged(true);
      setApiIds(r.refusalData?.mailbox_ids ?? null);
      try { await ctx.refetchMailboxes(); } finally { setRefreshing(false); }
      setForceWith(true);
      return;
    }
    setForceWith(false);
    setApiIds(null);
    setAsked(null);
    setChanged(false);
    if (tell(t, t('subdomain.setFailed'), r, () => setW.check())) onClose();
  };
  const submit = async () => {
    if (!pdUsable || (current && !allRealms)) return;
    if (!ctx.account?.active) {
      const r = await activate.run({ label, pd });
      if (tell(t, t('subdomain.setFailed'), r, () => activate.check())) onClose();
      return;
    }
    if (onOld === undefined) return;
    // A rename always asks first: every address on the old name stops working, mailboxes or not.
    if (current || onOld.length > 0) {
      setAsked(onOld);
      setChanged(false);
      return;
    }
    await send();
  };
  const confirm = async () => {
    if (onOld === undefined) return;
    if (asked === null || !sameSet(asked, onOld)) {
      setAsked(onOld);
      setChanged(true);
      return;
    }
    await send();
  };
  const heldAny = setW.held.length > 0 || activate.held.length > 0;
  // Why Save is off, said where touch reads it (no hover) and on the button; a held save says it above, and a name that
  // is taken says it under its field.
  const realmOnly = current != null && !allRealms ? t('subdomain.allRealmsOnly') : undefined;
  const subAccess = manageOff(t, ctx) ?? realmOnly;
  const subName = !label ? t('addr.problem.empty') : same(label) ? t('box.unchanged') : undefined;
  // The offered domains did not load: the band above says so with Try again, never "Choose a domain you can use".
  const down = domainsDown(ctx);
  const subWait = !pdUsable ? (down ? undefined : t('pdomain.pick')) : ctx.loading || onOld === undefined ? t('subdomain.reading') : undefined;
  const subState = heldAny ? undefined : subAccess ?? subWait;
  const withBody = (onOld?.length ?? 0) > 0 ? t('subdomain.renameBodyWith', { count: onOld?.length ?? 0 }) : others.length > 0 ? t('subdomain.renameBodyAddresses') : t('subdomain.renameWarn');
  // Named by the API but not listed here (being deleted): said as such in the confirm.
  const renameBody = forceWith && (apiIds === null || apiIds.some((id) => !oldIds.includes(id))) ? t('remove.hiddenToo', { text: withBody }) : withBody;
  return (
    <Drawer sign="mail" resizeKey="mail-subdomain" overlayId="mail-subdomain" size="md" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t(current ? 'subdomain.rename' : 'subdomain.choose')} subtitle={t('subdomain.sub')} dirty={label !== (current?.label ?? '') || pd !== def?.id} busy={setW.running || activate.running}
      {...(setW.running || activate.running ? {} : { guardParams: NEW_PARAM })}
      // No name, or the name it has now: the footer says what Save waits for (touch has no hover); the key, the realm
      // view, the domain or a read still coming are said in a band above.
      reasonIcon="info" reason={subState === undefined ? subName : undefined}
      primary={
        <Button variant="primary" busy={setW.running || activate.running} isDisabled={!label || same(label) || v?.available === false || !ctx.canManage || ctx.loading || onOld === undefined || heldAny || !pdUsable || (current != null && !allRealms)}
          disabledReason={heldAny ? t('held.setting') : subState ?? subName ?? (down ? t('domains.failed') : undefined)} onPress={() => void submit()}>
          {t('subdomain.confirm')}
        </Button>
      }
    >
      <HeldWrites write={setW} text={t('held.setting')} overlay="mail-sub-held" />
      <HeldWrites write={activate} text={t('held.setting')} overlay="mail-act-held" />
      <DomainsFailed />
      <FormSection>
        {subState !== undefined ? (
          // In one realm's view the band carries the way to All realms, where the change is offered.
          <Band tone="neutral" icon="info" /* noDetails: a state of the key, the view or a read, not a failed request */ actions={subState === realmOnly ? <ShowAllRealms drawer={{}} /> : undefined}>{subState}</Band>
        ) : null}
        {current && <Notice level="warn">{t('subdomain.renameWarn')}</Notice>}
        {/* The catch-all goes along to the new name: one that delivers to a shared mailbox asks for the authenticator code. */}
        {current && ctx.account?.catchAll && typeof ctx.mailboxes?.find((m) => m.id === ctx.account?.defaultMailboxId)?.projectId === 'string' && <Notice level="calm">{t('addr.otpMay')}</Notice>}
        {/* Locked while the change can't be made here (the band above says why): no typing toward a Confirm that stays off. */}
        <TextField label={t('subdomain.label')} isDisabled={subAccess !== undefined} value={label} onChange={(x) => setLabel(x.trim().toLowerCase())} suffix={domain ? `.${domain}` : undefined} errorMessage={v && !v.available ? verdictError(t, v) : undefined} description={v?.available ? t('addr.verdict.available') : undefined} />
        {offered.length > 1 && <RadioGroup variant="cards" columns={2} label={t('pdomain.label')} isDisabled={subAccess !== undefined} value={pd} onChange={setPd} options={offered.map((d) => ({ value: d.id, label: `.${d.name}`, ...(d.usable ? {} : { isDisabled: true, description: t(`pdomain.reason.${d.reason ?? 'unavailable'}`) }) }))} />}
      </FormSection>
      <ConfirmDialog sign="mail"
        overlayId="mail-subdomain-rename-confirm"
        tone="danger"
        confirmIcon="pen"
        isOpen={asked !== null}
        onOpenChange={(o) => { if (!o) { setAsked(null); setChanged(false); setForceWith(false); setApiIds(null); } }}
        title={t('subdomain.renameTitle', { domain: current?.domainName ?? '' })}
        body={changed ? t('remove.changedThen', { text: renameBody }) : renameBody}
        consequences={[...(onOld ?? []), ...others]}
        confirmLabel={t('subdomain.rename')}
        busy={setW.running || refreshing}
        // The list names every address that stops working: Confirm waits for the whole address read too.
        confirmDisabled={onOld === undefined || addrsOff !== undefined || refreshing || setW.held.length > 0}
        confirmDisabledReason={setW.held.length > 0 ? t('held.setting') : addrsOff ?? t('mailboxes.reading')}
        onConfirm={() => void confirm()}
      />
    </Drawer>
  );
}
