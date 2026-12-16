// "This computer": KVM setting row at full card width (with server kind, inline warnings/actions folded into the row)
// and an unframed "Room for VMs" fact strip once the VM program answers.
// The switch is the KVM flow of kvm.ts: on a stopped computer it acts (turning off is confirmed), on a running one it
// asks to stop the computer first; turning on is refused here only on what the computer's row proves (kvm-logic.ts).
import {
  AnatomySection, Band, Button, ConfirmDialog, Facts, formatBinaryBytes, HeldBand, LinkButton, Outcome, SettingGroup, SettingRow, SettingSwitch, SubSection,
  usePageLink, useStrings, type Fact, type SectionState,
} from '@kit';
import { isFramed } from '@core';
import { links as computersLinks } from '../../computers/links';
import type { Host } from '../data';
import { useKvmFacts, useKvmFlow, type KvmFlow, type KvmTarget } from '../kvm';
import { kvmAction, kvmRefusal } from '../kvm-logic';
import { memoryUse, startBlock, type Caps, type HostFacts, type KvmStand } from '../logic';
import strings from '../strings.en.json';

const MIB = 1024 * 1024;

/** Renders KVM control and VM room capacity for the selected computer. */
export function KvmSection({ host }: { host: Host }) {
  const t = useStrings(strings);
  const kvmFacts = useKvmFacts(host);
  const flow = useKvmFlow(host.recheck);
  const computers = usePageLink('computers');
  const facts: HostFacts | null = host.facts.kind === 'ok' ? host.facts.facts : null;
  const ready = host.state.kind === 'ready' ? host.state : null;
  const caps: Caps | null = ready ? ready.caps : null;
  const kvm: KvmStand = ready ? ready.kvm : facts?.kvm === true ? 'on' : facts?.kvm === false ? 'off' : 'unknown';

  const items: Fact[] = [];
  if (caps) {
    const m = memoryUse(caps);
    if (m.holdsAll) {
      items.push({ label: t('host.memory'), value: t('host.memory.allHeld') });
    } else if (m.ceilingBytes === null) {
      items.push({ label: t('host.memory'), value: t('host.memory.valueNoLimit', { used: formatBinaryBytes(m.usedBytes) }) });
    } else {
      const percent = m.ceilingBytes > 0 ? Math.min(100, Math.round((m.usedBytes / m.ceilingBytes) * 100)) : 0;
      items.push({
        label: t('host.memory'),
        value: t('host.memory.value', { used: formatBinaryBytes(m.usedBytes), total: formatBinaryBytes(m.ceilingBytes) }),
        meter: { value: percent, label: t('host.memory.meter', { percent }) },
      });
    }
    if (ready && startBlock(ready) === null) {
      const fits = m.freeForNewVmMib === null ? t('host.fits.noLimit') : m.freeForNewVmMib > 0 ? formatBinaryBytes(m.freeForNewVmMib * MIB) : t('host.fits.none');
      items.push({ label: t('host.fits'), value: fits });
    }
    for (const [label, b] of [[t('host.running'), caps.budgets.vms], [t('host.cpus'), caps.budgets.vcpus]] as const) {
      if (!b) continue;
      const words = t('host.budget', { used: b.used, max: b.ceiling });
      items.push({ label, value: words, meter: { value: b.ceiling > 0 ? (b.used / b.ceiling) * 100 : 0, label: `${label}: ${words}` } });
    }
    items.push({ label: t('host.disk'), value: formatBinaryBytes(caps.freeDiskBytes) });
  }

  const target: KvmTarget | null = kvmFacts && host.target ? { id: kvmFacts.id, name: host.name || kvmFacts.name, facts: kvmFacts } : null;
  const action = kvmFacts ? kvmAction(kvmFacts) : null;
  const framed = isFramed();
  const held = target ? flow.held(target.id) : null;
  const busy = target ? flow.sending(target.id) || held !== null : false;
  const result = target ? flow.result(target.id) : null;
  const blocked = action?.kind === 'blocked' ? action.reason : null;
  const waiting = action?.kind === 'turn' && action.step === 'wait';
  const next: 'on' | 'off' | 'start' | null = !target || held ? null
    : flow.startOffered(target) ? 'start'
    : result?.outcome === 'done' && result.what === 'stop' && kvmFacts?.status === 'stopped' && kvmFacts.kvm !== result.want ? (result.want ? 'on' : 'off')
    : null;

  const kindUnknown = !facts?.kind && ready !== null && !ready.kindKnown;
  const server = facts?.kind ? t(facts.kind === 'bare_metal' ? 'host.server.bare' : 'host.server.shared') : kindUnknown ? t('host.server.unknown') : null;
  const computerHref = computers ? (host.handle ? computersLinks.item(host.handle) : computersLinks.list) : undefined;

  // Fold server kind, not-inside/kind-unknown notices, and next-step notes cleanly into the KVM row's help.
  const baseHelp =
    target && next !== null
      ? t(next === 'start' ? (kvmFacts?.kvm ? 'kvm.done.on' : 'kvm.done.off') : next === 'on' ? 'kvm.next.on' : 'kvm.next.off', { name: target.name })
      : kvm === 'notInside'
        ? t('host.note.notInsidePlain')
        : kindUnknown
          ? t('host.note.kindUnknown')
          : framed && action?.kind === 'turn'
            ? t('kvm.why.framed')
            : blocked
              ? t(`kvm.why.${blocked}`)
              : waiting
                ? t('kvm.why.wait')
                : kvm === 'off' && facts?.kind !== 'shared'
                  ? t('host.note.kvmOff')
                  : kvm === 'on'
                    ? t('host.note.kvmOn')
                    : undefined;
  const kvmHelp = !caps && server && baseHelp && blocked !== 'shared' && next === null && kvm !== 'off'
    ? t('host.serverHelp', { server, rest: baseHelp })
    : baseHelp ?? (!caps && server ? server : undefined);

  const rowAction =
    target && next === 'start'
      ? <Button size="sm" onPress={() => flow.start(target)} isDisabled={framed}>{t('kvm.start')}</Button>
      : kvm === 'notInside' && computerHref
        ? <LinkButton size="sm" href={computerHref}>{t('st.openComputers')}</LinkButton>
        : kindUnknown
          ? <Button size="sm" busy={host.checking} onPress={host.recheck}>{t('st.check')}</Button>
          : undefined;

  const hasSwitch = target !== null && action !== null && action.kind !== 'none' && blocked === null;
  const notAllowed = facts?.kind === 'bare_metal' && facts.kvmSupported === false && blocked !== 'notAllowed';
  const hasKvmRow = hasSwitch || kvm !== 'unknown' || blocked !== null || (!caps && server !== null);
  const hostFacts: Fact[] = [
    ...(server !== null ? [{ label: t('host.server'), value: server }] : []),
    ...(notAllowed ? [{ label: t('host.allowed'), value: t('host.allowed.no') }] : []),
  ];
  const state: SectionState = host.facts.kind === 'loading' ? { kind: 'loading', rows: 3 } : { kind: 'ready' };
  const roomFacts: Fact[] = [...hostFacts, ...items];
  const unmatched = caps !== null && unmatchedPart(caps);

  const failedRefusal = target !== null && held === null && result !== null && result.outcome !== 'done';
  const notices = target !== null && (held !== null || failedRefusal) ? (
    <>
      {held !== null && (
        <HeldBand
          overlayId="vms-kvm-held-dismiss"
          text={t(heldKey(held.what, held.want), { name: target.name })}
          readOnly={!held.own}
          onCheck={() => flow.check(target.id)}
          attempt={held.hold}
          onDismiss={() => flow.dismiss(target.id)}
        />
      )}
      {failedRefusal && <KvmOutcome flow={flow} id={target.id} name={target.name} />}
    </>
  ) : undefined;

  return (
    <AnatomySection id="vms-computer" title={t('host.title')} description={t('host.about')} state={state} notices={notices}>
      {hasKvmRow && (
        <SettingGroup>
          {target && hasSwitch ? (
            <SettingSwitch
              label={t('kvm.switch')}
              help={kvmHelp}
              actions={rowAction}
              isSelected={kvmFacts?.kvm === true}
              onChange={() => flow.press(target)}
              isDisabled={framed || busy || waiting}
            />
          ) : (
            <SettingRow label={t('kvm.switch')} help={kvmHelp} actions={rowAction}>
              {kvm !== 'unknown' ? t(`host.kvm.${kvm}`) : server ?? undefined}
            </SettingRow>
          )}
        </SettingGroup>
      )}
      {caps && (
        <SubSection title={t('host.room')}>
          {unmatched && <Band tone="warn" size="table" /* noDetails: a fact of the VM program's answer, no rejection */>{t('host.note.unmatched')}</Band>}
          <Facts label={t('host.room')} items={roomFacts} layout="plain" columns={3} />
        </SubSection>
      )}
      <KvmDialog flow={flow} />
    </AnatomySection>
  );
}

