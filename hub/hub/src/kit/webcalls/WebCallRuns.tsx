// The runs of one scheduled web request: when, what the other side answered with, how long it took, and the answer itself behind
// each row. Schedules and Logs show the same part. The list of runs does not hold the codes, so the runs in sight are read one by one,
// a few at a time; an ended run never changes, so each is read once, but for an answer saved to a file, which can go.
import { hostEnv, useVisible } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, CodeBlock, type ColumnDef, createColumnHelper, DataTable, ErrorState, formatBytes, formatDateTime, formatNumber, Row, RowNote, Skeleton, Stack, StatusPill, TextButton, When, useStrings,
} from '@kit';
import { answerOf, type CallAnswer, type CallRun, type RunList, runsOf, toneOfCode } from './runs.pure';
import strings from './strings.en.json';

/** The two reads, as the page that shows this makes them (the raw answers of the Curl program), and the filter for their texts. */
export interface WebCallReads {
  runs: (schedule: string, limit: number, signal: AbortSignal) => Promise<unknown>;
  job: (id: string, signal: AbortSignal) => Promise<unknown>;
  /** Hides what looks like a key in a text: the one Logs uses, loaded with the first answer. */
  mask: () => Promise<(text: string) => string>;
}

export interface WebCallRunsProps {
  /** The id of the schedule. */
  schedule: string;
  reads: WebCallReads;
  /** The page's own column for a run's moment (its clock, its words), in place of the one here. */
  columns?: ColumnDef<CallRun, number>[];
  /** A new value reads the runs again (a Refresh, a newer last run). */
  tick?: string | number;
}

type Known = CallAnswer | 'large' | 'gone' | 'failed';
const STEP = 10;
const LIMIT = 50;
/** Answers read at the same time. */
const AT_ONCE = 3;
/** While a run is on its way, how often the runs are read again. */
const RUNNING_EVERY_MS = 5000;
const codeOf = (e: unknown): unknown => (e !== null && typeof e === 'object' ? (e as { code?: unknown }).code : undefined);
const statusOf = (e: unknown): unknown => (e !== null && typeof e === 'object' ? (e as { status?: unknown }).status : undefined);
const isAnswer = (k: Known | undefined): k is CallAnswer => typeof k === 'object';

