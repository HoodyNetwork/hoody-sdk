// A provider's sign-in by device code, whole: one step for every provider that has one (`provider`), used by the
// provider setup (ChatGptSetup) and the AI page (GptStep). The code and the link live only while this step is open;
// leaving cancels this attempt's job (one followed from another attempt is left running) and reads the answer
// (signinLeave), and a cancel that races a finished sign-in reads the job's end before it says anything.
// The caller gives its words, and the setup its own frame for two of them; what is sent, and what counts as signed in, is
// decided here.
import { providers } from '@core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackButton } from '../controls/BackButton';
import { Button } from '../controls/Button';
import { RowNote } from '../data/Display';
import { Stack } from '../layouts/Stack';
import { EmptyState, ErrorState, OutcomeBanner } from '../states/States';
import { DeviceCode } from './SignInSteps';
import { showToast } from '../states/Toast';
import { leaveSignIn, type LeftWords } from './signinLeave';

type Outcome = providers.Outcome;
type St = 'starting' | 'waiting' | 'verifying' | 'busy' | 'ended' | 'unconfirmed' | 'failed' | 'expired' | 'signedout' | 'unused';

/** What the step says. `gpt.gives`: what the link to the sign-in page is for; `gpt.noLink`: in that link's place when the
 *  provider's address may not be shown. */
export type CodeStepKey =
  | 'gpt.starting' | 'gpt.verifying' | 'gpt.cancelling'
  | 'gpt.open' | 'gpt.gives' | 'gpt.noLink' | 'gpt.code' | 'gpt.waiting' | 'gpt.minutes' | 'gpt.restart' | 'gpt.cancel'
  | 'gpt.unconfirmedTitle' | 'gpt.unconfirmed'
  | 'gpt.failedTitle' | 'gpt.expired' | 'gpt.ended' | 'gpt.signedOut' | 'gpt.error' | 'gpt.again' | 'gpt.back';

export interface CodeStepProps {
  api: providers.ProvidersApi;
  env: providers.Env;
  /** The provider's id on the computer's agent. It stays the same while the step is open. */
  provider: string;
  /** The sign-in's own name (ChatGPT), as the toast after leaving says it. */
  name: string;
  /** The caller's words for this provider. */
  t: (key: CodeStepKey) => string;
  /** The words of that toast, when the caller has its own; asked when the step is left. */
  leftWords?: () => LeftWords;
  onSigned: () => void;
  /** The sign-in turned out finished after the step was left. */
  onSignedLate?: () => void;
  onBack: () => void;
  /** The agent's refusal of the start, in words. */
  refusedText?: (err: Outcome) => string | undefined;
  /** That refusal shows with its Details. Without it the step says it like any other end. */
  refusalDetails?: boolean;
  /** Why the job ended in an error, in the provider's words, where the agent names the reason (a code that ran out is said by
   *  `gpt.expired`). */
  endText?: (why: providers.JobError) => string | undefined;
  /** For a provider whose key may stand beside the sign-in and be used in its place: a finished sign-in is the one used from then on
   *  (core's takeWay), and this is said, with Check again, where that was not seen. */
  unusedText?: () => { title: string; body: string };
  /** The line while something runs, drawn another way than RowNote. */
  note?: (text: string) => ReactNode;
  /** What stands around "may have gone through" and its Back, in place of a close Stack. */
  frame?: (children: ReactNode) => ReactNode;
  /** A login found when neither the login before this attempt could be read nor the job said it completed: taken as this
   *  attempt's. Without it that stays "may have gone through". */
  takesUnread?: boolean;
}

