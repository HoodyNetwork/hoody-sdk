// Point at a computer: www.<domain> serves a program on one of the person's computers, and (when asked) the domain
// itself sends visitors on to www. Records of the person's own in the way are listed before the press; the API checks
// again and names them if they changed. On other nameservers nothing is published: the page lists the records to
// create at that DNS provider.
//
// A re-point to the same computer keeps what the read says the point serves (port, program, path) when the read carries
// it; when it does not, the port starts empty and must be typed, so a re-point never moves a site off its port by a
// default. A program without a port (a terminal) is sent back as it came: no port field, port null. Another computer gets
// the API's default program and the port typed here: the old computer's program and path mean nothing there.
//
// Replace sends the ids of the records in the way the page listed (replace_record_ids): the API deletes them only if they
// are exactly the ones in the way now, else it refuses and deletes nothing, and the page lists the new set.
import {
  AnatomySection, Band, Button, Checkbox, ChoiceCards, ComputerPicker, ConfirmDialog, CopyField, Facts, Form, FormFooter, FormSection, HeldBand, NumberField, PickerField, Stack,
  StaticTable, StatusPill, formatDateTime, useComputerChoice, useStrings,
} from '@kit';
import { computerPresentation, computerHandle, computerHref, useComputersAll } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { invalidate, useLimits, useRecords, useTlds, useWrite, type PointVars, type UnpointVars } from '../data';
import { abuseHeld, pointConflicts, recordData, rowRef, tldFor, type DnsRecord, type Domain, type PointAnswer, type RecordInput } from '../logic';
import strings from '../strings.en.json';
import { RefusalBand, heldEntries, ofDomain, useRefusal, type T } from './common';

// Ports are whole numbers written without grouping (8080, never 8,080).
const WHOLE: Intl.NumberFormatOptions = { useGrouping: false, maximumFractionDigits: 0 };
const isHex = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v);
/** The point's state as the page says it: active only once the read says the records are served (the zone published);
 *  otherwise it is being published (also when the read says nothing of publishing), or its publishing failed for now
 *  (Hoody retries it). Under an abuse hold nothing is served: paused, whatever the zone says. */
export function pointShown(d: Pick<Domain, 'point' | 'dns' | 'holds'>): 'active' | 'waiting_dns' | 'publishing' | 'publishFailed' | 'paused' | 'other' {
  const s = d.point?.status ?? 'other';
  if (abuseHeld(d)) return 'paused';
  if (s !== 'active') return s;
  const p = d.dns?.publishStatus ?? null;
  return p === 'published' ? 'active' : p === 'failed' ? 'publishFailed' : 'publishing';
}
const listed = (t: T, rs: readonly DnsRecord[]): string => rs.map((r) => `${r.name === '@' ? t('dns.apexName') : r.name} ${r.type} ${recordData(r)}`).join(', ');

/** What the last point answered, for the point it made: the records to create elsewhere, the old route's last moment,
 *  and when it answered (a read older than that still shows the point before). */
export interface PointAnswerShown { readonly computer: string; readonly apex: string; readonly manual: readonly RecordInput[]; readonly until: string | null; readonly at: number }

const wwwCname = (rs: readonly RecordInput[]): string | undefined => rs.find((r) => r.type === 'CNAME' && r.name === 'www')?.value.toLowerCase().replace(/\.$/, '');
/** A read newer than the answer that shows another point, or none: the answer no longer belongs to what is shown. The same
 *  computer pointed again elsewhere (a new address for it) shows in the kept records: a newer records read whose www
 *  CNAME is not the answer's one outdates it too. */
export function answerOutdated(answer: PointAnswerShown, point: Domain['point'], readAt: number, kept?: { readonly records: readonly RecordInput[]; readonly at: number }): boolean {
  if (kept && kept.at > answer.at) {
    const a = wwwCname(answer.manual);
    const k = wwwCname(kept.records);
    if (a !== undefined && k !== undefined && a !== k) return true;
  }
  if (readAt <= answer.at) return false;
  return point?.computerId !== answer.computer || (point?.apex ?? null) !== answer.apex;
}

