// What a server adds to Email, under the first mailbox of an account without one: an email and the answer to it (noserver
// ServerPitch). The mailbox that receives works now, so its button stays the page's yellow one and this way on is quiet.
import { useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../noserver/links';
import { MailPitchWide } from './MailPitchWide';
import strings from './pitch.strings.en.json';

/** `before`: what says "Receive only" while no paid server is the way on (a free one is there to claim, or on its way). */
export function MailPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <ServerPitch
      quiet
      title={t('title')}
      why={t('why')}
      now={[]}
      before={before}
      example={
        <Rows label={t('list')}>
          <ThingRow sign="mail" name={t('one')} line={t('one.line')} end={t('one.at')} />
          <ThingRow sign="mail" name={t('two')} line={t('two.line')} end={t('two.at')} />
        </Rows>
      }
      wide={<MailPitchWide />}
    />
  );
}
