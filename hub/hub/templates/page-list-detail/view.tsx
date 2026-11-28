// The __ID__ page: a list/detail layout (mode `fill`). With nothing selected the
// list is a full-width table; a selection narrows it to a list pane and the detail fills the
// rest. For a light record (a notification, a program) use mode="side": the table stays whole
// and a 440 px inspector opens beside it.
//
// The standard pieces, all from the kit:
//   useDataView   search, filter chips, sort, paging and the open row. Filters, sort, paging and the open row are
//                 kept in the URL (?status, ?sort, ?page, ?sel) and restored on reload; the search text never
//                 reaches the URL (a link's ?q is adopted once and gone after a reload). No-match + Clear filters
//   Drawer + Form + FormFooter   edits; the change outcome locks the form ("Check again" only reads)
//   OutcomeBanner kind=pending   a save that may have gone through: in its drawer, and in the page's band (HeldSave)
//                 while the drawer is closed, with Check again (only reads), Open and the warned Stop tracking
import {
  Button,
  DataTable,
  DetailPage,
  Drawer,
  DrawerCancel,
  EmptyState,
  Facts,
  Form,
  FormFooter,
  ListDetailPage,
  OutcomeBanner,
  Section,
  StatusPill,
  TextButton,
  TextField,
  createColumnHelper,
  formatBytes,
  formatDateTime,
  useDataView,
  useDrawerParam,
  usePendingToast,
  useStrings,
  type RowActionEntry,
  type Tone,
} from '@kit';
import { useMemo, useRef, useState } from 'react';
import { type Item, type ItemStatus, useItems, useSaveItem } from './data';
import { STATUSES, attentionRank, newCreateKey, readBackVerdict, type SentSave } from './logic';
import strings from './strings.en.json';

const TONE: Record<ItemStatus, Tone> = { active: 'ok', paused: 'neutral', failed: 'danger' };
const col = createColumnHelper<Item>();

