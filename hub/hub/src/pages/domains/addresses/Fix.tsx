// The one button that makes an address open again, in its row: start its computer, turn it on, put it on a computer, or ask Support.
// Nothing for an address that opens or gets there by itself. Everything else stays in the row's menu.
import { Button, followPageLink, RowNote, useGo, usePageLink, useRestartComputer, useShellData, useStrings } from '@kit';
import { useMemo } from 'react';
import { links as supportLinks } from '../../support/links';
import s from './Book.module.css';
import { shownOf, type Address } from './logic';
import strings from './strings.en.json';
import { asleepOn, type ComputerRow, type Computers } from './words';

export interface FixProps {
  a: Address;
  byId: Computers['byId'];
  /** Why it can't be turned on now. */
  onOff: string | undefined;
  onTurnOn: () => void;
  /** Opens the address, where its computer is picked. */
  onOpen: () => void;
}

export function Fix({ a, byId, onOff, onTurnOn, onOpen }: FixProps) {
  const t = useStrings(strings);
  const support = usePageLink('support');
  const go = useGo();
  const asleep = asleepOn(a, byId);
  if (asleep) return <StartIt c={asleep} />;
  const shown = shownOf(a);
  if (shown === 'off' && !a.domainOff) return <Button size="sm" chip={false} aria-label={t('fix.on', { host: a.host })} isDisabled={onOff !== undefined} disabledReason={onOff} onPress={onTurnOn}>{t('act.on')}</Button>;
  if (shown === 'detached') return <Button size="sm" chip={false} aria-label={t('fix.pick', { host: a.host })} onPress={onOpen}>{t('f.computerPick')}</Button>;
  if (shown === 'frozen' && support) {
    return <Button size="sm" chip={false} onPress={() => (support.kind === 'hub' ? go(supportLinks.newTicket) : followPageLink(support, go))}>{t('support')}</Button>;
  }
  return null;
}

/** Starts a stopped computer from here, by the kit's own way: it says how far that is and what to do when it fails. */
function StartIt({ c }: { c: ComputerRow }) {
  const { id, name, project, server } = c;
  const target = useMemo(() => (server ? { project: { id: project }, container: { id, server_name: server } } : null), [id, project, server]);
  const stands = useShellData().computers.find((x) => x.id === id)?.lifecycle;
  const says = useRestartComputer({ computer: { id, name }, target, look: 'row' });
  if (stands !== 'stopped' && stands !== 'starting') return null;
  return <span className={s.fix}>{says.action}{says.at === 'ended' && says.line ? <RowNote>{says.line}</RowNote> : null}</span>;
}
