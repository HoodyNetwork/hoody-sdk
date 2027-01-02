// ProviderSetup: connect one AI provider in place, over core's provider flows (the same flows and truth rules
// the AI page uses). Two ways, both on the computer's agent:
//   - API key: the agent checks it; the key lives only in this step's state, is never prefilled, is cleared the
//     moment it is sent and dropped when the step closes. A lost answer is read back by fingerprint (2, 8, 25 s);
//     "not confirmed" is never "not saved"; Check again only reads, "Type the key again" starts over.
//   - Every key save is core's hold on the provider's credential on the computer (`at`; core/providers/keySave.ts), the
//     lock the AI page's own key saves and its key and endpoint removals take: while one may still land, nothing else
//     changing that credential is sent. The hold is taken before the key leaves (refused: nothing is sent and the
//     typed key stays); it goes when the answer is known, on a Check again that proves the key, or when the person
//     stops tracking the save. An unknown save the step leaves stays held: the AI page shows it with Check again.
//   - ChatGPT sign-in by device code (OpenAI, when the agent offers it), over CodeStep: the code and the link live only while the
//     step is open; leaving cancels this attempt's job (one followed from another attempt is left running) and reads
//     the answer (signinLeave: an end still unknown leaves the unknown toast), and a cancel that races a finished
//     sign-in reads the job's end before it says anything. A login stored before the attempt proves nothing about this one.
//   - Grok's sign-in (xAI, when the agent lists `signin` for it): the same CodeStep, begun by its own button, under the line that
//     says who decides which plans work.
//   - OpenRouter's own sign-in (when the agent lists `signin` for it): OpenRouterSetup, the same rules.
//   - A custom endpoint's key (`endpoint`) goes only with the definition revision the step read when it opened,
//     and only while the step's attempt and the context it opened in hold (endpointRev.tsx).
//   - The Claude plan (Anthropic, when the caller says the computer's agent lists Claude Code: `plan`): "Use your Claude
//     plan" beside "Use an API key", in the AI page's connect drawer's words. The plan is Claude Code's own sign-in, set
//     up on the AI page, so this way sends nothing and holds nothing: it says where a Claude plan works and offers the
//     caller's way there (the plan's `go` callback: the connect drawer at Anthropic's plan step), or names the place when the caller has
//     none. `plan.use` is the caller's: 'here' when its list takes Claude Code's models (the step opens on the plan),
//     'elsewhere' when it does not (the step opens on the key, the way that works in that list).
// Creating a custom endpoint happens on the AI page: callers link there.
import { providers } from '@core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../controls/Button';
import { Form, FormFooter, RadioGroup, SecretInput } from '../forms/more';
import { useOutcome, usePendingToast } from '../forms/Outcome';
import type { OutcomeLike } from '../outcome';
import { Stack, Row } from '../layouts/Stack';
import { Notice } from '../states/Band';
import { showToast } from '../states/Toast';
import { CodeStep, type CodeStepKey } from './CodeStep';
import { EndpointRevNote, useEndpointRev } from './endpointRev';
import { grokEnd, grokStep, grokUnused, grokWords } from './grok';
import grokStrings from './Grok.strings.en.json';
import { ConfirmDialog } from '../overlays/Dialog';
import { OpenRouterSetup } from './OpenRouterSetup';
import { PLAN_PROVIDER } from './modelViews';
import { accountOption, MembershipAction, type Member, type Memberships } from './Memberships';
import mcStrings from './ModelChooser.strings.en.json';
import { useStrings } from '../strings';
import strings from './ProviderSetup.strings.en.json';
import s from './ProviderSetup.module.css';

type Api = providers.ProvidersApi;
type Env = providers.Env;
type Outcome = providers.Outcome;
type Ui = OutcomeLike & { message?: string };
type SaveResult = providers.KeySaveResult;

