// A figure in the page header: a short label and its value on one plate, the height of a kit button, placed in a
// PageHeader's `actions` directly before the header's primary button ("Balance  $44.00" beside "Add funds"). It reads as
// a figure, never as a control: a square plate on the field surface with a hairline, no accent fill, and nothing to
// focus unless a failed read offers its retry.
// - `tone`: `warn` marks the note with a dot or the plate with a stripe, `pending` a calm neutral bar there (the
//   edge recipe of Band and the Outcome block). The words carry the meaning; the edge only marks it.
// - `note`: one line under the plate. The header's actions keep to the plate's top, so the primary beside it never moves
//   down; on a narrow header the note takes the whole line under the plate and the primary (PageHeader.module.css).
// - `loading`: the same plate with a quiet bar in place of the value; `aria-busy` and `loadingLabel` for a screen reader.
// - `error`: the message in place of the label and the value, inside the same plate, and with `onRetry` a TextButton.
//   Long text is cut with an ellipsis: the plate never grows the header.
// Its words come from the caller; only the retry falls back to the kit's own "Try again".
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { SR_ONLY } from '../controls/SrOnly';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import s from './HeaderReadout.module.css';

export interface HeaderReadoutProps {
  /** Short label before the value ("Balance"), in the kit's label style. */
  label: string;
  /** The formatted value ("$44.00"). The caller formats it; it is drawn as one left-to-right run. */
  value?: ReactNode;
  /** neutral (default); warn: a dot beside the note or a stripe without one; pending: a calm neutral bar there. */
  tone?: 'neutral' | 'warn' | 'pending';
  /** One line under the plate ("Low · Next renewal $12.00 on Dec 9", "Top-up pending"). */
  note?: ReactNode;
  /** Reading: the plate keeps its size, a bar stands in for the value. */
  loading?: boolean;
  /** What a screen reader hears while loading ("Reading balance…"). */
  loadingLabel?: string;
  /** The read failed: this message stands in for label and value, inside the same plate. */
  error?: string;
  /** With `error`: a retry action inside the plate (a kit TextButton labelled `retryLabel`). */
  onRetry?: () => void;
  /** The retry's words; without them the kit's own "Try again". */
  retryLabel?: string;
  /** The retry read is running: the action is disabled. */
  retrying?: boolean;
  /** Accessible name of the group ("Wallet balance"). */
  'aria-label'?: string;
}

/** Show a short reading and optional note in the page header. */
export function HeaderReadout({ label, value, tone = 'neutral', note, loading = false, loadingLabel, error, onRetry, retryLabel, retrying = false, 'aria-label': ariaLabel }: HeaderReadoutProps) {
  const t = useStrings(kitStrings);
  const failed = error !== undefined && error !== '';
  const reading = !failed && loading;
  const hasNote = note !== undefined && note !== null && note !== false && note !== '';
  const state = failed ? 'error' : reading ? 'loading' : 'value';
  return (
    <div
      className={cx(s.readout, s[`tone_${tone}`], failed && s.failed)}
      role="group"
      aria-label={ariaLabel}
      aria-busy={reading || undefined}
      data-header-readout={state}
      data-tone={tone}
    >
      <div className={s.plate}>
        {failed ? (
          <>
            <Icon name="error" size="sm" className={s.errorIcon} />
            {/* noDetails: the message is the caller's fixed sentence for a failed read, never the API's words; the retry
                beside it is the one way on, and the page's own error surfaces carry the details */}
            <span className={s.message} role="alert" title={error}>
              {error}
            </span>
            {onRetry && (
              <>
                <span className={s.sep} aria-hidden="true">
                  ·
                </span>
                <TextButton onPress={onRetry} isDisabled={retrying} literal className={s.retry}>
                  {retryLabel ?? t('action.retry')}
                </TextButton>
              </>
            )}
          </>
        ) : (
          <>
            <span className={s.label}>{label}</span>
            {reading ? (
              <>
                <span className={s.bar} aria-hidden="true" data-readout-bar="" />
                {loadingLabel && <span className={SR_ONLY}>{loadingLabel}</span>}
              </>
            ) : (
              <span className={s.value} data-readout-value="">
                <bdi dir="ltr">{value}</bdi>
              </span>
            )}
          </>
        )}
      </div>
      {hasNote && (
        <span className={s.note} data-readout-note="" title={typeof note === 'string' ? note : undefined}>
          {note}
        </span>
      )}
    </div>
  );
}