/** Shows the sign-in code and reads the result until the sign-in settles or the person cancels. */
export function CodeStep({ api, env, provider, name, t, leftWords, onSigned, onSignedLate, onBack, refusedText, refusalDetails = false, endText, unusedText, note, frame, takesUnread = false }: CodeStepProps) {
  const [st, setSt] = useState<St>('starting');
  const [code, setCode] = useState<providers.DeviceCode>({ code: null, uri: null });
  const [msg, setMsg] = useState('');
  // The agent's refusal of the start: its words and Details show with the failed state.
  const [refusal, setRefusal] = useState<Outcome | null>(null);
  const job = useRef<string | null>(null);
  // The last code seen stays here after a wipe: the link filter still hides a link that carries it, and a later poll
  // cannot bring it back. It belongs to its job: another job's code is shown afresh.
  const seen = useRef<{ job: string | null; code: string | null; wiped: boolean }>({ job: null, code: null, wiped: false });
  const stop = useRef<providers.Stop>({ stopped: false });
  const live = useRef(true);
  // Whether a login was already stored before this attempt: then "signed in" proves nothing about it.
  const before = useRef<boolean | null>(null);

  // Whether this attempt is still the person's newest choice of a way: a key saved later keeps its place.
  const newest = useRef<() => boolean>(() => false);

  // Where a key may be used in its place: the sign-in is complete, and nothing was said yet of whether it is used. Left now, the
  // step has no job to cancel, and its leave looks after the rest.
  const unsaid = useRef(false);

  // Signed in by this attempt. Where a key may be used in its place, the sign-in is taken first.
  const signed = (on: () => boolean) => {
    if (!unusedText) return onSigned();
    unsaid.current = true;
    setSt('verifying');
    void providers.takeWay(api, provider, 'oauth', newest.current).then((used) => {
      if (!on()) return;
      unsaid.current = false;
      if (used) onSigned();
      else setSt('unused');
    });
  };

  // This attempt's job said it completed. Kept for the attempt: a login read that fails leaves it for Check again.
  const proved = useRef(false);
  // `jobDone`: the job said it completed. Without that (now or earlier in this attempt), only a login read as signed
  // out before the attempt and signed in now is new; an unknown start (the first read failed) proves nothing, unless the
  // caller takes it (`takesUnread`). Where a key may stand beside it (`unusedText`), a completed job is enough: the person signs in
  // again to leave that key, over a login that still holds. `on`: the caller's own fence, read again once the login is read.
  const finish = async (jobDone: boolean, on: () => boolean) => {
    job.current = null;
    if (jobDone) proved.current = true;
    unsaid.current = !!unusedText && proved.current;
    setSt('verifying');
    const r = await providers.signedInTo(api, provider);
    if (!on() || r.state === 'stale') return;
    unsaid.current = false;
    const fresh = before.current === false || (before.current === null && (proved.current || takesUnread)) || (!!unusedText && proved.current);
    if (r.state === 'signed_in' && !fresh) setSt('unconfirmed');
    else if (r.state === 'signed_in') signed(on);
    else setSt(r.state === 'signed_out' ? 'signedout' : 'unconfirmed');
  };

  // One attempt is one Idempotency-Key: a start run again under the same attempt (the dev build mounts twice) replays
  // the same job, where a new key would meet that job as a sign-in already in progress. Only "start again" mints a key.
  const plan = useRef<providers.Plan | null>(null);
  // Each start and each leave bumps it: an older start reads it after every wait and stops there.
  const gen = useRef(0);
  // The job is another attempt's (the agent named it when refusing a second sign-in): followed, never stopped on leaving.
  const [adopted, setAdopted] = useState(false);
  const followed = useRef(false);
  // The person is having the job cancelled (Cancel, or Start again): how it ended, not read by the step yet.
  const ending = useRef<ReturnType<typeof endOf> | null>(null);
  const follow = (v: boolean) => {
    followed.current = v;
    setAdopted(v);
  };

  const start = async (fresh = false) => {
    const g = ++gen.current;
    const on = () => live.current && g === gen.current;
    stop.current = { stopped: false };
    proved.current = false;
    unsaid.current = false;
    ending.current = null;
    if (unusedText) newest.current = providers.claimWay();
    follow(false);
    setSt('starting');
    setCode({ code: null, uri: null });
    setRefusal(null);
    const b = await providers.signedInTo(api, provider);
    if (!on() || b.state === 'stale') return;
    before.current = b.state === 'signed_in' ? true : b.state === 'signed_out' ? false : null;
    if (fresh || !plan.current) plan.current = { idem: env.newKey(), another: false, replay: false };
    else plan.current.replay = false;
    const r = await providers.deviceStart(api, provider, plan.current, on);
    // Left while starting: the job this start made is cancelled too (one already in progress is not ours to stop). A
    // start run again under the same attempt replays the same job, so a superseded start leaves it to that one.
    if (!live.current && r.state === 'job') void providers.deviceCancel(api, provider, r.job);
    if (!on() || r.state === 'stale') return;
    if (r.state === 'failed') {
      setMsg(refusedText?.(r.err) ?? '');
      setRefusal(r.err);
      return setSt('failed');
    }
    if (r.state === 'not_confirmed') return setSt('unconfirmed');
    const j = r.job;
    job.current = j;
    if (r.state === 'job') {
      seen.current = { job: j, code: r.code.code, wiped: false };
      setCode(r.code);
    } else {
      if (seen.current.job !== j) seen.current = { job: j, code: null, wiped: false };
      follow(true);
    }
    return watch(j, on);
  };

  // Follows the job until it ends. `on` is the start's (or the check's) own: false once a newer step or a leave came.
  const watch = async (j: string, on: () => boolean) => {
    setSt('waiting');
    const p = await providers.devicePoll(api, env, provider, j, (c) => {
      if (c.code && !seen.current.wiped) seen.current.code = c.code;
      setCode((x) => ({ code: seen.current.wiped ? null : (c.code ?? x.code), uri: c.uri ?? x.uri }));
    }, stop.current);
    if (!on()) return;
    if (p.state === 'complete') return void finish(true, on);
    if (p.state === 'stopped' || p.state === 'stale') return;
    job.current = null;
    // The job ending may be a finished sign-in (done in another tab): read the login before showing an end.
    // Only a login new since the start is a sign-in, and only a login read as signed out is the end; an unreadable
    // login, or one stored when the attempt began or whose start was never read, may have gone through.
    if (p.state === 'expired' || p.state === 'gone') {
      const r = await providers.signedInTo(api, provider);
      if (!on() || r.state === 'stale') return;
      if (r.state === 'signed_in' && before.current === false) return signed(on);
      if (r.state !== 'signed_out') return setSt('unconfirmed');
    }
    setSt(p.state === 'expired' || p.why === 'code_expired' ? 'expired' : p.state === 'gone' || p.state === 'cancelled' ? 'ended' : 'failed');
    if (p.state === 'error') setMsg((p.why && endText?.(p.why)) ?? t('gpt.error'));
  };

  useEffect(() => {
    live.current = true;
    // The scope (account, realm, computer) this step runs in: what its leave says belongs to it.
    const sc = providers.stepScope();
    void start();
    const stopRef = stop;
    const jobRef = job;
    const genRef = gen;
    const followedRef = followed;
    const newestRef = newest;
    const unsaidRef = unsaid;
    const endingRef = ending;
    return () => {
      live.current = false;
      genRef.current++;
      stopRef.current.stopped = true;
      stopRef.current.wake?.();
      // Leaving cancels this attempt's job and reads the answer (signinLeave); nothing here is kept. A followed job is
      // another attempt's, unless the person is just having it cancelled here: then its answer is read as of an own one.
      const j = jobRef.current;
      const mine = newestRef.current;
      // Finished after all: used from now on unless the person chose again since; where it is not seen in use, a toast says so.
      const late = () => void providers.takeWay(api, provider, 'oauth', mine).then((used) => {
        if (!providers.stepScopeLive(sc)) return;
        onSignedLate?.();
        const said = used ? undefined : unusedText?.();
        if (said) showToast({ tone: 'warn', title: said.title, body: said.body });
      });
      // A cancel already sent by the person is read to its end first; only where that is not known it is sent once more.
      const asked = endingRef.current;
      const end = async () => {
        const state = asked ? await asked : 'not_confirmed';
        return state === 'not_confirmed' ? providers.deviceCancel(api, provider, j!) : { state };
      };
      if (j && (!followedRef.current || asked)) void leaveSignIn(sc, name, end, () => providers.jobEnd(api, provider, j), { words: leftWords?.(), onSigned: unusedText ? late : onSignedLate });
      else if (unsaidRef.current) late();
      jobRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cancels the job and says how it ended; a lost cancel answer reads the job's own end.
  const endOf = async (j: string): Promise<'cancelled' | 'complete' | 'not_confirmed' | 'stale'> => {
    const r = await providers.deviceCancel(api, provider, j);
    if (r.state !== 'not_confirmed') return r.state;
    const end = await providers.jobEnd(api, provider, j);
    return end.state === 'signed_out' ? 'cancelled' : end.state === 'pending' ? 'not_confirmed' : end.state;
  };

  // Cancels the job, then `then` once it saved nothing. A sign-in that won the race is kept; an end still unknown is
  // "not confirmed" (Check again), never a new step. Left meanwhile: the leave reads the same answer (`ending`).
  const endJob = async (j: string, then: () => void) => {
    const g = ++gen.current;
    const on = () => live.current && g === gen.current;
    const asked = endOf(j);
    ending.current = asked;
    setSt('busy');
    const state = await asked;
    if (!on() || state === 'stale') return;
    ending.current = null;
    if (state === 'complete') return void finish(true, on);
    if (state === 'not_confirmed') return setSt('unconfirmed');
    job.current = null;
    then();
  };

  const halt = () => {
    stop.current.stopped = true;
    stop.current.wake?.();
  };

  const cancel = () => {
    const j = job.current;
    halt();
    if (!j) return onBack();
    void endJob(j, onBack);
  };

  // The followed job is cancelled, then a new attempt starts under a new key.
  const restart = () => {
    const j = job.current;
    halt();
    if (!j) return void start(true);
    void endJob(j, () => void start(true));
  };

  // "Check again": a job still held (its cancel or end never confirmed) is read, never dropped (checkHeldJob); without
  // one, the stored sign-in decides. Every Check supersedes older work, its login read included.
  const check = () => {
    const j = job.current;
    const g = ++gen.current;
    const on = () => live.current && g === gen.current;
    if (!j) return void finish(false, on);
    setSt('verifying');
    void providers.checkHeldJob(api, provider, j, on, {
      complete: () => void finish(true, on),
      ended: () => void finish(false, on),
      pending: () => {
        stop.current = { stopped: false };
        void watch(j, on);
      },
      unknown: () => setSt('unconfirmed'),
    });
  };

  const link = code.uri ? providers.linkFor(provider, code.uri, code.code ?? seen.current.code) : null;
  if (st === 'starting' || st === 'verifying' || st === 'busy') {
    const line = t(st === 'verifying' ? 'gpt.verifying' : st === 'busy' ? 'gpt.cancelling' : 'gpt.starting');
    return note ? note(line) : <RowNote>{line}</RowNote>;
  }
  if (st === 'waiting') {
    const more = (
      <>
        {adopted && <Button variant="secondary" onPress={restart}>{t('gpt.restart')}</Button>}
        <Button variant="ghost" onPress={cancel}>{t('gpt.cancel')}</Button>
      </>
    );
    return (
      <DeviceCode link={link} open={t('gpt.open')} gives={t('gpt.gives')} code={code.code} label={t('gpt.code')} more={more} noLink={!link && code.uri ? t('gpt.noLink') : null}
        quiet={`${t('gpt.waiting')} · ${t('gpt.minutes')}`}
        onWipe={() => {
          seen.current.wiped = true;
          setCode((x) => ({ ...x, code: null }));
        }} />
    );
  }
  if (st === 'unconfirmed' || st === 'unused') {
    const unused = st === 'unused' ? unusedText?.() : undefined;
    const parts = (
      <>
        <OutcomeBanner kind="pending" title={unused?.title ?? t('gpt.unconfirmedTitle')} body={unused?.body ?? t('gpt.unconfirmed')} onCheck={unused ? () => { const g = ++gen.current; signed(() => live.current && g === gen.current); } : check} />
        <BackButton onPress={onBack}>{t('gpt.back')}</BackButton>
      </>
    );
    return frame ? frame(parts) : <Stack gap={3}>{parts}</Stack>;
  }
  const back = (
    <Button variant="ghost" onPress={onBack}>
      {t('gpt.back')}
    </Button>
  );
  if (st === 'failed' && refusal && refusalDetails) {
    // The body is the caller's own mapping of this rejection (refusedText, from its code and status) when given, else
    // ErrorState's mapped sentence: never two mappings side by side.
    // Details carries every fact; facts that say pending override both (ErrorState).
    return <ErrorState size="sm" title={t('gpt.failedTitle')} body={msg || undefined} error={refusal} onRetry={() => void start(true)} secondary={back} pendingSecondary={back} />;
  }
  const body = st === 'expired' ? t('gpt.expired') : st === 'ended' ? t('gpt.ended') : st === 'signedout' ? t('gpt.signedOut') : msg || t('gpt.error');
  // noDetails: no rejection exists here (the job ended, the code ran out, or the poll answered an error state), or the
  // caller says the refused start in its own words alone (no `refusalDetails`)
  return (
    <EmptyState
      size="sm"
      icon="warn"
      title={t('gpt.failedTitle')}
      body={body}
      action={
        <Button variant="primary" onPress={() => void start(true)}>
          {t('gpt.again')}
        </Button>
      }
      secondary={back}
    />
  );
}
