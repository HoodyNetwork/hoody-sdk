// A domain's nameservers on its Overview: Hoody DNS, or the person's own (2 to 13 host names), and the change between
// them. Moving to their own: Hoody's DNS stops serving the records (the change asks first, and lists after it the
// records to create at their DNS provider); back to Hoody: the records are published again within minutes. A locked
// domain is unlocked for the change and locked again; if it could not be locked again the answer says so.
import { Band, Button, ChoiceCards, ConfirmDialog, CopyButton, Drawer, Form, FormSection, HeldBand, Stack, StaticTable, TextField, useDrawerParam, useStrings } from '@kit';
import { useState } from 'react';
import { invalidate, useWrite, type NameserversVars } from '../data';
import { NS_MAX, NS_MIN, abuseHeld, nsHosts, nsProblem, recordData, type Domain, type NameserversAnswer, type RecordInput } from '../logic';
import strings from '../strings.en.json';
import { About } from './About';
import { RefusalBand, heldFor, ofDomain, useRefusal } from './common';
import s from './Domains.module.css';

export function NameserversSection({ d, unset }: { d: Domain; unset: string }) {
  const t = useStrings(strings);
  const [open, openDrawer, closeDrawer] = useDrawerParam('nameservers');
  const write = useWrite<NameserversVars, NameserversAnswer | null>('nameservers');
  const [answer, setAnswer] = useState<NameserversAnswer | null>(null);
  const held = heldFor(write as never, ofDomain(d.name));
  // As the API and the Transfer tab: active, or expired and still in its grace period (DNS can move before a transfer).
  const active = d.status === 'active' || d.status === 'expired';
  // Under an abuse hold the API refuses a move (support helps): the change is off, its drawer never opens.
  const paused = abuseHeld(d);
  // A held move sent with the lock on, now read with it off: the move unlocked it and could not turn it back on.
  const relockOff = d.transferLock === false && held.some((h) => (h.identity as { lk?: unknown } | null)?.lk === true);
  // A move sent with the lock on and refused (the registry turned the hosts down after the unlock): the domain is read
  // again, and a read with the lock off says that nothing changed but the lock is off.
  const [refusedLocked, setRefusedLocked] = useState(false);
  const refusedLockOff = refusedLocked && d.transferLock === false;
  return (
    <About
      sign="list"
      title={t('ov.nameservers')}
      // One's own: their names, which say more than "your own"; the way they are managed is with the details.
      line={d.nameservers?.mode === 'custom' && d.nameservers.hosts.length > 0 ? d.nameservers.hosts.join(', ') : d.nameservers?.mode ? t(`ns.${d.nameservers.mode}`) : unset}
      facts={
        d.nameservers === null || d.nameservers.mode === null
          ? [{ label: t('ov.nameservers'), value: unset }]
          : [
              { label: t('ns.managedBy'), value: t(`ns.${d.nameservers.mode}`) },
              ...(d.nameservers.mode === 'custom' ? d.nameservers.hosts.map((h, i) => ({ label: t('ns.host', { n: i + 1 }), value: h, mono: true })) : []),
            ]
      }
      actions={active ? { secondary: [{ id: 'ns', label: t('ns.change'), icon: 'settings', opens: 'dialog', ...(paused ? { disabledReason: t('transfer.off.paused') } : held.length > 0 ? { disabledReason: t('ns.waiting') } : {}), onPress: () => openDrawer('1') }] } : undefined}
    >
      {held.map((h) => (
        <HeldBand
          key={h.hold}
          text={t('held.ns', { name: d.name })}
          readOnly={false}
          onCheck={() => write.check(h)}
          onDismiss={() => write.stop(h)}
          overlayId="domains-ns-held-stop"
          inFlight={write.checking || write.running}
          attempt={h.hold}
        />
      ))}
      {/* One band: what the last change answered (the lock could not be turned back on, else back on Hoody DNS), or, for a
          held move sent with the lock on and read with it off, that the lock could not be turned back on. */}
      {answer && (answer.relock === 'failed' || answer.mode === 'hoody') ? (
        <Band tone={answer.relock === 'failed' ? 'warn' : 'ok'} icon={answer.relock === 'failed' ? 'warn' : 'check'} onDismiss={() => setAnswer(null)} /* noDetails: what the change answered */>
          {answer.relock === 'failed' ? t('ns.relockFailed') : t('ns.backToHoody')}
        </Band>
      ) : relockOff ? (
        <Band tone="warn" icon="warn" /* noDetails: what the domain reads now, not a failed request */>{t('ns.relockFailed')}</Band>
      ) : refusedLockOff ? (
        <Band tone="warn" icon="warn" onDismiss={() => setRefusedLocked(false)} /* noDetails: what the domain reads now, not a failed request */>{t('ns.refusedLockOff')}</Band>
      ) : null}
      {active && !paused && open ? (
        <NameserversDrawer
          d={d}
          write={write}
          onClose={closeDrawer}
          onDone={(a) => {
            setAnswer(a);
            setRefusedLocked(false);
            closeDrawer();
          }}
          onRefusedLocked={() => setRefusedLocked(true)}
        />
      ) : null}
    </About>
  );
}