export function WebCallRuns({ schedule, reads, columns: own, tick }: WebCallRunsProps) {
  const t = useStrings(strings);
  const [shown, setShown] = useState(STEP);
  const [again, setAgain] = useState(0);
  const [list, setList] = useState<RunList | 'busy' | { error: unknown }>('busy');
  const [known, setKnown] = useState<ReadonlyMap<string, Known>>(new Map());
  // Answers read before the last Refresh that may have changed since: one saved to a file, which can be deleted or overwritten.
  const [old, setOld] = useState<ReadonlySet<string>>(new Set());
  const now = useRef(known);
  now.current = known;
  const [beat, setBeat] = useState(0);
  const limit = Math.ceil(shown / LIMIT) * LIMIT;

  useEffect(() => {
    const ac = new AbortController();
    // The runs shown stay while they are read again.
    setList((l) => (l === 'busy' || 'error' in l ? 'busy' : l));
    // An answer that could not be read is asked for again with them.
    setKnown((k) => ([...k.values()].includes('failed') ? new Map([...k].filter(([, a]) => a !== 'failed')) : k));
    setOld(new Set([...now.current].filter(([, a]) => isAnswer(a) && a.file !== undefined).map(([id]) => id)));
    reads.runs(schedule, limit, ac.signal).then(
      (raw) => { if (!ac.signal.aborted) setList(runsOf(raw, schedule)); },
      (error: unknown) => { if (!ac.signal.aborted) setList({ error }); },
    );
    return () => ac.abort();
  }, [reads, schedule, limit, tick, again]);

  const all = list !== 'busy' && 'runs' in list ? list.runs : undefined;
  const runs = useMemo(() => all?.slice(0, shown) ?? [], [all, shown]);
  // A run on its way: the runs are read again until it has ended, while the page is in sight. One failed read changes nothing shown.
  const visible = useVisible();
  const underway = visible && runs.some((r) => r.state === 'running');
  useEffect(() => {
    if (!underway) return undefined;
    const ac = new AbortController();
    const timer = setTimeout(() => {
      reads.runs(schedule, limit, ac.signal).then((raw) => { if (!ac.signal.aborted) setList(runsOf(raw, schedule)); }, () => undefined)
        .finally(() => { if (!ac.signal.aborted) setBeat((n) => n + 1); });
    }, RUNNING_EVERY_MS);
    return () => { clearTimeout(timer); ac.abort(); };
  }, [underway, beat, reads, schedule, limit]);
  const missing = runs.filter((r) => r.state !== 'running' && (!known.has(r.id) || old.has(r.id))).map((r) => r.id).slice(0, AT_ONCE).join(' ');
  useEffect(() => {
    if (!missing) return undefined;
    const ac = new AbortController();
    const read = (id: string): Promise<[string, Known]> => Promise.all([reads.job(id, ac.signal), reads.mask()]).then(
      ([raw, mask]) => [id, answerOf(raw, mask)],
      (e: unknown) => [id, codeOf(e) === 'too_large' ? 'large' : statusOf(e) === 404 ? 'gone' : 'failed'],
    );
    void Promise.all(missing.split(' ').map(read)).then((got) => {
      if (ac.signal.aborted) return;
      // An answer already shown stays when reading it again fails.
      setKnown((k) => new Map([...k, ...got.filter(([id, a]) => a !== 'failed' || !isAnswer(k.get(id)))]));
      setOld((o) => new Set([...o].filter((id) => !got.some(([g]) => g === id))));
    });
    return () => ac.abort();
  }, [missing, reads]);
  const readAgain = useCallback((id: string) => setKnown((k) => new Map([...k].filter(([x]) => x !== id))), []);

  const tookText = useCallback((ms: number) => (ms < 1000 ? t('ms', { n: formatNumber(ms) }) : ms < 60_000 ? t('s', { n: formatNumber(Math.round(ms / 100) / 10) })
    : t('min', { m: Math.floor(ms / 60_000), s: Math.floor(ms / 1000) % 60 })), [t]);
  const columns = useMemo(() => {
    const col = createColumnHelper<CallRun>();
    const took = (r: CallRun): string | null => {
      const k = known.get(r.id);
      return isAnswer(k) && k.tookMs !== null ? tookText(k.tookMs) : null;
    };
    return [
      ...(own ?? [col.accessor('at', { header: t('time'), cell: (c) => <When at={c.getValue()} text={formatDateTime(c.getValue())} />, meta: { size: 'fit', fitText: (r) => formatDateTime(r.at), list: 'primary' } })]),
      col.display({
        id: 'answer',
        header: t('answer'),
        meta: { list: 'status' },
        cell: (c) => {
          const r = c.row.original, k = known.get(r.id);
          if (r.state === 'running') return <StatusPill tone="info" dot>{t('running')}</StatusPill>;
          if (isAnswer(k) && k.code !== null) return <StatusPill tone={toneOfCode(k.code)} dot>{String(k.code)}</StatusPill>;
          if (r.state === 'failed') return <StatusPill tone="danger" dot>{t('none')}</StatusPill>;
          return <StatusPill tone="neutral" dot>{t(r.state === 'stopped' ? 'stopped' : 'came')}</StatusPill>;
        },
      }),
      col.display({
        id: 'took',
        header: t('took'),
        meta: { align: 'end', size: 'fit', fitText: (r) => took(r) ?? '', list: 'meta' },
        cell: (c) => took(c.row.original),
      }),
    ];
  }, [t, own, known, tookText]);

  if (list === 'busy') return <Skeleton rows={3} variant="text" />;
  if ('error' in list) return <ErrorState size="compact" title={t('listFailed')} error={list.error} onRetry={() => setAgain((n) => n + 1)} />;
  if (list.old) return <RowNote>{t('old')}</RowNote>;
  if (!runs.length) return <RowNote>{t('empty')}</RowNote>;

  const answer = (r: CallRun) => {
    const k = known.get(r.id);
    if (k === undefined) return <Skeleton rows={2} variant="text" />;
    if (k === 'failed') return <Row gap={2} align="center"><RowNote>{t('failed')}</RowNote><TextButton onPress={() => readAgain(r.id)}>{t('again')}</TextButton></Row>;
    if (k === 'large' || k === 'gone') return <RowNote>{t(k)}</RowNote>;
    return (
      <Stack gap={1}>
        {k.error && (
          <CodeBlock
            code={k.error}
            label={t('none')}
            wrap
            lang="plain" // reason: why the request got no answer, a sentence of the Curl program
          />
        )}
        {k.text !== undefined && (
          <CodeBlock
            code={k.text}
            label={t('answer')}
            wrap
            lang={/^\s*[[{]/.test(k.text) ? 'json' : 'plain'} // reason: an answer that is no JSON can be any text, shown as it came
          />
        )}
        {k.cut && <RowNote>{t('cut')}</RowNote>}
        {k.binary && <RowNote>{t('binary', { size: formatBytes(k.bytes) })}</RowNote>}
        {!k.error && !k.bytes && <RowNote>{k.file ? t(k.lost ? 'savedLost' : 'saved', { file: k.file }) : t('noBody')}</RowNote>}
      </Stack>
    );
  };
  return (
    <Stack gap={2}>
      <DataTable
        label={t('runs')}
        density="compact"
        data={runs}
        columns={columns}
        presentation={hostEnv().browserPage ? 'list' : 'auto'}
        getRowId={(r) => r.id}
        bare
        fill={false}
        canExpand={(r) => r.state !== 'running'}
        renderExpanded={answer}
      />
      {list.total > runs.length && (
        <Row><Button variant="ghost" size="sm" onPress={() => setShown((n) => n + STEP)}>{t('more')}</Button></Row>
      )}
      <RowNote>{t('kept')}</RowNote>
    </Stack>
  );
}
