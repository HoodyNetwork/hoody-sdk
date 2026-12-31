// LostAnswer in the terminal: the pending OutcomeBanner with the same words; Stop tracking stands on it as a button.
import type * as Web from './LostAnswer';
import { useStrings } from '../strings';
import { OutcomeBanner } from './States';
import strings from './lostAnswer.strings.en.json';

export const LostAnswer: typeof Web.LostAnswer = ({ sent, checks = true, found, resendOnce, onStop, stopWarned, attempt, error }) => {
  const t = useStrings(strings);
  const hasFound = found !== undefined && found !== null && found !== false && found !== '';
  return (
    <OutcomeBanner
      kind="pending"
      title={t('title')}
      known={hasFound ? undefined : (sent ?? t('sent'))}
      {...(checks ? { checkLine: t('only') } : {})}
      result={hasFound ? found : null}
      {...(resendOnce ? { stopLine: t('once') } : {})}
      error={error}
      attempt={attempt}
      {...(onStop ? { onDismiss: onStop, dismissWarned: stopWarned === true } : {})}
    />
  );
};