const SAVED: ReadonlySet<providers.KeyState> = new Set(['valid', 'inconclusive', 'untested', 'saved']);
const NOT_SAVED: ReadonlySet<providers.KeyState> = new Set(['refused', 'failed', 'def_changed', 'not_sent']);
/** Refused before the key left (another change of this credential is held, or the hold could not be kept): nothing sent. */
const notHeld = (r: SaveResult): r is { state: 'held' } | { state: 'not_held' } => r.state === 'held' || r.state === 'not_held';

export type Connected = { how: 'valid' | 'inconclusive' | 'untested' | 'saved' | 'signin' };

/** The Claude plan beside Anthropic's key (see the header). */
export interface PlanWay {
  /** 'here': this list takes Claude Code's models. 'helpers': a Bot's own model does not, its helpers can run in Claude Code
   *  (the Bot's settings, Helpers). 'elsewhere': the plan works only for chats that Claude Code runs. */
  use: 'here' | 'helpers' | 'elsewhere';
  /** Open the plan's setup (the AI page's connect drawer at Anthropic's plan step); null when the caller has no way there. */
  go: (() => void) | null;
  /** The caller is saving: `go` waits. */
  locked?: boolean;
}

export interface ProviderSetupProps {
  /** Account sign-in choices for this provider. */
  membership?: { member: Member; accounts: Memberships; locked?: boolean };
  /** Provider operations for this computer. */
  api: Api;
  /** Context for the provider sign-in. */
  env: Env;
  /** Stable identifier of the provider. */
  providerId: string;
  /** Display name of the provider. */
  providerLabel: string;
  /** The computer's name, for "Stored on … only". */
  computer?: string;
  /** The agent offers ChatGPT sign-in by device code (OpenAI only). */
  device?: boolean;
  /** A completed attempt can still need setup. Do not automatically launch another device job. */
  retryingSetup?: boolean;
  /** The agent lists `signin` in this provider's `status.methods`: its own sign-in is offered (openrouter and xai only). */
  signin?: boolean;
  /** A custom endpoint: the step reads its definition revision and sends the key only with it. */
  endpoint?: boolean;
  /** What the field says about this provider's key (`providers.keyNote`): OpenCode's two plans, or which CoralBricks entry it belongs to. */
  keyNote?: providers.KeyNote;
  /** The computer's agent lists Claude Code: "Use your Claude plan" is offered beside the key (anthropic only). */
  plan?: PlanWay;
  /** The computer `api` sends to (its project and container id): a key save is held on the provider's credential there.
   *  Required, so no caller forgets it; `null` (no computer known) sends no key (nothing could be held), a sign-in does
   *  not need it. */
  at: providers.CredentialAt | null;
  /** The caller's words for a refusal; the kit's generic sentence otherwise. */
  failedText?: (err: Outcome) => string;
  /** Connected, from an answer or a read-back. The caller re-reads the catalogue. */
  onConnected: (r: Connected) => void;
  /** Leave the step (a cancelled sign-in, or Back). */
  onBack?: () => void;
  /** Told whether the key step's send is in flight or its outcome is unknown ("may have been saved"), and false when
   *  the key step goes. While it is true the caller keeps this step: no Back, and the same kind of setup. */
  onLock?: (locked: boolean) => void;
}

/** One ProviderSetup is one provider's step: a caller that changes `providerId` gives it a new `key` (a remount), so a
 *  key typed or sent for one provider never stays under another. */
