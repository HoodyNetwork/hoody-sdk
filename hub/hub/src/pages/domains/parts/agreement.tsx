// The box that accepts the domain registration agreement (buying a domain, a new legal owner). With the agreement's
// address, as the page's own read names it (logic.ts agreementUrlOf), its words are a link that opens a new tab, and a
// press on it leaves the box as it was (kit Checkbox); without one the same sentence stands in words alone. The terminal
// draws the link as a button of its own (agreement.term.tsx): a box there is one press target.
import { Checkbox, ExtLink, useStringParts, useStrings } from '@kit';
import strings from '../strings.en.json';

export interface AgreementBoxProps {
  /** Whose acceptance: the buyer's, or the new legal owner's. */
  who: 'buy' | 'owner';
  /** The agreement's address; null or undefined: none is named, or it is not read yet. */
  url: string | null | undefined;
  isSelected: boolean;
  onChange: (agreed: boolean) => void;
  isDisabled?: boolean;
}

/** Accept the registration agreement. */
export function AgreementBox({ who, url, ...box }: AgreementBoxProps) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const label = url
    ? tp(who === 'buy' ? 'buy.agreeLinked' : 'owner.agreeLinked', { agreement: <ExtLink url={url} icon={false} inText>{t('agreement.words')}</ExtLink> })
    : t(who === 'buy' ? 'buy.agree' : 'owner.agree');
  return <Checkbox {...box} label={label} />;
}
