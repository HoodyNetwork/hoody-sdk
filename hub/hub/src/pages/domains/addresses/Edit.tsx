// One address: its link to copy, its state in plain words (read again every few seconds while it is on its way), what it
// opens and on which computer, and turning it off, taking it off its computer or deleting it. Save sends one request with
// only what changed, so it counts as one change.
import { AddressField, Band, Beside, Button, Drawer, Form, FormSection, HeldBand, PageLinkTo, PickerField, SettingGroup, SettingRow, Stack, StatusPill, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useState, type ReactNode } from 'react';
import { useHere } from '../../../shell/way/here';
import { useNewComputer } from '../../computers/links';
import { links as supportLinks } from '../../support/links';
import type { AskKind } from './Confirm';
import { useAddress } from './data';
import { draftOf, opensReading, targetOfDraft, type OpensDraft } from './draft';
import { OpensFields, OpensPairs, useApps } from './Fields';
import { moving, shownOf, targetKey, targetReserved, type Address } from './logic';
import { ComputerChoice } from '../parts/ComputerChoice';
import { Say } from '../parts/Say';
import s from './Edit.module.css';
import strings from './strings.en.json';
import { RefusedBand, type AddressChanges, type Refusals } from './use';
import { at, detachText, noteOf, saysOf, useLimitsNow, type Computers } from './words';

