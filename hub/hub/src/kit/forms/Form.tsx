// Form and FormFooter: a form tied to its mutation's outcome. The form locks its fields while a change is unknown
// and the footer shows the outcome line beside Cancel and Save. Use them for every edit that is saved with a
// button; an instant-apply control belongs in a SettingRow instead.
import { type ReactNode, type Ref, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Form as AriaForm } from 'react-aria-components';
import { Button, cx } from '../controls/Button';
import { Icon } from '../icons';
import { useFieldAboveFoot } from '../layouts/fieldAboveFoot';
import { useDrawer } from '../overlays/Drawer';
import { plainText } from '../overlays/InfoTip';
import { type OutcomeInput, isUnknown } from '../outcome';
import { type ErrorWordsOptions } from '../states/errorWords';
import { useStrings } from '../strings';
import strings from './forms.strings.en.json';
import { type FooterLock, FooterLockContext, FormStateProvider, useFormState, useReportFooterLock } from './lock';
import { type CheckFn, Outcome, useCheck, useDoneFlash, useOutcome, useOutcomeFacts, usePendingToast } from './Outcome';
import s from './more.module.css';

export interface FormProps {
  /** Submit the current form. */
  onSubmit: () => void;
  /** Server-side field errors by field name (RAC shows them on the matching field). */
  fieldErrors?: Readonly<Record<string, string>>;
  /** The send is in flight: fields lock and Enter does nothing. */
  busy?: boolean;
  /**
   * The last send's outcome (core mutation `outcome`, or a kit OutcomeLike). `pending` locks every
   * kit field and refuses to submit until a read-back settles it. The FormFooter inside reads
   * it from here.
   */
  outcome?: OutcomeInput;
  /** The read-back after an unknown outcome (the FormFooter's Check again). Never a resend. */
  onCheck?: CheckFn;
  /** Lock for another reason (the page knows the form can't be sent now). */
  locked?: boolean;
  /**
   * `stack` (default): a column, `--sp-4` apart, at most `--form-max` wide. `inline`: one row that wraps, controls
   * bottom-aligned. `bare`: no gap and no cap, for a form whose page lays out its contents.
   */
  layout?: 'stack' | 'inline' | 'bare';
  /** The form element (focus, measuring, a scroll target). */
  ref?: Ref<HTMLFormElement>;
  /**
   * The form element's id, so a submit button outside it (a Drawer or Dialog footer) can submit it:
   * `<Button type="submit" form={id}>`.
   */
  id?: string;
  /**
   * Default true: the lock (busy, unknown outcome, `locked`) also disables every kit field inside. `false` keeps the
   * fields as the page sets them (a page that shows its own holds with `isDisabled`); the form still refuses to submit
   * while locked, and a SettingRow with its own unknown outcome still locks its control.
   */
  lockFields?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/**
 * A form that submits with Enter and the footer button, never reloads the page, and locks while a
 * send is in flight or its outcome is unknown. Spread a core mutation: `<Form {...fromMutation(save)}>`.
 * A FormFooter inside that was given `busy`/`outcome` itself locks it the same way.
 */
export function Form({ onSubmit, fieldErrors, busy = false, outcome, onCheck, locked, layout = 'stack', ref, id, lockFields = true, className, children }: FormProps) {
  const o = useOutcome(outcome);
  // A footer given busy/pending itself (not through the Form) locks the Form as well.
  const [footer, setFooter] = useState<FooterLock | null>(null);
  const isLocked = Boolean(locked) || busy || isUnknown(o) || Boolean(footer && (footer.busy || footer.pending));
  const fieldsFree = !lockFields;
  const state = useMemo(() => ({ locked: isLocked, busy, outcome: o, onCheck, ...(fieldsFree ? { fieldsFree } : {}) }), [isLocked, busy, o, onCheck, fieldsFree]);
  return (
    <FooterLockContext.Provider value={setFooter}>
      <FormStateProvider value={state}>
        <AriaForm
          ref={ref}
          id={id}
          className={cx(s.form, layout !== 'stack' && s[`form_${layout}`], className)}
          validationErrors={fieldErrors}
          data-busy={busy || undefined}
          data-locked={isLocked || undefined}
          onSubmit={(e) => {
            e.preventDefault();
            if (isLocked) return;
            onSubmit();
          }}
        >
          {children}
        </AriaForm>
      </FormStateProvider>
    </FooterLockContext.Provider>
  );
}

export interface FormFooterProps {
  /** The form differs from what the server holds. */
  dirty: boolean;
  /** The send is in flight (defaults to the enclosing Form's). */
  busy?: boolean;
  /**
   * Outcome of the last submit (defaults to the enclosing Form's). `pending` locks the footer: the
   * primary becomes Check again (reads only), Cancel becomes Close, Discard goes.
   */
  outcome?: OutcomeInput;
  /** The read-back (defaults to the enclosing Form's). */
  onCheck?: CheckFn;
  /** Override the internal checking flag. */
  checking?: boolean;
  /** Discard pending edits. */
  onDiscard?: () => void;
  /** Wording of the submit action. */
  submitLabel?: string;
  /** The label while sending (default "Saving…"). */
  busyLabel?: string;
  /** The word shown for a moment after `done` (default "Saved"). */
  doneText?: string;
  /** How long "Saved" shows (ms, default 2400; Infinity keeps it until the next edit). */
  doneFor?: number;
  /** One sentence for the unknown state ("Check whether the key was made."). */
  pendingDetail?: ReactNode;
  /** The form itself says that the answer did not arrive (kit/states LostAnswer, first in its content): the foot then only has
   *  Check again and Close, and does not say it a second time. */
  pendingAbove?: boolean;
  /**
   * One sentence for a refusal (outcome kind `failed` only): the page's own words for what went wrong
   * ("A computer with this name already exists in this project."). It takes the place of the mapped sentence;
   * the Details button for `error` stays. Never shown on pending (that is `pendingDetail`).
   */
  failedDetail?: ReactNode;
  /** Submit outside a Form (drawers): otherwise the button submits the enclosing Form. */
  onSubmit?: () => void;
  /**
   * Outside a Drawer: Cancel (secondary, left of the primary) calls this. Inside a Drawer the
   * footer always shows Cancel and closes through the drawer's dirty/busy guard instead.
   */
  onCancel?: () => void;
  /** Create forms pass false: submit is allowed before any edit (a prefilled form is not dirty). Default true. */
  requireDirty?: boolean;
  /** Extra reasons the submit is not possible yet (invalid input). */
  submitDisabled?: boolean;
  /** Danger styling for the primary (Delete, Turn off). */
  tone?: 'default' | 'danger';
  /** Move a pending outcome to a toast when the footer goes away (default true). */
  toastOnLeave?: boolean;
  /**
   * A step nested inside a drawer's own form (a key setup): its busy still holds the drawer, but its pending outcome
   * does not stand for the drawer's unsaved changes, so closing still asks to discard them.
   */
  nested?: boolean;
  /** The rejection behind the outcome (core): mapped sentence plus a Details button (Outcome `error`). */
  error?: unknown;
  /** Caller-provided explanation of the failure. */
  errorWords?: ErrorWordsOptions;
  /** One line saying what pressing the primary does or why it is off ("Nothing is sent until you press Connect"),
   *  in the state slot while there is no outcome (it takes the place of "Unsaved changes"). An outcome always wins. */
  reason?: ReactNode;
  /**
   * Say why the submit is off, wherever it is: an untouched form (`requireDirty`) shows "No changes yet." in the state
   * slot, and the line (that one, or a string `reason`) is also the off submit's reason, so it stays focusable and
   * tells a keyboard or screen reader why. Off by default: a footer without it looks as it always did.
   */
  explain?: boolean;
  /** Keep a native disabled submit. Show the untouched hint, without a second button tooltip. */
  nativeReason?: boolean;
  /** The field is already showing this reason. Outcomes and recovery actions still take priority. */
  reasonAtField?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** Keep the save outcome, discard action and submit controls together. */
export function FormFooter({
  dirty,
  busy: busyProp,
  outcome: outcomeProp,
  onCheck: onCheckProp,
  checking,
  onDiscard,
  submitLabel,
  busyLabel,
  doneText,
  doneFor,
  pendingDetail,
  pendingAbove = false,
  failedDetail,
  onSubmit,
  onCancel,
  requireDirty = true,
  submitDisabled,
  tone = 'default',
  toastOnLeave = true,
  nested = false,
  error,
  errorWords,
  reason,
  explain = false,
  nativeReason = false,
  reasonAtField = false,
  className,
}: FormFooterProps) {
  const t = useStrings(strings);
  const form = useFormState();
  const busy = busyProp ?? form.busy;
  const own = useOutcome(outcomeProp);
  const o = outcomeProp !== undefined ? own : form.outcome;
  const onCheck = onCheckProp ?? form.onCheck;
  const [checkBusy, check] = useCheck(onCheck, checking);
  const doneShown = useDoneFlash(o, doneFor);
  // The footer locks on the kind its line shows: pending facts lock it whatever kind the page passed.
  const { info, kind } = useOutcomeFacts(o, error);
  const pending = kind === 'pending';
  // A Check again that is reading counts as busy: Close waits for it, and the drawer is told.
  const lock = busy || checkBusy;
  // Inside a Drawer: the drawer owns the close guard (busy refuses closing); the leave toast stays
  // here, and fires once when the drawer closes (the footer unmounts with it). A page kept loaded that
  // hides opens it too, and closes it when the footer shows again with its outcome (usePendingToast).
  const drawer = useDrawer();
  // In a window this footer sticks at the end of the body (more.module.css, data-form-foot).
  const fieldFoot = useFieldAboveFoot<HTMLDivElement>(undefined, { within: '[data-drawer-body]' });
  const report = drawer?.reportOutcome;
  const reporter = useId();
  useEffect(() => {
    if (!report) return;
    report(reporter, { pending, busy: lock, nested, ...(onCheck ? { onCheck: () => void onCheck() } : {}) });
  }, [report, reporter, pending, lock, nested, onCheck]);
  useEffect(() => (report ? () => report(reporter, null) : undefined), [report, reporter]);
  usePendingToast(o, onCheck, toastOnLeave, info);
  useReportFooterLock(busy, pending);
  const cancel = drawer ? drawer.requestClose : onCancel;

  let state: ReactNode = null;
  if (pending && pendingAbove) {
    state = null;
  } else if (o && o.kind !== 'done') {
    // A page's refusal words show only on a refusal (kind failed): a refusal whose facts say pending keeps the unknown-outcome words,
    // and not sent / stale keep their own (a stale answer was dropped after its context ended, not refused).
    const detail = o.kind === 'pending' ? pendingDetail : o.kind === 'failed' && !pending ? failedDetail : undefined;
    state = <Outcome outcome={o} detail={detail} error={info} errorWords={errorWords} wrap />;
  } else if (doneShown && !dirty) {
    state = <Outcome outcome={o} doneText={doneText ?? t('form.saved')} />;
  } else if (reasonAtField) {
    state = null;
  } else if (reason) {
    state = <span className={s.footerDirty}>{reason}</span>;
  } else if (dirty && !busy) {
    state = <span className={s.footerDirty}>{t('form.unsaved')}</span>;
  } else if ((explain || nativeReason) && requireDirty && !dirty && !busy && !form.locked) {
    // A locked form (read-only, held, unknown outcome) has its own state line elsewhere: "No changes yet." would be false.
    state = <span className={s.footerDirty}>{t('form.noChanges')}</span>;
  }
  const submitOff = Boolean((requireDirty && !dirty) || form.locked || submitDisabled);
  // With `explain`, the off submit says why: the line the slot shows when it is a plain string, else "No changes yet."
  // for an untouched form. A pending or failed outcome holds the slot, so the reason stays the page's own line.
  // A formatted (non-string) reason gives its plain words (a reason with no words of its own keeps the plain disabled
  // button); it is never replaced by "No changes yet.", and a locked form never says it.
  const reasonWords = typeof reason === 'string' ? reason : reason ? plainText(reason).trim() : '';
  const offReason = !explain || nativeReason || reasonAtField || !submitOff ? undefined
    : reasonWords !== '' ? reasonWords
      : !reason && requireDirty && !dirty && !form.locked ? t('form.noChanges')
        : undefined;
  // The state row is not drawn while it has nothing to say; a send keeps the row it had, so a fit drawer does not
  // shrink by a row (and its buttons jump) while it saves.
  const shownBefore = useRef(false);
  useEffect(() => {
    if (!busy) shownBefore.current = state !== null;
  });
  const keepRow = busy && state === null && shownBefore.current;

  return (
    <div ref={drawer && !nested ? fieldFoot : undefined} className={cx(s.footer, className)} data-outcome={kind} data-form-foot={drawer && !nested ? '' : undefined}>
      <div className={s.footerState} role={state && !o ? 'status' : undefined} data-keep={keepRow ? '' : undefined}>
        {/* In a window every line at the foot's start has a sign before it; an Outcome brings its own. */}
        {drawer && state && (!o || o.kind === 'done') && !doneShown && <Icon name="info" />}
        {state}
      </div>
      <div className={s.footerActions}>
        {onDiscard && dirty && !pending && (
          <Button variant="ghost" isDisabled={busy} onPress={onDiscard}>
            {t('form.discard')}
          </Button>
        )}
        {(onCancel || drawer) && cancel && (
          <Button chip={false} variant="secondary" isDisabled={lock} onPress={cancel}>
            {pending ? t('form.close') : t('form.cancel')}
          </Button>
        )}
        {pending ? (
          <Button variant="primary" type="button" icon="reload" busy={checkBusy} isDisabled={!check} onPress={check}>
            {checkBusy ? t('outcome.checking') : t('outcome.check')}
          </Button>
        ) : (
          <Button
            // A danger submit is the outlined danger; the default one the accent primary.
            variant={tone === 'danger' ? 'secondary' : 'primary'}
            tone={tone}
            type={onSubmit ? 'button' : 'submit'}
            busy={busy}
            isDisabled={submitOff}
            {...(offReason ? { disabledReason: offReason } : {})}
            onPress={busy ? undefined : onSubmit}
          >
            {busy ? (busyLabel ?? t('form.saving')) : (submitLabel ?? t('form.save'))}
          </Button>
        )}
      </div>
    </div>
  );
}
