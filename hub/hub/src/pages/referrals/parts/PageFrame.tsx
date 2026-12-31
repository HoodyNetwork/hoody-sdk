// One lead for every state: what the page is, the one thing to do now, and the Bot by the signpost.
import { Faq, IconButton, type FaqSpec } from '@kit';
import { LookPage, PageLead } from '@kit/look';
import type { ReactNode } from 'react';
import type { T } from './types';

export interface PageFrameProps {
  t: T;
  subtitle: string;
  /** The one yellow button of this state. */
  action?: ReactNode;
  refresh?: { busy: boolean; onPress: () => void };
  notice?: ReactNode;
  faq?: FaqSpec;
  children: ReactNode;
}

export function PageFrame({ t, subtitle, action, refresh, notice, faq, children }: PageFrameProps) {
  return (
    <LookPage>
      <PageLead
        title={t('title')}
        why={subtitle}
        scene="referrals"
        action={action}
        more={refresh && <IconButton icon="reload" size="toolbar" label={t('refresh')} busy={refresh.busy} onPress={refresh.onPress} />}
      />
      {notice}
      {children}
      {faq && <Faq faq={faq} titleLevel={2} />}
    </LookPage>
  );
}
