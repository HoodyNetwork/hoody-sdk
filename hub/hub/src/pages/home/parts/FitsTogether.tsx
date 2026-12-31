// "How Hoody fits together": the four ideas a newcomer needs, in the order they nest (realms hold computers,
// programs and an agent run on a computer, Bots reach it from anywhere). An ordered list; the numbers say
// the order, and nothing is drawn between the steps. Shown in the Welcome panel and under the setup panel.
import { CHAT_SLOTS, ChatNames, Disclosure, Icon, useMedia, useStrings, type IconName } from '@kit';
import strings from '../strings.en.json';
import s from './home.module.css';

const IDEAS = [
  { id: 'realms', icon: 'realm' },
  { id: 'computers', icon: 'computer' },
  { id: 'on', icon: 'apps' },
  { id: 'bots', icon: 'bot' },
] as const satisfies readonly { id: string; icon: IconName }[];

export function FitsTogether({ titleKey, headingId }: { titleKey: 'intro.title' | 'intro.setupTitle'; headingId: string }) {
  const t = useStrings(strings);
  // On a phone the four ideas are folded under their title: the offers and the next step stay near.
  const phone = useMedia('(width < 768px)');
  const ideas = (
      <ol className={s.ideas} {...(phone ? { 'aria-label': t(titleKey) } : { 'aria-labelledby': headingId })}>
        {IDEAS.map((idea, i) => (
          <li key={idea.id} className={s.idea} data-idea={idea.id}>
            <span className={s.ideaMark} aria-hidden="true">
              <Icon name={idea.icon} size="md" />
              <span className={s.ideaNum}>{i + 1}</span>
            </span>
            <span className={s.ideaText}>
              <strong className={s.ideaName}>{t(`intro.${idea.id}`)}</strong>
              <span className={s.ideaBody}>
                <ChatNames text={t(`intro.${idea.id}.body`, CHAT_SLOTS)} />
              </span>
            </span>
          </li>
        ))}
      </ol>
  );
  if (phone) return <Disclosure title={t(titleKey)} level={2}>{ideas}</Disclosure>;
  return (
    <div className={s.fits}>
      <h2 id={headingId} className={s.fitsTitle}>
        {t(titleKey)}
      </h2>
      {ideas}
    </div>
  );
}