export function ProviderSetup(p: ProviderSetupProps) {
  const t = useStrings(strings);
  // A sign-in is offered only where the agent says it can run one: ChatGPT for openai (device), OpenRouter's own for
  // openrouter and Grok's for xai (`signin` listed). Every other provider, or an agent that lists neither, gets the key alone.
  const gpt = p.device === true && p.providerId === 'openai';
  const grok = p.signin === true && p.providerId === providers.XAI;
  const tg = useStrings(grokStrings);
  const or = p.signin === true && p.providerId === 'openrouter';
  // The Claude plan, Anthropic's second way: offered only where the caller says the agent lists Claude Code.
  const tm = useStrings(mcStrings);
  const membership = p.membership;
  const cc = p.plan && p.providerId === PLAN_PROVIDER ? p.plan : null;
  // `how` keeps its first value: when the version read lands late and a sign-in appears, a person already on the key
  // stays there, with the choice shown above it. The plan is the first choice only where the caller's list can use it.
  const [how, setHow] = useState<'sign' | 'key'>((gpt && !p.retryingSetup) || grok || or || cc?.use === 'here' ? 'sign' : 'key');
  const choice = gpt || grok || or || cc !== null || membership !== undefined;
  // Without a sign-in the key step shows, and it stays the choice when the sign-in comes back: whatever was typed or
  // sent there stays in place.
  if (!choice && how !== 'key') setHow('key');
  const here = p.computer || t('ps.thisComputer');
  // The key step's send is in flight or its outcome is unknown: the choice waits, since leaving the key step would
  // drop that answer.
  const [keyLocked, setKeyLocked] = useState(false);
  // One tree whether or not a sign-in is offered, so KeySetup keeps its place when `device`/`signin` arrive: a remount
  // would drop the typed key and the answer of a save in flight.
  return (
    <div className={s.stack}>
      {choice && (
        <RadioGroup
          variant="cards"
          columns={2}
          aria-label={cc ? t('ps.how.planQ', { computer: here }) : t('ps.how', { provider: p.providerLabel })}
          value={how}
          onChange={setHow}
          isDisabled={keyLocked}
          options={[
            membership
              ? { ...accountOption(tm, membership.member, membership.accounts), value: 'sign' as const }
              : cc
              ? { value: 'sign' as const, icon: 'claude' as const, label: t('ps.how.plan'), description: t('ps.how.planHint', { computer: here }) }
              : gpt
                ? { value: 'sign' as const, icon: 'openai' as const, label: tm('mc.account.chatgpt'), description: t('ps.how.gpt') }
              : grok
                ? { value: 'sign' as const, label: tg('sign'), description: tg('plan') }
                : { value: 'sign' as const, label: t('ps.how.or'), description: t('ps.how.orHint') },
            { value: 'key' as const, label: t('ps.how.key'), description: t(cc || membership || grok ? 'ps.how.keyHintPlan' : gpt ? 'ps.how.keyHint' : 'ps.how.keyHintOr') },
          ]}
        />
      )}
      <div className={choice ? s.detail : undefined}>
        {how === 'key' ? (
          <KeySetup
            key="key"
            {...p}
            onLock={(l) => {
              setKeyLocked(l);
              p.onLock?.(l);
            }}
          />
        ) : membership ? (
          <MembershipAction {...membership} />
        ) : cc ? (
          <ClaudePlanWay plan={cc} computer={here} />
        ) : gpt ? (
          <ChatGptSetup {...p} onBack={() => setHow('key')} />
        ) : grok ? (
          <GrokSetup {...p} />
        ) : (
          <OpenRouterSetup api={p.api} env={p.env} failedText={p.failedText} onSigned={() => p.onConnected({ how: 'signin' })} onBack={() => setHow('key')} />
        )}
      </div>
    </div>
  );
}

/**
 * "Use your Claude plan" in a model chooser: where the plan works, and the way to its setup. It reads and sends nothing
 * (Claude Code's state, install and sign-in are the AI page's), so there is no outcome to hold and nothing to cancel on
 * leaving. Without a way there (`go` null) it names the place instead of drawing a button that could not go.
 */
function ClaudePlanWay({ plan, computer }: { plan: PlanWay; computer: string }) {
  const t = useStrings(strings);
  // One sentence that stays (a Notice: it is no state that comes and goes): where the plan works, then the place of its
  // setup when there is no way there, then the way that works for this list.
  const words = [t(plan.use === 'here' ? 'plan.here' : plan.use === 'helpers' ? 'plan.helpers' : 'plan.elsewhere', { computer }), plan.go ? null : t('plan.where'), plan.use === 'here' ? null : t('plan.keyHere')];
  return (
    <Stack gap={3}>
      <Notice>{words.filter((w) => w !== null).join(' ')}</Notice>
      {plan.go && (
        <Row>
          <Button variant={plan.use === 'here' ? 'primary' : 'secondary'} isDisabled={plan.locked === true} onPress={plan.go}>
            {t('plan.go')}
          </Button>
        </Row>
      )}
    </Stack>
  );
}

