// What to run on the person's own computer to sign in to a storage: one numbered line per command, each with a copy of its own. Two
// commands never stand in one box: the first asks questions, and a paste of both would answer them with the second.
import { CodeLine, StepList } from '@kit';
import { FROM_CONFIG } from './first';
import type { ProviderId } from './providers';
import type { T } from './words';

/** `service`: its name as rclone's own list says it. `clientId`: an own client ID, already checked as a plain name (validName): it goes
 *  into a shell command. Its secret is a placeholder, never echoed. */
export function Commands({ t, type, service, clientId = '' }: { t: T; type: ProviderId; service: string; clientId?: string }) {
  const own = clientId ? ` "${clientId}" "${t('token.secretPlaceholder')}"` : '';
  // rclone's own type name: "google-cloud-storage" is "google cloud storage" (as the files program reads it).
  const items = type === 'onedrive' || FROM_CONFIG.includes(type)
    ? [
        { id: 'add', text: <CodeLine value="rclone config" />, note: t('run.add', { service, name: type }) },
        { id: 'show', text: <CodeLine value={`rclone config show ${type}`} />, note: t(type === 'onedrive' ? 'run.show.one' : 'run.show') },
        { id: 'remove', text: <CodeLine value={`rclone config delete ${type}`} />, note: t('run.remove') },
      ]
    : [{ id: 'run', text: <CodeLine value={`rclone authorize "${type.replace(/-/g, ' ')}"${own}`} />, note: t('run.signIn') }];
  return <StepList label={t('add.run')} groups={[{ where: t('add.run'), open: { label: t('add.getRclone'), url: 'https://rclone.org/downloads/' }, items }]} />;
}
