// Billing > Documents (?view=documents): the billing details card, the documents list and Past purchases, each read on its
// own (a credential that may not read billing details still lists its documents). The list is paged, searched (by number),
// filtered (kind, status) and sorted on the server; its search never reaches the address. Past purchases lists only the
// purchases still missing their invoice; Create invoice previews the billing details saved now and sends their revision.
// A dialog asks about the revision it opened on: if the details move while it is open, it closes and says so. A change
// refused because the details moved reads them again, and Clear, Create invoice and Replace stay off until a newer
// revision reads.
// A change whose answer was lost (a save, an invoice made, a replacement) stays on the view as a band: Check again only
// reads, and only a read that proves it, or the warned Stop tracking of exactly that send, ends it.
import { Rows, ThingRow } from '@kit/look';
import { Band as KitBand, Button, ConfirmDialog, DataTable, Facts, HeldBand, InfoTip, RowNote, createColumnHelper, formatDate, useDataView, useDrawerParam, useGo, useIsPhone, useLiveLocation, useSearch, useSearchParam, useStrings, type RowActionEntry } from '@kit';
import type { HeldRow } from '@core';
import { useReview } from '../parts/useReview';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import strings from '../strings.en.json';
import { Band, Section } from '../parts/Bits';
import { dayOf, kindWord, statusWord } from './columns';
import { monthOf, monthsOf, useWebColumns } from './webColumns';
import s from './documents.module.css';
import { DocumentDrawer, buyerFacts } from './DocumentDrawer';
import { ProfileDrawer, countryLabel } from './ProfileDrawer';
import { identityOf, kitSpeaks, onPdfFailed, savePdf, useDocDetail, useDocList, useGenerate, useMovedGate, useProfile, usePurchase, usePurchases, useReissue, useSaveProfile, type ChangeResult } from './data';
import {
  DOC_KINDS, STATUS_FILTERS, type DocSummary, type Profile, type Purchase, type ProfileView, canDownload, clearBody, docMoney, listQuery, maskTaxId, newChangeRef,
} from './logic';

type T = ReturnType<typeof useStrings<typeof strings>>;
const PAGE = 20;

/** True for a read refused because this credential may not read billing details (never a frame's or the one-file Hub's
 *  hand-off, which the kit explains with its own link). */
const deniedRead = (e: unknown): boolean => {
  const x = e as { code?: unknown } | null;
  return !!x && (x.code === 'INSUFFICIENT_PERMISSIONS' || x.code === 'FORBIDDEN' || x.code === 'TOKEN_LACKS' || x.code === 'TOKEN_SESSION_REFUSED');
};

/** A failed change as a band shows it: its error, and the page's sentence only where the kit has none of its own. */
interface Refusal {
  code?: string;
  error: unknown;
}
const refusalOf = (r: ChangeResult<unknown>): Refusal => ({ ...(r.code !== undefined ? { code: r.code } : {}), error: r.error ?? r });

/** The revision and the details a dialog opened on. */
interface Seen {
  version: number;
  profile: Profile | null;
}
const purchaseSelection = (a: { p: Purchase }) => a.p.id;
const seenOf = (v: ProfileView): Seen => ({ version: v.version, profile: v.profile });
const moved = (seen: Seen, v: ProfileView | null): boolean => !v || v.version !== seen.version || JSON.stringify(v.profile) !== JSON.stringify(seen.profile);

