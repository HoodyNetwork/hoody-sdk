// Under the waiting files: the records of unsent files the program can't read. They are in no other list, and while one is there no
// storage can be said to have nothing unsent. Deleting one deletes the files it kept, so it is typed. Drawn only when there is one.
import { refusal, subjectOf, useRunner } from '@core';
import { Button, DangerConfirm, HeldBand, Outcome, SettingGroup, SettingRow, formatBytes, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { Area } from '../../../kit/look';
import { CLEAR_LOCK, useClearUnreadable, useUnreadable } from '../storage/data';
import type { Unreadable as Record } from '../storage/unreadable';
import type { NamedComputer } from '../storage/ways';
import storageStrings from '../storage/strings.en.json';
import s from './places.module.css';
import strings from './unreadable.strings.en.json';

export function Unreadable({ c, live, canWrite }: { c: NamedComputer; live: boolean; canWrite: boolean }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const list = useUnreadable(c, live);
  const clear = useRunner(useClearUnreadable(), { lock: CLEAR_LOCK, pick: (i) => i.computer === c.id, vars: (i) => ({ ...subjectOf(c), record: String(i.record ?? '') }) });
  const [asked, setAsked] = useState<{ r: Record; n: number } | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- another computer: no question and no outcome of the one before
  useEffect(() => { setAsked(null); clear.reset(); }, [c.id]);
  const items = list.isError ? [] : list.data?.items ?? [];
  const why = !live ? ts('notRunning') : !canWrite ? ts('noWrite') : clear.busy || clear.held ? ts('why.busy') : undefined;
  const says = clear.held
    ? <HeldBand overlayId="files-unreadable-dismiss" text={t('held')} readOnly={!!clear.elsewhere} onCheck={async () => { await clear.check(); }} attempt={clear.hold} onDismiss={clear.dismiss} />
    : clear.outcome ? <Outcome outcome={clear.outcome} doneText={t('done')} error={refusal(clear.outcome)} /> : null;
  if (items.length === 0) return says;
  return (
    <>
      {says}
      <Area title={t('title')} count={items.length} note={t('note')} className={s.manage}>
        <SettingGroup label={t('title')}>
          {items.map((r, i) => (
            <SettingRow key={r.id} label={t('item', { n: i + 1 })} help={[t(`why.${r.reason}`), r.size === null ? '' : t('size', { size: formatBytes(r.size) })].filter(Boolean).join(' ')}
              actions={<Button size="sm" tone="danger" {...(why ? { isDisabled: true, disabledReason: why } : {})} onPress={() => setAsked({ r, n: i + 1 })}>{t('go')}</Button>} />
          ))}
        </SettingGroup>
      </Area>
      <DangerConfirm sign="folder"
        overlayId="files-unreadable-delete"
        isOpen={asked !== null && !why}
        onOpenChange={(o) => { if (!o) setAsked(null); }}
        title={t('ask', { n: asked?.n ?? 1 })}
        lose={[{ sign: 'folder', text: t('lose', { name: c.name }) }]}
        safe={t('safe')}
        confirmText={t('item', { n: asked?.n ?? 1 })}
        confirmLabel={t('yes')}
        onConfirm={() => { const r = asked?.r; setAsked(null); if (r && !why) void clear.run({ ...subjectOf(c), record: r.id }); }}
      />
    </>
  );
}