export default function __PASCAL__Page() {
  const t = useStrings(strings);
  const items = useItems();
  const [editing, openEdit, closeEdit] = useDrawerParam('edit');
  // The save attempt is the page's, never the drawer's: closing the drawer keeps an unknown save, and the page's band
  // (HeldSave) shows it until it is proved or stopped, whether or not its row is listed (AGENTS.md "Attempts bind to
  // their target").
  const attempt = useSaveAttempt(async () => {
    const fresh = await items.refetch();
    // Only a fresh answer proves anything: a failed read (even one that kept the old rows) leaves the outcome unknown.
    return fresh.isError ? undefined : fresh.data;
  });
  // A save that may have gone through while its drawer is closed: the band holds it, so its Check again and its warned
  // Stop tracking never depend on its row (filtered out, on another page, or removed by another writer).
  const held = attempt.held;
  const heldBand = held !== undefined && editing !== held.id ? <HeldSave held={held} attempt={attempt} onOpen={() => openEdit(held.id)} /> : undefined;

  // Every column declares a priority: 1 always shows, 4 drops first as the table narrows.
  const columns = useMemo(
    () => [
      col.accessor('name', { header: t('col.name'), meta: { pinned: true } }),
      col.accessor((r) => attentionRank(r.status), {
        id: 'status',
        header: t('col.status'),
        meta: { width: '120px', priority: 1, list: 'status' },
        cell: (c) => (
          <StatusPill tone={TONE[c.row.original.status]} dot>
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
  const isEmpty = items.data?.length === 0;
  const actions = (r: Item): readonly RowActionEntry[] => [
    { id: 'open', label: t('action.open'), icon: 'arrow-right', onAction: () => view.open(r.id) },
    { id: 'edit', label: t('action.editMenu'), icon: 'pen', onAction: () => openEdit(r.id) },
  ];

  return (
    <>
      <ListDetailPage
        mode="fill"
        storageKey="__ID__"
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          // One accent per screen: the EmptyState's own primary replaces this one while it shows.
          primary: isEmpty ? undefined : { label: t('action.new'), icon: 'plus', onPress: () => openEdit('new') },
        }}
        banner={heldBand}
        list={
          <DataTable
            label={t('title')}
            columns={columns}
            view={view}
            onRetry={() => void items.refetch()}
            onRefresh={() => void items.refetch()}
            noMatch={t('noMatch')}
            countLabel={(n) => t('count', { count: n })}
            onRowAction={(r) => view.open(r.id)}
            actions={actions}
            storageKey="__ID__"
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
            <ItemDetail item={current} onEdit={() => openEdit(current.id)} />
          ) : items.data ? (
            <EmptyState icon="warn" title={t('detail.notFound')} action={<Button onPress={() => view.open(undefined)}>{t('detail.back')}</Button>} />
          ) : null
        }
      />
      {/* The drawer of a target whose save is still to be proved stays, list or no list: its Check again is there. */}
      {editing !== undefined && (items.data !== undefined || (attempt.unresolved && attempt.save.variables?.id === editing)) && (
        <EditDrawer key={editing} editId={editing} item={items.data?.find((i) => i.id === editing)} attempt={attempt} onClose={closeEdit} />
      )}
    </>
  );
}

function ItemDetail({ item, onEdit }: { item: Item; onEdit: () => void }) {
  const t = useStrings(strings);
  return (
    <DetailPage
      header={{
        title: item.name,
        meta: (
          <StatusPill tone={TONE[item.status]} dot>
            {t(`status.${item.status}`)}
          </StatusPill>
        ),
        subtitle: item.owner,
        actions: (
          <Button icon="pen" size="sm" onPress={onEdit}>
            {t('action.edit')}
          </Button>
        ),
      }}
      tabs={[
        {
          id: 'overview',
          label: t('tab.overview'),
          content: (
            <Section title={t('detail.facts')}>
              <Facts
                columns={2}
                items={[
                  { label: t('fact.owner'), value: item.owner },
                  { label: t('fact.updated'), value: formatDateTime(item.updatedAt) },
                  { label: t('fact.size'), value: formatBytes(item.sizeBytes) },
                ]}
              />
            </Section>
          ),
        },
        {
          id: 'activity',
          label: t('tab.activity'),
          content: (
            <Section title={t('detail.activity')}>
              <EmptyState icon="clock" title={t('detail.activityEmpty')} size="compact" />
            </Section>
          ),
        },
      ]}
    />
  );
}

type SaveAttempt = ReturnType<typeof useSaveAttempt>;

const PENDING = { kind: 'pending' as const };

/**
 * The page's one save and its read-back. Check again only READS: it refetches the rows and settles the save as done
 * when the change shows up there (a create: only the row its answer named or the row carrying its own create key),
 * and otherwise keeps it pending (logic.ts readBackVerdict): a row under another name never lifts the lock, as
 * another writer may have renamed it after this save landed. It never resends. Every read-back result is bound to the attempt it checked: one that
 * answers after that attempt was stopped or replaced changes nothing. Stop tracking (the kit OutcomeBanner's warned
 * close, in the drawer or, while the drawer is closed, in the page's band) frees only the attempt it was opened for,
 * and only while that attempt is still unresolved.
 */
function useSaveAttempt(readBack: () => Promise<Item[] | undefined>) {
  const save = useSaveItem();
  const [settled, setSettled] = useState<object | null>(null);
  // What the last Check again of an attempt found, kept with the attempt it read for.
  const [result, setResult] = useState<{ of: object; kind: 'unread' | 'unknown' } | null>(null);
  // The Check again out now, kept with the attempt it reads for (a token per read: only the read that set it clears it).
  const [checking, setChecking] = useState<{ of: object; token: number } | null>(null);
  const reads = useRef(0);
  const sent = save.variables;
  // In flight, or answered "may have gone through" and not yet proved either way: nothing else is sent meanwhile.
  const unresolved = sent !== undefined && settled !== sent && (save.isPending || save.data?.outcome === 'pending');
  // The attempt now current and whether it is still unresolved, read after an await or a warning (a render's values
  // are that render's).
  const current = useRef({ sent, unresolved });
  current.current = { sent, unresolved };
  return {
    save,
    unresolved,
    /** Whether a Check again is out for the attempt shown (another attempt's read never marks this one busy). */
    checkingFor: (v: object | undefined) => v !== undefined && checking?.of === v,
    /** What the last Check again of the attempt shown found ('unread': the list could not be read). */
    resultFor: (v: object | undefined) => (v !== undefined && result?.of === v ? result.kind : undefined),
    /** The outcome of the save sent for `target` ('new' for a create); undefined for any other target. */
    outcomeFor: (target: string | undefined) =>
      sent === undefined || sent.id !== target ? undefined : settled === sent ? ('done' as const) : (save.data?.outcome ?? (save.isError ? ('failed' as const) : undefined)),
    /** The save that may have gone through and is not proved or stopped yet (its answer came: not one still in flight). */
    held: unresolved && !save.isPending && save.data?.outcome === 'pending' ? sent : undefined,
    /** A save for another target is in flight or unknown: nothing else is sent until it is settled. */
    heldElsewhere: (target: string | undefined) => unresolved && sent !== undefined && sent.id !== target,
    send: (v: { id: string; name: string }) => {
      setSettled(null);
      setResult(null);
      // A create carries its own key, so a later read can tell its row from another writer's of the same name.
      save.mutate(v.id === 'new' ? { ...v, createKey: newCreateKey() } : v);
    },
    /**
     * Check again. Answers as the kit's checks do (the leave toast closes on `true`, says "Couldn't check" on `false`):
     * true once a read settled the attempt, or when the attempt it was asked for is no longer tracked (stopped or
     * replaced); false when the list could not be read; undefined while the save is still not known either way.
     */
    check: async (): Promise<boolean | undefined> => {
      const v = current.current.sent;
      if (!v || !current.current.unresolved) return true;
      const createdId = save.data?.data?.id;
      const token = ++reads.current;
      setChecking({ of: v, token });
      try {
        const rows = await readBack();
        // Answered after this attempt was stopped or replaced: it proves nothing about the one now shown.
        if (current.current.sent !== v || !current.current.unresolved) return true;
        if (!rows) {
          setResult({ of: v, kind: 'unread' });
          return false;
        }
        if (readBackVerdict(v, rows, createdId) === 'done') {
          setSettled(v);
          // Settled now, not at the next render: a Check again pressed before it reads nothing again.
          current.current = { sent: v, unresolved: false };
          return true;
        }
        setResult({ of: v, kind: 'unknown' });
        return undefined;
      } finally {
        setChecking((c) => (c?.token === token ? null : c));
      }
    },
    /** Stop tracking the attempt the person was shown (`shown`), after the kit's warning; any other attempt stays. */
    stop: (shown: SentSave) => {
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      if (current.current.sent === shown && current.current.unresolved) save.reset();
    },
  };
}

/**
 * The page's place for a save that may have gone through while its drawer is closed. Its row may be filtered out, on
 * another page or removed by another writer, so the band never depends on it: Check again reads the list (the same
 * check as the drawer's), Stop tracking frees this attempt only, after the kit's warning, and Open brings back its
 * drawer, which shows the save whether or not its row is listed.
 */
function HeldSave({ held, attempt, onOpen }: { held: SentSave; attempt: SaveAttempt; onOpen: () => void }) {
  const t = useStrings(strings);
  const found = attempt.resultFor(held);
  return (
    <OutcomeBanner
      kind="pending"
      attempt={held}
      title={t(held.id === 'new' ? 'held.titleNew' : 'held.title', { name: held.name })}
      known={t('edit.known')}
      checkLine={t('edit.checkLine')}
      result={found === 'unknown' ? t('edit.resultUnknown') : found === 'unread' ? t('edit.resultUnread') : null}
      stopLine={t('held.stopLine')}
      onCheck={() => void attempt.check()}
      checking={attempt.checkingFor(held)}
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      onDismiss={() => attempt.stop(held)}
      actions={<TextButton onPress={onOpen}>{t('held.open')}</TextButton>}
    />
  );
}

/**
 * Create or rename in a drawer, bound to the requested `editId` (the URL's), never to whether its row is still listed
 * or the list is read at all: a save whose row disappeared, or whose list read failed, keeps its Check again here. A
 * save that may have gone through is the kit OutcomeBanner above the locked form (Check again, and Stop tracking after
 * its own warning, bound to this attempt); otherwise the footer has the outcome ("Saved") and Save. A drawer opened
 * after its target's last save settled starts clean: that earlier Saved is not its own.
 */
function EditDrawer({ editId, item, attempt, onClose }: { editId: string; item: Item | undefined; attempt: SaveAttempt; onClose: () => void }) {
  const t = useStrings(strings);
  const isNew = editId === 'new';
  const target = editId;
  const sent = attempt.save.variables;
  const mine = sent !== undefined && sent.id === target;
  // The settled save this drawer found when it opened (an earlier drawer's): its outcome is not shown here.
  const [before] = useState(() => (mine && !attempt.unresolved ? sent : undefined));
  const outcome = sent !== undefined && sent === before ? undefined : attempt.outcomeFor(target);
  const pendingHere = mine && attempt.unresolved;
  // Reopened on its own unknown save: the form shows what was sent (locked), never the row's current name.
  const [name, setName] = useState(pendingHere && sent ? sent.name : (item?.name ?? ''));
  const busy = attempt.save.isPending && mine;
  const held = attempt.heldElsewhere(target);
  // This drawer's save may have gone through: the banner holds it (the form stays locked through its outcome).
  const unknown = pendingHere && outcome === 'pending' && sent !== undefined ? sent : undefined;
  const found = attempt.resultFor(unknown);
  // Closed (or left) while unknown: the kit's toast keeps the outcome and its Check again in reach.
  usePendingToast(unknown ? PENDING : null, attempt.check);
  // Once Saved, the sent name is the form's baseline: the draft is clean (the read-back refreshes the row itself).
  const baseline = outcome === 'done' && sent ? sent.name : (item?.name ?? '');
  const dirty = name.trim() !== '' && name.trim() !== baseline;
  // An edit needs its row, unless this drawer's own save is still to be proved (then only Check again acts).
  const listed = isNew || item !== undefined;
  const shown = listed || pendingHere;
  const submit = () => {
    if (!dirty || !listed || held) return;
    attempt.send({ id: target, name: name.trim() });
  };
  return (
    <Drawer
      // The panel's remembered-width name, unique per page id; Drawer.resizekeys.test fails on a duplicate after scaffolding.
      resizeKey="__ID__-edit"
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={isNew ? t('edit.newTitle') : t('edit.title')}
      subtitle={item?.name}
      size="sm"
      dirty={dirty && outcome !== 'done' && !unknown}
      busy={busy}
      footer={
        unknown ? (
          <DrawerCancel label={t('edit.close')} />
        ) : shown ? (
          <FormFooter dirty={dirty} busy={busy} outcome={outcome} onSubmit={submit} submitLabel={t('edit.save')} submitDisabled={held || !listed} reason={held ? t('edit.heldElsewhere', { name: sent?.name ?? '' }) : !listed ? t('edit.notFound') : undefined} />
        ) : undefined
      }
    >
      {unknown && (
        <OutcomeBanner
          kind="pending"
          attempt={unknown}
          known={t('edit.known')}
          checkLine={t('edit.checkLine')}
          result={found === 'unknown' ? t('edit.resultUnknown') : found === 'unread' ? t('edit.resultUnread') : null}
          stopLine={t('edit.stopLine')}
          onCheck={() => void attempt.check()}
          checking={attempt.checkingFor(unknown)}
          onDismiss={() => attempt.stop(unknown)}
        />
      )}
      {shown ? (
        <Form onSubmit={submit} busy={busy} outcome={outcome} locked={held || !listed}>
          <TextField label={t('edit.name')} value={name} onChange={setName} reserveError />
        </Form>
      ) : (
        <EmptyState icon="warn" title={t('edit.notFound')} size="sm" />
      )}
    </Drawer>
  );
}
