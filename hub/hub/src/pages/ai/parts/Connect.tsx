// The connect drawer (provider tiles, then the step for that kind), the endpoint edit drawer and the
// disconnect dialog. Each step keeps its own secrets and unknown-outcome state; closing the drawer drops them all.
// A model chooser's trip adds a band with Go back and records what happened here; the record
// itself is core/handoff.ts (never a key or code: only the provider id and how it ended).
// Model picker: the provider choice is the shared directory with verb connect over the
// page's own catalogue bundle (evidenceOfAi: no second read). Connected providers stay listed, to add another method
// or replace a key; Hoody AI is included and has nothing to set up, so its card (Included, View) goes to its account
// row. A failed refresh keeps the bundle's last answer and the directory says how old it is. Other ways:
// "Your own endpoint" opens the endpoint form here. Claude Code is Anthropic's second way: where the computer's agent
// lists Claude Code, Anthropic offers "Use your Claude account" beside the API key, and that way is ConnectPlan here (install
// where the program is missing, sign in, signed in), so the drawer stays open. Only when the
// catalogue lists no Anthropic does Claude Code stay under Other ways and go to its section. The plan is offered by
// model.ts claudePlanOf: also while Claude Code's read has not answered (if the agent then says it has no Claude Code, that
// opening falls back to the key step), and never without a realm (nothing is read there: the key step says a realm brings the plan).
// A provider with both ways (Claude, Google, OpenAI, OpenRouter, Grok) asks one question first, "account or key", and nothing is picked
// at first, so nothing starts before the person chooses. The answer's step then stands alone, and Back leads to the question
// again: a sign-in is left, a key not sent is dropped. An account that is signed in, or whose sign-in is on its way, opens there.
import { hostEnv, providers, type HandoffResult } from '@core';
import { BackButton, Band, Button, ChoiceCards, ConfirmDialog, Drawer, EmptyState, ProviderDirectory, ProviderHelp, Skeleton, Stack, TextButton, formatDateTime, nameFromId, providerFigure, providerTitleMark, startPlan, useProviderHead, useStrings } from '@kit';
import grokStrings from '@kit/pickers/Grok.strings.en.json';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GONE } from '../api';
import { checkDisconnect, disconnectAtOf, sendDisconnect, stopDisconnect, useHeldDisconnect, useSettleUnlisted } from '../disconnectHold';
import { useSettleGoneEdits } from '../endpointEditHold';
import { readAuth } from '../flows-oauth';
import { checkKeySave, stopKeySave, useHeldKeySave } from '../keySaveHold';
import { CAPS, cap, HOODY, impactOf, names, prefixOf, tk, usedBy, disconnectWhat, type Account } from '../logic';
import { shownComputer } from '../shownGate';
import strings from '../strings.en.json';
import { AllProviders } from '../models/MoreProviders';
import calmStrings from '../calm.strings.en.json';
import crewStrings from '../crew/crew.strings.en.json';
import { ConnectPlan, answered, startsAtOnce, usePlanOf } from './ConnectPlan';
import planStrings from './ConnectPlan.strings.en.json';
import { useAi } from './ctx';
import { EndpointCreate, EndpointEdit } from './EndpointStep';
import { membershipState, noStateOf } from './modelAccounts';
import { claudePlanOf, evidenceOfAi } from './model';
import { sectionEl } from './sectionEl';
import { GptStep, GrokStep } from './GptStep';
import { KeyStep, type Saved } from './KeyStep';
import { OpenRouterStep } from './OpenRouterStep';
import { failedUi, pendingUi, type Ui } from './outcome';

/** No computer or no catalogue: the directory says providers can't be listed, and keeps its Other ways. */
const UNREAD: providers.Evidence = { seq: 0, scope: { account: '', realm: '', computer: '', gen: 0, boot: '' }, at: 0, catalogue: { state: 'failed', err: GONE }, claude: null };

const ANTHROPIC = 'anthropic';
const { XAI, GROK_NAME } = providers;
/** The accounts' own names, for a computer whose list of models could not be read. */
const NAMES = new Map([[ANTHROPIC, 'Anthropic'], ['google', 'Google Gemini'], ['openai', 'OpenAI'], [XAI, GROK_NAME]]);