/** The records to create at the person's own DNS provider, after a move to their nameservers: compact rows of name,
 *  type, value, and a copy button. */
function ManualRecords({ records, relockFailed }: { records: readonly RecordInput[]; relockFailed: boolean }) {
  const t = useStrings(strings);
  return (
    <Stack gap={3}>
      {/* One band: the move done, and, when the lock could not be turned back on, that too (never only after Done). */}
      <Band tone={relockFailed ? 'warn' : 'ok'} icon={relockFailed ? 'warn' : 'check'} /* noDetails: what the change answered */>
        {relockFailed ? t('ns.manualRelockFailed') : t('ns.manual')}
      </Band>
      <div className={s.records}><StaticTable
        mono
        label={t('ns.manualTitle')}
        columns={[
          { id: 'name', label: t('col.recordName') },
          { id: 'type', label: t('col.type') },
          { id: 'value', label: t('col.value') },
          { id: 'copy', label: t('ns.copyCol') },
        ]}
        rows={records.map((r, i) => {
          const val = recordData(r);
          return {
            id: `${r.name}-${r.type}-${i}`,
            cells: [
              r.name === '@' ? t('dns.apexName') : r.name,
              r.type,
              val,
              <CopyButton key="copy" text={val} label={t('ns.copyValue', { name: r.name, type: r.type })} />,
            ],
          };
        })}
      /></div>
    </Stack>
  );
}

