// The demo page: a list/detail layout (shell mode `fill`). With nothing selected the
// list is a full-width table; a selection narrows it to a list pane and the detail fills the
// rest. For a light record (a notification, a program) use mode="side": the table stays whole
// and a 440 px inspector opens beside it.
//
// The standard pieces, all from the kit:
//   useDataView   search, filter chips, sort, paging and the open row, kept in the URL
//                 (?q, ?status, ?sort, ?page, ?sel), restored on reload, no-match + Clear filters
//   Drawer + Form + FormFooter   edits; the change outcome locks the form ("Check again" only reads)
import {
  Button,
  ConfirmDialog,
  DataTable,
  DetailFooter,
  DetailPage,
  Drawer,
  EmptyState,
  Facts,
  Form,
  FormFooter,
  ListDetailPage,
  MarkCell,
  Monogram,
  Row,
  AnatomySection,
  openShortcutsSheet,
  StatusPill,
  TextField,
  createColumnHelper,
  formatBytes,
  formatDateTime,
  useDataView,
  useDrawerParam,
  useSearchParam,
  useStopQuestion,
  useStrings,
  type RowActionEntry,
  type Tone,
} from '@kit';
import { useCore } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { type Attempt, type Item, type ItemStatus, type SaveVars, dropSettled, keepAttempt, replaceShown, unresolved, useAttempts, useItems, useSaveItem } from './data';
import { STATUSES, attentionRank } from './logic';
import strings from './strings.en.json';

// Keyed by the item's ID: the kit's one mark palette, the same tint on every page.
function itemMark(item: Item) {
  return <Monogram name={item.name} tintKey={item.id} />;
}

/** The create attempt's own reference: a row carrying it is the created one. Random per attempt (122 bits), so two
 *  tabs creating in the same millisecond never share one. */
const newRef = (): string => `demo-${crypto.randomUUID()}`;

const TONE: Record<ItemStatus, Tone> = { active: 'ok', paused: 'neutral', failed: 'danger' };
const col = createColumnHelper<Item>();

