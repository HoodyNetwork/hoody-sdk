// What a paused, ended or deleted key does not close: a computer's own address never asks for an account key, so without access
// rules it opens for whoever knows it. The key's details and the question before Delete say so and lead to the guide with this link.
import { Link, useStrings } from '@kit';
import strings from '../strings.en.json';

/** The address the Computers page links too. It works on today's guide and forwards to /web/who-may-open/ on the new one. */
const DOCS_PERMISSIONS = 'https://docs.hoody.com/foundation/proxy/permissions/';

/** The link to the guide's page about access rules. */
export function AccessRulesLink() {
  const t = useStrings(strings);
  return <Link href={DOCS_PERMISSIONS}>{t('insp.accessRules')}</Link>;
}
