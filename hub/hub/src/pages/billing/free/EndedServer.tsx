// For who has no computer because their server ended or was reinstalled: what happened, over the plans that help. A reserved server
// or a plan being set up stands in "Your servers" already.
import { Band, Link, usePageLink, useStrings } from '@kit';
import { useSetupState } from '@core';
import { links as computers } from '../../computers/links';
import strings from './strings.en.json';

export function EndedServer() {
  const t = useStrings(strings);
  const page = usePageLink('computers');
  const kind = useSetupState().data?.kind;
  if (kind !== 'expired' && kind !== 'reinstalled') return null;
  return (
    <Band tone="warn" actions={kind === 'reinstalled' && page?.kind === 'hub' ? <Link href={computers.create}>{t('have.new')}</Link> : undefined}>
      <b>{t(`ended.${kind}`)}</b> {t(`ended.${kind}.text`)}
    </Band>
  );
}
