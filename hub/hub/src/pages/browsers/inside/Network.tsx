// What the open page asks for: each request with its details, what is blocked, and how good the connection is.
import { useMemo, useState } from 'react';
import { Button, CodeBlock, DataTable, Disclosure, Facts, FormSection, IconButton, Notice, Row, RowNote, SegmentedControl, SettingSwitch, TextField, codeLangOfWord, createColumnHelper, formatTime, showToast, useDataView, useStrings, type ColouredLang } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { PickTiles } from '../../../kit/pick';
import { KINDS, blockAddress, blockKind, endRule, endRules, keepAnswer, linkOf, requestOf, requestsOf, rulesOf, saveRequests, setLink, type Asked, type Link } from './api';
import { Got, InsideDialog, useChange, useRead, type WindowProps } from './shared';
import strings from './strings.en.json';

type Part = 'requests' | 'rules' | 'link';
export function Network({ entry, title, close }: WindowProps) {
  const t = useStrings(strings);
  const [part, setPart] = useState<Part>('requests');
  const [open, setOpen] = useState<Asked>();
  return <InsideDialog name="network" sign="tunnel" size="xl" title={title} why={t('networkWhy')} close={close}>
    {open ? <Details entry={entry} row={open} back={() => setOpen(undefined)} /> : <>
      <SegmentedControl label={t('network')} value={part} onChange={(id: Part) => setPart(id)} items={(['requests', 'rules', 'link'] as const).map(id => ({ id, label: t(`net.${id}`) }))} />
      {part === 'requests' ? <Requests entry={entry} open={setOpen} /> : part === 'rules' ? <Blocked entry={entry} /> : <Connection entry={entry} />}
    </>}
  </InsideDialog>;
}

const col = createColumnHelper<Asked>();
function Requests({ entry, open }: { entry: WindowProps['entry']; open: (row: Asked) => void }) {
  const t = useStrings(strings);
  const list = useRead(() => requestsOf(entry));
  const { which, run } = useChange();
  const columns = useMemo(() => [
    col.accessor(row => row.site + row.path, { id: 'name', header: t('address'), meta: { pinned: true } }),
    col.accessor(row => row.failure ? t('failed') : row.status ?? '', { id: 'status', header: t('answer'), meta: { priority: 1 } }),
    col.accessor('kind', { header: t('kind'), meta: { priority: 2 } }),
    col.accessor(row => row.ms ?? 0, { id: 'ms', header: t('took'), cell: c => c.row.original.ms === null ? '' : t('millis', { n: c.row.original.ms }), meta: { priority: 2 } }),
  ], [t]);
  const view = useDataView<Asked>({ rows: list.data, columns, getRowId: row => row.id, param: 'requests', search: row => [row.site, row.path, row.kind, String(row.status ?? '')], pageSize: 10 });
  return <Got of={list}>{rows => rows.length ? <>
    <DataTable label={t('net.requests')} columns={columns} view={view} storageKey="browsers-requests" onRefresh={() => { void list.reload(); }} countLabel={count => t('requests', { count })} noMatch={t('noMatch')}
      actions={row => [{ id: 'details', label: t('details'), inline: true, onAction: () => open(row) }]} />
    <Row><Button size="sm" busy={which === 'har'} isDisabled={!!which} onPress={() => run('har', () => saveRequests(entry))}>{t('har')}</Button></Row>
    <RowNote>{t('harWhy')}</RowNote>
  </> : <RowNote>{t('noRequests')}</RowNote>}</Got>;
}

