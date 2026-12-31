// With visitors off, the Link tab says which chat app is still open to everyone, one line each, with the way to its setting.
import { Band, TextButton, useStrings } from '@kit';
import strings from '../../strings.en.json';
import words from './OpenApps.strings.en.json';
import { openApps, type ChatAppsRead } from './openApps';

export function OpenApps({ apps, onChange }: { apps: ChatAppsRead; onChange: (id: string) => void }) {
  const t = useStrings(words);
  const bots = useStrings(strings);
  const { open, unread } = openApps(apps);
  return (
    <>
      {open.map((a) => {
        const kind = bots(`chan.kind.${a.kind}`);
        const app = a.label === '' ? kind : `${kind} (${a.label})`;
        return (
          <Band key={a.id} tone="warn" live="off" size="table" /* noDetails: the app's own setting, nothing was refused */ actions={<TextButton aria-label={t('goFor', { app })} onPress={() => onChange(a.id)}>{t('go')}</TextButton>}>
            {t(a.way, { app })}
          </Band>
        );
      })}
      {unread && <Band tone="warn" live="off" size="table" /* noDetails: the Chat apps tab shows the failed read itself */>{t('unread')}</Band>}
    </>
  );
}
