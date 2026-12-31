// Before joining: what happens, as three steps, and the two levels beside it. The one button stands in the page's lead.
import { ExtLink, FaqLink, PixelSign, RowNote, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import { pageFaq } from '../faq';
import { RULES_URL, type Me, type State } from '../logic';
import { LevelPath } from './LevelPath';
import s from './look.module.css';
import { Area, Areas } from '@kit/look';
import type { T } from './types';

type FirstState = Extract<State, 'notEligible' | 'paused' | 'canJoin'>;

export { programFacts } from './facts';

/** `action` is the terminal's: the web shows it in the lead. */
export function FirstUse({ t, me, state }: { t: T; me: Me; state: FirstState; action?: ReactNode }) {
  const { byId } = pageFaq(t);
  const steps: { sign: PixelSignName; text: string; more?: ReactNode }[] = [
    ...(state === 'notEligible' ? [{ sign: 'server' as const, text: t('first.purchase'), more: <FaqLink item={byId.eligible}>{t('first.eligibleLink')}</FaqLink> }] : []),
    { sign: 'web', text: t('first.get.link'), more: t('first.privacy') },
    { sign: 'clock', text: me.ratePercent ? t('first.fact.rate', { rate: me.ratePercent }) : t('first.fact.rateUnknown'), more: <FaqLink item={byId.window}>{t('first.peek.window')}</FaqLink> },
    { sign: 'wallet', text: t('first.spend'), more: <FaqLink item={byId.hold}>{t('first.peek.hold')}</FaqLink> },
  ];
  return (
    <Areas split="2-1">
      <Area id="referral-join" sign="referrals" title={t(state === 'canJoin' ? 'first.steps' : `first.${state}.title`)} action={<ExtLink url={RULES_URL}>{t('rules')}</ExtLink>}>
        {state === 'paused' && <RowNote sign={{ pixel: 'clock' }}>{t('first.paused.body')}</RowNote>}
        <ol className={s.steps}>
          {steps.map((step) => (
            <li key={step.sign} className={s.step}>
              <PixelSign name={step.sign} size={32} />
              <div>
                <strong className={s.here}>{step.text}</strong>
                <div className={s.small}>{step.more}</div>
              </div>
            </li>
          ))}
        </ol>
      </Area>
      <LevelPath t={t} me={me} preview />
    </Areas>
  );
}