export function DocumentsView({ banned }: { banned: boolean }) {
  const t = useStrings(strings);
  const q = useSearch();
  const profile = useProfile();
  const view = profile.data ?? null;
  const denied = profile.isError && deniedRead(profile.error);
  const [editing, openEditor, closeEditor] = useDrawerParam('details');
  const save = useSaveProfile();
  const off = banned ? t('doc.banned') : undefined;
  const saveHeld = save.held[0];
  // Refused because the details moved: off until a newer revision reads.
  const stale = useMovedGate(profile) ? t('doc.profile.reading') : undefined;
  // The open document is the documents table's own selection key (docsel), so a link (links.documents) opens it too. One
  // document opened from another replaces it in the address, so closing the drawer always returns to the list.
  const [, openDocParam, closeDoc] = useDrawerParam('docsel');
  const [, setDocParam] = useSearchParam('docsel');
  const docOpen = typeof q.docsel === 'string' && /^[0-9a-f]{24}$/.test(q.docsel) ? q.docsel : undefined;
  const go = useGo();
  const live = useLiveLocation();
  const openDoc = useCallback((id: string) => {
    if (q.win === 'create-invoice' || q.win === 'replace-invoice') {
      // Replace the review with its result in one navigation, preserving the list filters.
      const { pathname, searchStr } = live();
      const params = new URLSearchParams(searchStr);
      if (params.get('win') !== q.win || params.get('docsel') !== (docOpen ?? null) ||
          params.get('review') !== (q.review ?? null)) return;
      params.delete('win');
      params.delete('review');
      params.set('docsel', id);
      go(pathname + '?' + params, { replace: true });
    } else if (docOpen) setDocParam(id, { replace: true });
    else openDocParam(id);
  }, [docOpen, go, live, openDocParam, q.review, q.win, setDocParam]);

  return (
    <>
      <HeldBands t={t} />
      <div className={s.page}><div className={s.split}>
        <DocumentsSection t={t} shown={docOpen} onOpenDoc={openDoc} />
        <div className={s.side}>
          <ProfileSection t={t} profile={profile} denied={denied} off={off ?? (saveHeld ? t('doc.edit.held') : undefined)} stale={stale} onEdit={() => openEditor('edit')}
            form={editing && view ? (
              <ProfileDrawer
                view={view}
                off={off ?? (saveHeld ? t('doc.edit.held') : undefined)}
                onClose={closeEditor}
                onReload={async () => {
                  const r = await profile.refetch();
                  return { data: r.data, isError: r.isError, error: r.error };
                }}
              />
            ) : null} />
          <PurchasesSection t={t} view={view} denied={denied} loading={profile.isPending} off={off ?? stale} onOpenDoc={openDoc} />
        </div>
      </div></div>
      {docOpen ? <DocumentDrawer key={docOpen} id={docOpen} profile={denied ? null : view} off={off ?? stale} onOpenDoc={openDoc} onClose={closeDoc} /> : null}
    </>
  );
}

/** The billing details card: the name, the country and the masked tax ID, with Edit (or Add) and Clear. `form`: they are
 *  being edited, in this card. */
