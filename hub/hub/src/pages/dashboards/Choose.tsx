// Choosing what stands behind an own data entry of a dashboard: the computer first, then its script, page or program; a
// Bot or a computer is one choice. Nothing is called here, the lists are only read.
import type { OwnConnection } from '@core';
import { useOwnChoices } from '@core/ownChoices';
import { Dialog, FormSection, Notice, Select, SubSection, useStrings, type OwnEntry } from '@kit';
import { ComputerPick, PickField } from '@kit/pick';
import { useState } from 'react';
import strings from './strings.en.json';

export interface ChooseProps {
  entry: OwnEntry;
  /** What is chosen now: its computer is preselected. */
  now?: OwnConnection;
  /** The computer picked for the choice before this one: preselected while nothing is chosen here. */
  computer?: string;
  /** Where the person is, when one choice follows the other. */
  step?: { nr: number; count: number };
  /** With what was chosen, once it is kept; without it the person closed the question. */
  onClose: (chose?: OwnConnection) => void;
  /** Keeps the choice; false when it could not be stored. */
  onChoose: (to: OwnConnection) => Promise<boolean>;
}

export function Choose({ entry, now, computer: before, step, onClose, onChoose }: ChooseProps) {
  const t = useStrings(strings);
  const direct = entry.shape === 'computer' || entry.shape === 'bot';
  const initialComputer = now?.computer ?? before ?? null;
  const [computer, setComputer] = useState<string | null>(initialComputer);
  const [picked, setPicked] = useState<string>();
  const [saving, setSaving] = useState<'no' | 'busy' | 'failed'>('no');
  const { computers, choices } = useOwnChoices(entry.shape, computer, true);
  const list = choices.s === 'ok' ? choices.v : [];
  const choice = list.find((c) => c.id === picked);
  const changed = computer !== initialComputer || (picked !== undefined && JSON.stringify(choice?.connection) !== JSON.stringify(now));
  const save = async () => {
    if (!choice) return;
    setSaving('busy');
    if (await onChoose(choice.connection)) onClose(choice.connection);
    else setSaving('failed');
  };
  const part = (computers.s === 'ok' && computers.part) || (choices.s === 'ok' && choices.part);
  const asks = direct || computer !== null;
  // The list the person waits for: the computers first, then what is on the one they picked.
  const waits = !direct && computers.s !== 'ok' ? computers.s : asks ? choices.s : 'ok';
  const unread = waits === 'no';
  const ready = waits === 'ok' && (!asks || list.length > 0);
  return (
    <Dialog
      overlayId="dashboards-choose"
      isOpen
      sign={entry.shape === 'bot' ? 'bot' : entry.shape === 'computer' ? 'computer' : entry.shape === 'page' ? 'web' : 'terminal'}
      dirty={changed}
      {...(saving === 'busy' ? {} : { guardParams: ['win'] })}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('choose.title')}
      body={step ? t('choose.forStep', { says: entry.says, nr: step.nr, count: step.count }) : t('choose.for', { says: entry.says })}
      primaryLabel={t('choose.use')}
      primaryDisabled={!choice}
      busy={saving === 'busy'}
      onPrimary={() => { void save(); }}
    >
      <FormSection label={t('choose.title')}>
        {!direct && computers.s === 'ok' && (
          <PickField label={t('choose.computer')}>
            {(field) => (
              <ComputerPick
                {...field}
                label={t('choose.computer')}
                placeholder={t('choose.computer.hint')}
                computers={computers.v.map((c) => ({ ...c, ...(c.running ? {} : { state: t('choose.off') }) }))}
                value={computer ?? undefined}
                onChange={(id) => { setComputer(id); setPicked(undefined); }}
              />
            )}
          </PickField>
        )}
        {asks && list.length > 0 && (
          <Select
            label={t(`choose.${entry.shape}`)}
            description={entry.shape === 'values' ? t('choose.valuesNote') : entry.shape === 'script' ? t('choose.scriptNote') : undefined}
            errorMessage={saving === 'failed' ? t('choose.failed') : undefined}
            placeholder={t('choose.pick')}
            options={list.map((c) => ({ value: c.id, label: c.name, ...(c.small ? { description: c.small } : {}) }))}
            value={picked}
            onChange={setPicked}
          />
        )}
        {!ready && (
          <SubSection
            title={t(!direct && computers.s !== 'ok' ? 'choose.computer' : `choose.${entry.shape}`)}
            state={{
              kind: waits === 'loading' ? 'loading' : 'notHere',
              rows: 1,
              icon: 'info',
              title: t(unread ? 'choose.unread' : 'choose.none'),
              body: unread ? t('choose.unreadBody') : direct ? '' : t('choose.noneBody'),
            }}
          />
        )}
        {part && <Notice level="calm">{t('choose.part')}</Notice>}
      </FormSection>
    </Dialog>
  );
}