type Step =
  | { s: 'pick' }
  | { s: 'all' }
  | { s: 'choice'; id: string; label: string }
  | { s: 'key'; id: string; label: string; endpoint?: boolean; replace?: boolean }
  | { s: 'gpt' }
  | { s: 'grok' }
  | { s: 'or' }
  | { s: 'plan' }
  | { s: 'google' }
  | { s: 'endpoint' }
  | { s: 'done'; id: string; label: string; how: Saved['how'] | 'signin' | 'signinOr' | 'signinGrok' };

/** What a person knows an account by, where that is not the provider's own name. */
const KNOWN_AS: ReadonlyMap<string, string> = new Map([['anthropic', 'Claude'], ['openai', 'ChatGPT'], ['google', 'Google']]);

export interface ConnectTarget {
  providerId?: string;
  replace?: Account;
  /** Open at the endpoint form (a model chooser's "Your own endpoint"). */
  endpoint?: boolean;
  /** Open at the list of all providers. */
  all?: boolean;
}

/** A model chooser's trip to this page, as the drawer and the page band use it. */
export interface Trip {
  /** Public words naming where the person came from ("New Bot"). */
  origin: string;
  /** The computer's name. */
  computer: string;
  back: () => void;
  result: (r: HandoffResult) => void;
}

/** "Setting up for {origin} on {computer}." with Go back. */
export function TripBand({ trip }: { trip: Trip }) {
  const t = useStrings(strings);
  return (
    <Band tone="neutral" actions={<BackButton size="sm" onPress={trip.back}>{t('ho.back')}</BackButton>}>
      {t('ho.band', { origin: trip.origin, computer: trip.computer })}
    </Band>
  );
}