const bodyLang = (type: string | undefined): ColouredLang | undefined => codeLangOfWord(/json|javascript|html|xml|css/.exec(type ?? '')?.[0]);
function Details({ entry, row, back }: { entry: WindowProps['entry']; row: Asked; back: () => void }) {
  const t = useStrings(strings);
  const detail = useRead(() => requestOf(entry, row.id));
  const { which, run } = useChange();
  const headers = (label: string, list: [string, string][]) => list.length > 0 && <Disclosure title={label}><Facts columns={1} label={label} items={list.map(([key, value]) => ({ label: key, value }))} /></Disclosure>;
  return <>
    <Row><Button size="sm" variant="ghost" icon="arrow-left" onPress={back}>{t('net.requests')}</Button></Row>
    <Facts columns={1} label={t('details')} items={[
      { label: t('address'), value: row.site + row.path },
      { label: t('method'), value: row.method },
      { label: t('answer'), value: row.failure ? t('failed') : String(row.status ?? t('noAnswer')) },
      { label: t('took'), value: row.ms === null ? t('noAnswer') : t('millis', { n: row.ms }) },
      { label: t('at'), value: formatTime(row.time) },
    ]} />
    <Got of={detail}>{data => <>
      {headers(t('sent'), data.sent)}
      {headers(t('received'), data.received)}
      {data.body !== undefined && <CodeBlock label={t('cameBack')} code={data.body || t('noText')} lang={data.body ? (bodyLang(data.type) ?? 'plain') : 'plain'} // reason: an answer of another type shows as it came
        maxHeight="md" />}
      {data.cut && <RowNote>{t('cut')}</RowNote>}
      {data.body === undefined && <Notice>{t('bodyWarn')}</Notice>}
      <Row wrap>
        {data.body === undefined && <Button size="sm" isDisabled={!!which || detail.busy} onPress={() => { void detail.reload(() => requestOf(entry, row.id, true)); }}>{t('showBody')}</Button>}
        <Button size="sm" busy={which === 'keep'} isDisabled={!!which} onPress={() => run('keep', async () => { await keepAnswer(entry, row.id); showToast({ tone: 'ok', title: t('kept') }); })}>{t('keepBody')}</Button>
      </Row>
    </>}</Got>
  </>;
}

function Blocked({ entry }: { entry: WindowProps['entry'] }) {
  const t = useStrings(strings);
  const list = useRead(() => rulesOf(entry));
  const { which, run } = useChange();
  const [prefix, setPrefix] = useState('');
  const to = /^https?:\/\//i.test(prefix.trim()) ? prefix.trim() : prefix.trim() && 'https://' + prefix.trim();
  const valid = !!to && URL.canParse(to);
  return <Got of={list}>{rules => {
    const others = rules.filter(rule => !rule.kind);
    return <>
      <FormSection title={t('blockKinds')}>
        {KINDS.map(kind => {
          const mine = rules.filter(rule => rule.kind === kind);
          return <SettingSwitch key={kind} label={t(`block.${kind}`)} help={mine.length ? t('hits', { count: mine.reduce((sum, rule) => sum + rule.hits, 0) }) : t(`block.${kind}.why`)} isSelected={mine.length > 0} isDisabled={!!which}
            onChange={on => run(kind, async () => { if (on) await blockKind(entry, kind); else for (const rule of mine) await endRule(entry, rule.id); await list.reload(); })} />;
        })}
      </FormSection>
      <FormSection title={t('blockAddress')}>
        {others.length > 0 && <Rows label={t('blockAddress')}>{others.map(rule => <ThingRow key={rule.id} sign="shield" name={rule.prefix || t(`rule.${rule.action === 'mock' ? 'mock' : rule.action === 'modify' ? 'modify' : 'block'}`)}
          line={t('hits', { count: rule.hits })} actions={<IconButton icon="x" size="sm" label={t('endRule', { name: rule.prefix })} isDisabled={!!which} onPress={() => run(rule.id, async () => { await endRule(entry, rule.id); await list.reload(); })} />} />)}</Rows>}
        <TextField label={t('blockStarts')} placeholder="ads.example.com/" value={prefix} onChange={setPrefix} isDisabled={!!which} />
        <Row wrap>
          <Button size="sm" busy={which === 'address'} isDisabled={!valid || !!which} onPress={() => run('address', async () => { if (to) await blockAddress(entry, to); setPrefix(''); await list.reload(); })}>{t('block')}</Button>
          {rules.length > 1 && <Button size="sm" variant="ghost" isDisabled={!!which} onPress={() => run('all', async () => { await endRules(entry); await list.reload(); })}>{t('blockNone')}</Button>}
        </Row>
        <RowNote>{t('blockWhy')}</RowNote>
      </FormSection>
    </>;
  }}</Got>;
}

function Connection({ entry }: { entry: WindowProps['entry'] }) {
  const t = useStrings(strings);
  const link = useRead(() => linkOf(entry));
  const { which, run } = useChange();
  const firefox = entry.session?.engine === 'firefox';
  return <Got of={link}>{now => <FormSection>
    <PickTiles label={t('net.link')} value={now === 'other' ? undefined : now} isDisabled={!!which} onChange={(id: Link) => run(id, async () => { await setLink(entry, id); await link.reload(); })}
      options={(['normal', 'fast', 'slow', 'offline'] as const).map(id => ({ value: id, label: t(`link.${id}`), description: t(`link.${id}.why`), ...(firefox && (id === 'fast' || id === 'slow') ? { disabledReason: t('err.NOT_SUPPORTED') } : {}) }))} />
    <RowNote>{t(now === 'other' ? 'link.other' : 'link.why')}</RowNote>
  </FormSection>}</Got>;
}
