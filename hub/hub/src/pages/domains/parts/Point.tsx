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
  artDomain, Band, Beside, Button, Checkbox, ChoiceCards, ConfirmDialog, CopyField, Drawing, Facts, Form, FormFooter, FormSection, HeldBand, LeaveGuard, NumberField, PickerField, Select, Stack,
  StaticTable, StatusPill, TextButton, focusSection, formatDateTime, useComputerChoice, useStrings, useWindow,
} from '@kit';
import { computerPresentation, computerHref, computerSel, computersMore, hostEnv, useComputersAll } from '@core';
import { Areas } from '@kit/look';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNewComputer } from '../../computers/links';
import { useApps } from '../addresses/Fields';
import { invalidate, useLimits, useRecords, useWrite, type PointVars, type UnpointVars } from '../data';
import { abuseHeld, pointConflicts, recordData, rowRef, type DnsRecord, type Domain, type PointAnswer, type RecordInput } from '../logic';
import { ComputerChoice, countryOf } from './ComputerChoice';
import { Part } from './Part';
import { NextSteps, PointLine } from './PointLine';
import one from './PointLine.module.css';
import strings from '../strings.en.json';
import { RefusalBand, heldEntries, ofDomain, useFocusHandOff, useRefusal, type T } from './common';

// Ports are whole numbers written without grouping (8080, never 8,080).
const WHOLE: Intl.NumberFormatOptions = { useGrouping: false, maximumFractionDigits: 0 };
/** The search value that takes the form away on the same page. */
const TAB = ['tab'] as const;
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
    () => (computers.rows ?? []).filter((c) => isHex(c.id) && typeof c.name === 'string').map((c) => ({ id: c.id as string, name: c.name as string, status: c.status, placement: computerPresentation(c), ...(typeof c.server_name === 'string' ? { server_name: c.server_name } : {}), ...countryOf(c) })),
    [computers.rows],
  );
  // The flag of its place stands beside the city in the dropdown.
  const choices = useMemo(() => rows.map(({ country, ...r }) => ({ ...choice(r), ...(country ? { country } : {}) })), [rows, choice]);
  const [computer, setComputer] = useState<string | undefined>(d.point?.computerId);
  // The port the point serves when the read says it; a new point starts at 80; a re-point the read says nothing about starts empty.
  const [port, setPort] = useState<number>(d.point ? (d.point.port ?? Number.NaN) : 80);
  // The port field says what is wrong once it was typed in (before that, the button's reason says it).
  const [portTyped, setPortTyped] = useState(false);
  // "Another port" was chosen in the list of what runs there: the port is typed.
  const [typing, setTyping] = useState(false);
  // The computer the person just chose, until what runs there is read once: its first app's port is taken then. Null else, so
  // no read that comes later, and no change made elsewhere, ever moves the port of a form.
  const [fresh, setFresh] = useState<string | null>(null);
  // The computer it points to now is still the one chosen: its program and path are kept.
  const sameComputer = d.point !== null && computer === d.point.computerId;
  // The point serves a program without a port (the read says which, e.g. terminal-2): no port to ask for on that computer.
  const portless = sameComputer && d.point !== null && d.point.port === null && d.point.program !== null && !/^https?$/.test(d.point.program);
  // Sending the domain itself on to www is offered only when the API says so (limits apex_redirect_enabled). Until then a
  // point serves www only: no checkbox, apex "none" sent, no @ record counted in the way, and the page says so.
  // A redirect the domain already has is never dropped by that: it is sent as it is until the person unticks it. While
  // the limits are not read (loading, or failed) nobody can change it, and the form says so.
  // Refused as unavailable: the limits read before it (its time kept here) no longer count as an offer, until newer ones
  // are in.
  const [refusedAt, setRefusedAt] = useState<number | null>(null);
  const offered = limits.data?.apexRedirect === true && limits.dataUpdatedAt !== refusedAt;
  const redirects = d.point?.apex === 'redirect';
  const apexUnknown = limits.data === undefined;
  // Reading them failed (nothing reads them again by itself): the reason, for the note under the box with Try again. It
  // stays while they are read again (the read clears its error at once), so the pressed button keeps the focus.
  const [apexFailed, setApexFailed] = useState<typeof limits.error>(null);
  useEffect(() => {
    if (limits.error) setApexFailed(limits.error);
  }, [limits.error]);
  const apexUnread = apexUnknown ? (limits.error ?? (limits.isFetching ? apexFailed : null)) : null;
  // Read after a press of Try again: its button goes, so the box it was about takes the focus, or the form's heading when
  // there is no box, or one that can't be changed (pointing is off).
  const apexBox = useRef<HTMLInputElement>(null);
  const apexAgain = useFocusHandOff(() => {
    if (apexBox.current && !apexBox.current.disabled) apexBox.current.focus();
    else focusSection('domains-point');
  });
  const [apexPick, setApex] = useState<boolean | null>(null);
  const apex = offered || (redirects && !apexUnknown) ? (apexPick ?? (d.point ? redirects : true)) : redirects;
  const apexMode = apex ? 'redirect' : 'none';
  const [replace, setReplace] = useState(false);
  // The point is gone (stopped here or in another tab), or another device pointed it elsewhere: a form that only showed the
  // one before shows what counts now, or it would count as a change nobody made and one press would put the old one back.
  // What the person had changed in it stays.
  const lastPoint = useRef(d.point);
  // The port field hands its number over when it is left or on Enter: digits typed in it until then are the person's too. The
  // text it had when it got the focus, or since then when the form's port last changed (handed over, or another device's
  // shown); null: it has no focus.
  const portBox = useRef<HTMLInputElement>(null);
  const [portBegan, setPortBegan] = useState<string | null>(null);
  useEffect(() => setPortBegan((began) => (began === null ? null : portBox.current?.value ?? '')), [port]);
  /** Shows what the domain points to now in a form that only showed the one before; true when the form changed. */
  const follow = (): boolean => {
    if (portBegan !== null && portBox.current?.value !== portBegan) return false;
    const fields = (p: Domain['point']) => ({ computer: p?.computerId, port: p ? (p.port ?? Number.NaN) : 80 });
    const was = fields(lastPoint.current);
    const now = fields(d.point);
    // The redirect's box, touched before that point was made, says what the point had: no change of the person's any more.
    // Left as it is, it would put an old redirect back, or take a new one away, once another device changed it.
    const apexMade = lastPoint.current !== null && apexPick === (lastPoint.current.apex === 'redirect');
    const apexMoved = apexMade && d.point !== null && apexPick !== (d.point.apex === 'redirect');
    lastPoint.current = d.point;
    const moved = was.computer !== now.computer || !Object.is(was.port, now.port);
    const untouched = computer === was.computer && Object.is(port, was.port) && (d.point !== null || apexPick === null || apexMade);
    const follows = moved && untouched;
    if (apexMoved || (follows && apexMade)) setApex(null);
    if (!follows) return apexMoved;
    setComputer(now.computer);
    setPort(now.port);
    setPortTyped(false);
    setTyping(false);
    setFresh(null);
    return true;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `follow` is made anew in each render and reads only these
  useEffect(() => { follow(); }, [d.point, computer, port, apexPick, portBegan]);
  const [asking, setAsking] = useWindow('stop-pointing');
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
  const [askedFor, setAskedFor] = useState<string | null>(() => (asking ? d.point?.computerId ?? null : null));
  useEffect(() => {
    if (asking && (waiting || d.point === null || d.point.computerId !== askedFor)) setAsking(false);
  }, [asking, waiting, d.point, askedFor, setAsking]);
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
  const web = hostEnv().browserPage === true;
  // While it is being registered the web page lets one choose already (nothing is sent before the domain is active).
  const rests = point.running || (web && d.status === 'pending' ? abuseHeld(d) || limits.data?.pointing === false : blocked);
  // The web apps that run on the chosen computer now, each with its port; any other port is typed.
  const target = choices.find((c) => c.id === computer);
  const { apps, reading: readingApps } = useApps(web && target ? { id: target.id, name: target.name, running: target.running === true, off: false, project: '', server: undefined, color: null } : undefined);
  const app = typing ? undefined : apps.find((l) => l.port === port);
  /** The person chose a computer. A port they typed stays. Else the computer it points to has its own port again, and another
   *  one starts with the first app that runs there. */
  const pick = (id: string | undefined) => {
    setComputer(id);
    if (portTyped) return;
    setTyping(false);
    const back = d.point !== null && id === d.point.computerId;
    if (back) setPort(d.point?.port ?? Number.NaN);
    setFresh(back || !web ? null : id ?? null);
  };
  useEffect(() => {
    if (fresh === null || !target || readingApps) return;
    setFresh(null);
    const first = apps[0]?.port;
    if (fresh !== computer || first === undefined || apps.some((l) => l.port === port)) return;
    setPort(first);
  }, [fresh, target, readingApps, apps, computer, port]);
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
                  // The port isn't shown yet, and the one still held belongs to the computer before: nothing is sent with it.
                  : fresh !== null && readingApps ? t('one.point.reading')
                  : portProblem !== undefined ? portProblem
                    : locked.length > 0 ? t('point.off.locked')
                      : inWay.length > 0 && !replace ? t('point.off.inWay', { count: inWay.length })
                        : unchanged ? t('point.off.unchanged')
                          : undefined;
  const send = async () => {
    if (off || computer === undefined) return;
    // Enter, with digits typed and taken back while another device pointed the domain elsewhere: the form shows that first.
    if (follow()) return;
    setFresh(null);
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
    // The redirect was switched off since the limits were read: read them again, so the form offers www only (at once: it
    // stays so when that read fails).
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_APEX_REDIRECT_UNAVAILABLE') {
      setRefusedAt(limits.dataUpdatedAt);
      void limits.refetch();
      // The domain already has one: its own sentence (the redirect can't be saved again; unticking saves the rest).
      if (redirects) return refusal.show({ title: t('point.failed'), text: t('point.apexKeptRefused'), r });
    }
    if (!refusal.settle(t('point.failed'), r)) return;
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
  const discard = () => {
    setComputer(d.point?.computerId);
    setPort(d.point ? (d.point.port ?? Number.NaN) : 80);
    setPortTyped(false);
    setTyping(false);
    setFresh(null);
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
  // Changed in the form and not sent: the form shows other values than the point has (a new point: than it starts with).
  // Not while a point may have gone through (its band stays), nor between an answer and the read that shows it.
  const changed = computer !== d.point?.computerId || !Object.is(port, d.point ? (d.point.port ?? Number.NaN) : 80) || (apexPick !== null && apexPick !== (d.point ? redirects : true)) || replace;
  const unsaved = changed && !waiting && !(answer !== null && readAt <= answer.at);
  const hasNotice = held.length > 0 || refusal.shown !== null || Boolean(answer?.until) || records.isError || locked.length > 0 || limits.data?.pointing === false || (custom && !(toCreate && toCreate.length > 0));
  const adding = useNewComputer(pick);
  const computerField = (
    <PickerField label={t('point.computer')} description={otherRealm ? t('point.otherRealm') : undefined}>
      <ComputerChoice
        label={t('point.computer')}
        computers={computers.loading ? undefined : choices}
        more={computersMore(computers)}
        value={computer}
        onChange={pick}
        add={adding.add}
        placeholder={t('point.pick')}
        status={computers.failed ? { error: computers.error, onRetry: computers.retry } : undefined}
        isDisabled={rests}
      />
    </PickerField>
  );
  const portField = portless ? null : (
    <NumberField
      width="sm"
      label={t('point.port')}
      description={web && target && !readingApps && apps.length === 0 ? t('one.point.none', { computer: target.name }) : t('point.portHelp')}
      value={port}
      inputRef={portBox}
      onFocusChange={(on) => setPortBegan(on ? portBox.current?.value ?? '' : null)}
      onChange={(v) => {
        setPort(v);
        setPortTyped(true);
        setFresh(null);
      }}
      minValue={1}
      maxValue={65535}
      step={1}
      formatOptions={WHOLE}
      errorMessage={portTyped ? portProblem : undefined}
      isDisabled={rests}
    />
  );
  // The program by its name and port; its port alone where nothing is listed (a computer that is off, or nothing runs).
  const appName = (l: (typeof apps)[number]) => (l.program ? t('one.point.app', { app: l.program, port: l.port }) : t('one.point.port', { port: l.port }));
  const programField = portless ? <Facts layout="spec" columns={1} label={t('one.point.program')} items={[{ label: t('one.point.program'), value: d.point?.program ?? t('notYet'), mono: true }]} />
    : (
      // The port field keeps its place, and stays while it has the focus: digits typed in it are not lost when an app shows up.
      <Stack gap={3}>
        {target && !readingApps && apps.length === 0 ? null : <Select
          label={t('one.point.program')}
          placeholder={t(!target ? 'one.point.first' : 'one.point.reading')}
          options={[...apps.map((l) => ({ value: String(l.port), label: appName(l) })), { value: 'other', label: t('one.point.other') }]}
          value={!target || readingApps ? undefined : app ? String(app.port) : 'other'}
          onChange={(v) => {
            setTyping(v === 'other');
            setFresh(null);
            if (v === 'other') return;
            setPort(Number(v));
            // An app belongs to its computer: its port does not follow to another one, as a typed port does.
            setPortTyped(false);
          }}
          isDisabled={rests || !target || readingApps}
        />}
        {(target && !readingApps && !app) || portBegan !== null ? portField : null}
      </Stack>
    );
  const now = d.point && (
        <Part
          id="domains-point-now"
          title={t('point.now')}
          sign="computer"
          actions={{
            secondary: [{
              // Quiet here: the red button is the one in its question.
              id: 'stop', label: t('point.stop'), icon: 'x', opens: 'dialog',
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
                ? { label: t('point.computer'), value: pointedName, href: computerHref(computerSel({ id: d.point.computerId, name: pointedName })) }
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
        </Part>
  );
  const manualPart = toCreate && toCreate.length > 0 && (
        <Part id="domains-point-manual" title={t('point.manualTitle', { count: toCreate.length })} description={t('point.manualBody', { count: toCreate.length, name: d.name })} sign="list">
          <Stack gap={4}>
            {toCreate.map((r, i) => (
              <Stack key={i} gap={2}>
                <CopyField label={t('point.manualName', { type: r.type })} value={r.name === '@' ? d.name : `${r.name}.${d.name}`} copyName={t('point.copyName', { type: r.type })} />
                <CopyField label={t('point.manualValue')} value={recordData(r)} copyName={t('point.copyValue', { type: r.type })} />
              </Stack>
            ))}
          </Stack>
        </Part>
  );
  const main = (
      <Part
        id="domains-point"
        title={d.point ? t('point.again') : web ? t('one.point.title', { name: d.name }) : t('point.title')}
        sign="web"
        description={!apexUnknown && !offered && !redirects ? t('point.wwwOnly', { name: d.name }) : t('point.description', { name: d.name })}
        notices={hasNotice || (web && d.status === 'pending') ? (
          <>
            {web && d.status === 'pending' ? <Band tone="neutral" icon="hourglass" /* noDetails: a state of the domain, not a failed request */>{t('one.point.wait', { name: d.name })}</Band> : null}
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
      >
        <Form onSubmit={() => void send()} layout="bare" busy={point.running} lockFields={false}>
          <Stack gap={4}>
            <FormSection>
              {web ? (
                <PointLine
                  name={d.name}
                  hasComputer={computer !== undefined}
                  hasProgram={computer !== undefined && portOk}
                  computer={computerField}
                  program={programField}
                />
              ) : <>{computerField}{portField}</>}
              {offered || redirects || apexUnknown ? (
                // The limits could not be read: said under the box, with the way to read them again. The box stays the same
                // one when they are in (an attached Band with nothing to say draws its field alone).
                <Band
                  tone="warn"
                  attach={(
                    <Checkbox
                      inputRef={apexBox}
                      isSelected={apex}
                      onChange={setApex}
                      label={t('point.apexLabel', { name: d.name })}
                      isDisabled={point.running || blocked || apexUnknown}
                      {...(apexUnknown && !apexUnread ? { description: t('point.apexUnknown') } : !apexUnknown && !offered ? { description: t('point.apexKept') } : {})}
                    />
                  )}
                  error={apexUnread}
                  actions={apexUnread ? (
                    <TextButton ref={apexAgain} busy={limits.isFetching} onPress={() => void limits.refetch()}>{t('tryAgain')}</TextButton>
                  ) : undefined}
                >
                  {apexUnread ? t('point.apexUnread') : undefined}
                </Band>
              ) : null}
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
          </Stack>
        </Form>
      </Part>
  );
  return (
    <>
      <LeaveGuard active={unsaved} saving={point.running} params={TAB} />
      <Beside panel={adding.panel} />
      {web ? (
        <div className={one.page}>
          <Areas split="2-1">
            {main}
            {now || (
              <Part id="domains-point-next" title={t('one.next.title')} sign="clock">
                <div className={one.picture}><Drawing art={artDomain} /></div>
                <NextSteps name={d.name} computer={target?.name} program={app ? app.program ?? t('one.point.port', { port: app.port }) : portOk && !portless ? t('one.point.port', { port }) : undefined} />
              </Part>
            )}
          </Areas>
          {manualPart}
        </div>
      ) : <>{now}{manualPart}{main}</>}
      <ConfirmDialog
        overlayId="domains-unpoint"
        tone="danger"
        isOpen={asking}
        onOpenChange={(o) => (o ? undefined : setAsking(false))}
        title={t('point.stopTitle', { name: d.name })}
        // A redirect that goes while new ones aren't offered (or nobody knows: the limits are not read) may not come back.
        // A domain that can't be pointed now (paused, not active) is not told that it can be pointed again.
        body={blocked && !custom ? t(redirects ? 'point.stopRedirectBlocked' : 'point.stopBlocked', { name: d.name })
          : redirects && !offered
          ? (custom
            ? t(apexUnknown ? 'point.stopCustomRedirectUnknown' : 'point.stopCustomRedirect', { name: d.name })
            : t(apexUnknown ? 'point.stopRedirectUnknown' : 'point.stopRedirect', { name: d.name }))
          : custom ? (d.point?.apex === 'redirect' ? t('point.stopBodyCustomRedirect', { name: d.name }) : t('point.stopBodyCustom', { name: d.name })) : t('point.stopBody', { name: d.name })}
        confirmLabel={t('point.stop')}
        busy={unpoint.running}
        onConfirm={() => void stop()}
      />
    </>
  );
}
