// What a browser holds, as one table: files, history or console.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Band, Button, DataTable, Row, RowNote, Stack, createColumnHelper, formatBytes,
  formatDateTime, showErrorToast, showToast, useDataView, useStrings,
} from '@kit';
import { activity, saveFile, type ActivityRow, type Collection, type Entry } from './data';
import { clearHistory, endFile, savePdfText } from './inside/api';
import { useFault } from './inside/shared';
import insideStrings from './inside/strings.en.json';
import strings from './strings.en.json';

const col = createColumnHelper<ActivityRow>();
export function Records({ entry, kind }: { entry: Entry; kind: Collection }) {
  const t = useStrings(strings);
  const ti = useStrings(insideStrings);
  const fault = useFault();
  const [rows, setRows] = useState<ActivityRow[]>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(false);
  const [words, setWords] = useState(false);
  const [sure, setSure] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    setError(undefined);
    void activity(entry, kind, words).then(setRows, setError).finally(() => setLoading(false));
  }, [entry, kind, words]);
  useEffect(load, [load]);
  const texts = kind === 'history' || words;
  const columns = useMemo(() => [
    col.accessor(row => row.file?.name ?? row.site ?? row.kind ?? '', { id: 'name', header: t(kind), meta: { pinned: true } }),
    ...(kind === 'files' ? [col.accessor(row => row.file?.size ?? 0, { id: 'size', header: t('size'), cell: c => formatBytes(c.getValue()), meta: { priority: 2 } })] : []),
    ...(texts ? [col.accessor(row => row.text ?? '', { id: 'text', header: t(kind === 'history' ? 'pageTitle' : 'message'), meta: { priority: 1 } })] : []),
    col.accessor('time', { header: t(kind === 'files' ? 'expires' : 'time'), cell: c => formatDateTime(c.getValue()), meta: { priority: 2 } }),
  ], [t, kind, texts]);
  const view = useDataView<ActivityRow>({ rows, columns, getRowId: row => row.id, param: kind, search: row => [row.site, row.file?.name, row.kind, row.text], pageSize: 10 });
  const change = (run: Promise<unknown>) => { void run.then(load).catch(reason => showErrorToast(fault(reason, true), reason)); };
  return <Stack gap={2}>
    {kind === 'console' && <RowNote>{entry.session?.engine === 'firefox' ? t('about.console') : ti('capture')}</RowNote>}
    {!!error && <Band tone="danger" error={error}>{t('readError')}</Band>}
    {rows && rows.length > 0 && <DataTable label={t(kind)} columns={columns} view={view} storageKey={`browsers-${kind}`}
      onRefresh={load} countLabel={count => t('records', { count })} noMatch={t('noMatch')}
      actions={({ file }) => file ? [
        { id: 'save', label: t('download'), inline: true, onAction: () => { void saveFile(entry, file).catch(reason => showErrorToast(t('saveError'), reason)); } },
        ...(/\.pdf$/i.test(file.name) ? [{ id: 'words', label: ti('pdfWords'), onAction: () => {
          void savePdfText(entry, file).then(found => { if (!found) showToast({ tone: 'warn', title: ti('pdfNoWords') }); }).catch(reason => showErrorToast(fault(reason), reason));
        } }] : []),
        { id: 'delete', label: ti('deleteFile'), onAction: () => change(endFile(entry, file.id)) },
      ] : []} />}
    {!rows?.length && <Row justify="between">
      <RowNote>{t(rows ? 'none' : 'checking')}</RowNote>
      <Button size="sm" chip={false} busy={loading} onPress={load}>{t('refresh')}</Button>
    </Row>}
    {kind === 'console' && !!rows?.length && !words && <Row><Button size="sm" onPress={() => setWords(true)}>{t('showMessages')}</Button><RowNote>{t('showMessagesWhy')}</RowNote></Row>}
    {kind === 'history' && !!rows?.length && <Row>{sure
      ? <><Button size="sm" onPress={() => { setSure(false); change(clearHistory(entry)); }}>{ti('deleteHistorySure')}</Button><Button size="sm" variant="ghost" onPress={() => setSure(false)}>{ti('cancel')}</Button></>
      : <Button size="sm" variant="ghost" onPress={() => setSure(true)}>{ti('deleteHistory')}</Button>}</Row>}
  </Stack>;
}