/** Guide account setup and keep the selected provider through the final check. */
export function ConnectDrawer({ target, onClose, trip = null }: { target: ConnectTarget | null; onClose: () => void; trip?: Trip | null }) {
  const t = useStrings(strings);
  const { m, api, goto, reload } = useAi();
  const tc = useStrings(calmStrings);
  const tp = useStrings(planStrings);
  const kt = useStrings(grokStrings);
  const claudeJob = usePlanOf(m, 'claude');
  const googleJob = usePlanOf(m, 'antigravity');
  const tq = useStrings(crewStrings);
  // One short line on the card, for the window with the least left. The pointer brings every window with its reset.
  const quota = m.realm && m.loads.claude === 'ok' ? m.antigravity?.info?.quota ?? [] : [];
  const tightest = [...quota].sort((a, b) => a.remainingPct - b.remainingPct)[0];
  const quotaWords = quota.map((q) => t(q.window === 'weekly' ? 'agy.quotaWeekly' : 'agy.quotaFiveHour', { pool: q.pool, pct: q.remainingPct, when: formatDateTime(q.resetsAt) })).join('\n');
  const [step, setStep] = useState<Step>({ s: 'pick' });
  const [typed, setTyped] = useState(false);
  // What was searched among the providers: still there on the way back from one of them.
  const [query, setQuery] = useState('');
  // Another computer has its own list: never drawn with the search of the last one.
  const at = m.computer?.id;
  const [seenAt, setSeenAt] = useState(at);
  if (seenAt !== at) { setSeenAt(at); setQuery(''); }
  // Claude Code jumps to its section: focus goes to that section's heading on close, not back to the header's Connect
  // (whose return would scroll the page back to the top, or leave focus above the view).
  const jumpTo = useRef<string | null>(null);
  // Back from a provider picked in the list of all of them leads to that list again.
  const fromAll = useRef(false);
  const showAll = () => { fromAll.current = true; setStep({ s: 'all' }); };
  const device = cap(m.caps, CAPS.device);
  // The catalogue's own row for an id; never an inherited property (an id such as `constructor` is not a row).
  const rowOf = (id: string) => (m.cat && Object.hasOwn(m.cat.byId, id) ? m.cat.byId[id] : undefined);
  // One nobody has a name for (a link to an id the catalogue lacks, or a catalogue that was not read) goes by its id, spelled as a name.
  const labelOf = (id: string) => rowOf(id)?.label ?? NAMES.get(id) ?? (/^[a-z0-9][a-z0-9._-]{0,39}$/i.test(id) ? nameFromId(id) : tk('name.provider'));
  // A key goes the built-in way only for a provider the catalogue lists as built-in. One it does not list (no
  // catalogue, a failed read, a deep link to an id it lacks) takes the endpoint way: the revision is read on open and
  // sent with the key (every provider answers one), so a custom endpoint's key never goes without it.
  const strict = (id: string) => {
    const row = rowOf(id);
    return !row || row.custom === true;
  };

  useEffect(() => {
    if (!target) return;
    jumpTo.current = null;
    setQuery('');
    if (target.replace) setStep({ s: 'key', id: target.replace.id, label: target.replace.label, endpoint: target.replace.custom || strict(target.replace.id), replace: true });
    else if (target.providerId) setStep(start(target.providerId));
    else if (target.endpoint) setStep({ s: 'endpoint' });
    else setStep({ s: target.all ? 'all' : 'pick' });
    fromAll.current = target.all === true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  // "Use your Claude plan" is Anthropic's second way wherever the catalogue lists Anthropic (or could not be read: the plan
  // needs nothing of it) and the computer's agent answers for Claude Code there (a read that failed or has not come still
  // offers it: the step shows what the read says). Without a realm nothing is read (no Claude Code state at all): Anthropic is the key alone.
  const googleOffered = !!membershipState(m.antigravity) && !rowOf('google')?.custom;
  // Asked already while the computer is still read, as Claude's is (claudePlanOf): a window opened by a link asks the same question.
  const googleAsked = googleOffered || (!m.antigravity && !!m.computer && m.realm !== null && m.loads.claude === 'loading' && !rowOf('google')?.custom);
  const planOffered = (rowOf(ANTHROPIC) ? !rowOf(ANTHROPIC)?.custom : !m.cat && m.loads.catalogue === 'error') && claudePlanOf(m);
  /** The card of Claude or Google is always there: while the computer is read it says so, unread (or without a realm) that it could
   *  not be checked, and an agent without the account leads to the provider's API key. None only where the catalogue was read and
   *  has no such provider, or a person's own endpoint has its name. */
  const cardOf = (id: string, state: ReturnType<typeof membershipState>): ReturnType<typeof membershipState> => {
    const provider = rowOf(id);
    if (provider?.custom || (m.cat && !provider)) return undefined;
    return state ?? noStateOf(id === ANTHROPIC ? m.claude : m.antigravity, m.realm === null && m.loads.claude !== 'loading' ? 'error' : m.loads.claude);
  };
  /** The provider answers with the person's own key now: its card says so. */
  const keyed = (id: string) => m.accounts?.some((a) => a.id === id && a.ready && a.pay === 'own_key') ?? false;
  // If this computer stops listing the Google account while its setup step is open, return to the provider list.
  useEffect(() => {
    if (googleAsked) return;
    if (step.s === 'google') setStep({ s: 'pick' });
    else if (step.s === 'choice' && step.id === 'google') {
      // The question lost one of its two answers: the key is what is left.
      focusKey.current = true;
      setStep({ s: 'key', id: 'google', label: labelOf('google'), endpoint: strict('google') });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the step and what is offered are the inputs
  }, [step, googleAsked]);
  // The plan step opened before Claude Code's read answered. If the agent then says it has no Claude Code, that opening
  // goes to the key step (nothing was typed or sent on the plan step: it only shows state).
  const unread = !m.claude;
  const planUnread = useRef(false);
  const focusKey = useRef(false);
  const claudeState = m.claude?.state ?? null;
  useEffect(() => {
    // Read only on the question and the plan step, once the read has answered: the opening's own effect sets the mark in the
    // same commit as this one first runs, so another step never clears it.
    // The question itself always gives way: without Claude Code there, only the key is left of its two answers.
    const asks = step.s === 'choice' && step.id === ANTHROPIC;
    if (target !== null && (asks || (step.s === 'plan' && planUnread.current)) && claudeState !== null) {
      planUnread.current = false;
      if (claudeState === 'unavailable') {
        focusKey.current = true;
        setStep({ s: 'key', id: ANTHROPIC, label: labelOf(ANTHROPIC), endpoint: strict(ANTHROPIC) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the step and Claude Code's state are the inputs
  }, [step, claudeState, target]);
  // That fall-back unmounts the step that had the focus (its radios): the key field takes it, so it never drops out of
  // the open drawer. Only for this switch; a step the person chose keeps the drawer's own focus.
  useEffect(() => {
    if (!focusKey.current || step.s !== 'key') return;
    focusKey.current = false;
    // Only in a browser page and only while the drawer is up: the terminal edition has no document (even `typeof document`
    // traps there, term/env/strict-globals.ts) and keeps its own focus. The guard sits on the line that reads it.
    if (target === null) return;
    const drawers = hostEnv().browserPage === true ? document.querySelectorAll<HTMLElement>('[role="dialog"]') : null;
    drawers?.[drawers.length - 1]?.querySelector<HTMLElement>('input[type="password"]')?.focus();
  }, [step.s, target]);
  // No realm is the one reason this computer shows no plan way: the computer is in more than one realm and none is chosen.
  const planNeedsRealm = !!rowOf(ANTHROPIC) && !!m.computer && m.realm === null;
  // OpenRouter's and Grok's sign-in are offered only when the computer's agent lists it for that provider.
  const hasChoice = (id: string) =>
    (id === 'openai' && device) || ((id === 'openrouter' || id === XAI) && rowOf(id)?.custom !== true && rowOf(id)?.status?.methods?.includes('signin') === true) || (id === ANTHROPIC && planOffered) || (id === 'google' && googleAsked);
  /** The question "account or key", for a provider that has both. */
  function ask(id: string): Step {
    if (id === ANTHROPIC && planOffered) planUnread.current = unread;
    if (hasChoice(id)) return { s: 'choice', id, label: labelOf(id) };
    return { s: 'key', id, label: labelOf(id), endpoint: strict(id) };
  }
  function start(id: string): Step {
    // Answered already: Claude or Google is signed in, or its sign-in is on its way. The window opens where that stands.
    if (id === ANTHROPIC && planOffered && answered(m, 'claude', claudeJob)) return { s: 'plan' };
    if (id === 'google' && googleOffered && answered(m, 'antigravity', googleJob)) return { s: 'google' };
    return ask(id);
  }

  // What happened here goes on the trip: a created endpoint, then a saved key or a completed sign-in.
  const done = (id: string, label: string, how: Extract<Step, { s: 'done' }>['how']) => {
    trip?.result({ status: 'done', provider: id });
    setStep({ s: 'done', id, label, how });
    // The page behind knows of it at once: its tile, its models in every choice.
    reload();
  };

  // The directory's evidence: only while the provider choice shows (a step reads nothing of it).
  const evidence = useMemo(() => (step.s === 'pick' ? evidenceOfAi(m) : null), [m, step.s]);
  // The same object while nothing about it changed: the directory counts thousands of models anew for another one, and it draws
  // with every letter of a search.
  const offer = useMemo(() => ({ endpoint: true, claude: !planOffered }), [planOffered]);
  const setUp = (id: string) => {
    // Hoody AI is included: nothing to connect. Its account row says how it is used.
    if (id === HOODY) {
      jumpTo.current = 'accounts';
      onClose();
      goto('accounts');
      return;
    }
    setStep(start(id));
  };

  // The provider whose account sign-in this step is.
  const signs = step.s === 'gpt' ? 'openai' : step.s === 'grok' ? XAI : step.s === 'or' ? 'openrouter' : step.s === 'google' ? 'google' : step.s === 'plan' ? ANTHROPIC : null;
  // The provider of a step that came after the question: Back leads to the question again.
  const chosen = signs ?? (step.s === 'key' && !step.replace && hasChoice(step.id) ? step.id : null);
  const back = step.s === 'pick' || (step.s === 'key' && step.replace) || step.s === 'done' ? undefined : () => {
    if (chosen !== null) return setStep(ask(chosen));
    if (step.s === 'all') fromAll.current = false;
    setStep({ s: fromAll.current ? 'all' : 'pick' });
  };
  // The one question, alone: an account or a key. The step it leads to stands alone, too.
  const ways: { id: string; label: string } | null = step.s === 'choice' ? { id: step.id, label: step.label } : null;
  const forId = ways ? ways.id : chosen;
  // The one provider this step is about: the head is its own.
  const about = forId ?? (step.s === 'key' || step.s === 'done' ? step.id : null);
  const head = useProviderHead(about ?? '', about === null ? '' : step.s === 'key' || step.s === 'done' ? step.label : labelOf(about));
  const title = step.s === 'key' && step.replace ? t('connect.replaceTitle', { provider: step.label }) : step.s === 'endpoint' ? t('connect.endpointTitle') : step.s === 'all' ? tc('list.title') : about !== null ? head.title : t('connect.title');

  const here = m.computer?.name || t('connect.planHere');
  const knownAs = ways ? KNOWN_AS.get(ways.id) : undefined;
  const howTitle = !ways ? '' : tp('how', { provider: knownAs ?? ways.label, computer: here });

  // Anthropic's key step where no realm is why the plan way is missing: one line saying a realm brings it.
  const realmLine = step.s === 'key' && step.id === ANTHROPIC && !step.replace && planNeedsRealm ? <Band tone="neutral">{t('connect.planRealm')}</Band> : null;
  const signStep = signs !== null && (
    <>
      {step.s === 'plan' && <ConnectPlan member="claude" />}
      {step.s === 'google' && googleAsked && <ConnectPlan member="antigravity" />}
      {step.s === 'gpt' && <GptStep onBack={() => setStep(start('openai'))} onSigned={() => done('openai', labelOf('openai'), 'signin')} />}
      {step.s === 'grok' && <GrokStep onBack={() => setStep(start(XAI))} onSigned={() => done(XAI, labelOf(XAI), 'signinGrok')} />}
      {step.s === 'or' && <OpenRouterStep onBack={() => setStep(start('openrouter'))} onSigned={() => done('openrouter', labelOf('openrouter'), 'signinOr')} />}
    </>
  );
  const answer = (id: string, label: string, how: 'sign' | 'key') => {
    if (how === 'key') return setStep({ s: 'key', id, label, endpoint: strict(id) });
    // The person's press: with the program there and nobody signed in, the sign-in begins (as ChatGPT's does).
    if (id === ANTHROPIC && startsAtOnce(m, 'claude')) startPlan(claudeJob);
    if (id === 'google' && startsAtOnce(m, 'antigravity')) startPlan(googleJob);
    setStep({ s: id === ANTHROPIC ? 'plan' : id === 'google' ? 'google' : id === 'openrouter' ? 'or' : id === XAI ? 'grok' : 'gpt' });
  };
  // After a connection: to the choice of the model new chats use.
  const how = step.s === 'done' ? step.how : '';
  // The step itself; on a trip the band goes above it (not on the done step, whose primary is Go back).
  const inner = (
    <>
      {step.s === 'all' && <AllProviders query={query} onQuery={setQuery} claude={planOffered} google={googleOffered} loading={m.loads.catalogue === 'loading' && !!m.target} onPick={setUp} onEndpoint={() => setStep({ s: 'endpoint' })} onRetry={reload} />}
      {step.s === 'pick' &&
        (m.loads.catalogue === 'loading' && m.target ? (
          <Skeleton variant="rows" rows={4} />
        ) : (
          <ProviderDirectory
            idBase="connect-dir"
            computer={here}
            accounts={{
              mode: 'setup',
              lead: { title: tc('connect.which'), extra: { antigravity: tightest && <span title={quotaWords}>{tq('acc.left', { pct: tightest.remainingPct })}</span> } },
              keys: { claude: keyed(ANTHROPIC), antigravity: keyed('google'), chatgpt: keyed('openai') },
              claude: cardOf(ANTHROPIC, planOffered ? membershipState(m.claude, true) ?? 'unknown' : undefined),
              antigravity: cardOf('google', googleOffered ? membershipState(m.antigravity) : undefined),
              onKey: (id) => {
                const pid = id === 'claude' ? ANTHROPIC : 'google';
                setStep({ s: 'key', id: pid, label: labelOf(pid), endpoint: strict(pid) });
              },
              onSetup: (id) => setUp(id === 'claude' ? ANTHROPIC : 'google'),
              chatgpt: rowOf('openai')?.custom ? undefined : {
                // Nothing is said about the agent before its version is read, nor when it cannot be read (a press reads it
                // again). An agent without the ChatGPT sign-in gets the API key.
                api, device: m.loads.version === 'loading' ? 'checking' : m.loads.version === 'error' ? 'unknown' : device,
                retryDevice: reload,
                onSignIn: () => setUp('openai'), onManage: () => setUp('openai'),
              },
            }}
            evidence={evidence ?? UNREAD}
            find={{ query: { value: query, onChange: setQuery }, onAll: showAll, endpointValue: tc('connect.endpoint') }}
            purpose="bot"
            verb="connect"
            offer={offer}
            hasClaudePlan={planOffered}
            hasGoogleAccount={googleOffered}
            providerWord={tk('name.provider')}
            onSetup={(id) => setUp(id)}
            // A failed refresh keeps the last answer: the directory says how old it is, Try again reads the page again.
            {...(m.bundle.refreshFailed ? { stale: { onRetry: reload } } : {})}
            onOtherWay={(way) => {
              if (way === 'endpoint') return setStep({ s: 'endpoint' });
              jumpTo.current = 'claude';
              onClose();
              goto('claude');
            }}
          />
        ))}
      {ways && (
        // The window's head names the provider; the question itself is the group's name. An answer leads to its step at once.
          <ChoiceCards<'sign' | 'key'>
            label={howTitle}
            value={undefined}
            onChange={(how) => answer(ways.id, ways.label, how)}
            options={[
              ways.id === ANTHROPIC
                ? { value: 'sign' as const, icon: 'claude' as const, name: t('connect.plan'), line: tp('line', { provider: 'Claude' }) }
                : ways.id === 'google'
                  ? { value: 'sign' as const, icon: 'gemini' as const, name: t('connect.useGoogle'), line: tp('line', { provider: 'Google' }) }
                : ways.id === 'openrouter'
                  ? { value: 'sign' as const, icon: 'account' as const, name: t('connect.openrouter'), line: t('connect.openrouterNote') }
                // What xAI decides is said here, before the press that begins the sign-in.
                : ways.id === XAI
                  ? { value: 'sign' as const, icon: 'account' as const, name: kt('plan'), line: kt('before') }
                  : { value: 'sign' as const, icon: 'openai' as const, name: t('connect.useChatgpt'), line: tp('line', { provider: 'ChatGPT' }) },
              { value: 'key' as const, icon: 'key' as const, name: t('connect.apikey'), line: t('connect.apikeyNote') },
            ]}
          />
      )}
      {signStep}
      {realmLine}
      {step.s === 'key' && <KeyStep key={step.id} providerId={step.id} providerLabel={step.label} endpoint={step.endpoint === true} onDirty={setTyped} onSaved={(r) => done(step.id, step.label, r.how)} />}
      {step.s === 'endpoint' && (
        <EndpointCreate
          onDirty={setTyped}
          onCreated={(id, label) => {
            trip?.result({ status: 'created', provider: id });
            setStep({ s: 'key', id, label, endpoint: true });
          }}
        />
      )}
      {step.s === 'done' && (
        <EmptyState
          size="sm"
          icon="check-circle"
          // A key that was never checked is saved, not connected.
          title={t(step.how === 'inconclusive' || step.how === 'untested' ? 'done.titleUnchecked' : 'done.title', { provider: step.label })}
          body={step.how === 'signinGrok' ? kt('done') : t(`done.${step.how}` as never)}
          action={
            trip ? (
              <BackButton variant="primary" onPress={trip.back}>{t('ho.backTo', { origin: trip.origin })}</BackButton>
            ) : (
              <Button variant="primary" onPress={() => { onClose(); goto('default'); }}>
                {how === 'signinGrok' ? kt('use') : t(how === 'signin' ? 'done.useChatgpt' : 'done.makeDefault')}
              </Button>
            )
          }
          secondary={
            trip ? (
              <Button variant="secondary" onPress={() => { onClose(); goto('default'); }}>
                {how === 'signinGrok' ? kt('use') : t(how === 'signin' ? 'done.useChatgpt' : 'done.makeDefault')}
              </Button>
            ) : (
              <Button variant="ghost" onPress={onClose}>{t('done.close')}</Button>
            )
          }
        />
      )}
    </>
  );
  // The way to connect sits above its step, with the stack's gap between them.
  // One wrapper whatever the step: a provider's ways can come and go under a step that stays (Anthropic's plan way goes
  // when the agent says it has no Claude Code), and the key step must keep what was typed, its focus and its send.
  const body = <Stack gap={ways ? 4 : 0}>{inner}</Stack>;

  return (
    <Drawer sign="ai" overlayId="ai-connect-drawer" resizeKey="ai-connect"
      isOpen={target !== null}
      dirty={typed}
      onOpenChange={(o) => !o && onClose()}
      closeFocus={() => (jumpTo.current ? sectionEl(jumpTo.current, 'h2[tabindex]') : null)}
      title={title}
      why={step.s === 'pick' ? tc('connect.why') : step.s === 'all' ? tc('list.why') : about !== null ? head.why : undefined}
      {...(about !== null ? { titleMark: providerTitleMark(about, head.name), noSign: true, figure: providerFigure(about, head.name), actions: !(step.s === 'key' && step.replace) && ((about === ANTHROPIC && planOffered) || (about === 'google' && googleAsked)) ? <ProviderHelp id={about} computer={here} /> : undefined } : {})}
      size="md" height="fit"
      onBack={back}
      backLabel={t('connect.back')}
      safe={step.s === 'pick' || step.s === 'all' ? tc('connect.safe', { computer: here }) : undefined}
      // The person's own endpoint stays in sight under the list, however long it is.
      {...(step.s === 'all' ? { secondary: <Button chip={false} variant="secondary" onPress={() => setStep({ s: 'endpoint' })}>{tc('more.endpoint')}</Button>, cancel: t('connect.planClose') } : {})}
      subtitle={step.s === 'pick' || step.s === 'all' ? undefined : step.s === 'endpoint' ? t('connect.endpointNext', { computer: here }) : t('connect.on', { computer: here })}
    >
      {trip && step.s !== 'done' ? (
        <Stack>
          <TripBand trip={trip} />
          {body}
        </Stack>
      ) : (
        body
      )}
    </Drawer>
  );
}

/** Edit one saved endpoint. */
export function EditDrawer({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const t = useStrings(strings);
  const [typed, setTyped] = useState(false);
  return (
    <Drawer sign="plug" why={t('ep.enter')} dirty={typed} overlayId="ai-endpoint-edit-drawer" resizeKey="ai-endpoint-edit" isOpen={account !== null} onOpenChange={(o) => !o && onClose()} title={t('ep.editTitle', { provider: account?.label ?? '' })} size="sm">
      {account && <EndpointEdit providerId={account.id} onSaved={onClose} onDirty={setTyped} />}
    </Drawer>
  );
}

/** Show the effects of disconnecting and confirm the selected account. */
export function DisconnectDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const t = useStrings(strings);
  const { m, api, env, reload } = useAi();
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Ui | undefined>();
  // What the last Check again ('still': a removal read whole and still there, a key save not read back yet; 'unproved': a
  // key save this tab cannot read back) or Stop tracking ('kept') said while the hold stays.
  const [note, setNote] = useState<'still' | 'unproved' | 'kept' | null>(null);
  useEffect(() => {
    setOut(undefined);
    setBusy(false);
    setNote(null);
  }, [account?.id]);
  const a = account;
  // An unknown outcome is core's hold of this computer and provider (disconnectHold.ts), never this dialog's state: opened
  // again for the same account (or after leaving the page, or in another tab) it shows the hold, Confirm stays locked, and
  // Check again reads back what was removed at the press. Every call goes to the computer this render shows (`on`).
  const at = disconnectAtOf(m);
  const on = shownComputer();
  const held = useHeldDisconnect(at, a?.id ?? null, a ? disconnectWhat(a) : null);
  // The page draws this dialog all the time: it is also the reader of holds whose account the list no longer shows, and
  // of held endpoint edits whose endpoint it no longer shows (their form opens only from the endpoint's row).
  // Once per list read (its data time + ids), never per re-render of the model.
  useSettleUnlisted(at, m.accounts, m.bundle?.at ?? null, api);
  useSettleGoneEdits(m.accounts, m.bundle?.at ?? null, api);
  const shown = busy ? null : held;
  // A key save of this provider whose answer is unknown (keySaveHold.ts, on the same credential lock as a key or endpoint
  // removal): a removal sent now could be overtaken by that key landing late, which would leave it stored. Confirm stays
  // locked behind it, with Check again (only the tab that sent the key can read it back) and Stop tracking. A sign-out takes
  // its own lock and waits for no key. A held removal wins the view.
  const saving = useHeldKeySave(at, a && disconnectWhat(a) !== 'signin' ? a.id : null);
  const saveShown = busy || held ? null : saving;
  const cur = shown ?? saveShown;
  // Stop tracking (and its warning) only once no request of it may still be out.
  const stoppable = !!cur && !cur.inFlight;
  // One object per hold shown: the dialog compares outcomes by identity.
  const heldId = cur?.id ?? null;
  const heldUi = useMemo(() => (heldId ? pendingUi() : undefined), [heldId]);
  // A new hold starts with no earlier Check again's words.
  useEffect(() => setNote(null), [heldId]);
  const what = a ? disconnectWhat(a) : 'key';
  // A sign-out takes every account of the provider on this computer. Read when the question opens; where that fails it is
  // said without the number (null).
  const [signedIn, setSignedIn] = useState<{ id: string; n: number | null } | null>(null);
  const signOutOf = a && what === 'signin' ? a.id : null;
  useEffect(() => {
    setSignedIn(null);
    if (signOutOf === null) return undefined;
    let here = true;
    const say = (n: number | null) => { if (here) setSignedIn({ id: signOutOf, n }); };
    readAuth(api, signOutOf).then((r) => say(r.state === 'ok' && Array.isArray(r.auth.accounts) ? r.auth.accounts.length : null), () => say(null));
    return () => { here = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened question
  }, [signOutOf]);
  const count = signedIn && signedIn.id === signOutOf ? signedIn.n : 0;
  const allGo = !a || (count !== null && count < 2) ? null : count === null ? t('dis.accountsAll', { provider: a.label }) : t('dis.accounts', { provider: a.label, n: count });
  const n = a ? usedBy(a, m.defaults, m.bots) : 0;
  const helperHere = !!(a && m.defaults && m.models.find((x) => x.spec === m.defaults?.helper.effective)?.providerId === a.id);
  const imp = m.defaults ? impactOf('both', m.defaults, m.bots) : null;
  // Agents whose own model is on this account (as usedBy counts Bots): one pinned to another provider keeps working.
  const agentsHere = a && m.defaults ? m.defaults.others.filter((o) => prefixOf(o.model) === a.prefix).map((o) => o.agent) : [];
  const finish = () => {
    reload();
    onClose();
  };
  const run = async () => {
    if (!a || held || saving) return;
    setBusy(true);
    setOut(undefined);
    setNote(null);
    const r = at ? await sendDisconnect(api, at, a, on) : ({ state: 'not_held' } as const);
    setBusy(false);
    // Not confirmed, a context that moved on, or already held: the hold shows it (a switch held nothing, sent nothing).
    if (r.state === 'stale' || r.state === 'held' || r.state === 'not_confirmed') return;
    if (r.state === 'removed') return finish();
    setOut(r.state === 'failed' ? failedUi(r.err, { provider: a.label }) : { kind: 'not_sent', message: t('def.notHeld') });
  };
  const check = async (): Promise<boolean> => {
    if (a && saveShown) {
      const r = await checkKeySave(api, env, a.id, saveShown, on);
      const saved = r === 'saved' || r === 'unused';
      setNote(saved ? null : r === 'unproved' ? 'unproved' : 'still');
      return saved;
    }
    if (!a || !shown) return false;
    const r = await checkDisconnect(api, a.id, shown, on);
    if (r === 'removed') {
      finish();
      return true;
    }
    // "Still there" only for a read that showed it; anything else keeps the plain "may have gone through".
    setNote(r === 'present' ? 'still' : null);
    return false;
  };
  const stop = async () => {
    if (saveShown) return setNote((await stopKeySave(saveShown)) ? null : 'kept');
    if (!shown) return;
    setNote((await stopDisconnect(shown)) ? null : 'kept');
  };
  return (
    <ConfirmDialog sign="key"
      overlayId="ai-disconnect-confirm"
      isOpen={a !== null}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={t(`dis.title.${what}` as never, { provider: a?.label ?? '' })}
      confirmLabel={t(`dis.confirm.${what}` as never)}
      tone="danger"
      onConfirm={() => void run()}
      busy={busy}
      outcome={heldUi ?? out}
      onCheck={check}
      // The warned Stop tracking lives on the held outcome (after Check again): its warning is the outcome's line and
      // describes the button; what the last Check again or Stop tracking found is the line after it.
      outcomeDetail={stoppable ? t('dis.stopWarn') : undefined}
      outcomeActions={stoppable ? ({ detailId }) => <TextButton aria-describedby={detailId} onPress={() => void stop()}>{t('dis.stop')}</TextButton> : undefined}
      outcomeNote={stoppable && (note === 'still' || note === 'kept') ? t(note === 'kept' ? 'dis.stopKept' : saveShown ? 'key.saveStill' : 'dis.stillThere') : null}
      // What it ends and what it does not; while a key save holds the removal, why Confirm waits instead. Then what uses
      // this account now: the kit's consequence list.
      body={saveShown ? t(note === 'unproved' ? 'key.saveUnprovedRemove' : 'key.saveHeldRemove') : <>{t('dis.stops')} {t('dis.nothingSwitches')}</>}
      consequenceIcons={[
        ...(allGo ? ['warn' as const] : []),
        ...(helperHere ? ['hoody-ai' as const] : []),
        ...(n > 0 && imp?.known ? ['bot' as const] : []),
        ...(imp && !imp.known ? ['warn' as const] : []),
        ...(agentsHere.length > 0 ? ['hoody-ai-agent' as const] : []),
      ]}
      consequences={[
        ...(allGo ? [allGo] : []),
        ...(helperHere ? [t('dis.helper')] : []),
        ...(n > 0 && imp?.known ? [t('dis.bots', { count: n })] : []),
        ...(imp && !imp.known ? [t('dis.botsUnknown')] : []),
        ...(agentsHere.length > 0 ? [t('dis.agents', { names: names(agentsHere) })] : []),
      ]}
    />
  );
}
