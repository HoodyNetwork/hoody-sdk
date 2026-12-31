// What a realm is, over the Hub's lists of realms (the top bar's and the phone sheet's): one sentence, and a "?" at its end that opens
// on hover, focus or a tap with an example, what sharing one gives, and the way to the realms page's own answer.
import { useCan } from '@core';
import { cx } from '@kit/controls/Button';
import { Icon } from '@kit/icons';
import { InfoTip } from '@kit/overlays/Overlays';
import { useStrings } from '@kit/strings';
import areas from './areas.strings.en.json';
import { useServedPageLink } from './pageLinks';
import s from './RealmHelp.module.css';
import strings from './realmHelp.strings.en.json';

/** The realms page's question "What is a realm?" (pages/realms/faq.ts); null without that page, or for a session it shows nothing to. */
export function useRealmAnswer(): string | null {
  const page = useServedPageLink('realms');
  return useCan('account') && page ? `${page.href}#faq-whatIs` : null;
}

/** `onFollow`: "Learn more" is followed, so the list closes. `sheet`: it stands in the phone's sheet. */
export function RealmHelp({ onFollow, sheet }: { onFollow: () => void; sheet?: boolean }) {
  const t = useStrings(strings), a = useStrings(areas);
  const answer = useRealmAnswer();
  return (
    <p className={cx(s.what, sheet && s.sheet)}>
      {a('realms.tip')}{' '}
      <InfoTip
        subject={t('title')} name={t('title')} title={t('title')}
        mark={<Icon name="help" size="sm" />}
        text={[
          { icon: 'realm', value: t('own'), note: t('ownNote') },
          { icon: 'files', value: t('one'), note: t('oneNote') },
          { icon: 'share', value: t('share'), note: t('shareNote') },
        ]}
        {...(answer ? { link: { href: answer, label: t('more'), onPress: onFollow } } : {})}
      />
    </p>
  );
}
