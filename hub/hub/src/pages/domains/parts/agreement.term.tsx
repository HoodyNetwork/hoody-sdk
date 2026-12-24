// The agreement box in the terminal. A box there takes every press on its line, so a link in its words could be reached
// by no key: the sentence stands in words, and the agreement opens from a button of its own under it (the host's browser,
// else the address is copied and shown).
import { Checkbox, LinkButton, useStrings } from '@kit';
import type * as Web from './agreement';
import strings from '../strings.en.json';

export type { AgreementBoxProps } from './agreement';

export const AgreementBox: typeof Web.AgreementBox = ({ who, url, ...box }) => {
  const t = useStrings(strings);
  return (
    <>
      <Checkbox {...box} label={t(who === 'buy' ? 'buy.agree' : 'owner.agree')} />
      {url ? <LinkButton variant="ghost" size="sm" href={url}>{t('agreement.open')}</LinkButton> : null}
    </>
  );
};
