// What changed in the folder, in a terminal: the commit box, the files as a table, and under it the change of the chosen one. The web has
// the files and the change side by side (Changes.tsx); both take the same props and keep the chosen file in the address.
import { CodeBlock, DataTable, EmptyState, RowNote, Stack, createColumnHelper, useSearchParam, useStrings } from '@kit';
import { useMemo } from 'react';
import strings from '../strings.en.json';
import type { ChangesProps } from './Changes';
import type { ChangedFile } from './patch.pure';

const col = createColumnHelper<ChangedFile>();

export function Changes({ files, fresh, truncated, commit }: ChangesProps) {
  const t = useStrings(strings);
  const [asked, setAsked] = useSearchParam('file');
  const columns = useMemo(() => [
    col.accessor('path', { header: t('changes.file'), meta: { pinned: true, list: 'primary' } }),
    col.accessor('kind', { header: t('changes.kind'), cell: (c) => t(`changes.kind.${c.getValue()}` as const), meta: { list: 'meta' } }),
    col.display({
      id: 'lines', header: t('changes.lines'),
      // As on the web: a side without lines is left out ("−5", never "+0 −5").
      cell: (c) => {
        const { binary, added, removed } = c.row.original;
        return binary ? t('changes.binary') : added && removed ? t('changes.lineCount', { added: String(added), removed: String(removed) }) : added ? `+${added}` : removed ? `−${removed}` : null;
      },
      meta: { list: 'meta' },
    }),
    col.display({ id: 'staged', header: t('changes.group.staged'), cell: (c) => (c.row.original.staged ? t('changes.group.staged') : null), meta: { list: 'meta' } }),
  ], [t]);
  const file = files?.find((f) => f.path === asked);
  const parts = file ? [file.staged, file.open].filter((p) => p !== null) : [];
  return (
    <Stack gap={2}>
      {fresh > 0 ? <RowNote>{t('changes.untracked', { count: fresh })}</RowNote> : null}
      {truncated ? <RowNote>{t('changes.truncated')}</RowNote> : null}
      {commit}
      <DataTable<ChangedFile>
        label={t('changes.table')}
        countLabel={(n) => t('changes.count', { count: n })}
        data={files}
        columns={columns}
        getRowId={(f) => f.path}
        isLoading={!files}
        empty={<EmptyState size="compact" icon="check" title={t('changes.empty')} />}
        onRowAction={(f) => setAsked(f.path, { keepScroll: true })}
        {...(file ? { activeId: file.path } : {})}
        noViewMenu
        sortParam={false}
      />
      {file ? parts.map((p) => (
        <CodeBlock key={p === file.staged ? 'staged' : 'open'} label={t('changes.diffOf', { path: file.path })} code={p.text} lang="diff" />
      )) : files?.length ? <RowNote>{t('changes.pick')}</RowNote> : null}
    </Stack>
  );
}