function ProfileSection({ t, profile, denied, off, stale, onEdit, form }: { t: T; profile: ReturnType<typeof useProfile>; denied: boolean; off?: string; stale?: string; onEdit: () => void; form: ReactNode }) {
  const save = useSaveProfile();
  // Clear asks about the revision it opened on.
  const [failed, setFailed] = useState<Refusal | null>(null);
  const [movedOpen, setMovedOpen] = useState(false);
  const sending = useRef(false);
  const v = profile.data;
  const p = v?.profile ?? null;
  const clearOff = off ?? stale;
  const [clearing, setClearing] = useReview<Seen>('clear-details', () =>
    v && p && !clearOff && !profile.isError && !save.running ? seenOf(v) : null);
  // The details moved while Clear was asking: it closes and says so (never clears details nobody reviewed).
  useEffect(() => {
    if (clearing && !sending.current && moved(clearing, v ?? null)) {
      setClearing(null);
      setMovedOpen(true);
    }
  }, [clearing, setClearing, v]);
  const clear = async (seen: Seen) => {
    if (!v) return;
    const body = clearBody({ ...v, version: seen.version, profile: seen.profile }, newChangeRef());
    if (!body) return;
    sending.current = true;
    setFailed(null);
    setMovedOpen(false);
    const r = await save.run({ body });
    setClearing(null);
    sending.current = false;
    if (r.outcome !== 'done' && r.outcome !== 'pending' && !r.cancelled) setFailed(refusalOf(r));
  };
  return (
    <Section
      id="billing-details"
      sign="office"
      title={t('doc.profile.title')}
      description={<InfoTip text={t('doc.edit.sub')} subject={t('doc.profile.title')}>{t('doc.profile.desc')}</InfoTip>}
      actions={
        !v || form ? undefined : p ? (
          <>
            <Button size="sm" isDisabled={off !== undefined} disabledReason={off} onPress={onEdit}>{t('doc.profile.edit')}</Button>
            <Button size="sm" variant="ghost" isDisabled={clearOff !== undefined} disabledReason={clearOff} onPress={() => { setFailed(null); setMovedOpen(false); setClearing(seenOf(v)); }}>{t('doc.profile.clear')}</Button>
          </>
        ) : <Button size="sm" icon="plus" isDisabled={off !== undefined} disabledReason={off} onPress={onEdit}>{t('doc.profile.add')}</Button>
      }
    >
      {form ? form : profile.isPending ? (
        <RowNote>{t('doc.profile.reading')}</RowNote>
      ) : denied ? (
        <Band tone="neutral" dataAttr="docs-profile-denied">{t('doc.profile.denied')}</Band>
      ) : profile.isError || !v ? (
        <Band tone="warn" error={profile.error} actions={<Button size="sm" variant="secondary" icon="reload" busy={profile.isFetching} onPress={() => void profile.refetch()}>{t('action.tryAgain')}</Button>}>
          {kitSpeaks(profile.error?.code) ? undefined : t('doc.profile.failed')}
        </Band>
      ) : p ? (
        <dl className={s.details}>
          {[
            [t(p.buyer_type === 'company' ? 'doc.f.legal_name' : 'doc.f.full_name'), p.legal_name],
            [t('doc.f.country_code'), countryLabel(p.country_code)],
            [t('doc.f.tax_id'), maskTaxId(p.tax_id) ?? t('doc.none')],
            ...(v.updatedAt ? [[t('doc.profile.updated'), formatDate(v.updatedAt)]] : []),
          ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      ) : (
        <RowNote>{t('doc.profile.none')}</RowNote>
      )}
      {movedOpen ? <Band tone="warn" /* noDetails: the details moved while the dialog asked; no request failed */>{t('doc.gen.changed')}</Band> : null}
      {failed ? (
        <Band tone="danger" error={failed.error}>
          {kitSpeaks(failed.code) ? undefined : t(failed.code === 'BILLING_PROFILE_CHANGED' ? 'doc.gen.changed' : 'doc.profile.clearFailed')}
        </Band>
      ) : null}
      {clearing ? (
        <ConfirmDialog
          sign="office"
          overlayId="billing-docs-clear"
          isOpen
          onOpenChange={(o) => (o ? undefined : setClearing(null))}
          title={t('doc.clear.title')}
          body={t('doc.clear.body')}
          confirmLabel={t('doc.clear.confirm')}
          tone="danger"
          busy={save.running}
          confirmDisabled={clearOff !== undefined}
          confirmDisabledReason={clearOff}
          onConfirm={() => void clear(clearing)}
        />
      ) : null}
    </Section>
  );
}

/** Every held change of this view, as one band each: a save of the billing details, an invoice made for a purchase, a
 *  replacement. Another sender's hold is read-only (no Stop tracking). */
function HeldBands({ t }: { t: T }) {
  const save = useSaveProfile();
  const gen = useGenerate();
  const re = useReissue();
  if (!save.held.length && !gen.held.length && !re.held.length) return null;
  return (
    <div data-docs-held="">
      {save.held.map((r: HeldRow) => (
        <HeldBand key={r.hold} attempt={r.hold} text={t(identityOf(r).clear ? 'doc.held.clear' : 'doc.held.save')} readOnly={r.by === 'other'} onCheck={() => save.check(r)} onDismiss={() => save.stop(r)} overlayId="billing-docs-held-save" />
      ))}
      {gen.held.map((r: HeldRow) => (
        <HeldBand key={r.hold} attempt={r.hold} text={t('doc.held.generate')} readOnly={r.by === 'other'} onCheck={() => gen.check(r)} onDismiss={() => gen.stop(r)} overlayId="billing-docs-held-generate" />
      ))}
      {re.held.map((r: HeldRow) => (
        <HeldBand key={r.hold} attempt={r.hold} text={t('doc.held.reissue')} readOnly={r.by === 'other'} onCheck={() => re.check(r)} onDismiss={() => re.stop(r)} overlayId="billing-docs-held-reissue" />
      ))}
      {/* The reads a held change is proved by (Check again re-reads the reads that are held): its own purchase; the
          replaced invoice and, once it names one, its successor. */}
      {gen.held.map((r) => (typeof identityOf(r).tx === 'string' ? <PurchaseProof key={`p${r.hold}`} tx={identityOf(r).tx as string} /> : null))}
      {re.held.map((r) => (typeof identityOf(r).id === 'string' ? <ReissueProof key={`r${r.hold}`} id={identityOf(r).id as string} /> : null))}
    </div>
  );
}

function PurchaseProof({ tx }: { tx: string }) {
  usePurchase(tx);
  return null;
}
function ReissueProof({ id }: { id: string }) {
  const pred = useDocDetail(id);
  useDocDetail(pred.data?.replacedBy?.id);
  return null;
}

/** A server page past the last one (the list shrank under it: an invoice made for the last purchase of a page) goes to
 *  the last page there is, so the rest of the list stays reachable. */
function useLastPage(view: { query: { page: number }; setPage: (n: number) => void }, total: number | undefined, settled: boolean) {
  const last = total === undefined ? undefined : Math.max(1, Math.ceil(total / PAGE));
  const over = settled && last !== undefined && view.query.page > last;
  const { setPage } = view;
  useEffect(() => {
    if (over && last !== undefined) setPage(last);
  }, [over, last, setPage]);
}

/** The documents list: server paging, number search, kind and status filters, sort. */
function DocumentsSection({ t, shown, onOpenDoc }: { t: T; shown: string | undefined; onOpenDoc: (id: string) => void }) {
  const phone = useIsPhone();
  const columns = useWebColumns(t);
  const [ask, setAsk] = useState<Record<string, string> | null>(null);
  const list = useDocList(ask ?? {}, { enabled: ask !== null });
  const current = list.data;
  const view = useDataView<DocSummary>({
    rows: ask ? current?.rows : undefined,
    columns,
    getRowId: (r) => r.id,
    search: ['number'],
    filters: [
      { id: 'kind', label: t('doc.filter.kind'), value: (r) => r.kind, options: DOC_KINDS.map((k) => ({ value: k, label: kindWord(t, k) })), apply: false },
      { id: 'status', label: t('doc.filter.status'), value: (r) => r.status, options: STATUS_FILTERS.map((s) => ({ value: s, label: statusWord(t, s) })), apply: false },
    ],
    sort: '-issued',
    pageSize: PAGE,
    param: 'doc',
    server: { total: current?.total, isLoading: !ask || list.isPending, error: list.error },
  });
  const { query } = view;
  const byDay = !query.sort || query.sort.replace(/^-/, '') === 'issued';
  const open = onOpenDoc;
  // The request for what the view shows now (derived in render: the table's state is the source, the read follows it).
  const want = listQuery({ q: query.q, page: query.page, pageSize: PAGE, sort: query.sort, kind: query.filters.kind, status: query.filters.status });
  if (JSON.stringify(want) !== JSON.stringify(ask)) setAsk(want);
  useLastPage(view, current?.total, ask !== null && list.isSuccess && !list.isFetching && !list.isPlaceholderData);
  // The last failed download, from the row's menu or the drawer (it stays here when the drawer has closed).
  const [dl, setDl] = useState<{ id: string; code: string | null; error?: unknown } | null>(null);
  const { refetch } = list;
  useEffect(
    () =>
      onPdfFailed((id, o) => {
        setDl({ id, code: o.code, error: o.error });
        // A replaced document: the list reads again, so the row shows it void.
        if (o.code === 'INVOICE_SUPERSEDED') void refetch();
      }),
    [refetch],
  );
  // Opening a document is the row itself (onRowAction); the menu holds only Download.
  // A void document has no file any more (the API refuses it): its row offers none; opened, it names its replacement.
  // On a phone its menu still opens it, so every row has the same "..." and the states stand in one column.
  const actions = (r: DocSummary): readonly RowActionEntry[] => !canDownload(r) ? (phone ? [{ id: 'open', label: t('doc.open'), onAction: () => open(r.id) }] : []) : [
    {
      id: 'download',
      label: t('doc.download'),
      short: t('doc.download.short'),
      // A phone's row has no place for it: there it stands in the row's menu.
      ...(phone ? { icon: 'download' as const } : { inline: true }),
      onAction: () => {
        setDl(null);
        void savePdf(r);
      },
    },
  ];
  return (
    // The table draws its own loading, empty and failed states.
    <Section id="documents" sign="list" title={t('file.docs')} actions={<InfoTip text={t('doc.list.desc')} subject={t('file.docs')} />}>
      {
        // The document open over the page says it itself.
        dl && dl.id !== shown ? (
          <KitBand tone="warn" /* noDetails: a body that is not a PDF is no failed request; every other failure passes its error */ error={dl.code === 'NOT_A_PDF' ? undefined : dl.error} actions={<Button size="sm" variant="secondary" onPress={() => open(dl.id)}>{t('doc.open')}</Button>}>
            {kitSpeaks(dl.code) && dl.code !== 'INSUFFICIENT_PERMISSIONS' && dl.code !== 'FORBIDDEN'
              ? undefined
              : t(dl.code === 'INVOICE_SUPERSEDED' ? 'doc.pdf.superseded' : dl.code === 'DOCUMENT_RENDER_UNAVAILABLE' ? 'doc.pdf.unavailable' : dl.code === 'INSUFFICIENT_PERMISSIONS' || dl.code === 'FORBIDDEN' ? 'doc.pdf.denied' : 'doc.pdf.failed')}
          </KitBand>
        ) : null
      }
      <DataTable<DocSummary>
        label={t('doc.list.title')}
        view={view}
        columns={columns}
        search={t('doc.search')}
        onRetry={() => void list.refetch()}
        onRefresh={() => void list.refetch()}
        onRowAction={(r) => open(r.id)}
        actions={actions}
        noViewMenu
        fill={false}
        countLabel={(n) => t('doc.count', { count: n })}
        // Months are headings while the list runs by day; sorted by amount or number they would only repeat.
        {...(byDay ? { groupBy: monthOf, groups: monthsOf(current?.rows ?? []), groupHeader: 'plain' as const } : {})}
        noMatch={t('doc.noMatch')}
        emptySpec={{ icon: 'file', title: t('doc.empty.title'), body: t('doc.empty.body') }}
      />
    </Section>
  );
}

/** Past purchases still missing their invoice, each with Create invoice. */
function PurchasesSection({ t, view, denied, loading, off, onOpenDoc }: { t: T; view: ProfileView | null; denied: boolean; loading: boolean; off?: string; onOpenDoc: (id: string) => void }) {
  const gen = useGenerate();
  const columns = useMemo(() => {
    const col = createColumnHelper<Purchase>();
    return [
      col.accessor('label', { id: 'label', enableSorting: false, header: t('doc.buy.col.what'), meta: { pinned: true, listLabel: true }, cell: (c) => c.getValue() ?? t('doc.buy.purchase') }),
      col.accessor('createdAt', { id: 'date', enableSorting: false, header: t('doc.buy.col.date'), meta: { width: '130px', priority: 1 }, cell: (c) => dayOf(t, c.getValue()) }),
      col.accessor('amount', { id: 'amount', enableSorting: false, header: t('doc.col.amount'), meta: { width: '120px', align: 'end', priority: 1 }, cell: (c) => docMoney(c.getValue(), c.row.original.currency) }),
    ];
  }, [t]);
  const [page, setPage] = useState(1);
  const read = usePurchases({ page, limit: PAGE });
  const table = useDataView<Purchase>({
    rows: read.data?.rows,
    columns,
    getRowId: (r) => r.id,
    search: false,
    pageSize: PAGE,
    param: 'buy',
    server: { total: read.data?.total, isLoading: read.isPending, error: read.error },
  });
  if (table.query.page !== page) setPage(table.query.page);
  useLastPage(table, read.data?.total, read.isSuccess && !read.isFetching && !read.isPlaceholderData);
  // Create invoice asks about the purchase and the revision it opened on.
  const heldFor = (tx: string) => gen.held.some((h) => identityOf(h).tx === tx);
  const why = (r: Purchase): string | undefined =>
    off ?? (heldFor(r.id) ? t('doc.gen.held') : denied ? t('doc.gen.noRead') : loading || !view ? t('doc.gen.waiting') : undefined);
  const [asking, setAsking] = useReview<{ p: Purchase; seen: Seen }>('create-invoice', (id) => {
    const p = read.data?.rows.find((r) => r.id === id);
    return p && view && !why(p) && !read.isPlaceholderData && !read.isError ? { p, seen: seenOf(view) } : null;
  }, purchaseSelection);
  const [refused, setRefused] = useState<Refusal | null>(null);
  const sending = useRef(false);
  const shown = useLiveLocation();
  // The details moved while the dialog asked: it closes and says so (never an invoice with details nobody reviewed).
  useEffect(() => {
    if (asking && !sending.current && moved(asking.seen, view)) {
      setAsking(null);
      setRefused({ code: 'BILLING_PROFILE_CHANGED', error: undefined });
    }
  }, [asking, setAsking, view]);
  const create = async (a: { p: Purchase; seen: Seen }) => {
    sending.current = true;
    setRefused(null);
    const at = shown();
    const r = await gen.run({ tx: a.p.id, version: a.seen.version });
    sending.current = false;
    if (r.outcome === 'done' && r.data) {
      // Opened only over the view it was asked in: with Back pressed meanwhile the invoice is in the list, and whatever the
      // person opened since stays.
      const now = shown();
      if (now.pathname === at.pathname && now.searchStr === at.searchStr) onOpenDoc(r.data.invoiceId);
      return;
    }
    setAsking(null);
    if (r.outcome === 'pending' || r.cancelled) return;
    setRefused(refusalOf(r));
  };
  const ask = (r: Purchase) => {
    setRefused(null);
    if (view) setAsking({ p: r, seen: seenOf(view) });
  };
  const actions = (r: Purchase): readonly RowActionEntry[] => [
    { id: 'create', label: t('doc.gen.action'), inline: true, isDisabled: why(r) !== undefined, disabledReason: why(r), onAction: () => ask(r) },
  ];
  // One page of them, read: plain rows. More, or a read that waits or failed: the table with its pages and states.
  const few = read.data && !read.isError && page === 1 && read.data.total <= PAGE ? read.data.rows : null;
  return (
    <Section id="past-purchases" sign="clock" title={t('doc.buy.title')} description={few?.length === 0 ? undefined : t('doc.buy.desc')}>
      {
        refused ? (
          <KitBand tone="warn" /* noDetails: details that moved while the dialog asked carry no error; a refused send passes its own */ error={refused.error}>
            {kitSpeaks(refused.code) ? undefined : t(refused.code === 'BILLING_PROFILE_CHANGED' || refused.code === 'BILLING_PROFILE_REQUIRED' ? 'doc.gen.changed' : refused.code === 'INVOICE_NOT_ELIGIBLE' ? 'doc.gen.notEligible' : 'doc.gen.failed')}
          </KitBand>
        ) : null
      }
      {few ? few.length === 0 ? <RowNote>{t('doc.buy.empty.title')}.</RowNote> : (
        <Rows label={t('doc.buy.title')}>
          {few.map((r) => (
            <ThingRow key={r.id} sign="list" name={r.label ?? t('doc.buy.purchase')} line={`${dayOf(t, r.createdAt)}, ${docMoney(r.amount, r.currency)}`}
              actions={<Button size="sm" chip={false} isDisabled={why(r) !== undefined} disabledReason={why(r)} aria-label={t('doc.gen.action')} onPress={() => ask(r)}>{t('doc.gen.short')}</Button>} />
          ))}
        </Rows>
      ) : <DataTable<Purchase>
        label={t('doc.buy.title')}
        view={table}
        columns={columns}
        search={false}
        onRetry={() => void read.refetch()}
        onRefresh={() => void read.refetch()}
        actions={actions}
        noViewMenu
        fill={false}
        countLabel={(n) => t('doc.buy.count', { count: n })}
        emptySpec={{ icon: 'check-circle', title: t('doc.buy.empty.title'), body: t('doc.buy.empty.body') }}
      />}
      {asking ? (
        <ConfirmDialog
          sign="list"
          overlayId="billing-docs-generate"
          isOpen
          onOpenChange={(o) => (o ? undefined : setAsking(null))}
          title={t('doc.gen.title')}
          body={t(asking.seen.profile ? 'doc.gen.body' : 'doc.gen.bodyNone')}
          confirmLabel={t('doc.gen.confirm')}
          busy={gen.running}
          confirmDisabled={why(asking.p) !== undefined}
          confirmDisabledReason={why(asking.p)}
          onConfirm={() => void create(asking)}
        >
          <Facts
            label={t('doc.gen.preview')}
            items={[
              { label: t('doc.buy.col.what'), value: asking.p.label ?? t('doc.buy.purchase') },
              { label: t('doc.buy.col.date'), value: dayOf(t, asking.p.createdAt) },
              { label: t('doc.col.amount'), value: docMoney(asking.p.amount, asking.p.currency) },
              ...(asking.seen.profile ? buyerFacts(t, asking.seen.profile) : []),
            ]}
          />
        </ConfirmDialog>
      ) : null}
    </Section>
  );
}
