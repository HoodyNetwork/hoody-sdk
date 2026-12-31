// The terminal keeps the kit's page head; the state's main action stands in the body there.
import { DetailPage, IconButton, LinkButton } from '@kit';
import { RULES_URL } from '../logic';
import type * as Web from './PageFrame';

export type { PageFrameProps } from './PageFrame';

export const PageFrame: typeof Web.PageFrame = ({ t, subtitle, refresh, notice, faq, children }) => (
  <DetailPage
    header={{
      title: t('title'),
      subtitle,
      size: 'lg',
      appearance: 'display',
      actions: (
        <>
          {refresh && <IconButton icon="reload" size="toolbar" label={t('refresh')} busy={refresh.busy} onPress={refresh.onPress} />}
          <LinkButton href={RULES_URL} variant="ghost" iconEnd="external">{t('rules')}</LinkButton>
        </>
      ),
    }}
    notice={notice}
    faq={faq}
  >
    {children}
  </DetailPage>
);
