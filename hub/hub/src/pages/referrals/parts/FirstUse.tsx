// The action depends on eligibility. The same rate path as the member sees
// previews both tiers without suggesting a level has been earned.
import { AnatomySection, FaqLink, Icon, Row, RowNote, Stack } from '@kit';
import type { ReactNode } from 'react';
import { pageFaq } from '../faq';
import type { Me, State } from '../logic';
import { LevelPath } from './LevelPath';
import s from './parts.module.css';
import type { T } from './types';

type FirstState = Extract<State, 'notEligible' | 'paused' | 'canJoin'>;

export { programFacts } from './facts';

export function FirstUse({ t, me, state, action }: { t: T; me: Me; state: FirstState; action?: ReactNode }) {
  const { byId } = pageFaq(t);
  const join = state === 'canJoin';
  const paused = state === 'paused';
  const peeks = join ? (
    <Row gap={3} wrap>
      <FaqLink item={byId.window}>{t('first.peek.window')}</FaqLink>
      <FaqLink item={byId.hold}>{t('first.peek.hold')}</FaqLink>
    </Row>
  ) : undefined;
  return (
    <div className={s.pair}>
      <div className={s.cell}>
        <AnatomySection id="referral-join" title={t(join ? 'first.invite' : `first.${state}.title`)} headingStyle="feature" state={{ kind: 'ready' }}>
          <Stack gap={3} align="start">
            {join || paused ? (
              <>
                <Row><Icon name="link" /><RowNote>{t('first.get.link')}</RowNote></Row>
                <Row><Icon name="wallet" /><RowNote>{t('first.spend')}</RowNote></Row>
                <Row><Icon name="eye" /><RowNote>{t('first.privacy')}</RowNote></Row>
              </>
            ) : (
              <RowNote>
                {t('first.purchase')} · <FaqLink item={byId.eligible}>{t('first.eligibleLink')}</FaqLink>
              </RowNote>
            )}
            {paused ? <RowNote>{t('first.paused.body')}</RowNote> : action}
            {peeks}
          </Stack>
        </AnatomySection>
      </div>
      <div className={s.cell}><LevelPath t={t} me={me} preview /></div>
    </div>
  );
}
