// Each row opens the computer's Connect tab when available. Show only the key type, tail and cleaned comment.
// The web lists the comment beside the tail and reveals its full text on focus or touch. The terminal stacks it below.
import { hostEnv, realmDomain, useRealms } from '@core';
import { CellLines, DataTable, EmptyState, Row, RowNote, StatusPill, createColumnHelper, followPageLink, maskId, useDataView, useGo, usePageLink, useStrings } from '@kit';
import { useMemo } from 'react';
import { links as computers } from '../../computers/links';
import { type ComputerKey, useComputerKeys } from '../data';
import { cleanLabel, keySummary } from '../logic';
import strings from '../strings.en.json';

interface KeyRow extends ComputerKey {
  summary: ReturnType<typeof keySummary>;
}

const col = createColumnHelper<KeyRow>();

/** Limit untrusted comments without shortening the text a tooltip or a screen reader gets. */
function commentOf(row: KeyRow) {
  const comment = row.summary?.comment;
  return comment ? <RowNote cut><bdi>{cleanLabel(comment, 256)}</bdi></RowNote> : null;
}

/** The name a row shows and is named by: the computer's own, else its masked id (a full 24-hex id never shows). */
const shownName = (r: ComputerKey): string => r.name ?? maskId(r.id);

/** Which words the section uses: every realm's computers, one realm's, or one realm's with a way to the rest. */
function useKeysScope(): 'all' | 'realm' | 'realmSwitch' {
  const r = useRealms();
  if (r.selected === 'all' || !realmDomain()) return 'all';
  return r.pinned === null && (r.rows?.length ?? 0) > 1 ? 'realmSwitch' : 'realm';
}

/** Read-only list of computers and their configured SSH key summary, opening each computer's Connect tab. */
export function KeysSection() {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  const go = useGo();
  const link = usePageLink('computers');
  const q = useComputerKeys();
  const scope = useKeysScope();
  const one = scope !== 'all';
  const rows = useMemo(() => q.data?.rows.map((r) => ({ ...r, summary: keySummary(r.key) })), [q.data?.rows]);
  const hasRows = (rows?.length ?? 0) > 0;
  // Inside the Hub the exact place (the computer's Connect tab); a classic fallback opens the page itself.
  const open = link ? (r: ComputerKey) => (link.kind === 'hub' ? go(computers.connect(r.handle)) : followPageLink(link, go)) : null;

  const columns = useMemo(
    () => [
      col.accessor(shownName, {
        id: 'computer',
        header: t('k.col.computer'),
        meta: { pinned: true, list: 'primary' },
        cell: (c) => <bdi>{cleanLabel(c.getValue(), 40)}</bdi>,
      }),
      col.accessor((r) => (r.key ? 1 : 0), {
        id: 'key',
        header: t('k.col.key'),
        meta: { mono: true, list: 'meta', listWraps: !web },
        cell: (c) => {
          const k = c.row.original.summary;
          if (!k) return <StatusPill tone="neutral" dot={web}>{t('k.none')}</StatusPill>;
          if (!k.type) return t('k.unknownType');
          if (web) return <bdi>{k.type} {t('k.tail', { tail: k.tail })}</bdi>;
          // The terminal draws the type and the tail as two words of their own: "…AcctKey1" is one token, an id
          // shortened at its start, where "ED25519 …AcctKey1" as one text would read as words cut in the middle.
          return (
            <CellLines>
              <Row gap={1}>
                <bdi>{k.type}</bdi>
                <bdi>{t('k.tail', { tail: k.tail })}</bdi>
              </Row>
              {commentOf(c.row.original)}
            </CellLines>
          );
        },
      }),
      col.display({
        id: 'comment',
        header: t('k.col.key'),
        meta: { table: false, list: 'meta', listWraps: true },
        cell: (c) => web ? commentOf(c.row.original) : null,
      }),
    ],
    [t, web],
  );

  const view = useDataView<KeyRow>({
    rows,
    columns,
    getRowId: (r) => r.id,
    search: (r) => [shownName(r), r.summary?.comment ?? ''],
    param: 'keys',
    sort: 'computer',
    pageSize: 50,
    isLoading: q.isPending,
    error: q.error,
  });

  // The scope and partial-list notes sit in the table's own toolbar note. An empty list draws its empty state alone
  // (no toolbar), so there the partial note is the empty state's body: "No computers" never reads as the whole answer.
  const noteText =
    q.data && !q.data.whole
      ? t(one ? 'k.partialRealm' : 'k.partial')
      : q.data && q.data.whole && q.data.rows.length > 0 && one
        ? t(scope === 'realm' ? 'k.realmNote' : 'k.realmNoteSwitch')
        : undefined;
  const note = noteText ? <RowNote>{noteText}</RowNote> : undefined;

  return (
    <DataTable
      label={t('k.title')}
      view={view}
      columns={columns}
      presentation={web ? 'list' : 'auto'}
      bare={web && !hasRows && Boolean(q.error)}
      search={web && !hasRows ? false : undefined}
      onRetry={() => void q.refetch()}
      onRefresh={() => void q.refetch()}
      // Without Computers nothing opens: false keeps the table's default (the view's own open) off.
      {...(open ? {} : { onRowAction: false as const })}
      actions={(r) => {
        if (!open) return [];
        // The row's own open (never a drawn button or a ⋯ item); its label names the chevron on a touch screen.
        const name = cleanLabel(shownName(r), 40);
        const add = !r.summary;
        return [{ id: 'ssh', label: t(add ? 'k.add' : 'k.open', { name }), rowOpen: true, onAction: () => open(r) }];
      }}
      countLabel={(n) => t('count.computers', { count: n })}
      toolbarNote={note}
      fill={false}
      noViewMenu
      empty={
        <EmptyState
          icon="terminal"
          size={web && q.data?.whole ? 'compact' : 'sm'}
          title={t(one ? 'k.emptyRealm' : 'k.empty')}
          {...(q.data && !q.data.whole ? { body: t(one ? 'k.partialRealm' : 'k.partial') } : {})}
        />
      }
    />
  );
}
