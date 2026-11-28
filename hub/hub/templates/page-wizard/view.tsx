// The __ID__ page: a wizard (layout `wizard`). Three steps kept in the URL (?step=)
// so Back walks them, a summary rail with the choices so far, and the create on the last step.
//
// The standard pieces, all from the kit:
//   WizardPage + useWizardStep   steps, the summary rail, the sticky footer (Back · Next/Create)
//   Form                         wraps the step body: Enter goes on, and every field locks while
//                                the create is in flight or unknown
//   OutcomeBanner                the create's unknown-outcome banner on the last step: "This may have gone
//                                through" + Check again (reads back, never resends) + the kit's warned
//                                Stop tracking, bound to the attempt shown; Outcome for Created / failed
//   EmptyState size="compact" inside a step; a read that failed is an AnatomySection's failed state
// One accent at a time: Next on the first steps, Create on the last.
import {
  AnatomySection,
  Button,
  EmptyState,
  Facts,
  Form,
  Outcome,
  OutcomeBanner,
  RadioGroup,
  Section,
  Skeleton,
  TextButton,
  TextField,
  WizardPage,
  useStrings,
  useWizardStep,
} from '@kit';
import { useRef, useState } from 'react';
import { type Plan, usePlans, useCreate, useExisting } from './data';
import { createVerdict, formatPrice, nameProblem, newCreateKey } from './logic';
import strings from './strings.en.json';