/** Something the page cannot match to a VM holds part of the memory (when it holds all of it, the memory row says so). */
const unmatchedPart = (caps: Caps): boolean => {
  const m = memoryUse(caps);
  return m.unidentified && !m.holdsAll;
};

/** The held band's sentence key for the held change of a computer. */
export const heldKey = (what: string, want: boolean | null) =>
  what === 'kvm' ? (want ? 'kvm.held.on' : 'kvm.held.off') : what === 'stop' || what === 'force-stop' ? 'kvm.held.stop' : what === 'start' ? 'kvm.held.start' : 'kvm.held.other';

/** A computer's last definite refusal, in the page's words when it has them. */
export function KvmOutcome({ flow, id, name }: { flow: KvmFlow; id: string; name: string }) {
  const t = useStrings(strings);
  const r = flow.result(id);
  if (!r || r.outcome === 'done') return null;
  const words = r.what === 'kvm' && r.outcome === 'failed' ? kvmRefusal(r.error, r.want === true) : null;
  const title = r.what === 'kvm' ? t(r.want ? 'kvm.out.on' : 'kvm.out.off', { name }) : t(r.what === 'stop' ? 'kvm.out.stop' : 'kvm.out.start', { name });
  return <Outcome outcome={r.outcome} title={title} detail={words ? t(`kvm.err.${words}`) : undefined} error={r.error} />;
}

/** The flow's confirm dialog: stop the computer first, or turn KVM off a stopped computer. */
export function KvmDialog({ flow }: { flow: KvmFlow }) {
  const t = useStrings(strings);
  const a = flow.ask;
  return (
    <ConfirmDialog
      isOpen={a !== null}
      onOpenChange={(open) => { if (!open) flow.cancel(); }}
      overlayId="vms-kvm-ask"
      title={a ? t(a.kind === 'confirmOff' ? 'kvm.ask.off.title' : a.want ? 'kvm.ask.stopOn.title' : 'kvm.ask.stopOff.title', { name: a.name }) : ''}
      body={a ? t(a.kind === 'confirmOff' ? 'kvm.ask.off.body' : 'kvm.ask.stop.body') : undefined}
      confirmIcon={a?.kind === 'confirmOff' ? 'x' : 'stop'}
      confirmLabel={a ? t(a.kind === 'confirmOff' ? 'kvm.ask.off.go' : 'kvm.ask.stop.go') : undefined}
      onConfirm={flow.confirm}
      busy={flow.confirming}
    />
  );
}