function failedUi(err: Outcome, text: string): Ui {
  return { kind: err.kind === 'pending' || err.code === 'READ_BACK_FIRST' ? 'pending' : err.kind === 'not_sent' ? 'not_sent' : 'failed', code: err.code, message: text };
}

export function KeySetup({ api, env, providerId, providerLabel, computer, endpoint = false, keyNote, at, failedText, onConnected, onLock }: ProviderSetupProps) {
  const t = useStrings(strings);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Ui | null>(null);
  const [field, setField] = useState<string | undefined>();
  const [checking, setChecking] = useState(false);
  // "Stop tracking this save" asks first, for the save shown when it was pressed (its number): a newer save closes it.
  const [askStop, setAskStop] = useState<number | null>(null);
  // The send in flight, one object per send: if the step goes before it answers, its outcome is unknown, never
  // failed or dropped.
  const [inFlight, setInFlight] = useState<OutcomeLike | null>(null);
  const live = useRef(true);
  const ep = useEndpointRev(api, providerId, endpoint);
  // Each send is a save attempt; "Type the key again" and the next send end the earlier one. `sent` keeps the last
  // send's number and its endpoint guard (an endpoint's revision attempt and computer; a built-in has none): its
  // answer, and a later Check again, change this step only while both hold, so an older check can never complete,
  // fail or clear a newer save. `held` is its hold while the answer is unknown: Check again reads that one only.
  const saves = useRef(0);
  const checks = useRef(0);
  const sent = useRef<{ n: number; guard: () => boolean; scope: providers.StepScope | null; held: providers.HeldKeySave | null }>({ n: 0, guard: () => true, scope: null, held: null });
  // The last send's answer. A step that goes while its send is in flight (the drawer holds its own close, not a scope
  // change, a parent reset or an unmount) leaves a toast that follows it: its Check again reads this answer, then the
  // save's hold. A send the step left before the PUT sends nothing and answers "ended", which stays unknown here.
  const flight = useRef<{ p: Promise<SaveResult>; scope: providers.StepScope } | null>(null);
  // The save this step stopped tracking while core lets its hold go: the next save waits for that.
  const dropping = useRef<Promise<boolean> | null>(null);
  // A send's env: while the step is up, the step's own env.alive() holds it too; once the step went, only the scope the
  // send began in (account, realm, computer) does. The step's env dies with the step (a chooser's step reset or
  // unmount), the unknown it leaves does not: its answer and its Check again still read while that scope holds.
  const scopedEnv = (sc: providers.StepScope | null): Env => (sc ? { ...env, alive: () => providers.stepScopeLive(sc) && (!live.current || env.alive()) } : env);
  const owns = (x: { n: number; guard: () => boolean }) => saves.current === x.n && x.guard();
  // The last send's scope watch: a change undone before anything asks (another computer and back) still ends it. It
  // stops at the scope's end, at the next send, when the step goes with nothing unknown left (no send in flight, no
  // "may have been saved"), and when the step's leave toast settles after the step went.
  const unwatch = useRef<() => void>(() => {});
  const unknown = useRef(false);
  unknown.current = !!inFlight || out?.kind === 'pending';
  const ready = !endpoint || ep.state.s === 'ok';
  const locked = busy || out?.kind === 'pending';
  // The latest onLock, told on every change of `locked` and once more (false) when the step goes.
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;
  useLayoutEffect(() => {
    onLockRef.current?.(locked);
  }, [locked]);
  useLayoutEffect(() => () => onLockRef.current?.(false), []);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (!unknown.current) unwatch.current();
    };
  }, []);

  const checkFlight = async (): Promise<boolean> => {
    const f = flight.current;
    if (!f) return false;
    const r = await f.p;
    if (!providers.stepScopeLive(f.scope)) return false;
    if (notHeld(r) || NOT_SAVED.has(r.state)) return false;
    if (SAVED.has(r.state)) return true;
    // Not confirmed, ended or stale: the save's hold (none: its answer was known, or the key never left) is read back
    // once by the fingerprint this tab kept, in the send's scope, and goes on proof.
    return settledAfterLeft(r.held ? await providers.checkKeySave(api, scopedEnv(f.scope), providerId, r.held) : 'not_confirmed');
  };
  // A check of a step that is gone: whether the key is saved; saved but not in use is said where the person is now.
  const settledAfterLeft = (r: Awaited<ReturnType<typeof providers.checkKeySave>>): boolean => {
    if (r === 'unused') showToast({ tone: 'warn', title: grokWords('keyUnused') });
    return r === 'saved' || r === 'unused';
  };
  // The step's one leave toast: the send in flight, else the footer's "may have been saved" (the footer's own toast is
  // off), so a scope's end retires whichever the step left.
  const footerOut = useOutcome(out ?? undefined);
  const leave = inFlight ?? (footerOut?.kind === 'pending' ? footerOut : null);
  const leaveCheck = async (): Promise<boolean> => {
    const proved = await (inFlight ? checkFlight() : again());
    if (proved && !live.current) unwatch.current();
    return proved;
  };
  const leftFlight = usePendingToast(leave, leaveCheck);
  // A toast the step left that settled: nothing is left for the send's watch.
  const settledLeft = () => {
    leftFlight();
    if (!live.current) unwatch.current();
  };
  // A save refused before the key left: another change of this credential is held, or the hold could not be kept.
  const notSentWords = (r: { state: 'held' } | { state: 'not_held' }) => (r.state === 'held' ? t('key.held', { provider: providerLabel }) : t('key.notHeld'));

  // The answer of a send the step left: a proved save closes its toast, a definite refusal (or a save refused before the
  // key left) replaces it with the refusal; anything else (not confirmed, ended, stale) leaves the unknown toast and its
  // Check again. A scope that ended has closed that toast already (the send's watch), so its answer changes nothing.
  const afterLeft = (r: SaveResult, sc: providers.StepScope) => {
    if (!providers.stepScopeLive(sc)) return;
    if (!notHeld(r) && SAVED.has(r.state)) {
      settledLeft();
      if (r.unused) settledAfterLeft('unused');
    } else if (notHeld(r) || NOT_SAVED.has(r.state)) {
      settledLeft();
      // The step is gone, so the fix is in the body: a kit step has no way back to where it was set up (Toast.calls KNOWN).
      showToast({
        tone: 'error',
        title: t(r.state === 'refused' ? 'key.leftRefused' : 'key.leftFailed', { provider: providerLabel }),
        body: notHeld(r) ? notSentWords(r) : t('key.leftBody', { provider: providerLabel }),
      });
    }
  };

  const apply = (r: providers.KeyResult) => {
    if (!live.current) return;
    // Saved, but not seen in use: never said as done.
    if (r.unused) return setOut({ kind: 'failed', message: grokWords('keyUnused') });
    if (r.state === 'valid'|| r.state === 'inconclusive' || r.state === 'untested' || r.state === 'saved') return onConnected({ how: r.state });
    if (r.state === 'stale' || r.state === 'ended') return;
    if (endpoint && (r.state === 'def_changed' || r.state === 'not_sent')) return r.state === 'def_changed' ? ep.changed() : ep.read();
    if (r.state === 'refused') {
      setField(t('key.refused', { provider: providerLabel }));
      setOut({ kind: 'failed', message: t('key.refusedTitle') });
    } else if (r.state === 'def_changed') setOut({ kind: 'failed', message: t('key.changed') });
    else if (r.state === 'not_confirmed') setOut({ kind: 'pending', message: t('key.notConfirmed') });
    else if (r.err) setOut(failedUi(r.err, failedText?.(r.err) ?? t('key.failed')));
  };

  const submit = async () => {
    if (!key.trim() || busy) return;
    // An endpoint without its revision sends nothing, and the typed key stays.
    const rev = ep.state.s === 'ok' ? ep.state.rev : null;
    if (endpoint && rev === null) return;
    const scope = providers.stepScope();
    unwatch.current();
    // The send belongs to the scope it began in. Its end (another account, realm or computer, even one switched back)
    // retires the step's leave toast, as an account or realm switch closes any leave toast, and drops the step's own
    // unknown line; every answer path then asks the send's guard, which holds only while the scope does.
    unwatch.current = providers.watchStepScope(scope, () => {
      unwatch.current = () => {};
      leftFlight();
      if (!live.current) return;
      setInFlight(null);
      setOut(null);
    });
    const attempt = endpoint ? ep.guard() : () => true;
    const mine = { n: ++saves.current, guard: () => attempt() && providers.stepScopeLive(scope), scope, held: null as providers.HeldKeySave | null };
    sent.current = mine;
    const guard = () => owns(mine);
    const k = key.trim();
    setBusy(true);
    setInFlight({ kind: 'pending' });
    setOut(null);
    setField(undefined);
    const se = scopedEnv(scope);
    const p = (async () => {
      // A save this step stopped tracking goes first: until core let it go, it would refuse this one.
      if (dropping.current) await dropping.current;
      // Core holds the save before the key leaves (refused: nothing is sent and the typed key stays). Sent only while the
      // step is up; the answer of a PUT that went out is this send's even after the step went.
      return providers.holdKeySave(api, se, at, providerId, (a) => {
        if (live.current) setKey('');
        return endpoint
          ? providers.saveEndpointKey(a, se, providerId, k, rev, () => live.current && guard(), () => !live.current || guard())
          : providers.saveKey(a, se, providerId, k, null, () => live.current);
      });
    })();
    flight.current = { p, scope };
    const r = await p;
    if (!notHeld(r)) mine.held = r.held ?? null;
    if (!live.current) return afterLeft(r, scope);
    if (saves.current !== mine.n) return;
    // Answered here: no leave toast for this send, even when the step goes in the same commit (a connected key).
    leftFlight();
    setInFlight(null);
    setBusy(false);
    // An answer for an attempt the step moved on from (a new read, another computer) is not this step's outcome.
    if (!guard()) return;
    if (notHeld(r)) return setOut({ kind: 'not_sent', message: notSentWords(r) });
    apply(r);
  };

  const again = async (): Promise<boolean> => {
    const mine = sent.current;
    const c = ++checks.current;
    if (live.current) setChecking(true);
    // Once the step went (its footer's leave toast runs this), only the send's scope holds the read. The send's own
    // hold is read back once by the fingerprint this tab kept, and goes on proof.
    const reads = () => (mine.scope ? providers.stepScopeLive(mine.scope) : true) && (!live.current || owns(mine));
    const r = mine.held ? await providers.checkKeySave(api, scopedEnv(mine.scope), providerId, mine.held, reads) : 'not_confirmed';
    // The step went (its leave toast runs this Check again): the read alone answers, nothing here changes.
    if (!live.current) return settledAfterLeft(r);
    if (checks.current === c) setChecking(false);
    // A newer save (or Type the key again) took over: this check is not its outcome and changes nothing.
    if (saves.current !== mine.n) return false;
    if (!mine.guard()) {
      reset();
      return false;
    }
    if (r === 'saved' || r === 'unused') {
      apply({ state: 'saved', ...(r === 'unused' ? { unused: true } : {}) });
      return true;
    }
    // No read can tell (the same key was stored before, or what was stored could not be read): the line says so.
    setOut({ kind: 'pending', message: t(r === 'unproved' ? 'key.saveUnproved' : 'key.stillNot') });
    return false;
  };

  // The step leaves its unknown save (the scope it began in ended): the hold stays core's.
  const reset = () => {
    saves.current++;
    setOut(null);
  };
  // "Stop tracking this save", the person's own (its hint says when): the step takes a new key at once, and core lets the
  // hold go meanwhile. The next save waits for that; refused, that save is refused too and says so.
  const typeAgain = () => {
    const h = sent.current.held;
    reset();
    if (!h) return;
    const done = providers.stopKeySave(h);
    dropping.current = done;
    void done.finally(() => {
      if (dropping.current === done) dropping.current = null;
    });
  };

  return (
    <Form onSubmit={() => void submit()}>
      <div className={s.stack}>
        <SecretInput
          label={t('key.label', { provider: providerLabel })}
          description={(keyNote === 'go' ? t('key.goShared') + ' ' : keyNote === 'coralPlan' ? t('key.coralPlan') + ' ' : keyNote === 'coralUse' ? t('key.coralUse') + ' ' : '') + t('key.stored', { computer: computer || t('ps.thisComputer') })}
          value={key}
          onChange={setKey}
          isDisabled={locked}
          errorMessage={field}
          isRequired
          reveal={false}
          focusOnError
        />
        {out?.kind === 'pending' && (
          <>
            <p className={s.muted}>{t('key.pendingHint')}</p>
            <Button variant="secondary" size="sm" onPress={() => setAskStop(saves.current)}>
              {t('key.typeAgain')}
            </Button>
          </>
        )}
        <ConfirmDialog
          overlayId="kit-key-save-retype"
          isOpen={askStop !== null && askStop === saves.current && out?.kind === 'pending'}
          onOpenChange={(o) => !o && setAskStop(null)}
          title={t('key.typeAgainTitle')}
          body={t('key.stopWarn')}
          confirmLabel={t('key.typeAgainGo')}
          onConfirm={() => {
            const n = askStop;
            setAskStop(null);
            if (n === saves.current) typeAgain();
          }}
        />
        {endpoint && <EndpointRevNote rev={ep} endpoint={providerLabel} />}
        <FormFooter nested toastOnLeave={false} dirty={key.trim().length > 0} busy={busy} outcome={out ?? undefined} onCheck={again} checking={checking} submitLabel={t('key.save')} submitDisabled={!ready} />
      </div>
    </Form>
  );
}

