// A domain's DNS records on Hoody DNS: the list (records Point and Email keep are shown locked), add, change and delete
// one record, edit the whole set as text, and save the zone file.
//
// Versions. A form (one record, or the whole set as text) PINS the version and the records it opened with, and every
// write it sends carries that version (If-Match). When the records changed somewhere else meanwhile the API refuses
// (412: read by STATUS, its answer names no code) and nothing is saved; the form says so, keeps what was typed and turns
// Save off until the person takes the latest version themselves ("Take the latest records" / "Start again from the
// latest"; while that read is still out the button is busy, and a press after a failed read reads again first). A later
// read of the list never re-bases an open form silently. A record deleted elsewhere while its form is open keeps the form
// and its draft (Save off, "Add it as a new record").
import {
  AnatomySection, Band, Button, CellLines, ConfirmDialog, DataTable, Drawer, EmptyState, Facts, Form, FormSection, HeldBand, InfoTip, NumberField, RowNote, Select, Stack, TextField,
  createColumnHelper, formatDateTime, formatRelative, useDataView, useDrawerParam, useStrings,
} from '@kit';
import { hostEnv } from '@core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { exportZone, heldRecordLine, invalidate, useLimits, useRecords, useWrite, type RecordAddVars, type RecordRemoveVars, type RecordSetVars, type RecordsReplaceVars, type WriteResult } from '../data';
import {
  RECORD_TYPES, TTL_DEFAULT, abuseHeld, addableTypes, priorityRange, type PriorityRange, byHandle, canonicalRecord, diffRecordSets, dnsEditable, inputOf, needsPriority, needsWeightPort, ownRecords, parseRecordLines, recordData,
  looksElsewhere, recordHandle, recordKey, recordLine, recordName, recordProblem, rowRef, sameRecordSet, shortName, ttlRule, ttlUnit, type DnsRecord, type Domain, type RecordInput, type RecordType, type TtlRule,
} from '../logic';

import strings from '../strings.en.json';
import { RefusalBand, changedElsewhere, heldEntries, ofDomain, useRefusal, type HeldEntry, type Refused, type T } from './common';
import { Card, signedTitle } from './Frame';

const col = createColumnHelper<DnsRecord>();
/** Records and a text as examples: the same in every language. */
const RECORDS_EXAMPLE = 'www A 192.0.2.10\ndocs CNAME app.example.net';
const TXT_EXAMPLE = 'v=spf1 include:_spf.example.com ~all';
// Priority, weight and port are whole numbers written without grouping (5060, never 5,060).
const WHOLE: Intl.NumberFormatOptions = { useGrouping: false, maximumFractionDigits: 0 };

/** The record form closes once its write is done, or may have gone through (the band over the list then shows it, with
 *  Check again). A refusal keeps it open with what was typed and says why (a changed list has its own band). */
function closes(r: WriteResult, settle: (title: string, r: WriteResult) => boolean, title: string): boolean {
  if (r.outcome === 'pending') return true;
  if (changedElsewhere(r)) return false;
  return settle(title, r);
}

/** The words for the publish state: relative time once published (exact time sits in the section info tip); while the
 *  domain and list reads disagree on the version, the newer one is still being read. */
function publishWords(t: T, d: Domain, listVersion: number | undefined): string {
  const s = d.dns?.publishStatus ?? null;
  if (s === null) return t('notYet');
  if (listVersion !== undefined && d.dns?.zoneVersion != null && d.dns.zoneVersion !== listVersion) return t('dns.publishUpdating');
  if (s === 'published' && d.dns?.publishedAt) return t('dns.publishedAt', { when: formatRelative(d.dns.publishedAt) });
  return t(`dns.publish.${s}`);
}

/** A record as its line ("www A 192.0.2.10", "www 300 A 192.0.2.10" with a cache time that is not the default), also for
 *  a type the page cannot write (its name and value). */
const lineOf = (r: DnsRecord, ttl: TtlRule | null = null): string => {
  const i = inputOf(r, ttl);
  return i ? recordLine(i, ttl?.def) : `${r.name} ${r.value}`;
};

/** A cache time in words: "5 min", "1 hour", "1 day", else its seconds. */
const ttlWords = (t: T, seconds: number): string => {
  const { unit, count } = ttlUnit(seconds);
  return t(`dns.ttlTime.${unit}`, { count });
};

/** Reads the records again now (the list's own refetch): whether it failed, and why. */
type Reread = () => Promise<{ readonly isError: boolean; readonly error: unknown }>;

/** What a form opened with: the version, and the record (or the person's own records) at that version. */
interface RecordPin { readonly handle: string; readonly etag: string; readonly record: DnsRecord | null; readonly before: readonly string[] }
/** `keepText`: the pin moved under the text (a read proved a held replace while more was typed): the box keeps its text. */
interface TextPin { readonly etag: string; readonly own: readonly RecordInput[]; readonly keepText?: boolean }
const ownInputs = (items: readonly DnsRecord[], ttl: TtlRule | null): RecordInput[] =>
  ownRecords(items).map((r) => inputOf(r, ttl)).filter((r): r is RecordInput => r !== null).map(canonicalRecord);
/** The person's own records exactly as read, for a proof: a cache time only where the read names one (a record read
 *  without one never matches one sent with a TTL, so it proves nothing). */
const readInputs = (items: readonly DnsRecord[], ttl: TtlRule | null): RecordInput[] =>
  ownRecords(items).map((r) => {
    const i = inputOf(r);
    return i && ttl && r.ttl !== null ? { ...i, ttl: r.ttl } : i;
  }).filter((r): r is RecordInput => r !== null).map(canonicalRecord);

