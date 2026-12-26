// The connect drawer (provider tiles, then the step for that kind), the endpoint edit drawer and the
// disconnect dialog. Each step keeps its own secrets and unknown-outcome state; closing the drawer drops them all.
// A model chooser's trip adds a band with Go back and records what happened here; the record
// itself is core/handoff.ts (never a key or code: only the provider id and how it ended).
// Model picker: the provider choice is the shared directory with verb connect over the
// page's own catalogue bundle (evidenceOfAi: no second read). Connected providers stay listed, to add another method
// or replace a key; Hoody AI is included and has nothing to set up, so its card (Included, View) goes to its account
// row. A failed refresh keeps the bundle's last answer and the directory says how old it is. Other ways:
// "Your own endpoint" opens the endpoint form here. Claude Code is Anthropic's second way: where the computer's agent
// lists Claude Code, Anthropic offers "Use your Claude plan" beside the API key, and that way draws the Claude Code
// section's own rows here (ClaudePlanStep: the same state, setup step and flows), so the drawer stays open. Only when the
// catalogue lists no Anthropic does Claude Code stay under Other ways and go to its section. The plan is offered by
// model.ts claudePlanOf: also while Claude Code's read has not answered (a drawer opened by a link at Anthropic opens on the
// plan; if the agent then says it has no Claude Code, that opening falls back to the key step), and never without a realm
// (nothing is read there: the key step says a realm brings the plan).
// A provider with a sign-in (OpenAI's ChatGPT device code, OpenRouter's own) offers the way to connect as the kit RadioGroup
// ProviderSetup draws, above the step it chose; for a sign-in nothing is picked at first, so none starts before the person
// chooses one (Anthropic opens on the Claude plan, whose step only shows state). Switching ways leaves the step as Back did: a sign-in is cancelled, a key not sent is dropped.
import { hostEnv, type HandoffResult, type providers } from '@core';
import { Band, Button, ChoiceCards, ConfirmDialog, Drawer, EmptyState, Link, ProviderDirectory, Skeleton, Stack, SubSection, TextButton, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GONE } from '../api';
import { checkDisconnect, disconnectAtOf, sendDisconnect, stopDisconnect, useHeldDisconnect, useSettleUnlisted } from '../disconnectHold';
import { useSettleGoneEdits } from '../endpointEditHold';
import { checkKeySave, stopKeySave, useHeldKeySave } from '../keySaveHold';
import { CAPS, cap, HOODY, impactOf, names, prefixOf, tk, usedBy, disconnectWhat, type Account } from '../logic';
import { shownComputer } from '../shownGate';
import strings from '../strings.en.json';
import { ClaudePlanStep } from './Claude';
import { useAi } from './ctx';
import { EndpointCreate, EndpointEdit } from './EndpointStep';
import { membershipState, noStateOf } from './modelAccounts';
import { claudePlanOf, evidenceOfAi } from './model';
import { sectionEl } from './sectionEl';
import { GptStep } from './GptStep';
import { KeyStep, type Saved } from './KeyStep';
import { OpenRouterStep } from './OpenRouterStep';
import { failedUi, pendingUi, type Ui } from './outcome';

/** No computer or no catalogue: the directory says providers can't be listed, and keeps its Other ways. */
const UNREAD: providers.Evidence = { seq: 0, scope: { account: '', realm: '', computer: '', gen: 0, boot: '' }, at: 0, catalogue: { state: 'failed', err: GONE }, claude: null };

/** Anthropic's own page about Claude Code in other products: linked, never paraphrased. */
const CLAUDE_TERMS = 'https://code.claude.com/docs/en/legal-and-compliance';
const ANTHROPIC = 'anthropic';
/** The three accounts' own names, for a computer whose list of models could not be read. */
const NAMES = new Map([[ANTHROPIC, 'Anthropic'], ['google', 'Google Gemini'], ['openai', 'OpenAI']]);

type Step =
  | { s: 'pick' }
  | { s: 'choice'; id: string; label: string }
  | { s: 'key'; id: string; label: string; endpoint?: boolean; replace?: boolean }
  | { s: 'gpt' }
  | { s: 'or' }
  | { s: 'plan' }
  | { s: 'google' }
  | { s: 'endpoint' }
  | { s: 'done'; id: string; label: string; how: Saved['how'] | 'signin' | 'signinOr' };