/** ChatGPT's sign-in by device code in a provider setup: CodeStep with the setup's words. */
export function ChatGptSetup({ api, env, failedText, onConnected, onBack }: Omit<ProviderSetupProps, 'at'>) {
  const t = useStrings(strings);
  return (
    <CodeStep
      api={api}
      env={env}
      provider="openai"
      name="ChatGPT"
      t={(key) => t(key === 'gpt.gives' ? 'ps.how.gpt' : key)}
      onSigned={() => onConnected({ how: 'signin' })}
      onBack={() => onBack?.()}
      refusedText={failedText}
      refusalDetails
      note={(text) => <p className={s.muted}>{text}</p>}
      frame={(parts) => <div className={s.stack}>{parts}</div>}
    />
  );
}

/** Grok's sign-in in a provider setup. What xAI decides is said first; the sign-in begins on its button alone, never because this
 *  part was drawn. Leaving it leads back to that line. */
export function GrokSetup({ api, env, failedText, onConnected, isDisabled = false }: Pick<ProviderSetupProps, 'api' | 'env' | 'failedText' | 'onConnected'> & { isDisabled?: boolean }) {
  const t = useStrings(strings);
  const kt = useStrings(grokStrings);
  const [begun, setBegun] = useState(false);
  if (!begun) {
    return (
      <Stack gap={3}>
        <p className={s.muted}>{kt('before')}</p>
        <Row>
          <Button variant="primary" isDisabled={isDisabled} onPress={() => setBegun(true)}>{kt('sign')}</Button>
        </Row>
      </Stack>
    );
  }
  return (
    <CodeStep
      api={api}
      env={env}
      provider={providers.XAI}
      name={providers.GROK_NAME}
      t={(key) => grokStep(key) ?? t(key as Exclude<CodeStepKey, 'gpt.gives'>)}
      endText={grokEnd}
      unusedText={grokUnused}
      onSigned={() => onConnected({ how: 'signin' })}
      onBack={() => setBegun(false)}
      refusedText={failedText}
      refusalDetails
      note={(text) => <p className={s.muted}>{text}</p>}
      frame={(parts) => <div className={s.stack}>{parts}</div>}
    />
  );
}
