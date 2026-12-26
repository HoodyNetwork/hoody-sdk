// Bare metal's one-field form (OneField.tsx): what kind of server the person needs, with the country they browse.
import type { Ctx } from '@core';
import { RowNote, formatNumber, useStrings } from '@kit';
import { browsingCountry, serverRequest } from '../logic';
import strings from '../strings.en.json';
import { OneField, useOneField } from './OneField';

export function ServerRequest({ ctx, country, onClose }: { ctx: Ctx; country: string; onClose: () => void }) {
  const t = useStrings(strings);
  const form = useOneField({ ctx, origin: 'serverRequest', place: () => browsingCountry(t, country), compose: serverRequest });
  return (
    <OneField
      form={form}
      overlayId="support-server-request"
      resizeKey="support-server-request"
      title={t('server.title')}
      subtitle={t('server.subtitle')}
      label={t('server.label')}
      placeholder={t('server.example')}
      help={t('field.help', { counter: t('field.counter', { n: formatNumber(form.chars) }), hint: t('field.hint') })}
      note={form.place && <RowNote>{t('server.browsing', { country: form.place.label })}</RowNote>}
      send={t('server.send')}
      sentTitle={t('server.sent')}
      sent={t('server.reply')}
      leaveFreely
      onClose={onClose}
    />
  );
}