/** The Demo page: a reference list-detail screen backed by fixture data. */
export default function DemoPage() {
  const t = useStrings(strings);
  const items = useItems();
  const [editing, openEdit, closeEdit] = useDrawerParam('edit');
  // Demo only: ?mode=side shows the inspector mode on the same data.
  const [modeParam] = useSearchParam('mode');

  // Every column declares a priority: 1 always shows, 4 drops first as the table narrows.
  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: { pinned: true },
        cell: (c) => <MarkCell mark={itemMark(c.row.original)} weight="strong">{c.getValue()}</MarkCell>,
      }),
      col.accessor((r) => attentionRank(r.status), {
        id: 'status',
        header: t('col.status'),
        meta: { width: '120px', priority: 1, list: 'status' },
        cell: (c) => (
          <StatusPill tone={TONE[c.row.original.status]} dot columnLabels={[t('status.active'), t('status.paused'), t('status.failed')]}>
            {t(`status.${c.row.original.status}`)}
          </StatusPill>
        ),
      }),
      col.accessor('owner', { header: t('col.owner'), meta: { width: '22%', priority: 2 } }),
      col.accessor('updatedAt', { header: t('col.updated'), cell: (c) => formatDateTime(c.getValue()), meta: { width: '200px', priority: 3 } }),
      col.accessor('sizeBytes', { header: t('col.size'), cell: (c) => formatBytes(c.getValue()), meta: { align: 'end', width: '104px', priority: 4 } }),
    ],
    [t],
  );

  const view = useDataView<Item>({
    rows: items.data,
    columns,
    getRowId: (r) => r.id,
    search: ['name', 'owner'],
    filters: [
      { id: 'status', label: t('filter.status'), value: (r) => r.status, options: STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })) },
    ],
    sort: 'status',
    pageSize: 50,
    isLoading: items.isPending,
    error: items.error,
  });

  const current = items.data?.find((i) => i.id === view.activeId);
  // An edit opens only on an item the list holds; `new` is the explicit create. An ?edit= naming nothing opens nothing.
  const listed = editing === undefined || editing === 'new' ? undefined : items.data?.find((i) => i.id === editing);
  // Once open, the drawer stays on the item it opened on, even while a refresh leaves the item out; only a first send
  // needs the item listed now (EditDrawer `gone`).
  const [opened, setOpened] = useState<Item | null>(null);
  if (listed && opened !== listed) setOpened(listed);
  if (!listed && opened && opened.id !== editing) setOpened(null);
  // Saves by account and target, kept outside the page (data.ts): leaving Demo, closing the drawer or a refresh that
  // leaves the item out keeps an unresolved one, so a reopened drawer shows it held, never a fresh form that would send
  // it again. A rename's attempt keeps the item it was sent for, so its drawer reopens while the item is still missing;
  // an ?edit= naming an unlisted item with no attempt still opens nothing. Only an unresolved save holds its target; a
  // settled one is let go whichever way its drawer goes (its close, Back, leaving the page) and when a drawer opens on
  // a target whose answer came in after its drawer was gone, so the next drawer starts from a fresh form.
  const account = useCore().account ?? '';
  const attempts = useAttempts(account);
  const keep = (target: string, a: Attempt | undefined) => keepAttempt(account, target, a);
  const heldAttempt = editing === undefined || editing === 'new' ? undefined : attempts.get(editing);
  const held = unresolved(heldAttempt) ? heldAttempt.item : undefined;
  const editItem = listed ?? (opened && opened.id === editing ? opened : undefined) ?? held;
  useEffect(() => {
    if (editing === undefined) return;
    dropSettled(account, editing);
    return () => dropSettled(account, editing);
  }, [account, editing]);
  const close = () => {
    if (editing !== undefined) dropSettled(account, editing);
    closeEdit();
  };
  const isEmpty = items.data?.length === 0;
  const counts = useMemo(() => {
    const totals: Record<ItemStatus, number> = { active: 0, paused: 0, failed: 0 };
    for (const row of view.matchedRows) totals[row.status]++;
    return totals;
  }, [view.matchedRows]);
  const actions = (r: Item): readonly RowActionEntry[] => [
    { id: 'open', label: t('action.open'), icon: 'arrow-right', onAction: () => view.open(r.id) },
    { id: 'edit', label: t('action.editMenu'), icon: 'pen', onAction: () => openEdit(r.id) },
  ];

  return (
    <>
      <ListDetailPage
        mode={modeParam === 'side' ? 'side' : 'fill'}
        storageKey="demo"
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          meta: !items.error && view.matched > 0 ? (
            <Row wrap>
              {STATUSES.map((status) => (
                <StatusPill key={status} tone={TONE[status]} dot>
                  {t(`status.${status}`)} {counts[status]}
                </StatusPill>
              ))}
            </Row>
          ) : undefined,
          actions: <Button variant="ghost" icon="command" shortcut="?" onPress={openShortcutsSheet}>{t('shortcuts')}</Button>,
          // Editing takes priority while an item is open. The empty state has its own create action.
          primaryQuiet: Boolean(current),
          primary: isEmpty ? undefined : { label: t('action.new'), icon: 'plus', onPress: () => openEdit('new') },
        }}
        list={
          <DataTable
            label={t('title')}
            columns={columns}
            search={t('search')}
            view={view}
            onRetry={() => void items.refetch()}
            onRefresh={() => void items.refetch()}
            noMatch={t('noMatch')}
            countLabel={(n) => t('count', { count: n })}
            onRowAction={(r) => view.open(r.id)}
            actions={actions}
            storageKey="demo"
            empty={
              <EmptyState
                icon="apps"
                title={t('empty.title')}
                body={t('empty.body')}
                action={
                  <Button variant="primary" icon="plus" onPress={() => openEdit('new')}>
                    {t('action.new')}
                  </Button>
                }
              />
            }
          />
        }
        detail={
          view.activeId === undefined ? null : current ? (
            <ItemDetail item={current} />
          ) : items.data ? (
            <EmptyState icon="warn" title={t('detail.notFound')} action={<Button onPress={() => view.open(undefined)}>{t('detail.back')}</Button>} />
          ) : null
        }
        detailFooter={current ? (
          <DetailFooter>
            <Button variant="primary" icon="pen" onPress={() => openEdit(current.id)}>
              {t('action.edit')}
            </Button>
          </DetailFooter>
        ) : undefined}
      />
      {(editing === 'new' || editItem) && (
        <EditDrawer
          key={editing}
          isNew={editing === 'new'}
          item={editItem}
          gone={editing !== 'new' && !listed}
          attempt={attempts.get(editing === 'new' ? 'new' : (editItem?.id ?? ''))}
          onAttempt={(a) => keep(editing === 'new' ? 'new' : (editItem?.id ?? ''), editing === 'new' ? a : { ...a, item: editItem })}
          onShown={(shown, next) => replaceShown(account, editing === 'new' ? 'new' : (editItem?.id ?? ''), shown, next && editing !== 'new' ? { ...next, item: editItem } : next)}
          onClose={close}
          // A failed refetch keeps the old rows: it is no fresh answer, so it proves nothing.
          readBack={async () => {
            const r = await items.refetch();
            return r.isError ? undefined : r.data;
          }}
        />
      )}
    </>
  );
}

