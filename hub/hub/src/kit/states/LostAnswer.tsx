// LostAnswer: the one bar for a request that is sent once and whose answer did not arrive (a purchase, an extension, a new
// Bot). It stands first in the window's content, over its full width, the form under it readable and locked by its page.
// The words are the same everywhere; the page adds only what was sent, and what its last check found. The buttons stand
// in the window's foot: LostAnswerCheck (LostAnswerFoot.tsx) as its main action, LostAnswerResend beside it.
// Use OutcomeBanner instead for any other result (done, refused, not sent), and Outcome for a line at an action's place.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { OUTCOME_ICON } from '../outcome';
import { ConfirmDialog } from '../overlays/Dialog';
import { ActionMenu } from '../overlays/Menu';
import { useStrings } from '../strings';
import { ErrorDetails } from './ErrorDetails';
import { useErrorInfo } from './errorDetails.pure';
import strings from './lostAnswer.strings.en.json';
import s from './LostAnswer.module.css';
import banner from './States.module.css';
import { useStopQuestion } from './stopQuestion';
import stateStrings from './strings.en.json';

export interface LostAnswerProps {
  /** What was sent, one sentence: "Your order for Singapore M was sent, but no answer came back." Left out: the same without a name. */
  sent?: ReactNode;
  /** Check again is offered in the foot (default). `false` where nothing can be read back: its sentence goes too. */
  checks?: boolean;
  /** What the last check found ("Not in your account yet. Look again in a minute."): it takes the place of `sent` and is read
   *  aloud. `null` while there is none, and while a check is out. */
  found?: ReactNode;
  /** "Sending again can't charge you twice." Only while that button is offered, and only where a test of the page proves it. */
  resendOnce?: boolean;
  /** Stop tracking, in the bar's "..." menu. Left out: no menu. */
  onStop?: () => void;
  /** The page asks before `onStop` itself, in its own words: the kit adds no second question. */
  stopWarned?: boolean;
  /** The attempt shown (its hold or key), so an open question is never answered for another one (OutcomeBanner `attempt`). */
  attempt?: unknown;
  /** The rejection (core), behind Details. */
  error?: unknown;
  className?: string;
}

export function LostAnswer({ sent, checks = true, found, resendOnce, onStop, stopWarned, attempt, error, className }: LostAnswerProps) {
  const t = useStrings(strings);
  const ts = useStrings(stateStrings);
  const hasFound = found !== undefined && found !== null && found !== false && found !== '';
  const info = useErrorInfo(error, 'pending');
  const asks = !!onStop && !stopWarned;
  const question = useStopQuestion(attempt, asks);
  return (
    <div className={cx(banner.outcome, banner.o_pending, s.bar, className)} data-acts="" data-outcome="pending" data-lost-answer="" role="alert">
      <div className={s.inner}>
        <Icon name={OUTCOME_ICON.pending} className={banner.outcomeIcon} />
        <strong className={banner.outcomeTitle}>{t('title')}</strong>
        <div className={s.words}>
          {/* What the last check found takes the place of what was sent. Its status region stands there empty before, so the
              first result is read aloud too. */}
          <span className={banner.outcomeBody}>
            <span role="status" data-outcome-result="">{found}</span>
            {!hasFound && (sent ?? t('sent'))}
            {checks && ` ${t('only')}`}
          </span>
          {resendOnce && <span className={banner.outcomeBody}>{t('once')}</span>}
          {info && <ErrorDetails error={info} className={banner.outcomeDetails} />}
        </div>
        {onStop && (
          <span className={s.more}>
            <ActionMenu label={t('more')} size="sm" items={[{ id: 'stop', label: ts('err.stopTracking'), onAction: () => (asks ? question.ask(onStop) : onStop()) }]} />
          </span>
        )}
      </div>
      {asks && (
        <ConfirmDialog
          isOpen={question.open}
          onOpenChange={(o) => !o && question.close()}
          title={ts('outcome.pending.dismissTitle')}
          body={ts('outcome.pending.dismissBody')}
          confirmLabel={ts('outcome.pending.dismissConfirm')}
          onConfirm={question.confirm}
        />
      )}
    </div>
  );
}
