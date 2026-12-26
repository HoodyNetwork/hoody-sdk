// The Overview tab of one VM: its state and what it runs with, read-only.
// It takes the parsed VM (never the wire). A VM still being created shows how far its create is; one that was not
// created shows nothing it never had: no zeros stand in for settings that do not exist.
import { AnatomySection, Facts, formatBinaryBytes, StatStrip, useStrings, type Fact, type Stat } from '@kit';
import type { Host } from '../data';
import { links } from '../links';
import { rowKind, type Vm } from '../logic';
import strings from '../strings.en.json';

const MIB = 1024 * 1024;

/** The row kind of a VM read on its own: a create in flight or failed is told by its progress. */
export const kindOf = (vm: Vm) => rowKind({ phase: vm.progress && vm.progress.phase !== 'committed' ? 'creating' : 'committed', state: vm.state });

/** The Overview tab of one VM: unframed specs with links to Screen and Ports, or a single creating/not-created state. */
export function Overview({ vm }: { vm: Vm; host: Host }) {
  const t = useStrings(strings);
  const kind = kindOf(vm);
  const p = vm.progress;

  // A VM not created yet, or whose settings could not be read: one centred state.
  if (!vm.spec && kind !== 'creating') {
    const body = t(kind === 'createFailed' ? 'vm.note.createFailed' : 'vm.note.unread');
    return (
      <AnatomySection
        id="vm-overview"
        title={t('vm.overview')}
        headless
        state={{ kind: 'notHere', icon: 'hoody-kit', title: t(`state.${kind}`), body }}
      />
    );
  }

  const items: Fact[] = [];
  if (kind === 'creating' && p && p.bytesTotal > 0) {
    const percent = Math.min(100, Math.floor((p.bytesDone / p.bytesTotal) * 100));
    items.push({
      label: t('state.creating'),
      value: t('vm.progress.value', { done: formatBinaryBytes(p.bytesDone), total: formatBinaryBytes(p.bytesTotal) }),
      meter: { value: percent, label: t('vm.progress.meter', { percent }) },
    });
  }
  // The three sizes lead, large; the settings a person can open stand first under them, the fixed ones after.
  const sizes: Stat[] = [];
  if (vm.spec) {
    const s = vm.spec;
    const base = links.item(vm.name);
    sizes.push({ label: t('vm.fact.memory'), value: formatBinaryBytes(s.memoryMib * MIB) });
    sizes.push({ label: t('vm.fact.cpus'), value: String(s.vcpus) });
    if (s.diskBytes !== null) sizes.push({ label: t('vm.fact.disk'), value: formatBinaryBytes(s.diskBytes) });
    items.push({ label: t('vm.fact.screen'), value: t(s.display !== null ? 'vm.on' : 'vm.off'), href: `${base}?tab=screen` });
    items.push({ label: t('vm.fact.ports'), value: String(s.ports.length), href: `${base}?tab=ports` });
    items.push({ label: t('vm.fact.autostart'), value: t(s.autostart ? 'vm.yes' : 'vm.no') });
    items.push({ label: t('vm.fact.bus'), value: t(`vm.bus.${s.bus}`) });
    items.push({ label: t('vm.fact.firmware'), value: t(`vm.firmware.${s.firmware}`) });
    items.push({ label: t('vm.fact.tpm'), value: t(s.tpm ? 'vm.yes' : 'vm.no') });
  }
  // A helper is named only while it has a problem.
  const degraded = vm.sidecars.filter((c) => c.state === 'degraded');
  if (degraded.length > 0) items.push({ label: t('vm.helpers'), value: degraded.map((c) => t(`vm.helper.${c.kind}`)).join(', ') });

  // Creating with no byte count yet: one centred state with the note.
  if (items.length === 0) {
    return (
      <AnatomySection
        id="vm-overview"
        title={t('vm.overview')}
        headless
        state={{ kind: 'notHere', icon: 'hoody-kit', title: t('state.creating'), body: t('vm.note.creating') }}
      />
    );
  }

  return (
    <AnatomySection
      id="vm-overview"
      title={t('vm.overview')}
      headless
      description={!vm.spec && kind === 'creating' ? t('vm.note.creating') : undefined}
      state={{ kind: 'ready' }}
    >
      {sizes.length > 0 ? <StatStrip label={t('settings.size')} items={sizes} narrow="rows" /> : null}
      <Facts
        label={t('vm.facts')}
        items={items}
        layout="spec"
        columns={2}
      />
    </AnatomySection>
  );
}