function ItemDetail({ item }: { item: Item }) {
  const t = useStrings(strings);
  return (
    <DetailPage
      header={{
        leading: itemMark(item),
        title: item.name,
        meta: (
          <StatusPill tone={TONE[item.status]} dot>
            {t(`status.${item.status}`)}
          </StatusPill>
        ),
      }}
      tabs={[
        {
          id: 'overview',
          label: t('tab.overview'),
          content: (
            <AnatomySection id="demo-facts" title={t('detail.facts')} state={{ kind: 'ready' }}>
              <Facts
                layout="spec" columns={1}
                items={[
                  { label: t('fact.owner'), value: item.owner },
                  { label: t('fact.updated'), value: formatDateTime(item.updatedAt) },
                  { label: t('fact.size'), value: formatBytes(item.sizeBytes) },
                ]}
              />
            </AnatomySection>
          ),
        },
        {
          id: 'activity',
          label: t('tab.activity'),
          content: (
            <AnatomySection id="demo-activity" title={t('detail.activity')} description={t('detail.activityEmpty')} />
          ),
        },
      ]}
    />
  );
}

/**
 * Create or rename in a drawer. The outcome lives in the footer: "Saved", or the unknown-outcome lock. Check again only READS: it
 * refetches the list and settles the outcome only when the change shows up there. A rename is proved by its item with
 * the new name; a create only by a row carrying the attempt's own ref (a row of the same name proves nothing). Nothing
 * else settles it: a row that is not there yet, or a read that failed, leaves it "may have gone through", and nothing
 * is sent again. The one other way out of that hold is Stop tracking, behind a warning: it lets go of the save that
 * is shown when the question opens, and of no other. A proof read back settles only the save it is read for.
 */
function EditDrawer({ item, isNew, gone, attempt, onAttempt, onShown, onClose, readBack }: { item: Item | undefined; isNew: boolean; gone: boolean; attempt: Attempt | undefined; onAttempt: (a: Attempt) => void; onShown: (shown: Attempt, next: Attempt | undefined) => void; onClose: () => void; readBack: () => Promise<Item[] | undefined> }) {
  const t = useStrings(strings);
  const save = useSaveItem();
  // An unresolved save opens with the name it sent; a settled one (let go as the drawer opens) never prefills.
  const [name, setName] = useState(unresolved(attempt) ? attempt.vars.name : (item?.name ?? ''));
  const sending = attempt !== undefined && attempt.outcome === undefined;
  const outcome = attempt?.outcome;
  // A rename the list no longer holds is never sent: its item may be gone. The drawer stays only to show it.
  const blocked = gone && !unresolved(attempt);
  const dirty = !blocked && name.trim() !== '' && name.trim() !== (item?.name ?? '');
  const submit = () => {
    // A save on its way or held "may have gone through" is never sent again from here.
    if (!dirty || sending || outcome === 'pending') return;
    const target = isNew ? 'new' : item?.id;
    if (!target) return;
    const vars: SaveVars = isNew ? { id: target, name: name.trim(), ref: newRef() } : { id: target, name: name.trim() };
    onAttempt({ vars });
    // The answer is kept by the page under its target, also once this drawer is gone.
    save.mutateAsync(vars).then(
      (r) => onAttempt({ vars, outcome: r.outcome }),
      () => onAttempt({ vars, outcome: 'failed' }),
    );
  };
  // The question belongs to the save it opens for: it closes when that save settles or another takes its place.
  const stop = useStopQuestion(attempt, outcome === 'pending');
  const check = async () => {
    const shown = attempt;
    const sent = shown?.vars;
    if (!shown || !sent || outcome !== 'pending') return;
    const rows = await readBack();
    if (!rows) return;
    if (rows.some((r) => (sent.id === 'new' ? sent.ref !== undefined && r.ref === sent.ref : r.id === sent.id && r.name === sent.name))) onShown(shown, { vars: sent, outcome: 'done' });
  };
  return (
    <>
    <Drawer overlayId="demo-item-drawer" resizeKey="demo-view"
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={isNew ? t('edit.newTitle') : t('edit.title')}
      subtitle={isNew ? t('edit.createHelp') : t('edit.renameHelp')}
      size="sm" height="fit"
      dirty={dirty && outcome !== 'done'}
      {...(sending ? {} : { guardParams: ['edit'] })}
      busy={sending}
      footer={<FormFooter explain dirty={dirty} busy={sending} outcome={outcome} onCheck={check} onSubmit={submit} submitLabel={t('edit.save')} />}
    >
      <Form onSubmit={submit} busy={sending} outcome={outcome} onCheck={check}>
        <TextField label={t('edit.name')} value={name} onChange={setName} isDisabled={blocked} description={blocked ? t('edit.gone') : undefined} reserveError />
        {attempt && outcome === 'pending' && (
          <Button variant="secondary" onPress={() => stop.ask(() => onShown(attempt, undefined))}>
            {t('edit.stop')}
          </Button>
        )}
      </Form>
    </Drawer>
    <ConfirmDialog overlayId="demo-edit-stop" isOpen={stop.open} onOpenChange={(o) => { if (!o) stop.close(); }} title={t('edit.stopTitle')} body={t('edit.stopBody')} confirmLabel={t('edit.stopConfirm')} tone="danger" onConfirm={stop.confirm} />
    </>
  );
}
