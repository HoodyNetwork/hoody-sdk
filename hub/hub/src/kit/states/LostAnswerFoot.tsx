// The two buttons of a window whose answer did not arrive (LostAnswer.tsx), for its foot. Check again is always the main
// action, only reads and can always be pressed. Sending the same request again is always the quiet one, and only offered
// where the request's own key makes a second charge, or a second thing, impossible: the page decides that, never this
// part. Where a server asks to wait (Retry-After), sending waits, and its button says so itself.
import { Button } from '../controls/Button';
import { useStrings } from '../strings';
import strings from './lostAnswer.strings.en.json';

export interface LostAnswerCheckProps {
  onCheck: () => void;
  /** A check is out: the button shows busy. */
  checking?: boolean;
}

export function LostAnswerCheck({ onCheck, checking = false }: LostAnswerCheckProps) {
  const t = useStrings(strings);
  return (
    <Button variant="primary" busy={checking} onPress={onCheck}>
      {t('check')}
    </Button>
  );
}

export interface LostAnswerResendProps {
  /** Send the kept request again under its own key, or open the page's question first. */
  onResend: () => void;
  /** Off while a check is out. */
  isDisabled?: boolean;
  /** Seconds until it can be sent: "Send again in 19 s". */
  wait?: number;
}

export function LostAnswerResend({ onResend, isDisabled = false, wait = 0 }: LostAnswerResendProps) {
  const t = useStrings(strings);
  return (
    <Button variant="secondary" chip={false} isDisabled={isDisabled || wait > 0} onPress={onResend}>
      {wait > 0 ? t('resendIn', { s: wait }) : t('resend')}
    </Button>
  );
}