export interface ConnectTarget {
  providerId?: string;
  replace?: Account;
  /** Open at the endpoint form (a model chooser's "Your own endpoint"). */
  endpoint?: boolean;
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
    <Band tone="neutral" actions={<Button variant="secondary" size="sm" onPress={trip.back}>{t('ho.back')}</Button>}>
      {t('ho.band', { origin: trip.origin, computer: trip.computer })}
    </Band>
  );
}

/** Guide account setup and keep the selected provider through the final check. */
export function ConnectDrawer({ target, onClose, trip = null }: { target: ConnectTarget | null; onClose: () => void; trip?: Trip | null }) {
  const t = useStrings(strings);
  const { m, api, goto, reload } = useAi();
  const [step, setStep] = useState<Step>({ s: 'pick' });
  // Claude Code jumps to its section: focus goes to that section's heading on close, not back to the header's Connect
  // (whose return would scroll the page back to the top, or leave focus above the view).
  const jumpTo = useRef<string | null>(null);
  const device = cap(m.caps, CAPS.device);
  // The catalogue's own row for an id; never an inherited property (an id such as `constructor` is not a row).
  const rowOf = (id: string) => (m.cat && Object.hasOwn(m.cat.byId, id) ? m.cat.byId[id] : undefined);
  const labelOf = (id: string) => rowOf(id)?.label ?? NAMES.get(id) ?? tk('name.provider');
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
    if (target.replace) setStep({ s: 'key', id: target.replace.id, label: target.replace.label, endpoint: target.replace.custom || strict(target.replace.id), replace: true });
    else if (target.providerId) setStep(start(target.providerId));
    else if (target.endpoint) setStep({ s: 'endpoint' });
    else setStep({ s: 'pick' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  // "Use your Claude plan" is Anthropic's second way wherever the catalogue lists Anthropic (or could not be read: the plan
  // needs nothing of it) and the computer's agent answers for Claude Code there (a read that failed or has not come still
  // offers it: the step shows what the read says). Without a realm nothing is read (no Claude Code state at all): Anthropic is the key alone.
  const googleOffered = !!membershipState(m.antigravity) && !rowOf('google')?.custom;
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
    if (step.s === 'google' && !googleOffered && m.loads.claude !== 'loading') setStep({ s: 'pick' });
  }, [step.s, googleOffered, m.loads.claude]);
  // The plan step opened before Claude Code's read answered. If the agent then says it has no Claude Code, that opening
  // goes to the key step (nothing was typed or sent on the plan step: it only shows state).
  const unread = !m.claude;
  const planUnread = useRef(false);
  const focusKey = useRef(false);
  const claudeState = m.claude?.state ?? null;
  useEffect(() => {
    // Read only on the plan step, once the read has answered: the opening's own effect sets the mark in the same commit
    // as this one first runs, so another step never clears it.
    if (target !== null && step.s === 'plan' && planUnread.current && claudeState !== null) {
      planUnread.current = false;
      if (claudeState === 'unavailable') {
        focusKey.current = true;
        setStep({ s: 'key', id: ANTHROPIC, label: labelOf(ANTHROPIC), endpoint: strict(ANTHROPIC) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the step and Claude Code's state are the inputs
  }, [step.s, claudeState, target]);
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
  // OpenRouter's sign-in is offered only when the computer's agent lists it for that provider.
  const hasChoice = (id: string) =>
    (id === 'openai' && device) || (id === 'openrouter' && m.cat?.byId.openrouter?.status?.methods?.includes('signin') === true) || (id === ANTHROPIC && planOffered) || (id === 'google' && googleOffered);
  function start(id: string): Step {
    // Anthropic opens on the Claude plan: that step only shows Claude Code's state, and starts nothing by itself.
    if (id === ANTHROPIC && planOffered) {
      planUnread.current = unread;
      return { s: 'plan' };
    }
    if (id === 'google' && googleOffered) return { s: 'google' };
    if (hasChoice(id)) return { s: 'choice', id, label: labelOf(id) };
    return { s: 'key', id, label: labelOf(id), endpoint: strict(id) };
  }

  // What happened here goes on the trip: a created endpoint, then a saved key or a completed sign-in.
  const done = (id: string, label: string, how: Extract<Step, { s: 'done' }>['how']) => {
    trip?.result({ status: 'done', provider: id });
    setStep({ s: 'done', id, label, how });
  };

  // The directory's evidence: only while the provider choice shows (a step reads nothing of it).
  const evidence = useMemo(() => (step.s === 'pick' ? evidenceOfAi(m) : null), [m, step.s]);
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

  const back = step.s === 'pick' || (step.s === 'key' && step.replace) || step.s === 'done' ? undefined : () => setStep({ s: 'pick' });
  // The way to connect, for a provider that has a choice: shown above the step (or alone, before a choice), never on a
  // replace-key step. `undefined` until the person picks one.
  const ways: { id: string; label: string; how: 'sign' | 'key' | undefined } | null =
    step.s === 'choice' ? { id: step.id, label: step.label, how: undefined }
      : step.s === 'gpt' ? { id: 'openai', label: labelOf('openai'), how: 'sign' }
        : step.s === 'or' ? { id: 'openrouter', label: labelOf('openrouter'), how: 'sign' }
          : step.s === 'google' ? { id: 'google', label: labelOf('google'), how: 'sign' }
          : step.s === 'plan' ? { id: ANTHROPIC, label: labelOf(ANTHROPIC), how: 'sign' }
          : step.s === 'key' && !step.replace && hasChoice(step.id) ? { id: step.id, label: step.label, how: 'key' } : null;
  const forId = ways ? ways.id : null;
  const title = step.s === 'key' && step.replace ? t('connect.replaceTitle', { provider: step.label }) : step.s === 'endpoint' ? t('connect.endpointTitle') : forId ? t('connect.titleFor', { provider: labelOf(forId) }) : t('connect.title');

  const here = m.computer?.name || t('connect.planHere');
  const howTitle = ways ? (ways.id === ANTHROPIC ? t('connect.planHow', { computer: here }) : t('connect.how', { provider: ways.label })) : '';

  // Anthropic's key step where no realm is why the plan way is missing: one line saying a realm brings it.
  const realmLine = step.s === 'key' && step.id === ANTHROPIC && !step.replace && planNeedsRealm ? <Band tone="neutral">{t('connect.planRealm')}</Band> : null;
  const signDetail =
    ways?.how === 'sign' ? (
      <Stack gap={3}>
        {ways.id === ANTHROPIC && (
          <Link href={CLAUDE_TERMS} variant="nav">
            {t('connect.planTerms')}
          </Link>
        )}
        {step.s === 'plan' && <ClaudePlanStep />}
        {step.s === 'google' && googleOffered && <ClaudePlanStep agent="antigravity" />}
        {step.s === 'gpt' && <GptStep onBack={() => setStep(start('openai'))} onSigned={() => done('openai', labelOf('openai'), 'signin')} />}
        {step.s === 'or' && <OpenRouterStep onBack={() => setStep(start('openrouter'))} onSigned={() => done('openrouter', labelOf('openrouter'), 'signinOr')} />}
      </Stack>
    ) : undefined;
  // The step itself; on a trip the band goes above it (not on the done step, whose primary is Go back).
  const inner = (
    <>
      {step.s === 'pick' &&
        (m.loads.catalogue === 'loading' && m.target ? (
          <Skeleton variant="rows" rows={4} />
        ) : (
          <ProviderDirectory
            idBase="connect-dir"
            computer={here}
            accounts={{
              mode: 'setup',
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
                onSignIn: () => (device ? setStep({ s: 'gpt' }) : setUp('openai')), onManage: () => setUp('openai'),
              },
            }}
            evidence={evidence ?? UNREAD}
            purpose="bot"
            verb="connect"
            offer={{ endpoint: true, claude: !planOffered }}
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
        // The step's one question is its heading; the ways are ChoiceCards whose selected card holds the step inline.
        <SubSection title={howTitle}>
          <ChoiceCards<'sign' | 'key'>
            label={howTitle}
            value={ways.how}
            onChange={(how) => {
              if (how === ways.how) return;
              if (how === 'key') setStep({ s: 'key', id: ways.id, label: ways.label, endpoint: strict(ways.id) });
              else setStep({ s: ways.id === ANTHROPIC ? 'plan' : ways.id === 'google' ? 'google' : ways.id === 'openrouter' ? 'or' : 'gpt' });
            }}
            options={[
              ways.id === ANTHROPIC
                ? { value: 'sign' as const, icon: 'claude' as const, name: t('connect.plan'), line: t('connect.planNote', { computer: here }), detail: signDetail, detailWide: true }
                : ways.id === 'google'
                  ? { value: 'sign' as const, icon: 'google' as const, name: t('connect.useGoogle'), line: t('connect.viaGoogle', { computer: here }), detail: signDetail, detailWide: true }
                : ways.id === 'openrouter'
                  ? { value: 'sign' as const, name: t('connect.openrouter'), line: t('connect.openrouterNote'), detail: signDetail, detailWide: true }
                  : { value: 'sign' as const, icon: 'openai' as const, name: t('connect.useChatgpt'), line: t('connect.chatgpt'), detail: signDetail, detailWide: true },
              { value: 'key' as const, name: t('connect.apikey'), line: t('connect.apikeyNote') },
            ]}
          />
        </SubSection>
      )}
      {realmLine}
      {step.s === 'key' && <KeyStep key={step.id} providerId={step.id} providerLabel={step.label} endpoint={step.endpoint === true} onSaved={(r) => done(step.id, step.label, r.how)} />}
      {step.s === 'endpoint' && (
        <EndpointCreate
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
          body={t(`done.${step.how}` as never)}
          action={
            trip ? (
              <Button variant="primary" onPress={trip.back}>
                {t('ho.backTo', { origin: trip.origin })}
              </Button>
            ) : (
              <Button variant="primary" onPress={() => { onClose(); goto('default'); }}>
                {t('done.makeDefault')}
              </Button>
            )
          }
          secondary={
            trip ? (
              <Button variant="secondary" onPress={() => { onClose(); goto('default'); }}>
                {t('done.makeDefault')}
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
    <Drawer overlayId="ai-connect-drawer" resizeKey="ai-connect"
      isOpen={target !== null}
      onOpenChange={(o) => !o && onClose()}
      closeFocus={() => (jumpTo.current ? sectionEl(jumpTo.current, 'h2[tabindex]') : null)}
      title={title}
      size="md"
      onBack={back}
      backLabel={t('connect.back')}
      subtitle={step.s === 'pick' ? t('connect.sub') : step.s === 'endpoint' ? t('connect.endpointNext', { computer: here }) : t('connect.on', { computer: here })}
      // The plan step sends nothing of its own, so it has no form footer: Back and Close sit where the other steps' do.
      {...((step.s === 'plan' || step.s === 'google') && back ? { secondary: <Button chip={false} variant="secondary" onPress={back}>{t('connect.back')}</Button>, cancel: t('connect.planClose') } : {})}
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
  return (
    <Drawer overlayId="ai-endpoint-edit-drawer" resizeKey="ai-endpoint-edit" isOpen={account !== null} onOpenChange={(o) => !o && onClose()} title={t('ep.editTitle', { provider: account?.label ?? '' })} size="sm">
      {account && <EndpointEdit providerId={account.id} onSaved={onClose} />}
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
      setNote(r === 'saved' ? null : r === 'unproved' ? 'unproved' : 'still');
      return r === 'saved';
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
    <ConfirmDialog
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
        ...(helperHere ? ['hoody-ai' as const] : []),
        ...(n > 0 && imp?.known ? ['bot' as const] : []),
        ...(imp && !imp.known ? ['warn' as const] : []),
        ...(agentsHere.length > 0 ? ['hoody-ai-agent' as const] : []),
      ]}
      consequences={[
        ...(helperHere ? [t('dis.helper')] : []),
        ...(n > 0 && imp?.known ? [t('dis.bots', { count: n })] : []),
        ...(imp && !imp.known ? [t('dis.botsUnknown')] : []),
        ...(agentsHere.length > 0 ? [t('dis.agents', { names: names(agentsHere) })] : []),
      ]}
    />
  );
}
