// The window behind Export: which folder and which days go into the file. Left as it opens, it is the whole mailbox.
import { Button, DateField, Drawer, FormSection, useStrings } from '@kit';
import { useState } from 'react';
import { useWrite } from '../data';
import { FOLDERS, type Folder, type Mailbox } from '../logic';
import strings from '../strings.en.json';
import { Select } from './Choose';
import { tell } from './common';
import { dayStart } from './Inbox';

const ALL = 'all';

export function ExportWindow({ m, start, off, onClose }: { m: Mailbox; start: ReturnType<typeof useWrite<{ mb: string; folder?: string; since?: number; before?: number }>>; off: string | undefined; onClose: () => void }) {
  const t = useStrings(strings);
  const [folder, setFolder] = useState<string>(ALL);
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const since = dayStart(from), before = dayStart(until, 1);
  const wrong = (from !== '' && since === undefined) || (until !== '' && before === undefined) ? t('exportWin.day') : since !== undefined && before !== undefined && before <= since ? t('exportWin.order') : undefined;
  const run = async () => {
    const a = await start.run({ mb: m.id, ...(folder === ALL ? {} : { folder }), ...(since === undefined ? {} : { since }), ...(before === undefined ? {} : { before }) });
    if (tell(t, t('export.failed'), a, () => start.check())) onClose();
  };
  return (
    <Drawer sign="mail" resizeKey="mail-export" overlayId="mail-export" size="sm" height="fit" isOpen onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('exportWin.title')} subtitle={t('exportWin.sub', { address: m.address ?? '' })} safe={t('exportWin.safe')} busy={start.running}
      reason={off ?? wrong}
      primary={<Button variant="primary" icon="download" busy={start.running} isDisabled={(off ?? wrong) !== undefined} disabledReason={off ?? wrong} onPress={() => void run()}>{t('export.start')}</Button>}>
      <FormSection label={t('exportWin.title')}>
        <Select label={t('exportWin.folder')} value={folder} onChange={(v: string) => setFolder(v)} options={[{ value: ALL, label: t('exportWin.all') }, ...FOLDERS.map((n: Folder) => ({ value: n, label: t(`box.${n}`) }))]} />
        <DateField label={t('exportWin.since')} description={t('exportWin.sinceNote')} value={from} onChange={setFrom} />
        <DateField label={t('exportWin.until')} description={t('exportWin.untilNote')} value={until} onChange={setUntil} />
      </FormSection>
    </Drawer>
  );
}