export function PointTab({ d, readAt }: { d: Domain; readAt: number }) {
  const t = useStrings(strings);
  const computers = useComputersAll();
  const choice = useComputerChoice();
  const records = useRecords(rowRef(d));
  const tlds = useTlds();
  const limits = useLimits();
  const point = useWrite<PointVars, PointAnswer | null>('point');
  const unpoint = useWrite<UnpointVars>('unpoint');
  const here = ofDomain(d.name);
  const held = heldEntries([
    { write: point as never, text: t('held.point'), match: here, unprovable: t('held.pointSame') },
    { write: unpoint as never, text: t('held.unpoint'), match: here },
  ]);
  const waiting = held.length > 0;
  const rows = useMemo(
    () => (computers.rows ?? []).filter((c) => isHex(c.id) && typeof c.name === 'string').map((c) => ({ id: c.id as string, name: c.name as string, status: c.status, placement: computerPresentation(c), ...(typeof c.server_name === 'string' ? { server_name: c.server_name } : {}) })),
    [computers.rows],
  );
  const choices = useMemo(() => rows.map((r) => choice(r)), [rows, choice]);
  const [computer, setComputer] = useState<string | undefined>(d.point?.computerId);
  // The port the point serves when the read says it; a new point starts at 80; a re-point the read says nothing about starts empty.
  const [port, setPort] = useState<number>(d.point ? (d.point.port ?? Number.NaN) : 80);
  // The port field says what is wrong once it was typed in (before that, the button's reason says it).
  const [portTyped, setPortTyped] = useState(false);
  // The computer it points to now is still the one chosen: its program and path are kept.
  const sameComputer = d.point !== null && computer === d.point.computerId;
  // The point serves a program without a port (the read says which, e.g. terminal-2): no port to ask for on that computer.
  const portless = sameComputer && d.point !== null && d.point.port === null && d.point.program !== null && !/^https?$/.test(d.point.program);
  // Sending the domain itself on to www is offered only when the API says so (limits apex_redirect_enabled). Until then a
  // point serves www only: no checkbox, apex "none" sent, no @ record counted in the way, and the page says so.
  const offered = limits.data?.apexRedirect === true;
  const [apexPick, setApex] = useState<boolean | null>(null);
  const apex = offered && (apexPick ?? (d.point ? d.point.apex === 'redirect' : true));
  const apexMode = apex ? 'redirect' : 'none';
  const [replace, setReplace] = useState(false);
  const [asking, setAsking] = useState(false);
  const refusal = useRefusal();
  // The API refused with records in the way this page had not shown (its list was older): said so until the next point.
  const [named, setNamed] = useState(false);
  // The records to create elsewhere and the old route's deadline, from the last point's answer, for the point it made.
  const [answer, setAnswer] = useState<PointAnswerShown | null>(null);
  const items = useMemo(() => records.data?.items ?? [], [records.data]);
  const inWay = useMemo(() => pointConflicts(items.filter((r) => r.managedBy !== 'point'), apexMode), [items, apexMode]);
  const locked = inWay.filter((r) => r.managedBy !== null);
  // A Replace tick is for the records and the choice it was given for: another set (a new read) or the redirect
  // switched asks again.
  // The records in the way as the person saw them (ids and values): one changed elsewhere (the same id, a new value) needs
  // a new tick before it is replaced.
  const inWayKey = `${apexMode}:${inWay.map((r) => `${r.id}=${r.name}/${r.type}/${recordData(r)}`).join(',')}`;
  useEffect(() => setReplace(false), [inWayKey]);
  // The answer belongs to the point it made: a read newer than the answer showing another point (or none) drops it. The
  // read cached from before the press still shows the old point, and never drops it.
  const recordsAt = records.dataUpdatedAt;
  useEffect(() => {
    const kept = { records: items.filter((r) => r.managedBy === 'point' && r.type !== 'other').map((r) => ({ type: r.type as RecordInput['type'], name: r.name, value: r.value })), at: recordsAt };
    if (answer && answerOutdated(answer, d.point, readAt, kept)) setAnswer(null);
  }, [d.point, answer, readAt, items, recordsAt]);
  // The stop dialog is bound to the point it was opened for.
  const [askedFor, setAskedFor] = useState<string | null>(null);
  useEffect(() => {
    if (asking && (waiting || d.point === null || d.point.computerId !== askedFor)) setAsking(false);
  }, [asking, waiting, d.point, askedFor]);
  const tld = tldFor(d.name, tlds.data);
  const custom = d.nameservers?.mode === 'custom';
  const nameOf = (id: string) => rows.find((r) => r.id === id)?.name;
  // The records Point keeps (stored even on other nameservers): what to create there when no answer is on hand.
  const keptRecords: RecordInput[] = items.filter((r) => r.managedBy === 'point' && r.type !== 'other').map((r) => ({ type: r.type as RecordInput['type'], name: r.name, value: r.value }));
  const manual = answer && answer.manual.length > 0 ? answer.manual : null;
  const toCreate = manual ?? (custom && d.point ? keptRecords : null);
  const portOk = portless || (Number.isInteger(port) && port >= 1 && port <= 65535);
  const portProblem = portOk ? undefined : Number.isNaN(port) ? t('point.off.portRequired') : t('point.off.port');
  // Pointing can't happen now (not active, paused, switched off): the fields rest too.
  const blocked = d.status !== 'active' || abuseHeld(d) || limits.data?.pointing === false;
  // A re-point that would send what the domain already points to changes nothing (and would only use up a try).
  const unchanged = d.point !== null && inWay.length === 0 && sameComputer && (portless || port === d.point.port) && apexMode === d.point.apex;
  const off =
    d.status !== 'active' ? t('point.off.status')
      : abuseHeld(d) ? t('point.off.held')
        : limits.data?.pointing === false ? t('point.off.pointOff')
          : waiting ? t('point.off.waiting')
            : records.isPending ? t('dns.off.reading')
              : computer === undefined ? t('point.off.pick')
                : !choices.some((c) => c.id === computer) ? t('point.off.notListed')
                  : portProblem !== undefined ? portProblem
                    : locked.length > 0 ? t('point.off.locked')
                      : inWay.length > 0 && !replace ? t('point.off.inWay', { count: inWay.length })
                        : unchanged ? t('point.off.unchanged')
                          : undefined;
  const send = async () => {
    if (off || computer === undefined) return;
    const prev = d.point ? { computerId: d.point.computerId, apex: d.point.apex, port: d.point.port } : null;
    const r = await point.run({
      domain: d.name, computerId: computer, port: portless ? null : port, apex: apexMode, replaceConflicts: replace, prev,
      ...(replace && inWay.length > 0 ? { replaceIds: inWay.map((r) => r.id), ...(records.data?.etag ? { recordsEtag: records.data.etag } : {}) } : {}),
      ...(sameComputer && d.point?.program ? { program: d.point.program } : {}),
      ...(sameComputer && d.point && d.point.targetPath !== null ? { targetPath: d.point.targetPath } : {}),
    });
    // The records changed after the Replace tick was given (records_etag moved): nothing was deleted; read them again and
    // ask for the tick again on what they are now.
    if (r.outcome === 'failed' && r.code === 'PRECONDITION_FAILED') {
      setReplace(false);
      void records.refetch();
      return refusal.show({ title: t('point.failed'), text: t('point.recordsMoved'), r });
    }
    // This domain's DNS holds the most records it can (Point's own included): nothing changed; a record has to go first.
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DNS_RECORD_LIMIT_REACHED') {
      const most = r.refusalData?.max?.[0];
      return refusal.show({ title: t('point.failed'), text: most !== undefined ? t('point.dnsFull', { max: Number(most) }) : t('point.dnsFullPlain'), r });
    }
    if (r.outcome === 'failed' && r.code === 'DOMAIN_POINT_CONFLICT') {
      // Records in the way this page did not show: read them again. When the fresh read shows them, the band lists them;
      // when it cannot be read, or shows none, the refusal itself says so.
      setReplace(false);
      const fresh = await records.refetch();
      const seen = !fresh.isError && pointConflicts((fresh.data?.items ?? []).filter((x) => x.managedBy !== 'point'), apexMode).length > 0;
      setNamed(seen);
      if (seen) refusal.clear();
      else refusal.show({ title: t('point.failed'), text: t('point.conflictUnseen'), r });
      return;
    }
    if (!refusal.settle(t('point.failed'), r)) {
      // The redirect was switched off since the limits were read: read them again, so the form offers www only.
      if (r.code === 'DOMAIN_APEX_REDIRECT_UNAVAILABLE') void limits.refetch();
      return;
    }
    setNamed(false);
    const a = r.data ?? null;
    setAnswer(a ? { computer, apex: apexMode, manual: a.manualRecords, until: a.previousRouteUntil, at: Date.now() } : null);
    void invalidate(['domain']);
  };
  const stop = async () => {
    const r = await unpoint.run({ domain: d.name });
    setAsking(false);
    if (refusal.settle(t('point.stopFailed'), r)) {
      setAnswer(null);
      setNamed(false);
    }
  };
  // The computer it points to, when this realm lists it (else it is in another realm, or gone).
  const pointedName = d.point ? nameOf(d.point.computerId) : undefined;
  const otherRealm = Boolean(d.point && pointedName === undefined && !computers.loading && !computers.failed);
  const httpsOnly = (d.httpsOnly ?? tld?.httpsOnly) === true;
  const tldLabel = `.${tld?.tld ?? d.tld ?? d.name.split('.').slice(1).join('.')}`;
  const discard = () => {
    setComputer(d.point?.computerId);
    setPort(d.point ? (d.point.port ?? Number.NaN) : 80);
    setPortTyped(false);
    setApex(null);
    setReplace(false);
    setNamed(false);
    refusal.clear();
  };
  const conflictTable = inWay.length > 0 && locked.length === 0 ? (
    <StaticTable
      mono
      label={t('point.conflictTable', { count: inWay.length })}
      columns={[
        { id: 'name', label: t('col.recordName') },
        { id: 'type', label: t('col.type') },
        { id: 'value', label: t('col.value') },
      ]}
      rows={inWay.map((r) => ({
        id: r.id,
        cells: [r.name === '@' ? t('dns.apexName') : r.name, r.type, recordData(r)],
      }))}
    />
  ) : null;
  const hasNotice = held.length > 0 || refusal.shown !== null || Boolean(answer?.until) || records.isError || locked.length > 0 || limits.data?.pointing === false || (custom && !(toCreate && toCreate.length > 0));
  return (
    <>
      {d.point && (
        <AnatomySection
          id="domains-point-now"
          title={t('point.now')}
          state={{ kind: 'ready' }}
          actions={{
            secondary: [{
              id: 'stop', label: t('point.stop'), icon: 'x', tone: 'danger', opens: 'dialog',
              disabledReason: limits.data?.pointing === false ? t('point.off.pointOff') : waiting ? t('point.off.waiting') : undefined,
              onPress: () => { setAskedFor(d.point?.computerId ?? null); setAsking(true); },
            }],
          }}
        >
          <Facts
            layout="spec"
            label={t('point.now')}
            items={[
              pointedName !== undefined
                ? { label: t('point.computer'), value: pointedName, href: computerHref(computerHandle({ id: d.point.computerId, name: pointedName })) }
                : { label: t('point.computer'), value: t('point.otherRealmComputer'), copy: d.point.computerId },
              // Paused under an abuse hold: www is not served, so no link to it (the computer and port stay shown).
              ...(pointShown(d) === 'paused' ? [] : [{ label: t('point.serves'), url: `https://www.${d.name}`, copy: `www.${d.name}` }]),
              ...(d.point.port !== null ? [{ label: t('point.port'), value: String(d.point.port) }] : []),
              ...(d.point.port === null && d.point.program && !/^https?$/.test(d.point.program) ? [{ label: t('point.program'), value: d.point.program, mono: true }] : []),
              ...(d.point.targetPath !== null ? [{ label: t('point.path'), value: d.point.targetPath, mono: true }] : []),
              { label: t('point.status'), value: d.point.status === null ? t('notYet') : <StatusPill plain dot tone={pointShown(d) === 'active' ? 'ok' : pointShown(d) === 'publishFailed' || pointShown(d) === 'paused' ? 'warn' : 'info'}>{t(`point.st.${pointShown(d)}`)}</StatusPill> },
              {
                label: t('point.apex'),
                // Served as www only (the redirect is not offered): the domain itself says www only.
                value: d.point.apex === null ? t('notYet') : d.point.apex === 'none' && !offered ? t('point.apex.notServed') : t(`point.apex.${d.point.apex}`, { name: d.name }),
              },
            ]}
          />
        </AnatomySection>
      )}
      {toCreate && toCreate.length > 0 && (
        <AnatomySection id="domains-point-manual" title={t('point.manualTitle', { count: toCreate.length })} description={t('point.manualBody', { count: toCreate.length, name: d.name })} state={{ kind: 'ready' }}>
          <Stack gap={4}>
            {toCreate.map((r, i) => (
              <Stack key={i} gap={2}>
                <CopyField label={t('point.manualName', { type: r.type })} value={r.name === '@' ? d.name : `${r.name}.${d.name}`} copyName={t('point.copyName', { type: r.type })} />
                <CopyField label={t('point.manualValue')} value={recordData(r)} copyName={t('point.copyValue', { type: r.type })} />
              </Stack>
            ))}
          </Stack>
        </AnatomySection>
      )}
      <AnatomySection
        id="domains-point"
        title={d.point ? t('point.again') : t('point.title')}
        description={limits.data !== undefined && !offered ? t('point.wwwOnly', { name: d.name }) : t('point.description', { name: d.name })}
        notices={hasNotice ? (
          <>
            {Array.from(held).map((h) => (
              <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="domains-point-held-stop" inFlight={h.checking} dismissOnly={h.only} attempt={h.key} />
            ))}
            <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
            {answer?.until ? <Band tone="neutral" icon="info">{t('point.previousUntil', { date: formatDateTime(answer.until) })}</Band> : null}
            {records.isError ? (
              <Band
                tone="warn"
                icon="warn"
                error={records.error}
                actions={<Button variant="secondary" size="sm" icon="reload" busy={records.isFetching} onPress={() => void records.refetch()}>{t('tryAgain')}</Button>}
              >
                {t('point.recordsFailed')}
              </Band>
            ) : null}
            {locked.length > 0 ? (
              <Band tone="warn" icon="warn" /* noDetails: the records in the way are listed in the sentence */>{t('point.inWayLocked', { count: locked.length, records: listed(t, locked) })}</Band>
            ) : null}
            {limits.data?.pointing === false ? <Band tone="neutral" icon="info">{t('point.off.pointOff')}</Band> : null}
            {/* Before a point, nothing is listed yet: the note says where the records will show. */}
            {custom && !(toCreate && toCreate.length > 0) ? <Band tone="neutral" icon="info">{t('point.customNote')}</Band> : null}
          </>
        ) : undefined}
        state={{ kind: 'ready' }}
      >
        <Form onSubmit={() => void send()} layout="bare" busy={point.running} lockFields={false}>
          <FormSection>
            <PickerField label={t('point.computer')} description={otherRealm ? t('point.otherRealm') : undefined}>
              <ComputerPicker
                label={t('point.computer')}
                computers={computers.loading ? undefined : choices}
                value={computer}
                onChange={setComputer}
                placeholder={t('point.pick')}
                status={computers.failed ? { error: computers.error, onRetry: computers.retry } : undefined}
                isDisabled={point.running || blocked}
              />
            </PickerField>
            {portless ? null : (
              <NumberField
                label={t('point.port')}
                description={httpsOnly ? t('point.portHelpHttps', { tld: tldLabel }) : t('point.portHelp')}
                value={port}
                onChange={(v) => {
                  setPort(v);
                  setPortTyped(true);
                }}
                minValue={1}
                maxValue={65535}
                step={1}
                formatOptions={WHOLE}
                errorMessage={portTyped ? portProblem : undefined}
                isDisabled={point.running || blocked}
              />
            )}
            {offered ? <Checkbox isSelected={apex} onChange={setApex} label={t('point.apexLabel', { name: d.name })} isDisabled={point.running || blocked} /> : null}
            {inWay.length > 0 && locked.length === 0 ? (
              <ChoiceCards<'replace' | 'keep'>
                label={t('point.conflictLabel', { count: inWay.length })}
                value={replace ? 'replace' : 'keep'}
                onChange={(v) => setReplace(v === 'replace')}
                isDisabled={point.running || blocked}
                options={[
                  {
                    value: 'replace',
                    name: t('point.replaceChoice', { count: inWay.length }),
                    line: t(named ? 'point.replaceNamedLine' : 'point.replaceLine', { count: inWay.length }),
                    detail: conflictTable,
                    detailWide: true,
                  },
                  {
                    value: 'keep',
                    name: t('point.keepChoice', { count: inWay.length }),
                    line: t('point.keepLine', { count: inWay.length }),
                    detail: conflictTable,
                    detailWide: true,
                  },
                ]}
              />
            ) : null}
          </FormSection>
          <FormFooter
            /* noDetails: a refused save is the RefusalBand above the form (words from its code, with the API's Details), an unknown one its HeldBand */
            dirty={d.point ? !unchanged : Boolean(computer) || Number.isFinite(port) || apex || replace}
            requireDirty={Boolean(d.point)}
            submitDisabled={Boolean(off)}
            submitLabel={d.point ? t('point.goAgain') : t('point.go')}
            busy={point.running}
            reason={off === t('point.off.unchanged') ? undefined : off}
            explain
            onDiscard={d.point ? discard : undefined}
          />
        </Form>
      </AnatomySection>
      <ConfirmDialog
        overlayId="domains-unpoint"
        tone="danger"
        isOpen={asking}
        onOpenChange={(o) => (o ? undefined : setAsking(false))}
        title={t('point.stopTitle', { name: d.name })}
        body={custom ? (d.point?.apex === 'redirect' ? t('point.stopBodyCustomRedirect', { name: d.name }) : t('point.stopBodyCustom', { name: d.name })) : t('point.stopBody', { name: d.name })}
        confirmLabel={t('point.stop')}
        busy={unpoint.running}
        onConfirm={() => void stop()}
      />
    </>
  );
}