export default function __PASCAL__Page() {
  const t = useStrings(strings);
  const plans = usePlans();
  const existing = useExisting();
  const create = useCreate();
  const steps = [
    { id: 'name', label: t('step.name') },
    { id: 'plan', label: t('step.plan') },
    { id: 'review', label: t('step.review') },
  ];
  const [name, setName] = useState('');
  const [planId, setPlanId] = useState<string | undefined>(undefined);
  const [tried, setTried] = useState(false);
  const options = plans.data ?? [];
  const plan = options.find((p) => p.id === planId) ?? options[0];
  const problem = nameProblem(name, existing.data ?? []);
  // The create a fresh read proved (Check again): an unknown create is done only through that proof, never because a
  // list happens to hold its name. `shownAttempt` is the attempt now shown: a read or a Stop asked for an older one does
  // nothing to a later send.
  const [proved, setProved] = useState<object | null>(null);
  const shownAttempt = useRef(create.variables);
  shownAttempt.current = create.variables;
  // What the last Check again of an attempt found, kept with the attempt it read for.
  const [result, setResult] = useState<{ of: object; kind: 'unread' | 'unknown' } | null>(null);
  // The Check again out now, kept with the attempt it reads for (a token per read: only the read that set it clears it).
  const [checking, setChecking] = useState<{ of: object; token: number } | null>(null);
  const reads = useRef(0);
  // The plan the create was sent with: Review and the summary show what was SENT, whatever the plans read does after.
  const [sentPlan, setSentPlan] = useState<Plan | undefined>(undefined);
  // Create first reads both lists again (validating): a name is checked only against a list read just now.
  const [validating, setValidating] = useState(false);
  const validatingRef = useRef(false);
  const answered = create.data?.outcome ?? (create.isError ? ('failed' as const) : undefined);
  const outcome = create.variables !== undefined && proved === create.variables ? ('done' as const) : answered;
  // Whether the attempt now shown is still unknown, read when a Stop tracking is confirmed (after its warning).
  const stillUnknown = useRef(false);
  stillUnknown.current = outcome === 'pending';
  // Once a create may have gone through (or did), the wizard is held: no step changes, no resend.
  const held = outcome === 'pending' || outcome === 'done' || create.isPending;
  const locked = held || validating;
  const sentRequest = held ? create.variables : undefined;
  const shownName = sentRequest ? sentRequest.name : name.trim();
  const shownPlan = sentRequest ? sentPlan : plan;
  // The furthest step the draft allows: a deep link past it (?step=review on an empty draft) opens there and the URL is
  // replaced, so typing a valid name never jumps ahead.
  const reachable = locked ? 2 : problem !== undefined ? 0 : !plan ? 1 : 2;
  // A deep link is judged only once both reads answered: a name list that failed decides nothing.
  const [asked, setStep] = useWizardStep(steps, { reachable, ready: plans.data !== undefined && existing.data !== undefined });
  // While Create is out or its outcome stands, the wizard stays on Review whatever the URL says (browser Back included),
  // and whatever the reads do: its outcome and Check again are always on screen. The body, the footer and submit all read
  // this one step.
  const current = locked ? steps.length - 1 : asked;

  const header = { title: t('title'), subtitle: t('subtitle') };
  // A held create skips every read state below: its Review is drawn from what was sent.
  if (!locked && (plans.isPending || existing.isPending)) {
    return (
      <WizardPage header={header} steps={steps} current={0}>
      <Skeleton variant="card" rows={3} />
      </WizardPage>
    );
  }
  // A read that failed is said before anything new is sent, even one that kept an older list: a name is never checked,
  // nor a plan offered, from a list the last read could not confirm. Its retry reads again.
  if (!locked && (plans.isError || existing.isError)) {
    const failed = plans.isError ? plans : existing;
    return (
      <WizardPage header={header} steps={steps} current={0}>
        <AnatomySection
          id="__ID__-read"
          title={plans.isError ? t('error.title') : t('error.namesTitle')}
          description={plans.isError ? t('error.body') : t('error.namesBody')}
          state={{ kind: 'failed', error: failed.error, onRetry: () => void failed.refetch(), busy: failed.isFetching }}
        />
      </WizardPage>
    );
  }

  const last = current === steps.length - 1;
  const next = () => {
    if (current === 0 && problem !== undefined) return setTried(true);
    if (current === 1 && !plan) return;
    setStep(current + 1);
  };
  const submit = async () => {
    if (!last || !plan || problem !== undefined || locked || validatingRef.current) return;
    validatingRef.current = true;
    setValidating(true);
    try {
      // Both lists are read again first; one that fails shows its failed state above (nothing is sent).
      const [freshPlans, freshNames] = await Promise.all([plans.refetch(), existing.refetch()]);
      if (freshPlans.isError || !freshPlans.data || freshNames.isError || !freshNames.data) return;
      const chosen = freshPlans.data.find((p) => p.id === plan.id);
      if (!chosen) return setStep(1);
      if (nameProblem(name, freshNames.data) !== undefined) {
        setTried(true);
        return setStep(0);
      }
      setProved(null);
      setResult(null);
      setSentPlan(chosen);
      create.mutate({ name: name.trim(), planId: chosen.id, createKey: newCreateKey() });
    } finally {
      validatingRef.current = false;
      setValidating(false);
    }
  };
  // Check again only READS the list (logic.ts createVerdict): done when it proves the create, and anything it cannot
  // tell keeps the outcome unknown. It never resends, and never lifts the lock. A read that failed proves nothing (its
  // data may be the cached list), and an answer that comes back after the attempt was stopped or replaced is dropped.
  const check = async () => {
    const v = create.variables;
    const id = create.data?.data?.id;
    if (!v) return;
    const token = ++reads.current;
    setChecking({ of: v, token });
    try {
      const fresh = await existing.refetch();
      if (shownAttempt.current !== v) return;
      if (fresh.isError || !fresh.data) return setResult({ of: v, kind: 'unread' });
      if (createVerdict(fresh.data, v.createKey, id) === 'done') setProved(v);
      else setResult({ of: v, kind: 'unknown' });
    } finally {
      setChecking((c) => (c?.token === token ? null : c));
    }
  };
  // Stop tracking (the banner's, after the kit's own warning) frees the attempt it was asked for, only while unknown.
  const stopShown = (v: object) => {
    // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
    if (shownAttempt.current === v && stillUnknown.current) create.reset();
  };
  const unknown = outcome === 'pending' ? create.variables : undefined;
  const found = unknown !== undefined && result?.of === unknown ? result.kind : undefined;

  return (
    <WizardPage
      header={header}
      steps={steps}
      current={current}
      onStep={locked ? undefined : setStep}
      summary={
        <Section title={t('summary.title')}>
          <Facts
            columns={1}
            items={[
              { label: t('summary.name'), value: shownName || t('summary.none') },
              { label: t('summary.plan'), value: current > 0 && shownPlan ? shownPlan.name : t('summary.none') },
              { label: t('summary.price'), value: current > 0 && shownPlan ? t('plan.price', { price: formatPrice(shownPlan.priceCents) }) : t('summary.none') },
            ]}
          />
        </Section>
      }
      footer={
        <>
          {current > 0 && (
            <Button icon="arrow-left" isDisabled={locked} onPress={() => setStep(current - 1)}>
              {t('back')}
            </Button>
          )}
          {last ? (
            <Button variant="primary" busy={create.isPending || validating} isDisabled={locked || !plan} onPress={() => void submit()}>
              {create.isPending ? t('creating') : t('create')}
            </Button>
          ) : (
            <Button variant="primary" iconEnd="arrow-right" isDisabled={current === 1 && !plan} onPress={next}>
              {t('next')}
            </Button>
          )}
        </>
      }
    >
      <Form onSubmit={last ? () => void submit() : next} busy={create.isPending || validating} outcome={outcome}>
        {current === 0 && (
          <TextField
            label={t('name.label')}
            description={t('name.help')}
            value={name}
            onChange={setName}
            errorMessage={tried && problem ? t(problem) : undefined}
            focusOnError
            reserveError
          />
        )}
        {current === 1 &&
          (options.length === 0 ? (
            <EmptyState size="compact" icon="warn" title={t('plan.empty')} action={<TextButton onPress={() => void plans.refetch()}>{t('plan.retry')}</TextButton>} />
          ) : (
            <RadioGroup
              label={t('plan.label')}
              variant="cards"
              options={options.map((p) => ({ value: p.id, label: p.name, description: t('plan.option', { detail: p.detail, price: formatPrice(p.priceCents) }) }))}
              value={plan?.id}
              onChange={setPlanId}
            />
          ))}
        {current === 2 && (
          <Section title={t('review.title')} description={t('review.body')}>
            {unknown ? (
              <OutcomeBanner
                kind="pending"
                attempt={unknown}
                known={t('check.known')}
                checkLine={t('check.line')}
                result={found === 'unknown' ? t('check.resultUnknown') : found === 'unread' ? t('check.resultUnread') : null}
                stopLine={t('stop.line')}
                onCheck={() => void check()}
                checking={checking !== null && checking.of === unknown}
                onDismiss={() => stopShown(unknown)}
              />
            ) : (
              <Outcome outcome={outcome} doneText={t('created')} variant="block" />
            )}
          </Section>
        )}
      </Form>
    </WizardPage>
  );
}
