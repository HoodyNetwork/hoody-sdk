// Which computers can run VMs, in one line where a VM is made. The rest (turning KVM on or off, starting a computer) is a
// press away, in a window over the page (?view=kvm keeps its address).
import { useComputersAll } from '@core';
import { Drawer, TextButton, useStringParts, useStrings } from '@kit';
import { ComputerNames } from '@kit/thing';
import { kvmFactsOfRow } from '../kvm';
import { kvmAction } from '../kvm-logic';
import strings from '../strings.en.json';
import { KvmTab } from './KvmTab';
import s from './KvmLine.module.css';

const FEW = 3;

export function KvmLine({ onAll }: { onAll: () => void }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const all = useComputersAll();
  if (!all.rows) return null;
  const facts = all.rows.map(kvmFactsOfRow).filter((f) => f !== null);
  const on = facts.filter((f) => f.kvm === true);
  const could = facts.filter((f) => f.kvm !== true && kvmAction(f).kind === 'turn');
  const names = (list: typeof on) => <ComputerNames computers={list.slice(0, FEW)} more={list.length > FEW ? t('kvm.line.more', { count: list.length - FEW }) : undefined} />;
  return (
    <p className={s.line}>
      {on.length ? tp('kvm.line.on', { names: names(on) }) : t('kvm.line.none')}
      {could.length ? <> {tp('kvm.line.could', { names: names(could) })}</> : null}{' '}
      {facts.length ? <TextButton onPress={onAll}>{t('kvm.line.all')}</TextButton> : null}
    </p>
  );
}

export function KvmWindow({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <Drawer sign="computer" overlayId="vms-kvm-computers" resizeKey="vms-kvm-computers" isOpen={isOpen} onOpenChange={(o) => { if (!o) onClose(); }} title={t('view.kvm')} why={t('host.about')} height="fit">
      {isOpen && <KvmTab />}
    </Drawer>
  );
}