export function EditDrawer({ first, changes, refused, computers, onClose, onAsk }: {
  /** The address as the list or the create's answer has it, until its own read answers. */
  first: Address;
  /** The list's own refusals: a question asked from here answers here. */
  refused: Refusals;
  changes: AddressChanges; computers: Computers; onClose: () => void; onAsk: (kind: AskKind, a: Address) => void;
}) {
  const t = useStrings(strings);
  const read = useAddress(first.id);
  // Gone after it was shown: the drawer keeps it as it was and says so.
  const gone = read.data === null;
  const a = read.data ?? first;
  const now = useLimitsNow();
  // The path at the top names the computer this address is on (the saved one, not a pick that is not saved yet).
  useHere(a.computerId ? { computer: a.computerId } : {});
  // null: untouched, the form shows the address as it reads now.
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState<OpensDraft | null>(null);
  const [pressed, setPressed] = useState(false);
  const computerId = chosen ?? a.computerId ?? undefined;
  const computer = computerId ? computers.byId.get(computerId) : undefined;
  const { apps, reading } = useApps(computer);
  const fields = draft ?? draftOf(a.target);
  const target = targetOfDraft(fields, apps);
  const newComputer = computerId !== undefined && computerId !== a.computerId;
  const newTarget = target !== null && targetKey(target) !== targetKey(a.target);
  const held = changes.held.filter((h) => h.address === a.id);
  const state = shownOf(a);
  // Under Hoody's stop or a domain switched off, only off, taking it off its computer and deleting are taken.
  const locked = gone ? t('edit.gone') : state === 'frozen' ? t('act.frozen') : a.domainOff ? t('act.domainOff') : held.length > 0 ? t('act.waiting') : undefined;
  // While it moves the API takes another computer only as long as the move is prepared, and another app only with one.
  const midMove = moving(a) && a.move?.phase !== 'preparing' ? t('act.moving') : undefined;
  const appWaits = moving(a) && !newComputer;
  // Back to the computer it still is on: the API brings the old app back unless the one shown here is sent too.
  const goesBack = newComputer && moving(a) && computerId === a.move?.from;
  const wait = now.changeAt ? t('limit.wait', { at: at(now.changeAt) }) : undefined;
  // From no computer to one always counts among the changes of a short time; the others only sometimes, so the API says.
  const attachWait = newComputer && a.computerId === null && now.soonAt ? t('limit.soon', { at: at(now.soonAt) }) : undefined;
  const off = locked ?? midMove ?? (appWaits && newTarget ? t('act.moving') : undefined) ?? wait ?? attachWait ?? (newComputer && opensReading(fields, reading) ? t('need.reading', { name: computer?.name || t('computer.this') }) : target === null ? t('need.opens') : newTarget && targetReserved(target) ? t('need.port') : !newComputer && !newTarget ? t(a.computerId ? 'need.changes' : 'need.computer') : undefined);
  const waiting = gone ? t('edit.gone') : held.length > 0 ? t('act.waiting') : changes.running ? t('act.running') : undefined;
  const stopsOff = { isDisabled: waiting !== undefined, disabledReason: waiting };
  const onOff = waiting ?? wait;
  const turnsOn = state === 'off' && !a.domainOff;
  const cancels = a.move?.canCancel === true;
  const save = async () => {
    setPressed(true);
    if (off !== undefined || target === null || changes.running) return;
    const r = await changes.update.run({ id: a.id, host: a.host, set: { ...(newTarget || goesBack ? { target } : {}), ...(newComputer ? { computerId } : {}) } });
    if (refused.settle(t('fail.save'), r) || r.outcome === 'pending') {
      setChosen(null);
      setDraft(null);
      setPressed(false);
    }
  };
  const turnOn = async () => { refused.settle(t('fail.save'), await changes.update.run({ id: a.id, host: a.host, set: { enabled: true } })); };
  const cancel = async () => { refused.settle(t('fail.cancel'), await changes.cancelMove.run({ id: a.id, host: a.host, from: a.move?.from ?? null })); };
  const adding = useNewComputer(setChosen);
  const web = hostEnv().browserPage === true;
  const picked = computers.choices.find((c) => c.id === computerId);
  const say = saysOf(t, a, computers.byId);
  const pill = web ? <Say tone={say.tone} word={say.word} /> : <StatusPill plain dot live={state === 'getting_ready' || state === 'moving'} tone={say.tone}>{say.word}</StatusPill>;
  type Way = 'manage.cancel' | 'manage.on' | 'manage.off' | 'manage.detach' | 'manage.delete';
  type Says = 'manage.cancelHelp' | 'manage.onHelp' | 'off.body' | 'off.frozen' | 'manage.detachKeeps' | 'detach.frozen' | 'manage.deleteKeeps' | 'delete.frozen';
  const way = (name: Way, help: Says, button: ReactNode) => <SettingRow label={t(name)} help={t(help)} actions={button} />;
  return (
    <>
    <Drawer
      resizeKey="addresses-edit"
      overlayId="addresses-edit"
      size="sm"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      // On the web the address itself stands first in the window, as the link it is: the head says what kind of thing it is.
      sign="web"
      title={web ? t('edit.title') : a.host}
      // Hoody's stop has a band of its own: its reason can be long.
      subtitle={gone || state === 'frozen' ? undefined : noteOf(t, a, computers.byId) ?? undefined}
      dirty={newComputer || (draft !== null && (target === null || newTarget))}
      {...(changes.update.running ? {} : { guardParams: ['address'] })}
      busy={changes.update.running}
      reason={off}
      cancel={t('close')}
      primary={<Button variant="primary" busy={changes.update.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>{t('edit.save')}</Button>}
    >
      <Form layout="bare" busy={changes.update.running} onSubmit={() => void save()}>
        <Stack gap={5}>
          <Stack gap={3}>
            {held.map((h) => (
              <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="addresses-held-edit" inFlight={h.checking} attempt={h.key} />
            ))}
            <RefusedBand refused={refused.shown} onDismiss={refused.clear} />
            {gone || state === 'frozen' ? (
              <Band
                tone={gone ? 'warn' : 'danger'} icon="warn" /* noDetails: gone, or Hoody's stop: not a failed request */
                actions={gone ? undefined : <PageLinkTo href={supportLinks.newTicket}>{t('support')}</PageLinkTo>}
              >
                {gone ? t('edit.gone') : a.frozenReason ? t('note.frozen', { reason: a.frozenReason }) : t('note.frozenPlain')}
              </Band>
            ) : null}
            {web ? <div className={s.top}><AddressField url={a.url} label={t('edit.address')} />{gone ? null : pill}</div> : <AddressField url={a.url} label={t('edit.address')} />}
            {/* A terminal: the state and what changes it are one line: off while it opens, on while it is off, back while it moves. */}
            {gone || web ? null : (
              <SettingGroup>
                <SettingRow
                  label={t('col.state')}
                  actions={
                    <>
                      {turnsOn ? <Button isDisabled={onOff !== undefined} disabledReason={onOff} onPress={() => void turnOn()}>{t('act.on')}</Button> : null}
                      {cancels ? <Button chip={false} {...stopsOff} onPress={() => void cancel()}>{t('act.cancel')}</Button> : null}
                      {a.enabled && state !== 'detached' ? <Button {...stopsOff} aria-haspopup="dialog" onPress={() => onAsk('off', a)}>{t('act.off')}</Button> : null}
                    </>
                  }
                >
                  {pill}
                </SettingRow>
              </SettingGroup>
            )}
          </Stack>
          <FormSection {...(web ? { title: t('edit.where') } : {})}>
            <OpensPairs>
            <PickerField label={t('f.computer')} description={web && picked && !picked.running ? picked.state : undefined}>
              <ComputerChoice
                label={t('f.computer')}
                computers={computers.loading ? undefined : computers.choices}
                more={computers.more}
                value={computerId}
                onChange={setChosen}
                add={adding.add}
                placeholder={a.computerId && !computer ? t('computer.other') : t('f.computerPick')}
                status={computers.failed ? { error: computers.error, onRetry: computers.retry } : undefined}
                isDisabled={locked !== undefined || midMove !== undefined}
              />
            </PickerField>
            <OpensFields computer={computer} apps={apps} reading={reading} draft={fields} onChange={setDraft} shown={pressed} isDisabled={locked !== undefined || appWaits} />
            </OpensPairs>
          </FormSection>
          {gone ? null : web ? (
            // One row each, in the order of how much it changes; the line says what differs, the question after it the rest.
            <FormSection label={t('edit.stop')} className={s.stop}>
              <SettingGroup>
                {cancels ? way('manage.cancel', 'manage.cancelHelp', <Button chip={false} {...stopsOff} onPress={() => void cancel()}>{t('act.cancel')}</Button>) : null}
                {turnsOn ? way('manage.on', 'manage.onHelp', <Button isDisabled={onOff !== undefined} disabledReason={onOff} onPress={() => void turnOn()}>{t('act.on')}</Button>) : null}
                {a.enabled && state !== 'detached' ? way('manage.off', state === 'frozen' ? 'off.frozen' : 'off.body', <Button {...stopsOff} aria-haspopup="dialog" onPress={() => onAsk('off', a)}>{t('act.off')}</Button>) : null}
                {a.computerId ? way('manage.detach', state === 'frozen' ? 'detach.frozen' : 'manage.detachKeeps', <Button {...stopsOff} aria-label={detachText(t, computers.byId.get(a.computerId)?.name)} aria-haspopup="dialog" onPress={() => onAsk('detach', a)}>{t('manage.detachGo')}</Button>) : null}
                {way('manage.delete', state === 'frozen' ? 'delete.frozen' : 'manage.deleteKeeps', <Button tone="danger" {...stopsOff} aria-haspopup="dialog" onPress={() => onAsk('delete', a)}>{t('act.delete')}</Button>)}
              </SettingGroup>
            </FormSection>
          ) : (
            <FormSection title={t('edit.manage')}>
              {/* Each line says what is lost before its button is pressed; the question after it says the rest. */}
              <SettingGroup label={t('edit.manage')}>
                {a.computerId ? (
                  <SettingRow
                    label={t('manage.detach')}
                    help={t(state === 'frozen' ? 'detach.frozen' : 'manage.detachHelp')}
                    actions={<Button {...stopsOff} aria-label={detachText(t, computers.byId.get(a.computerId)?.name)} aria-haspopup="dialog" onPress={() => onAsk('detach', a)}>{t('manage.detachGo')}</Button>}
                  />
                ) : null}
                <SettingRow
                  label={t('manage.delete')}
                  help={t(state === 'frozen' ? 'delete.frozen' : 'manage.deleteHelp')}
                  actions={<Button tone="danger" {...stopsOff} aria-haspopup="dialog" onPress={() => onAsk('delete', a)}>{t('act.delete')}</Button>}
                />
              </SettingGroup>
            </FormSection>
          )}
        </Stack>
      </Form>
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}