export function Dns({ d }: { d: Domain }) {
  const t = useStrings(strings);
  const editable = dnsEditable(d);
  // The cache time a record may have here (null: this domain's DNS takes none; no record carries one then).
  const ttl = useMemo(() => ttlRule({ dns: d.dns }), [d.dns]);
  // An ended row is read by its id (the records of another current row of the same name are not its own).
  const list = useRecords(rowRef(d));
  const limits = useLimits();
  const add = useWrite<RecordAddVars>('recordAdd');
  const set = useWrite<RecordSetVars>('recordSet');
  const remove = useWrite<RecordRemoveVars>('recordRemove');
  const replace = useWrite<RecordsReplaceVars>('recordsReplace');
  const here = ofDomain(d.name);
  // A held record change names its record, host, type and value ("Adding files A 192.0.2.21 may have gone through."), so
  // one of several records of a host and type is told apart; a hold that names no record says so in a sentence of its own.
  const naming = (key: 'held.recordAdd' | 'held.recordSet' | 'held.recordRemove', fallback: 'held.recordAddFallback' | 'held.recordSetFallback' | 'held.recordRemoveFallback') =>
    (identity: unknown): string => {
      const record = heldRecordLine(identity);
      return record ? t(key, { record }) : t(fallback);
    };
  // Every send of these records that may have gone through: one band each, with Check again.
  const held = heldEntries([
    { write: add as never, text: naming('held.recordAdd', 'held.recordAddFallback'), match: here },
    { write: set as never, text: naming('held.recordSet', 'held.recordSetFallback'), match: here },
    { write: remove as never, text: naming('held.recordRemove', 'held.recordRemoveFallback'), match: here },
    { write: replace as never, text: t('held.recordsReplace'), match: here },
  ]);
  // One change of these records at a time: while one may have gone through, the others wait for Check again.
  const waiting = held.length > 0;
  // The holds whose last Check again proved nothing yet: their band says so until the next check.
  const [unproved, setUnproved] = useState<readonly string[]>([]);
  const checkHeld = async (h: HeldEntry): Promise<boolean> => {
    setUnproved((u) => u.filter((k) => k !== h.key));
    const proved = await h.check();
    if (!proved) setUnproved((u) => [...u, h.key]);
    return proved;
  };
  // The open form rides the address (?record=new or a record's short handle, never its id; ?records=text).
  const [recordP, openRecord, closeRecord] = useDrawerParam('record');
  const [textP, openText, closeText] = useDrawerParam('records');
  const [pinRec, setPinRec] = useState<RecordPin | null>(null);
  const [pinText, setPinText] = useState<TextPin | null>(null);
  const [deleting, setDeleting] = useState<{ record: DnsRecord; etag: string } | null>(null);
  // A delete refused because the records changed somewhere else: the band says so until a read succeeds.
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  // The last refusal of a delete or the export, shown over the list; a form's own refusal shows in the form.
  const refusal = useRefusal();
  const own = list.data ? ownRecords(list.data.items) : [];
  const otherOwn = own.some((r) => r.type === 'other');
  // A domain still being registered can be edited once it is active; an ended or lapsed one only while it is active.
  const statusOff = d.status === 'pending' ? t('dns.off.status') : t('dns.off.statusEnded');
  // Why the records can't be changed at all now (an open editor takes this too: a read may say it after it opened).
  const locked =
    editable === 'custom' ? t('dns.off.custom')
      : editable === 'status' ? statusOff
        : abuseHeld(d) ? t('dns.off.held')
          : limits.data?.dnsWrites === false ? t('dns.off.writesOff')
            : undefined;
  // In an open editor the reason is short (the tab's own band and buttons say why in full).
  const lockedShort = locked !== undefined ? t('dns.off.lockedEditor') : undefined;
  const off = locked ?? (waiting ? t('dns.off.waiting') : list.data === undefined ? t('dns.off.reading') : undefined);
  const textOff = off ?? (otherOwn ? t('text.otherType') : undefined);
  // The API's DNS write switch is off (limits): said over the list too, not only on the buttons.
  const switchedOff = limits.data?.dnsWrites === false;

  // Pin a form when it opens (once per open): the version and what it opened with. A later read never moves the pin.
  useEffect(() => {
    if (!recordP) {
      if (pinRec) setPinRec(null);
      return;
    }
    if (pinRec?.handle === recordP || !list.data || off !== undefined) return;
    if (recordP === 'new') return setPinRec({ handle: 'new', etag: list.data.etag, record: null, before: [] });
    const items = list.data.items;
    const r = byHandle(items, recordP, (x) => recordHandle(x, items));
    if (r && r.managedBy === null && r.type !== 'other') setPinRec({ handle: recordP, etag: list.data.etag, record: r, before: [] });
  }, [recordP, pinRec, list.data, off]);
  useEffect(() => {
    if (textP !== 'text') {
      if (pinText) setPinText(null);
      return;
    }
    if (pinText || !list.data || textOff !== undefined) return;
    setPinText({ etag: list.data.etag, own: ownInputs(list.data.items, ttl) });
  }, [textP, pinText, list.data, textOff, ttl]);
  // A delete dialog is bound to its record: it closes when the record leaves the list or the records can no longer change.
  useEffect(() => {
    if (deleting && (off !== undefined || !list.data?.items.some((r) => r.id === deleting.record.id))) setDeleting(null);
  }, [deleting, off, list.data]);

  const columns = useMemo(
    () => [
      // The value takes the room (a DKIM key, an SRV line) and wraps whole; managed records fold their lock note into the name cell.
      col.accessor('name', {
        header: t('col.recordName'),
        meta: { pinned: true, minWidth: 160, grow: 1, wraps: true },
        cell: (c) => {
          const name = c.getValue() === '@' ? t('dns.apexName') : c.getValue();
          const by = c.row.original.managedBy;
          if (!by) return name;
          const label = t(`dns.keptMeta.${by}`);
          return (
            <CellLines>
              {name}
              <RowNote>
                <InfoTip text={t(`dns.keptWhy.${by}`)} subject={label}>
                  {label}
                </InfoTip>
              </RowNote>
            </CellLines>
          );
        },
      }),
      col.accessor('type', { header: t('col.type'), meta: { size: 'fit', minWidth: 76, priority: 1, list: 'status' } }),
      col.accessor((r) => recordData(r), { id: 'value', header: t('col.value'), meta: { priority: 1, grow: 3, minWidth: 200, wraps: true, listWraps: true } }),
      // The cache time it is served with ("1 hour"); empty when the domain's DNS does not say.
      col.accessor((r) => r.ttl ?? -1, { id: 'ttl', header: t('col.ttl'), meta: { width: '104px', priority: 3, listLabel: true }, cell: (c) => (c.row.original.ttl === null ? '' : ttlWords(t, c.row.original.ttl)) }),
    ],
    [t],
  );
  const view = useDataView<DnsRecord>({
    rows: list.data?.items,
    columns,
    getRowId: (r) => r.id,
    // Every word a row shows: the name as shown, the type, the whole value line (priority, weight, port) and who added it.
    search: (r) => [r.name === '@' ? t('dns.apexName') : r.name, r.type, recordData(r), r.managedBy ? t(`dns.kept.${r.managedBy}`) : '', r.ttl === null ? '' : ttlWords(t, r.ttl)],
    filters: [{ id: 'type', label: t('filter.type'), value: (r) => r.type, options: RECORD_TYPES.map((x) => ({ value: x, label: x })) }],
    sort: 'name',
    pageSize: 8,
    more: true,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  /** Load again: the records and the domain (its publish state); the "changed" band goes only once a read succeeded. */
  const reload = async () => {
    setReloading(true);
    try {
      void invalidate(['domain']);
      const r = await list.refetch();
      if (!r.isError) setStale(false);
    } finally {
      setReloading(false);
    }
  };
  const canSave = hostEnv().browserPage === true;
  const doExport = async () => {
    setSaving(true);
    try {
      // The saved file is the result (the browser shows the download); a failure shows over the list.
      await exportZone(rowRef(d), d.name);
      refusal.clear();
    } catch (e) {
      refusal.show({ title: t('dns.exportFailed'), r: e as Refused['r'] });
    } finally {
      setSaving(false);
    }
  };
  const doDelete = async () => {
    const target = deleting;
    if (!target) return;
    const r = await remove.run({ domain: d.name, etag: target.etag, id: target.record.id, line: lineOf(target.record, ttl) });
    setDeleting(null);
    if (changedElsewhere(r)) setStale(true);
    else refusal.settle(t('dns.deleteFailed'), r);
  };
  const managedWhy = (r: DnsRecord) => (r.managedBy ? t(`dns.keptWhy.${r.managedBy}`) : undefined);
  const recordNow = pinRec?.record ? (list.data?.items.find((r) => r.id === pinRec.record!.id) ?? null) : null;
  // A proved held replace with more typed since: the text editor's pin moves to the records that proved it (text kept).
  const latestData = list.data;
  const proveKeep = useCallback(() => {
    if (latestData) setPinText({ etag: latestData.etag, own: ownInputs(latestData.items, ttl), keepText: true });
  }, [latestData, ttl]);

  // The records' cache times as read, where told: "fixed" only while every one is the DNS's own (its default, which a new
  // record gets); any other value (or several) = each record keeps the one it has.
  const ttlsDiffer = (list.data?.items ?? []).some((r) => r.ttl !== null && r.ttl !== (d.dns?.ttlDefault ?? null));
  const hasNotices = waiting || refusal.shown !== null || stale || editable !== 'yes' || switchedOff;
  const publishedExact = editable !== 'custom' && d.dns?.publishStatus === 'published' && d.dns.publishedAt
    ? t('dns.publishedExact', { when: formatDateTime(d.dns.publishedAt) })
    : undefined;

  return (
    <Stack gap={3}>
      {hasNotices ? (
        <>
          {Array.from(held).map((h) => (
            <HeldBand
              key={h.key}
              text={h.text}
              readOnly={false}
              onCheck={() => checkHeld(h)}
              onDismiss={h.stop}
              overlayId="domains-dns-held-stop"
              inFlight={h.checking}
              dismissOnly={h.only}
              attempt={h.key}
              dismissBody={t('held.dnsDismissBody')}
              note={unproved.includes(h.key) ? t('held.dnsNote') : undefined}
            />
          ))}
          {editable === 'custom' ? (
            <Band tone="neutral" icon="info">{t('dns.customNotice')}</Band>
          ) : editable === 'status' ? (
            <Band tone="neutral" icon="info">{statusOff}</Band>
          ) : switchedOff ? (
            <Band tone="neutral" icon="info">{t('dns.off.writesOff')}</Band>
          ) : null}
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          {stale ? (
            <Band tone="warn" icon="warn" actions={<Button variant="secondary" size="sm" icon="reload" busy={reloading} onPress={() => void reload()}>{t('dns.loadAgain')}</Button>} /* noDetails: the refusal is explained in the sentence */>
              {t('dns.changedElsewhere')}
            </Band>
          ) : null}
        </>
      ) : null}
      <Card><AnatomySection
        id="domains-dns"
        title={t('dns.title')}
        signed={signedTitle('list', t('dns.title'))}
        // Where the domain's DNS takes a cache time per record, the line says so (and its default), never "fixed". Where it
        // takes none, "fixed" only while the records share one cache time (or none is told); records that differ each keep
        // the one they have.
        description={editable === 'custom' ? t('dns.description')
          : ttl ? t('dns.cardMetaTtl', { state: publishWords(t, d, list.data?.zoneVersion), time: ttlWords(t, ttl.def) })
            : ttlsDiffer ? t('dns.cardMetaTtlKept', { state: publishWords(t, d, list.data?.zoneVersion) })
              : t('dns.cardMeta', { state: publishWords(t, d, list.data?.zoneVersion) })}
        info={publishedExact}
        actions={{
          primary: { id: 'add', label: t('dns.add'), icon: 'plus', onPress: () => openRecord('new'), disabledReason: off, opens: 'dialog' },
          secondary: [
            { id: 'text', label: t('dns.asText'), icon: 'pen', onPress: () => openText('text'), disabledReason: textOff, opens: 'dialog' },
            // A file is saved by the browser: the terminal Hub says how to get the zone instead of failing quietly.
            { id: 'export', label: t('dns.export'), icon: 'download', onPress: () => void doExport(), busy: saving, disabledReason: canSave ? undefined : t('dns.exportTerminal', { domain: d.name }) },
          ],
        }}
        state={{ kind: 'ready' }}
        flush={hostEnv().browserPage !== true}
      >
        <DataTable
          fill={false}
          label={t('dns.title')}
          columns={columns}
          view={view}
          onRetry={() => void list.refetch()}
          onRefresh={() => void reload()}
          noMatch={t('noMatch')}
          countLabel={(n) => t('dns.count', { count: n })}
          actions={(r) => [
            { id: 'edit', label: t('dns.editMenu'), icon: 'pen', onAction: () => openRecord(recordHandle(r, list.data?.items)), isDisabled: off !== undefined || r.managedBy !== null || r.type === 'other', disabledReason: managedWhy(r) ?? off ?? t('dns.otherType') },
            '-',
            {
              id: 'delete', label: t('dns.deleteMenu'), icon: 'trash', tone: 'danger', isDisabled: off !== undefined || r.managedBy !== null, disabledReason: managedWhy(r) ?? off,
              onAction: () => list.data && setDeleting({ record: r, etag: list.data.etag }),
            },
          ]}
          storageKey="domains-dns"
          empty={<EmptyState size="compact" icon="dns" title={off === undefined ? t('dns.empty') : t('dns.emptyReadOnly')} />}
        />
      </AnatomySection></Card>
      {pinRec && (
        <RecordDrawer
          key={pinRec.handle}
          domain={d.name}
          types={addableTypes(d)}
          range={priorityRange(d)}
          ttl={ttl}
          pin={pinRec}
          now={recordNow}
          gone={pinRec.record !== null && list.data !== undefined && recordNow === null}
          latestEtag={list.data?.etag ?? pinRec.etag}
          reading={list.isFetching}
          reread={() => list.refetch()}
          onClose={closeRecord}
          // "Take the latest records": the person takes the newer records knowingly; what they typed stays.
          onRebase={() => list.data && setPinRec({ ...pinRec, etag: list.data.etag, record: recordNow ?? pinRec.record })}
          onAddAsNew={() => list.data && setPinRec({ handle: pinRec.handle, etag: list.data.etag, record: null, before: [] })}
          title={pinRec.record ? t('dns.saveFailed') : t('dns.addFailed')}
          run={async (rec, etag) => {
            const before = list.data ? list.data.items.filter((x) => recordKey(x) === recordKey(rec)).map((x) => x.id) : [];
            const r = pinRec.record ? await set.run({ domain: d.name, etag, id: pinRec.record.id, record: rec }) : await add.run({ domain: d.name, etag, record: rec, before });
            // Refused for a changed list: read the latest, so the form can offer it (it never takes it by itself).
            if (changedElsewhere(r)) void invalidate(['records', 'domain']);
            return r;
          }}
          busy={add.running || set.running}
          lockedWhy={lockedShort}
        />
      )}
      {pinText && (
        <TextDrawer
          domain={d.name}
          types={addableTypes(d)}
          range={priorityRange(d)}
          ttl={ttl}
          pin={pinText}
          kept={list.data ? list.data.items.length - own.length : 0}
          onClose={closeText}
          latestEtag={list.data?.etag ?? pinText.etag}
          reading={list.isFetching}
          reread={() => list.refetch()}
          held={held}
          latestOwn={list.data ? readInputs(list.data.items, ttl) : null}
          unproved={unproved}
          onCheckHeld={checkHeld}
          onStartAgain={() => list.data && setPinText({ etag: list.data.etag, own: ownInputs(list.data.items, ttl) })}
          onProvedKeepText={proveKeep}
          busy={replace.running}
          lockedWhy={lockedShort}
          title={t('dns.replaceFailed')}
          run={async (records) => {
            const r = await replace.run({ domain: d.name, etag: pinText.etag, records });
            if (changedElsewhere(r)) void invalidate(['records', 'domain']);
            return r;
          }}
        />
      )}
      <ConfirmDialog
        overlayId="domains-dns-delete"
        tone="danger"
        isOpen={deleting !== null}
        onOpenChange={(o) => (o ? undefined : setDeleting(null))}
        title={t('dns.deleteTitle')}
        body={deleting ? t('dns.deleteBody', { record: lineOf(deleting.record, ttl) }) : ''}
        confirmLabel={t('dns.delete')}
        busy={remove.running}
        onConfirm={() => void doDelete()}
      />
    </Stack>
  );
}

/** Add one record, or change one. The type decides which fields show (priority for MX and SRV; weight and port for SRV).
 *  Sends against the version pinned when it opened; after a 412 Save stays off until the person takes the latest. */
function RecordDrawer({ domain, types, range, ttl, pin, now, gone, latestEtag, reading, reread, onClose, onRebase, onAddAsNew, run, title, busy, lockedWhy }: {
  /** The cache time a record may have here; null: the domain's DNS takes none (no field, nothing sent). */
  ttl: TtlRule | null;
  domain: string; pin: RecordPin; now: DnsRecord | null; gone: boolean; latestEtag: string; reading: boolean; reread: Reread; onClose: () => void; onRebase: () => void;
  onAddAsNew: () => void; run: (r: RecordInput, etag: string) => Promise<WriteResult>; title: string; busy: boolean;
  /** Why the page's records can't be changed now (custom nameservers, a hold, ended…), read since the drawer opened:
   *  Save is off with it, and the drawer keeps what was typed. */
  lockedWhy?: string;
  /** The record types this domain's DNS takes: the others stay in the type choice, off, each saying it is not taken (a
   *  record being changed keeps its own type choosable). */
  types: readonly RecordType[];
  /** The priorities this domain's DNS takes. */
  range: PriorityRange;
}) {
  const t = useStrings(strings);
  const refusal = useRefusal();
  const start = pin.record ? inputOf(pin.record, ttl) : null;
  const def = ttl?.def ?? TTL_DEFAULT;
  const blank: RecordInput = { type: 'A', name: '@', value: '', ...(ttl ? { ttl: def } : {}) };
  // The cache times offered at a press (5 minutes, an hour, the default, a day: those this DNS takes), and Custom.
  const presets = useMemo(
    () => (ttl ? [...new Set([300, 3600, ttl.def, 86400])].filter((s) => s >= ttl.min && s <= ttl.max).sort((a, b) => a - b) : []),
    [ttl],
  );
  const startTtl = start?.ttl ?? def;
  const [ttlValue, setTtlValue] = useState<number>(startTtl);
  // Custom: the seconds field shows (also when its number happens to equal a preset, while the person types).
  const [ttlCustom, setTtlCustom] = useState(!presets.includes(startTtl));
  const ttlChoices = [
    ...presets.map((s) => ({ value: String(s), label: s === def ? t('dns.f.ttlDefault', { time: ttlWords(t, s) }) : ttlWords(t, s) })),
    { value: 'custom', label: t('dns.f.ttlCustom') },
  ];
  const pickTtl = (v: string) => {
    if (v === 'custom') return setTtlCustom(true);
    setTtlCustom(false);
    setTtlValue(Number(v));
  };
  // A new record's port starts empty, so it is always typed: 0 is a valid SRV port and would pass unnoticed.
  const startPort = start ? (start.port ?? 0) : Number.NaN;
  const [type, setType] = useState<RecordType>(start?.type ?? types[0] ?? 'A');
  // The types this domain's DNS does not take are shown off, each saying so; a record being changed keeps its own type.
  const typeChoices = RECORD_TYPES.map((x) => ({
    value: x, label: t(`dns.type.${x}`), ...(types.includes(x) || x === start?.type ? {} : { isDisabled: true, description: t('dns.typesMissing', { types: x }) }),
  }));
  const [name, setName] = useState(start?.name ?? '@');
  const [value, setValue] = useState(start?.value ?? '');
  const [priority, setPriority] = useState<number>(start?.priority ?? 10);
  const [weight, setWeight] = useState<number>(start?.weight ?? 0);
  const [port, setPort] = useState<number>(startPort);
  const [shown, setShown] = useState(false);
  // The records changed somewhere else since this form's version: nothing was saved, Save is off until the person takes
  // the latest version (onRebase) themselves.
  const [stale, setStale] = useState(false);
  // The values the form opened with (moved on by each "Take the latest records"): a field still equal to its value here
  // is one the person did not change, so it takes the latest value; their own edits stay.
  const [opened, setOpened] = useState(() => ({ type: start?.type ?? 'A', name: start?.name ?? '@', value: start?.value ?? '', priority: start?.priority ?? 10, weight: start?.weight ?? 0, port: startPort, ttl: startTtl }));
  // The latest record the form took: shown until Save, so the person sees what the form builds on.
  const [takenLatest, setTakenLatest] = useState<string | null>(null);
  // The read a "Take the latest records" asked for failed (its error), and a press waiting for its read to land.
  const [readFailed, setReadFailed] = useState<unknown>(null);
  const [taking, setTaking] = useState(false);
  const rebase = () => {
    const latest = now ? inputOf(now, ttl) : null;
    if (latest && now) {
      const next = { type: latest.type, name: latest.name, value: latest.value, priority: latest.priority ?? 10, weight: latest.weight ?? 0, port: latest.port ?? 0, ttl: latest.ttl ?? def };
      // A name is compared as it is sent (`shortName`): '@' cleared to '' is no change of the person's own, so a rename
      // made elsewhere is taken, never undone.
      const mine = {
        type: type !== opened.type, name: shortName(name, domain) !== recordName(opened.name), value: value !== opened.value, priority: priority !== opened.priority, weight: weight !== opened.weight, port: port !== opened.port,
        ttl: ttlValue !== opened.ttl,
      };
      if (!mine.type) setType(next.type);
      if (!mine.name) setName(next.name);
      if (!mine.value) setValue(next.value);
      if (!mine.priority) setPriority(next.priority);
      if (!mine.weight) setWeight(next.weight);
      if (!mine.port) setPort(next.port);
      if (!mine.ttl) {
        setTtlValue(next.ttl);
        setTtlCustom(!presets.includes(next.ttl));
      }
      setOpened({
        type: mine.type ? opened.type : next.type, name: mine.name ? opened.name : next.name, value: mine.value ? opened.value : next.value,
        priority: mine.priority ? opened.priority : next.priority, weight: mine.weight ? opened.weight : next.weight, port: mine.port ? opened.port : next.port,
        ttl: mine.ttl ? opened.ttl : next.ttl,
      });
      setTakenLatest(lineOf(now, ttl));
    }
    setStale(false);
    onRebase();
  };
  // "Take the latest records": takes them once read; when the read after the refusal failed, reads again first.
  const take = async () => {
    setReadFailed(null);
    if (latestEtag !== pin.etag) return rebase();
    const r = await reread();
    if (r.isError) setReadFailed(r.error ?? true);
    else setTaking(true);
  };
  // The read the press asked for has landed: take what it read (this render's records and fields).
  useEffect(() => {
    if (!taking || reading) return;
    setTaking(false);
    rebase();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per landed read; rebase reads this render's values
  }, [taking, reading]);
  // An MX record being changed keeps its TTL: the API refuses a change of it alone (DNS_MX_TTL_FIXED). A new MX, or a
  // record of another type, chooses its TTL. Its stored TTL is what is shown and sent, also after the type was switched
  // away (and a TTL chosen there) and back.
  const mxKept = start?.type === 'MX' && type === 'MX';
  const pickType = (v: RecordType) => {
    setType(v);
    if (start?.type === 'MX' && v === 'MX') {
      setTtlValue(startTtl);
      setTtlCustom(!presets.includes(startTtl));
    }
  };
  const rec: RecordInput = {
    type,
    // An empty name is the domain itself: sent as '@'. A name typed in full, as Email shows it, is sent as its short one.
    name: shortName(name, domain),
    // A TXT value is kept as written (the API stores it verbatim, spaces at its ends included); other values are trimmed.
    value: type === 'TXT' ? value : value.trim(),
    ...(needsPriority(type) ? { priority } : {}),
    ...(needsWeightPort(type) ? { weight, port } : {}),
    // The cache time only where this domain's DNS takes one.
    ...(ttl ? { ttl: mxKept ? startTtl : ttlValue } : {}),
  };
  // A name of another domain is refused, except the one the record has already: it was saved so, and its other fields
  // can still be changed.
  const elsewhere = rec.name !== opened.name && looksElsewhere(name, domain);
  const problem = elsewhere ? { field: 'name', key: 'dns.problem.nameOther' } : recordProblem(rec, domain, range, ttl);
  // The name with the domain, as it will answer.
  const fullName = rec.name === '@' ? domain : `${rec.name.replace(/\.$/, '')}.${domain}`;
  // Said under the field when the domain was cut off, and for a name with a dot in it: "www.other.eu" can't be told from
  // a name like "api.staging", so the person sees where it will answer.
  const sayName = rec.name !== recordName(name) || /^[^.].*\..*[^.]$/.test(rec.name);
  const words = { domain, full: fullName, min: range.min, max: range.max, ttlMin: ttl?.min ?? 0, ttlMax: ttl?.max ?? 0 };
  const err = (f: string) => (shown && problem?.field === f ? t(problem.key as never, words) : undefined);
  // Lines are compared with the cache time written out (`def` 0 never matches one), so a TTL change alone is a change.
  const dirty = recordLine(rec, 0) !== recordLine(start ?? blank, 0);
  // This record itself changed somewhere else (not only other records): the latest of it is shown to compare.
  const recordMoved = stale && now !== null && start !== null && recordLine(inputOf(now, ttl) ?? start, 0) !== recordLine(start, 0);
  // The latest record: while stale (when it differs from the form's version), then as taken until Save.
  const latestLine = recordMoved && now !== null ? lineOf(now, ttl) : takenLatest;
  const offWhy = lockedWhy ?? (gone ? t('dns.off.gone') : stale ? t('dns.off.staleRecord') : !dirty ? (start ? t('dns.noChanges') : t('dns.fillIn')) : undefined);
  const submit = async () => {
    setShown(true);
    if (problem || offWhy) return;
    const r = await run(rec, pin.etag);
    if (changedElsewhere(r)) return setStale(true);
    if (closes(r, refusal.settle, title)) onClose();
  };
  return (
    <Drawer
      resizeKey="domains-dns-record"
      overlayId="domains-dns-record"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={pin.record ? t('dns.editTitle') : t('dns.addTitle')}
      subtitle={t('dns.recordSub', { domain })}
      dirty={dirty}
      {...(busy ? {} : { guardParams: ['record'] })}
      busy={busy}
      reason={offWhy}
      primary={
        <Button variant="primary" busy={busy} isDisabled={offWhy !== undefined} disabledReason={offWhy} onPress={() => void submit()}>
          {pin.record ? t('dns.save') : t('dns.add')}
        </Button>
      }
    >
      {/* The fields lock while the record is sent (text typed then would be lost when it closes). */}
      <Form layout="bare" busy={busy} onSubmit={() => void submit()}>
      <Stack gap={4}>
        {gone ? (
          <Band tone="warn" icon="warn" actions={<Button variant="secondary" size="sm" onPress={() => { setStale(false); setReadFailed(null); onAddAsNew(); }}>{t('dns.addAsNew')}</Button>} /* noDetails: the record is gone; the sentence says so */>
            {t('dns.recordGone')}
          </Band>
        ) : readFailed !== null ? (
          <Band tone="warn" icon="warn" error={readFailed} actions={<Button variant="secondary" size="sm" icon="reload" busy={reading} onPress={() => void take()}>{t('tryAgain')}</Button>}>
            {t('dns.readFailed')}
          </Band>
        ) : stale ? (
          <Band
            tone="warn"
            icon="warn"
            actions={<Button variant="secondary" size="sm" icon="reload" busy={reading} onPress={() => void take()}>{t('dns.takeLatest')}</Button>}
            /* noDetails: the refusal is explained in the sentence */
          >
            {recordMoved ? t('dns.changedElsewhereRecord') : t('dns.changedElsewhereOther')}
          </Band>
        ) : null}
        <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
        {latestLine !== null ? <Facts layout="spec" label={t('dns.latest')} items={[{ label: t('dns.latest'), value: latestLine, mono: true }]} /> : null}
        <FormSection>
          <Select label={t('dns.f.type')} options={typeChoices} value={type} onChange={pickType} />
          <TextField label={t('dns.f.name')} description={sayName ? t('dns.f.nameCut', { name: rec.name, full: fullName }) : t('dns.f.nameHelp', { domain })} value={name} onChange={setName} errorMessage={err('name')} autoComplete="off" />
          <TextField label={t(`dns.f.value.${type}`)} description={t(`dns.f.valueHelp.${type}`)} placeholder={type === 'TXT' ? TXT_EXAMPLE : undefined} value={value} onChange={setValue} errorMessage={err('value')} autoComplete="off" />
          {needsPriority(type) && (
            <NumberField label={t('dns.f.priority')} description={t('dns.f.priorityHelp')} value={priority} onChange={setPriority} minValue={range.min} maxValue={range.max} step={1} formatOptions={WHOLE} errorMessage={err('priority')} />
          )}
          {needsWeightPort(type) && <NumberField label={t('dns.f.weight')} value={weight} onChange={setWeight} minValue={0} maxValue={65535} step={1} formatOptions={WHOLE} errorMessage={err('weight')} />}
          {needsWeightPort(type) && <NumberField label={t('dns.f.port')} value={port} onChange={setPort} minValue={0} maxValue={65535} step={1} formatOptions={WHOLE} errorMessage={err('port')} />}
          {ttl && mxKept ? (
            // An existing MX keeps its TTL (the API refuses changing it alone): shown, not chosen, and the hint says how.
            <TextField label={t('dns.f.ttl')} description={t('dns.f.ttlMxKept')} value={ttlWords(t, startTtl)} errorMessage={err('ttl')} isReadOnly />
          ) : ttl ? (
            <Select label={t('dns.f.ttl')} options={ttlChoices} value={ttlCustom ? 'custom' : String(ttlValue)} onChange={pickTtl} errorMessage={ttlCustom ? undefined : err('ttl')} />
          ) : null}
          {ttl && ttlCustom && !mxKept && (
            <NumberField
              label={t('dns.f.ttlSeconds', words)} value={ttlValue} onChange={setTtlValue}
              minValue={ttl.min} maxValue={ttl.max} step={1} formatOptions={WHOLE} errorMessage={err('ttl')}
            />
          )}
        </FormSection>
      </Stack>
      </Form>
    </Drawer>
  );
}

/** The person's own records as text, one per line: change the lines and replace the whole set at once. Records Point and
 *  Email keep are not in the text and stay as they are. What the replace deletes, adds and keeps is shown before the
 *  press, and a replace that deletes anything asks first, naming the records it deletes. A replace that may have gone
 *  through keeps the editor open with the text: its held band shows here and Replace waits for Check again. Once a read
 *  proves it (the hold is gone and the records are the ones sent) the editor closes, as after a replace that was done. */
function TextDrawer({ domain, types, range, ttl, pin, kept, latestEtag, reading, reread, held, latestOwn, unproved, onCheckHeld, onClose, onStartAgain, onProvedKeepText, run, title, busy, lockedWhy }: {
  domain: string; pin: TextPin; kept: number; latestEtag: string; reading: boolean; reread: Reread;
  /** The cache time a record may have here: a line's TTL is the record's (the default is not written). null: none. */
  ttl: TtlRule | null;
  /** The record types this domain's DNS takes: a line of another type is named as a problem before Replace. */
  types: readonly RecordType[];
  /** The priorities this domain's DNS takes: a line outside them is named as a problem before Replace. */
  range: PriorityRange;
  /** Every held change of these records (one at a time: Replace waits while any shows). */
  held: readonly HeldEntry[];
  /** The person's own records as last read (null before the first read). */
  latestOwn: readonly RecordInput[] | null;
  unproved: readonly string[];
  onCheckHeld: (h: HeldEntry) => Promise<boolean>;
  onClose: () => void; onStartAgain: () => void; run: (r: RecordInput[]) => Promise<WriteResult>; title: string; busy: boolean;
  /** A read proved the held replace while more was typed: pin the latest version under the text, keeping it. */
  onProvedKeepText: () => void;
  /** Why the page's records can't be changed now, read since the editor opened: Replace is off with it; the text stays. */
  lockedWhy?: string;
}) {
  const t = useStrings(strings);
  const refusal = useRefusal();
  const def = ttl?.def ?? TTL_DEFAULT;
  const lineText = (r: RecordInput) => recordLine(r, def);
  const startText = pin.own.map(lineText).join('\n');
  const [text, setText] = useState(startText);
  // After "Start again from the latest": what the person had typed, read-only beside the new text, to copy from.
  const [earlier, setEarlier] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [asking, setAsking] = useState(false);
  const [base, setBase] = useState(pin.etag);
  // The records this editor's replace sent when its answer never came: it closes once a read shows exactly them.
  const [sent, setSent] = useState<readonly RecordInput[] | null>(null);
  // The exact text that replace was sent from: a line typed since (even one that is not a record yet) keeps the editor open.
  const [sentText, setSentText] = useState<string | null>(null);
  // The read a "Start again from the latest" asked for failed (its error), and a press waiting for its read to land.
  const [readFailed, setReadFailed] = useState<unknown>(null);
  const [taking, setTaking] = useState(false);
  // The pin moved (Start again): the box takes the latest records.
  useEffect(() => {
    if (pin.etag === base) return;
    setBase(pin.etag);
    if (!pin.keepText) setText(pin.own.map((r) => recordLine(r, def)).join('\n'));
    setStale(false);
    setAsking(false);
  }, [pin, base, def]);
  const parsed = parseRecordLines(text, domain, types, range, ttl);
  const words = { domain, min: range.min, max: range.max, ttlMin: ttl?.min ?? 0, ttlMax: ttl?.max ?? 0 };
  const diff = diffRecordSets(pin.own, parsed.records);
  const dirty = text !== startText;
  // The API's refusal of a TTL-only change of an MX, on its line, while the text is still the one sent.
  const [mxRow, setMxRow] = useState<{ line: number; forText: string } | null>(null);
  const problems = mxRow && mxRow.forText === text ? [...parsed.problems, { line: mxRow.line, key: 'text.problem.mxTtlFixed' }] : parsed.problems;
  const waiting = held.length > 0;
  const offWhy = lockedWhy !== undefined
    ? lockedWhy
    : waiting
    ? t('text.off.waiting')
    : stale ? t('dns.off.stale') : !dirty ? t('dns.noChanges') : problems.length > 0 ? t('text.fixFirst', { count: problems.length }) : diff.adds.length === 0 && diff.deletes.length === 0 && diff.changes.length === 0 ? t('dns.noChanges') : undefined;
  const send = async () => {
    setAsking(false);
    // The deletes were confirmed while a read said the records can't be changed now: nothing is sent.
    if (lockedWhy !== undefined) return;
    const r = await run(parsed.records);
    if (changedElsewhere(r)) return setStale(true);
    // May have gone through: the editor stays open with the text; its band (here) has Check again.
    if (r.outcome === 'pending') {
      setSentText(text);
      return setSent(parsed.records);
    }
    // More records than the zone holds: nothing changed; the text says to remove lines (never "delete one to add another").
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DNS_RECORD_LIMIT_REACHED') {
      const most = r.refusalData?.max?.[0];
      return refusal.show({ title, r, text: most !== undefined ? t('text.refused.limit', { max: Number(most) }) : t('text.refused.limitPlain') });
    }
    // An MX whose TTL alone changed (the API keeps an MX's TTL): said on its own line, until that text changes. Nothing
    // was replaced.
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DNS_MX_TTL_FIXED') {
      const at = Number(r.refusalData?.index?.[0]);
      const line = Number.isInteger(at) ? parsed.lines[at] : undefined;
      if (line !== undefined) return setMxRow({ line, forText: text });
    }
    if (refusal.settle(title, r)) onClose();
  };
  const submit = () => {
    if (offWhy) return;
    if (diff.deletes.length > 0) setAsking(true);
    else void send();
  };
  const startAgain = () => {
    setEarlier(text);
    onStartAgain();
  };
  // "Start again from the latest": once the latest records are read; when the read after the refusal failed, reads
  // again first.
  const take = async () => {
    setReadFailed(null);
    if (latestEtag !== pin.etag) return startAgain();
    const r = await reread();
    if (r.isError) setReadFailed(r.error ?? true);
    else setTaking(true);
  };
  // The read the press asked for has landed: start again from what it read.
  useEffect(() => {
    if (!taking || reading) return;
    setTaking(false);
    startAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per landed read; startAgain reads this render's values
  }, [taking, reading]);
  // A read proved the replace (its hold is gone and the records are the ones sent): the change is made, so it closes,
  // unless the box was typed in since (its text is no longer the text sent, a half-typed line included): then the editor
  // stays with the new text.
  useEffect(() => {
    if (sent === null || held.length > 0 || latestOwn === null || !sameRecordSet(latestOwn, sent)) return;
    if (text === sentText) onClose();
    else {
      // More was typed since: the editor keeps the text and is pinned to the version that proved the replace (the next
      // Replace is sent against that version).
      setSent(null);
      onProvedKeepText();
    }
  }, [sent, sentText, text, held.length, latestOwn, onClose, onProvedKeepText]);
  return (
    <Drawer
      resizeKey="domains-dns-text"
      overlayId="domains-dns-text"
      size="md"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('text.title')}
      subtitle={t('text.sub', { domain })}
      // What was typed before a Start again stays only in the read-only box: closing still asks first.
      dirty={dirty || earlier !== null}
      {...(busy ? {} : { guardParams: ['records'] })}
      busy={busy}
      reason={offWhy}
      primary={
        <Button variant="primary" busy={busy} isDisabled={offWhy !== undefined} disabledReason={offWhy} onPress={submit}>
          {t('text.replace')}
        </Button>
      }
    >
      {/* The text locks while the replace is sent (text typed then would be lost when it closes). */}
      <Form layout="bare" busy={busy} onSubmit={submit}>
      <Stack gap={4}>
        {Array.from(held).map((h) => (
          <HeldBand
            key={h.key}
            text={h.text}
            readOnly={false}
            onCheck={() => onCheckHeld(h)}
            // Stopped tracking: the person says it did not go through, so a later read never closes the editor for it.
            onDismiss={() => {
              setSent(null);
              return h.stop();
            }}
            overlayId="domains-dns-text-held-stop"
            inFlight={h.checking}
            dismissOnly={h.only}
            attempt={h.key}
            dismissBody={t('held.dnsDismissBody')}
            note={unproved.includes(h.key) ? t('held.dnsNote') : undefined}
          />
        ))}
        {readFailed !== null ? (
          <Band tone="warn" icon="warn" error={readFailed} actions={<Button variant="secondary" size="sm" icon="reload" busy={reading} onPress={() => void take()}>{t('tryAgain')}</Button>}>
            {t('dns.readFailed')}
          </Band>
        ) : stale ? (
          <Band
            tone="warn"
            icon="warn"
            actions={<Button variant="secondary" size="sm" icon="reload" busy={reading} onPress={() => void take()}>{t('dns.startAgain')}</Button>}
            /* noDetails: the refusal is explained in the sentence */
          >
            {t('dns.changedElsewhereForm')}
          </Band>
        ) : null}
        <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
        <FormSection>
          <TextField
            label={t('text.label')}
            description={ttl ? t('text.helpTtl', { domain }) : t('text.help', { domain })}
            placeholder={RECORDS_EXAMPLE}
            value={text}
            onChange={setText}
            multiline
            mono
            rows={12}
            autoComplete="off"
            errorMessage={problems.length > 0 ? t('text.problems', { count: problems.length }) : undefined}
          />
          {earlier !== null ? <TextField label={t('text.earlier')} value={earlier} isReadOnly multiline mono rows={6} /> : null}
        </FormSection>
        {problems.length > 0 && (
          <Facts layout="spec" label={t('text.problemList')} items={problems.slice(0, 20).map((p) => ({ label: t('text.line', { n: p.line }), value: t(p.key as never, words) }))} />
        )}
      </Stack>
      </Form>
      <FormSection kind="summary" docked>
        <Facts
          layout="spec"
          label={t('text.summary')}
          items={[
            { label: t('text.willDelete'), value: t('text.recordsCount', { count: diff.deletes.length }) },
            { label: t('text.willAdd'), value: t('text.recordsCount', { count: diff.adds.length }) },
            // Only where a cache time can change: a record kept with a new TTL (nothing of it is deleted).
            ...(ttl ? [{ label: t('text.willChange'), value: t('text.recordsCount', { count: diff.changes.length }) }] : []),
            { label: t('text.willKeep'), value: t('text.recordsCount', { count: diff.unchanged }) },
            { label: t('text.keptBy'), value: t('text.keptCount', { count: kept }) },
          ]}
        />
      </FormSection>
      <ConfirmDialog
        overlayId="domains-dns-replace"
        tone="danger"
        isOpen={asking}
        onOpenChange={(o) => (o ? undefined : setAsking(false))}
        title={t('text.confirmTitle', { count: diff.deletes.length })}
        body={t('text.confirmBody')}
        consequences={diff.deletes.map(lineText)}
        confirmLabel={t('text.confirm')}
        busy={busy}
        onConfirm={() => void send()}
      />
    </Drawer>
  );
}
