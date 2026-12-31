// "Contact support" with the ticket's subject filled in, so that nobody has to explain where they come from.
import { Link, TextButton, useGo, usePageLink, useStrings } from '@kit';
import { newTicket } from '../../support/links';
import strings from './strings.en.json';

export function ContactSupport({ subject }: { subject: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const page = usePageLink('support');
  if (!page) return null;
  return page.kind === 'hub' ? <TextButton onPress={() => newTicket({ subject }, go)}>{t('not.support')}</TextButton> : <Link href={page.href}>{t('not.support')}</Link>;
}