function NameserversDrawer({ d, write, onClose, onDone, onRefusedLocked }: {
  d: Domain; write: ReturnType<typeof useWrite<NameserversVars, NameserversAnswer | null>>; onClose: () => void; onDone: (a: NameserversAnswer | null) => void;
  onRefusedLocked: () => void;
}) {
  const t = useStrings(strings);
  const startMode = d.nameservers?.mode === 'custom' ? 'custom' : 'hoody';
  const [mode, setMode] = useState<'hoody' | 'custom'>(startMode);
  const [text, setText] = useState((d.nameservers?.mode === 'custom' ? d.nameservers.hosts : []).join('\n'));
  const [shown, setShown] = useState(false);
  const [asking, setAsking] = useState(false);
  // Moved to the person's own nameservers: the drawer stays open on the records to create there, until Done.
  const [moved, setMoved] = useState<NameserversAnswer | null>(null);
  const refusal = useRefusal();
  const hosts = nsHosts(text.split(/[\s,]+/));
  // The most own nameservers this domain's registration takes (the read's, else the page's own most).
  const maxHosts = d.nameservers?.maxHosts ?? NS_MAX;
  const problem = mode === 'custom' ? nsProblem(text.split(/[\s,]+/), maxHosts) : null;
  const same = mode === startMode && (mode === 'hoody' || [...hosts].sort().join(',') === [...(d.nameservers?.hosts ?? [])].sort().join(','));
  const off = same ? t('contact.noChanges') : undefined;
  const send = async () => {
    setAsking(false);
    const sentLocked = d.transferLock === true;
    const r = await write.run({ domain: d.name, mode, hosts: mode === 'custom' ? hosts : [], lockedBefore: sentLocked });
    // The API says the move unlocked the domain and the lock could not be put back (transfer_lock_restored false).
    const lockOff = r.outcome === 'failed' && !r.cancelled && r.refusalData?.transfer_lock_restored?.[0] === 'false';
    // Refused after the move unlocked the domain, the lock may not be back on: the domain is read again (the section
    // says so when the read shows it off; Overview and Transfer show the lock as read).
    if (r.outcome === 'failed' && !r.cancelled && (sentLocked || lockOff)) {
      onRefusedLocked();
      void invalidate(['domain', 'domains']);
    }
    if (r.outcome === 'done') {
      const a = (r.data as NameserversAnswer | null | undefined) ?? null;
      if (a && a.mode === 'custom' && a.manualRecords.length > 0) return setMoved(a);
      return onDone(a);
    }
    if (r.outcome === 'pending') return onClose();
    // The page's own words where the shared ones speak of other changes: a host the API will not take as the person's own
    // (not a host name, or Hoody's own), and a domain whose status allows no change of its nameservers.
    // With the lock left off, the answer's own news comes first: nothing changed, but the lock is off for now.
    // Too many for this domain (the refusal names its most): said as the count, never as a host that can't be used.
    const most = r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_NAME_INVALID' ? r.refusalData?.max?.[0] : undefined;
    if (most !== undefined && !lockOff) return refusal.show({ title: t('ns.failed'), r, text: t('ns.problem.many', { max: Number(most) }) });
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_NAME_INVALID') return refusal.show({ title: t('ns.failed'), r, text: lockOff ? t('ns.refused.hostsLockOff') : t('ns.refused.hosts') });
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DNS_ZONE_INACTIVE') return refusal.show({ title: t('ns.failed'), r, text: t('ns.refused.inactive') });
    refusal.settle(t('ns.failed'), r);
  };
  const press = () => {
    if (off !== undefined) return;
    setShown(true);
    if (problem) return;
    // Away from Hoody DNS: asked first (the records stop being served by Hoody).
    if (mode === 'custom' && startMode === 'hoody') return setAsking(true);
    void send();
  };
  const problemText = !shown || !problem ? undefined
    : problem.key === 'ns.problem.few' ? t('ns.problem.few', { min: NS_MIN })
      : problem.key === 'ns.problem.many' ? t('ns.problem.many', { max: maxHosts })
        : problem.key === 'ns.problem.host' ? t('ns.problem.host', { host: problem.host ?? '' })
          : t('ns.problem.twice', { host: problem.host ?? '' });
  return (
    <>
      <Drawer
        resizeKey="domains-ns"
        overlayId="domains-ns"
        size="sm"
        height="fit"
        isOpen
        // After the move every way out is Done: the section keeps what the answer said (a lock not turned back on).
        onOpenChange={(o) => (o ? undefined : moved ? onDone(moved) : onClose())}
        cancel={moved ? false : undefined}
        title={t('ns.title', { name: d.name })}
        dirty={!same && moved === null}
        {...(write.running ? {} : { guardParams: ['nameservers'] })}
        busy={write.running}
        reason={moved ? undefined : (off ?? problemText)}
        primary={
          moved ? (
            <Button variant="primary" onPress={() => onDone(moved)}>{t('code.done')}</Button>
          ) : (
            <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={press}>
              {t('renew.save')}
            </Button>
          )
        }
      >
        {moved ? (
          <ManualRecords records={moved.manualRecords} relockFailed={moved.relock === 'failed'} />
        ) : (
        <Form layout="bare" busy={write.running} onSubmit={press}>
          <Stack gap={4}>
            <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
            <FormSection>
              <ChoiceCards<'hoody' | 'custom'>
                label={t('ns.modeLabel')}
                value={mode}
                onChange={setMode}
                isDisabled={write.running}
                options={[
                  // Back from the person's own nameservers: the domain may take a few minutes to answer again (the
                  // nameservers move first, then the records are published).
                  { value: 'hoody', name: t('ns.hoody'), line: startMode === 'custom' && mode === 'hoody' ? t('ns.backWait') : t('ns.hoodyNote') },
                  {
                    value: 'custom',
                    name: t('ns.custom'),
                    line: t('ns.customNote'),
                    detailWide: true,
                    detail: (
                      <TextField
                        label={t('ns.hostsLabel')}
                        description={t('ns.hostsHelp', { min: NS_MIN, max: maxHosts })}
                        multiline
                        rows={4}
                        mono
                        value={text}
                        onChange={setText}
                        placeholder={t('ns.hostsPlaceholder')}
                        errorMessage={problemText}
                        focusOnError={shown && problem !== null}
                      />
                    ),
                  },
                ]}
              />
            </FormSection>
          </Stack>
        </Form>
        )}
      </Drawer>
      <ConfirmDialog
        overlayId="domains-ns-away"
        isOpen={asking}
        onOpenChange={(o) => (o ? undefined : setAsking(false))}
        title={t('ns.awayTitle', { name: d.name })}
        body={t('ns.awayBody', { name: d.name })}
        confirmLabel={t('ns.awayGo')}
        busy={write.running}
        onConfirm={() => void send()}
      />
    </>
  );
}

