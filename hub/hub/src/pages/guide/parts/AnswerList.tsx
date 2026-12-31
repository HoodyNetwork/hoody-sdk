// What the question field found, in the place of the aims or the parts; the agent is always offered first.
import { Button, useStrings } from '@kit';
import { Area, Rows, ThingRow } from '../../../kit/look';
import strings from '../strings.en.json';
import type { AimId } from './aims';
import type { Answer } from './answers';
import s from './start.module.css';

interface AnswersProps {
  question: string;
  answers: readonly Answer[];
  /** The words of the way back to what stood here. */
  back: string;
  onAim: (id: AimId) => void;
  onAsk?: (text: string) => void;
  onClear: () => void;
}

export function AnswerList({ question, answers, back, onAim, onAsk, onClear }: AnswersProps) {
  const t = useStrings(strings);
  return (
    <Area sign="lens" title={t('answers.title')} count={answers.length} action={<Button size="sm" variant="ghost" onPress={onClear}>{back}</Button>}>
      <div aria-live="polite">
        <Rows label={t('answers.title')}>
          {onAsk && <ThingRow sign="ai" name={question} line={t('answers.agent')} onPress={() => onAsk(question)} />}
          {answers.map((a) => (
            <ThingRow key={a.id} sign={a.sign} name={a.title} line={a.body} {...(a.aim ? { onPress: () => onAim(a.aim as AimId) } : { href: a.href })} />
          ))}
        </Rows>
      </div>
      {answers.length === 0 && <p className={s.stepNote}>{t('answers.none')}</p>}
    </Area>
  );
}
