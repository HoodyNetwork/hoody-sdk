// New Bot, read top to bottom: where it runs (a computer, started on the one the top bar shows when it can host a Bot),
// what it is called (a suggestion you can re-roll), what it may do, how you reach it and which model answers.
// The steps run in order (Bot, link, first key); an unknown outcome is read back, never re-sent
// blindly, and the step header says exactly where it stopped.
// The model is one row that names the held model, with Change: Change swaps the drawer's body for the kit chooser on the
// chosen computer (a sub-flow with Back), and a pick returns to the form. It starts on an explicit Hoody Free, and Create
// judges the held choice against the newest evidence for that computer first. Not ok: the Model row says why (with Use
// it anyway when only consent is missing), focus goes there, and nothing is created. A computer change voids consent.
// A press while that computer's models are still being read waits for the read (Create shows it is busy, the Model row
// says what it waits on) and goes on by itself once the read settles, with exactly what was pressed. A read that failed
// says so at the Model row, with Try again (which waits the same way) and Use it anyway.
// A trip to the AI page carries the typed draft; its return seeds the fields and reopens the chooser, which takes the trip.
import { capture, hostEnv, providers, realmLabel, suggestName, useCore, useFreePlanStatus, useSetupState } from '@core';
import { FreePlanAvailability, Band, Button, ComputerPicker, ConfirmDialog, Drawer, FormSection, Icon, IconButton, ModelChooser, OutcomeBanner, PanelHint, PickerField, PropagatingNote, ReasonButton, Row, RowNote, SecretField, SettingGroup, SettingSwitch, SpeedBars, Spinner, Stack, StatusPill, TextButton, TextField, Track, TrackStep, useComputerChoice, usePageLink, useShellData, useStrings, type TrackState } from '@kit';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { links as aiLinks } from '../../ai/links';
import { heldAttempt, newBotRealm, useClaudeSet, useCreateBot, useKeyAccessCap, useLeadCap, type BotRow, type Computer, type LinkOffer, type ModelRow, type NewBotResult, type RealmInfo } from '../data';
import { links } from '../links';
import { DEFAULT_MODEL, botKey, botIdFromName, formAgentOf, canHostBot, leadRefusalKey, nameProblem, previewUrl, startComputer, type LeadForm } from '../logic';
import { labelOf, specOf, useBotChooser, useReturnTrip, whyText } from '../model-adapters';
import { instructionsProblem } from '../textRules';
import strings from '../strings.en.json';
import { allowConfirmLines } from './AutoApprove';
import { DrawerFooter } from './Bits';
import { botComputerChoice } from './computerRow';
import { KeyShare, issueKey } from './KeyShare';
import { MadeAccess } from './link/KeyAccess';
import { LinkReady } from './LinkReady';
import { RunsOnCapFailed, RunsOnFields, RunsOnNeeds, botAccounts, selectAccount, runsOnProblem } from './RunsOn';
import { Preview } from './newbot/Preview';
import styles from './newbot/newbot.module.css';
import s from './pane.module.css';

type Choice = providers.Choice;
/** Why the last Create did not go: the judge's reason, or `lost` (a read of the computer's models ended with no answer the
 *  drawer could use, so nothing is known yet: Try again reads again). */
type Why = Extract<providers.Verdict, { ok: false }>['why'] | 'lost';

interface Props {
  open: boolean;
  onClose: () => void;
  computers: readonly Computer[];
  /** The realms the page knows, used for computer chips and the destination. */
  realms?: readonly RealmInfo[];
  bots: readonly BotRow[];
  models: readonly ModelRow[];
  offer: LinkOffer | undefined;
  initialComputer?: string;
  /** The computer the top bar shows: the drawer starts on it when it can host a Bot, and says why when it cannot. */
  currentComputer?: string;
  onOpenBot: (key: string, giveLink: boolean) => void;
}

type StepState = 'todo' | 'done' | 'unknown' | 'failed';
type Result = NewBotResult['state'];

/** Where each step stands after a run that stopped at `state`. */
function stepStates(state: Result, withLink: boolean): [StepState, StepState, StepState] {
  const link: StepState = withLink ? 'done' : 'todo';
  switch (state) {
    case 'done':
      return ['done', link, link];
    case 'runsignored':
      return ['done', 'todo', 'todo'];
    case 'botunknown':
    case 'stale':
      return ['unknown', 'todo', 'todo'];
    case 'linkmaybe':
      return ['done', 'unknown', 'todo'];
    case 'nolink':
      return ['done', 'failed', 'todo'];
    case 'nokey':
    case 'keylocked':
      return ['done', 'done', 'failed'];
    case 'keyunknown':
      return ['done', 'done', 'unknown'];
    case 'keylost':
      return ['done', 'done', 'unknown'];
    case 'nametaken':
    case 'exists':
      return ['done', 'done', 'failed'];
  }
}

/** The kit Track's state of a step: a failed step needs the person (the stop says why), a step still to come is later, and
 *  while the create runs the first step not done waits on its answer. */
const trackState = (st: StepState, waiting: boolean): TrackState => (st === 'failed' ? 'now' : st === 'todo' ? (waiting ? 'wait' : 'later') : st);

/** The steps as a kit Track, rows only (no step opens a body here); shown once creation runs, never over the empty form.
 *  Only the steps the create was sent with: a link and key the person left out are not steps of this create (a Track row would
 *  read "to do" for them). */
function StepHeader({ states, withLink, running }: { states: readonly StepState[]; withLink: boolean; running: boolean }) {
  const t = useStrings(strings);
  const ids = ['bot', 'link', 'key'] as const;
  const names = [t('newBot.step.bot'), t('newBot.step.link'), t('newBot.step.key')];
  const firstOpen = states.findIndex((x) => x === 'todo');
  return (
    <Track label={t('newBot.steps')} open={null}>
      {ids.map((id, i) => {
        const st = states[i] ?? 'todo';
        if (i > 0 && !withLink && st === 'todo') return null;
        return <TrackStep key={id} id={id} state={trackState(st, running && i === firstOpen)} {...(st === 'failed' ? { tone: 'danger' as const } : {})} name={names[i] ?? ''} />;
      })}
    </Track>
  );
}

/** After the body the press swapped in is drawn: a web page's next frame. A terminal has no frames (asking for one is a
 *  TERM_GLOBAL trap in a press): a timer of its own, which runs after the commit all the same. */
const nextFrame = (run: () => void): void => {
  if (hostEnv().browserPage === true) requestAnimationFrame(run);
  else setTimeout(run, 0);
};

export function NewBotDrawer({ open, onClose, computers, realms = [], bots, models, offer, initialComputer, currentComputer, onOpenBot }: Props) {
  const t = useStrings(strings);
  const running = useMemo(() => computers.filter(canHostBot), [computers]);
  const coreRealm = useCore().realm;
  const allRealms = coreRealm === 'all';
  // The kit ComputerPicker rows: name, place (city · server, public), realm,
  // state, colour; the page's own flag wins (the list gives it already made).
  const choice = useComputerChoice();
  const pickRows = running.map((c) => {
    // On a scoped create, don't present an unrelated membership as the Bot's destination.
    const realm = realms.find((r) => (allRealms || r.id === coreRealm) && c.realmIds?.includes(r.id));
    return botComputerChoice(choice, c, realm ? { realm: { name: realm.name } } : undefined);
  });
  const [computer, setComputer] = useState<string | undefined>(undefined);
  // The create of the computer the drawer is on (its own lock and outcome): another computer's create that may have gone
  // through never shows here, never holds this Create, and is never freed from here.
  const create = useCreateBot(computer);
  // From the press of Create until its run settles. create.running reads true only once core's lock runs the send, after
  // the press's digests are taken (core/locked.ts), so for that first moment the press itself holds Create and the
  // picker: a second press there, or another computer picked there, would draw the first answer (the key shown once) in
  // a slot not on screen.
  const [pressed, setPressed] = useState(false);
  // The person chose (or a trip back brought) the computer: the start rule never moves it again in this opening.
  const chosen = useRef(false);
  // The model chooser is the drawer's body (a sub-flow with Back) while the person changes the model.
  const [picking, setPicking] = useState(false);
  // Opened by "use your own account": the chooser starts at the account cards.
  const [atAccounts, setAtAccounts] = useState(false);
  const [name, setName] = useState('');
  // The name as offered (the suggestion, a re-roll, or the one a trip back brought): a name that differs was typed, and
  // typed input makes every close of the form ask first.
  const [offered, setOffered] = useState('');
  // Said beside the computer, before the send: with All realms selected the new Bot is a Global Bot (createBotFlow). A token
  // session pinned to All realms has no realm menu, so its line names the key instead; it cannot give a Global Bot a link
  // (core refuses that create unsent in any token session), so the link switch is off there and says why.
  const tokenAll = allRealms && capture().page?.kind === 'token';
  const realm = realmLabel(coreRealm);
  const realmName = realm.kind === 'alias' ? realm.text : realms.find((r) => r.id === coreRealm)?.name;
  const realmLine = tokenAll ? t('newBot.realmTokenAll')
    : allRealms ? t('newbot.global')
    : coreRealm === 'global' ? t('newbot.globalSelected')
    : realmName && realmName !== coreRealm ? t('newbot.realm', { realm: realmName })
    : t('newbot.selectedRealm');
  // The held model ('' = the Agent's default) and the choice that put it there (null = the starting Hoody Free, not picked).
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [held, setHeld] = useState<Choice | null>(null);
  // Why the last Create did not go: shown at the Model field until the person acts on it.
  const [why, setWhy] = useState<Why | null>(null);
  // A Create pressed while the computer's models were not read yet: it waits for a read that settles at `seq` or later
  // (the catalogue's settledSeq), then goes on by itself, but only with the form as it was pressed (`form`).
  const [waitFor, setWaitFor] = useState<{ form: string; seq: number } | null>(null);
  const [link, setLink] = useState(false);
  // The link choice the create was sent with: the steps and the result read it, never the switch as it is now.
  const [sentLink, setSentLink] = useState(false);
  // A new Bot starts with Auto-approve On; it is part of the create, so the choice is made before anything exists.
  const [yolo, setYolo] = useState(true);
  // Turning it back On after the person turned it Off names the effect first (the default itself asks nothing).
  const [askYolo, setAskYolo] = useState(false);
  const [instructions, setInstructions] = useState('');
  // Runs on: Hoody AI models unless the person picks Claude Code (offered only where the computer's agent lists bot_backend).
  // Untouched, the create sends the body it always did.
  const [sidePick, setSidePick] = useState(false);
  const [lead, setLead] = useState<LeadForm>({ backend: 'llm', model: '' });
  // What the Bot's agent would refuse in the instructions (too long, a control or invisible character): said at the field,
  // and Create waits on it.
  const textProblem = instructionsProblem(instructions);
  // What the person typed. It makes the drawer dirty on the form only, never in the chooser: a trip to the AI page leaves
  // from the chooser and carries the typed draft (leave.draft), and the Drawer's leave guard cannot tell a trip from any
  // other leave (a dirty drawer stops the trip's navigation on "Discard changes?"). A close asked from the chooser goes
  // back to the form first, so typed input is never dropped without that ask.
  const typed = instructions !== '' || name !== offered;
  const modelNames = { free: providers.FREE_NAME, any: t('model.anyName') };
  // The realm the new Bot goes in (All realms: Global), for the chooser's Claude Code read.
  // The account cards and their models share the Settings read. botScope strips the last key component.
  const into = newBotRealm(coreRealm) ?? coreRealm;
  const mc = useBotChooser(computer, computers, models, model, modelNames, null);
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(open ? computer : undefined);
  const claudeQ = useClaudeSet(computer ? botKey(computer, into, 'agents') : undefined, open);
  const claude = claudeQ.isError ? null : claudeQ.data;
  const modelRef = useRef<HTMLDivElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);
  const aiPage = usePageLink('ai');
  // A trip back from the AI page for this drawer's computer: its draft seeds the fields once.
  const restore = useReturnTrip(open ? initialComputer : undefined, 'newBot');
  // The trip the chooser has had: the chooser unmounts on Back, so it would take the same trip (and its consent) again on
  // every Change. Once the chooser closes after a trip, the trip is not passed again.
  const [tripTaken, setTripTaken] = useState<string | null>(null);
  const trip = restore?.draft?.kind === 'newBot' && restore.id !== tripTaken ? restore : null;

  const offerName = (n: string) => {
    setName(n);
    setOffered(n);
  };
  // The Bot ids a new Bot on `c` cannot take. A Bot id is unique per computer and realm (the agent makes "ops" in two
  // realms of one computer): only the Bots of the realm the new one goes in (All realms: Global, newBotRealm) take a name.
  const takenOn = (c: string | undefined): string[] => {
    const into = newBotRealm(coreRealm) ?? coreRealm;
    return bots.filter((b) => b.computerId === c && b.realm === into).map((b) => b.id);
  };
  // The last name this form suggested itself (never a typed or a trip's name): only that one is swapped when it turns out
  // taken (the Bots list arrived after the drawer opened, or the computer changed).
  const suggested = useRef('');
  // Core's suggestName (crypto, as the Computers drawer): a few draws for one the computer and realm do not hold yet; none
  // free (or no secure random source) leaves the field empty for a typed name, never a name the form would refuse.
  const suggest = (c: string | undefined) => {
    const taken = new Set(takenOn(c));
    let n = suggestName();
    for (let i = 0; i < 8 && n !== '' && taken.has(botIdFromName(n)); i++) n = suggestName();
    if (taken.has(botIdFromName(n))) n = '';
    suggested.current = n;
    offerName(n);
  };
  const reroll = () => suggest(computer);
  useEffect(() => {
    // Closed from the chooser: the next opening starts on the form, so its first render never asks the chooser's reads
    // (Claude Code's, per realm) of the computer the last opening left.
    if (!open) {
      setPicking(false);
      setWaitFor(null);
      return;
    }
    // A trip back seeds what was typed (never its consent: the chooser hands that back only for the same scope).
    const d = restore?.draft?.kind === 'newBot' ? restore.draft : null;
    chosen.current = d !== null;
    const onComputer = d ? d.computer : startComputer(computers, initialComputer, currentComputer).id;
    setComputer(onComputer);
    // A trip back left from the chooser: it opens again and takes the trip (its consent, the provider set up there).
    setPicking(d !== null);
    if (d) {
      suggested.current = '';
      offerName(d.name);
    } else suggest(onComputer);
    setModel(d ? d.model.spec : DEFAULT_MODEL);
    setHeld(null);
    setWhy(null);
    setWaitFor(null);
    setLink(d !== null && !tokenAll && d.link);
    setYolo(true);
    setAskYolo(false);
    setInstructions(d ? d.instructions : '');
    setSidePick(false);
    setLead({ backend: 'llm', model: '' });
    create.reset();
    // Re-initialise only when the drawer opens, or when a trip back arrives for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, restore?.id]);
  // Each computer's create keeps its own outcome: the computer the drawer is on starts clean at every opening and at every
  // change of computer, so an earlier opening's banner never shows again. A running create keeps running; reset never frees
  // a create that may have gone through.
  useEffect(() => {
    if (open && !create.running) create.reset();
    // Only when the drawer opens or its computer changes (the create follows the computer).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, computer]);
  // The start rule again once the computers are read (the drawer may open before the list arrives), until the person chooses.
  const start = startComputer(computers, initialComputer, currentComputer);
  useEffect(() => {
    if (open && !chosen.current && computer === undefined && start.id !== undefined) setComputer(start.id);
  }, [open, computer, start.id]);
  // Consent belongs to the computer: another computer voids it at once, and the old reason with it.
  const pickComputer = (id: string | undefined) => {
    chosen.current = true;
    if (id === computer) return;
    if (pressed) return;
    setComputer(id);
    setHeld((c) => (c?.kind === 'model' ? null : c));
    setWhy(null);
    // Runs on belongs to the computer too: its agent may not run a Bot on Claude Code, and its Claude models are its own. Back to
    // Hoody AI models, so a choice made for another computer never holds Create on one that cannot take it.
    setSidePick(false);
    setLead({ backend: 'llm', model: '' });
  };
  // Into the chooser and back: the body is replaced each way, so focus follows it (the chooser; then the Model row,
  // which names what is held now).
  const openChooser = (small = false, accounts = false) => {
    setSidePick(small);
    setAtAccounts(accounts);
    // Changing the model is not the Create that was pressed: a press waiting on the read ends here.
    setWaitFor(null);
    setPicking(true);
    // Opened at the account cards, the chooser moves the focus there itself (startAt).
    if (!accounts) nextFrame(() => chooserRef.current?.focus());
  };
  const closeChooser = () => {
    if (trip) setTripTaken(trip.id);
    setPicking(false);
    nextFrame(() => modelRef.current?.focus());
  };
  // Escape in the chooser is its Back, never the drawer's close. React order: the chooser's own Escapes (clearing its
  // search, leaving a consent bar, a popover of its own) run first and stop it; what reaches here goes back to the form.
  const chooserKeys = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    closeChooser();
  };
  const onChoose = (c: Choice) => {
    if (!sidePick) setLead({ ...lead, backend: 'llm' });
    setHeld(c);
    setModel(specOf(c));
    setWhy(null);
    closeChooser();
  };
  /** Use it anyway: consent for the held model on this computer, against the evidence shown now. */
  const consent = () => {
    const ev = mc.catalogue.evidence;
    if (!ev || model === '') return;
    setHeld({ kind: 'model', spec: model, readiness: 'unknown', consent: true, scope: ev.scope, seq: ev.seq });
    setWhy(null);
  };
  /** Focus the Model row once what it says is drawn: a web page a frame later, the terminal (no frames) at once. */
  const focusModel = () => {
    if (hostEnv().browserPage === true) requestAnimationFrame(() => modelRef.current?.focus());
    else modelRef.current?.focus();
  };

  const taken = takenOn(computer);
  // The form's own suggestion, still untouched, that the computer and realm shown now already hold: another one is offered.
  const takenKey = taken.join('\n');
  useEffect(() => {
    if (open && name !== '' && name === suggested.current && taken.includes(botIdFromName(name))) suggest(computer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, name, takenKey, computer]);
  const problem = nameProblem(name, taken);
  const result = create.data;
  // Asked only once a first key that can only chat is there to be said (an older agent refuses such a key).
  const accessCap = useKeyAccessCap(computer, open && result?.keyAccess === 'chat');
  const ready = offer?.door === 'ready';
  // Claude Code is sent only to an agent that lists bot_backend (an older one would make the Bot on Hoody AI models without a word).
  const leadStop = lead.backend === 'acp' && (leadCap !== true || runsOnProblem(lead) !== undefined);
  const canSubmit = computer !== undefined && problem === null && textProblem === null && create.outcome !== 'pending' && !(link && !ready) && !leadStop;
  // A refusal the agent pinned to one field (400 bad_request, details.field): an id it reserves that this page's list does
  // not know yet, or instructions it will not take (a <system-reminder> tag): the banner names the field.
  const refusedField = create.outcome === 'failed' && create.code === 'bad_request' ? create.details?.field : undefined;
  const leadField = create.outcome === 'failed' ? create.details?.field : undefined;
  const failedWhy =
    create.code === 'bot_exists' ? t('newBot.name.taken') : leadField === 'delegated_model' || leadField === 'backend' || leadField === 'delegated_agent' ? t(leadRefusalKey(create.code, create.details)) : create.code === 'model_unavailable' ? t('newBot.model.refused') : refusedField === 'id' ? t('newBot.name.reserved') : refusedField === 'instructions' ? t('newBot.refusedInstructions') : undefined;
  const done = create.outcome === 'done' && result;
  const stop = done && result.state !== 'done' ? result.state : null;
  const states = done ? stepStates(result.state, sentLink) : create.outcome === 'pending' ? stepStates('botunknown', sentLink) : (['todo', 'todo', 'todo'] as const);
  const sending = create.running || pressed;
  const busy = sending || create.outcome === 'pending';
  // What a waiting press goes on with: any change to these after the press ends the wait (nothing is sent; Create again).
  // The computer's address and the read's scope are part of it, and so is the link offer's label (it is sent too).
  const sc = mc.catalogue.scope;
  const form = JSON.stringify([computer ?? '', sc ? [sc.account, sc.realm, sc.computer, sc.gen, sc.boot] : null, model, held?.kind === 'model' && held.consent, name, instructions, link, yolo, link ? (offer?.suggestedLabel ?? null) : null, lead.backend, lead.backend === 'acp' ? lead.model.trim() : '', lead.backend === 'acp' ? (lead.agent ?? 'claude') : '']);
  // The form as it was at the press Create last refused: its Try again goes on to create only with that same form.
  const [refusedForm, setRefusedForm] = useState<string | null>(null);
  const waiting = waitFor !== null;
  /** Wait for the computer's models: a read that settles after now (a running one, or one started here; `again`: Try
   *  again, a new read even while one runs), then Create goes on by itself. */
  const waitForRead = (again: boolean) => {
    // Try again with a form changed since the refusal only reads again: Create, pressed, is what sends.
    if (again && refusedForm !== form) {
      mc.catalogue.pressRetry();
      return;
    }
    setWhy(null);
    const floor = (mc.catalogue.settledSeq ?? 0) + 1;
    let seq = floor;
    if (again) {
      // Wait for the read this press asked for, not one already running (it may answer first).
      const f = mc.catalogue.pressRetry();
      seq = typeof f === 'number' ? Math.max(f, floor) : floor;
    } else if (!mc.catalogue.reading) mc.catalogue.retry();
    setWaitFor({ form, seq });
  };
  // The warning below is this computer's (its create is its own change). Its Dismiss frees the holds it showed, taken when
  // it armed, and no create held after them.
  // The create's own Dismiss frees the sends this render shows (the banner's warning keeps the one it opened with).
  const dismiss = create.dismiss;
  /** Create: judged on the newest evidence for the drawer's computer; not ok says why at the Model field and sends nothing.
   *  Not read yet (and the computer has an address to read from): the press waits for the read instead (`waitForRead`);
   *  `settled`: the call the wait makes once its read settled, which never waits again. */
  const submit = (settled = false) => {
    if (!computer || pressed) return;
    const v = mc.judge(held, model);
    if (!v.ok) {
      if (v.why === 'unread' && mc.computer && !settled) return waitForRead(false);
      // No address to read from yet: the computer is not ready (said until the address arrives). Read, yet still unread:
      // the read ended with nothing this drawer can use.
      setWhy(v.why === 'unread' && mc.computer ? 'lost' : v.why);
      setRefusedForm(form);
      focusModel();
      return;
    }
    setWhy(null);
    setWaitFor(null);
    setSentLink(link);
    setPressed(true);
    void create.run({ name, computerId: computer, model, instructions, withLink: link, label: offer?.suggestedLabel ?? '', yolo, ...(lead.backend === 'acp' ? { claude: { model: lead.model.trim() }, ...(lead.agent === 'antigravity' ? { agy: true as const } : {}) } : {}) }).finally(() => setPressed(false));
  };
  const modelName = labelOf(model, models, modelNames);
  const computerName = mc.name;
  // The trip to the AI page: only within this Hub load, and never while Create runs or may have gone through.
  const leave =
    aiPage && computer
      ? {
          origin: { page: 'bots' as const, href: links.newBot(computer), label: t('newBot.title'), focus: 'nb-mc-h' },
          draft: () => ({ kind: 'newBot' as const, name, instructions, link, computer, model: { spec: model, consent: held?.kind === 'model' && held.consent } }),
          blocked: busy ? t('model.wait') : null,
          // Auto-approve is never carried on a trip (a new Bot comes back On): leaving with it Off says so first.
          unsaved: () => [...(yolo ? [] : [t('newBot.auto')]), ...(lead.backend === 'acp' ? [t('model.title')] : [])],
          to: aiLinks.handoff,
        }
      : null;
  // The secret leaves with the drawer: closing resets the change that holds it.
  const close = () => {
    setWaitFor(null);
    create.reset();
    onClose();
  };
  // A waiting press, once its read settled: Create goes on by itself (judged again, as a press is), only on the form, with
  // what was pressed. A read that ended with nothing settled says so; the computer's address going away says it is not ready.
  const settledSeq = mc.catalogue.settledSeq ?? 0;
  useEffect(() => {
    if (!waitFor) return;
    if (!open || picking || waitFor.form !== form || !canSubmit) {
      setWaitFor(null);
      return;
    }
    if (settledSeq < waitFor.seq) {
      if (mc.catalogue.reading && mc.computer) return;
      setWaitFor(null);
      setWhy(mc.computer ? 'lost' : 'unread');
      setRefusedForm(form);
      focusModel();
      return;
    }
    setWaitFor(null);
    submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the wait, the form or the read moves
  }, [waitFor, open, picking, form, canSubmit, settledSeq, mc.catalogue.reading, mc.computer]);
  // "Not ready" lasts only while the computer has no address: once it has one, the next press reads.
  useEffect(() => {
    if (why === 'unread' && mc.computer) setWhy(null);
  }, [why, mc.computer]);

  const model0 = model === '';
  // One truth beside the held model's name: what the chosen computer says about it now (nothing for the Agent's default,
  // which names no model, and nothing before a computer is chosen).
  const ev = mc.catalogue.evidence;
  // The last refusal as the newest evidence holds it now: gone once a newer read makes the held model fine (Create is then
  // pressed again, nothing goes by itself), the judge's current reason while it still is not ('lost' and 'unread' stay
  // until something is read).
  const live = why ? mc.judge(held, model) : null;
  const shownWhy: Why | null = !why || !live || live.ok ? null : live.why === 'unread' ? why : live.why;
  // No address yet (mc.computer null): nothing is being read, so no "Checking" beside it.
  const readiness = computer === undefined || model0 || !mc.computer ? null : !ev || ev.catalogue.state === 'loading' ? 'checking' : providers.readinessOf(ev, model);
  // The computer's model read failed (all of it, or the ready list alone): the Model row's reason then says the check
  // failed, with Try again (and the rejection's details when the read kept them), never "checking".
  const readFailed = shownWhy === 'needs_consent' && (ev?.catalogue.state === 'failed' || (ev?.catalogue.state === 'ok' && ev.catalogue.value.ready === 'failed'));
  const readErr = !readFailed || !ev ? undefined : ev.catalogue.state === 'failed' ? ev.catalogue.err : ev.catalogue.state === 'ok' ? ev.catalogue.value.readyErr : undefined;
  const nameFieldError = problem
    ? t(`newBot.name.${problem}`)
    : create.outcome === 'failed' && (create.code === 'bot_exists' || refusedField === 'id')
      ? failedWhy
      : undefined;
  const footerFailedWhy = nameFieldError && create.outcome === 'failed' && (create.code === 'bot_exists' || refusedField === 'id') ? undefined : failedWhy;
  const modelMeta =
    readiness === null ? null : readiness === 'checking' ? (
      <> · <span className={s.help}>{t('newBot.model.checking')}</span></>
    ) : readiness === 'ready' ? (
      <> · <span className={s.help}>{t(model === DEFAULT_MODEL ? 'newBot.model.included' : 'newBot.model.ready')}</span></>
    ) : readiness === 'needs_key' ? (
      <> · <StatusPill tone="warn" dot>{t('newBot.model.needsSetup')}</StatusPill></>
    ) : readiness === 'gone' ? (
      <> · <StatusPill tone="warn" dot>{t('newBot.model.gone')}</StatusPill></>
    ) : (
      <> · <span className={s.help}>{t('newBot.model.cantTell')}</span></>
    );
  const hostWhy = computer === undefined ? start.why : null;
  // No computer anywhere in the account (All realms: the shell's list; a named realm: the account-wide setup read says
  // so) and an answer (the last one kept through a failed refresh) that offers no Free plan: the paid choices stand in
  // for a form that has nothing to run a Bot on. The old API (legacy) and a read still running keep the form.
  const shell = useShellData();
  const emptyHere = open && !done && computers.length === 0 && shell.computers.length === 0 && !shell.computersRead;
  const setupRead = useSetupState({ enabled: emptyHere && shell.realmId !== 'all' });
  const noComputer = emptyHere && (shell.realmId === 'all' || setupRead.data?.accountComputers === false);
  const availability = useFreePlanStatus(noComputer);
  // A first read that failed with no answer at all: the read's failure with Try again and the paid links, but only over
  // an untouched form (something typed stays; a blip never unmounts a form being filled in).
  const choose = noComputer && availability.active && (availability.status
    ? availability.status.policy !== 'legacy' && !availability.status.offer
    : availability.failed && !typed);
  const replies = lead.backend === 'llm' ? (model0 ? t('newBot.model.inherit') : modelName)
    : t(`model.member.${formAgentOf(lead)}`);
  const member = lead.backend === 'acp' ? formAgentOf(lead) : undefined;
  // The address the link gets: the label Create sends (the offer's suggestion), so the preview is the address made.
  const previewSlug = offer?.suggestedLabel ?? '';
  const address = offer ? previewUrl('', offer.zone, previewSlug) : '';
  const doorShut = link && offer !== undefined && offer.door !== 'ready';
  // The link switch is on and the offer is not read (still loading, or its read failed): Create waits on it, so the line
  // under the switches says so and what to do, as a shut door does.
  const linkUnread = link && offer === undefined;
  const linkWarn =
    !link ? undefined : !offer ? t('newBot.linkUnread') : offer.door !== 'ready' ? t(`link.door.${offer.door}`) : undefined;
  const linkReadyNote =
    link && offer && offer.door === 'ready'
      ? offer.zoneFrom === 'platform'
        ? t('link.platformPreview', { url: address })
        : address ? t('newbot.linkWill', { address: address.replace('https://', '') })
        : previewSlug ? t('link.nameOnly', { name: previewSlug }) : t('link.noZone')
      : undefined;
  // Off, the switch's help says what a link gives: an address under the platform's own Bot domain (named once it is known),
  // or why this account cannot have one now.
  const linkOffNote = !offer || (offer.door === 'ready' && offer.zone === '') ? t('newbot.linkOffAny')
    : offer.door === 'ready' ? t('newbot.linkOff', { zone: `.${offer.zone}` }) : t(`link.door.${offer.door}`);
  // What it may do, and how it is reached. Under the group, about the link: why it cannot be given here (Create waits on
  // it). On, the switch's help says who can use the link (only with a key; Create makes the first, its secret appears once),
  // and, once the offer is read, the address it will get on the line above.
  const access = (
    <SettingGroup variant="field" label={t('newBot.g.access')}>
      {/* On for a Bot made here (Allow everything): what it allows, then how to turn it off later. Off says what still asks. */}
      <SettingSwitch label={t('newBot.auto')} help={`${yolo ? t('allow.newOn') : t('allow.newOff')} ${yolo ? t('allow.laterOn') : t('allow.laterOff')}`} isSelected={yolo} onChange={(on) => (on ? setAskYolo(true) : setYolo(false))} isDisabled={busy} />
      <SettingSwitch label={t('newBot.link')} help={tokenAll ? t('newBot.linkTokenAll') : link ? (linkReadyNote ? <><span>{linkReadyNote}</span><br /><span>{t('newbot.shared')}</span></> : t('newbot.shared')) : linkOffNote} isSelected={link} onChange={setLink} isDisabled={busy || tokenAll} />
    </SettingGroup>
  );

  return (
    <Drawer overlayId="bots-new-bot-drawer" resizeKey="bots-new-bot"
      isOpen={open}
      onOpenChange={(o) => {
        if (o) return;
        if (picking && typed) closeChooser();
        else close();
      }}
      size="md"
      title={picking ? t('newBot.model.pick') : t('newBot.title')}
      subtitle={!picking && !done ? t('newbot.intro') : undefined}
      {...(picking ? { onBack: closeChooser, backLabel: t('newBot.model.back') } : {})}
      dirty={Boolean(result?.secret) || (!done && !picking && typed)}
      discardText={result?.secret ? t('secret.closeAsk') : undefined}
      discardLabel={result?.secret ? t('secret.closeNow') : undefined}
      footer={
        picking || choose ? undefined : done ? (
          <DrawerFooter
            cancelLabel={t('ui.close')}
            submitLabel={t('newBot.open')}
            isDisabled={!result.botKey}
            onSubmit={() => {
              if (result.botKey) {
                const key = result.botKey;
                close();
                onOpenBot(key, sentLink && result.state === 'nolink');
              }
            }}
          />
        ) : (
          <DrawerFooter
            cancelLabel={t('ui.cancel')}
            submitLabel={t('newBot.create')}
            busy={sending}
            waiting={waiting}
            pending={create.outcome === 'pending'}
            isDisabled={!canSubmit}
            onSubmit={() => submit()}
            note={
              <>
                {!computer && hostWhy?.kind === 'none' && <FreePlanAvailability compact title={t('list.computerRequired')} />}
                {!computer && !hostWhy && <PanelHint icon="computer">{t('newbot.chooseHost')}</PanelHint>}
                {create.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('newBot.maybe')} body={t('newBot.maybeBody')} attempt={heldAttempt(create)} onCheck={() => create.readBack()} onDismiss={dismiss} />}
                {create.outcome === 'not_sent' && <OutcomeBanner kind="failed" title={t('newBot.notSent')} body={t('newBot.notSentBody')} />}
                {create.outcome === 'failed' && (footerFailedWhy !== undefined || !nameFieldError) && <OutcomeBanner kind="failed" title={t('newBot.failed')} body={footerFailedWhy} />}
              </>
            }
          />
        )
      }
    >
      {choose ? <FreePlanAvailability title={t('list.computerRequired')} onRefresh={availability.refresh} mode={!availability.status ? 'unknown'
        : availability.status.next?.kind === 'replacing' ? 'replacing' : availability.status.holding ? 'owned' : availability.status.policy === 'unavailable' ? 'unavailable' : 'choices'} />
      : <div className={s.drawerForm}>
        {(create.running || create.outcome === 'pending' || (done && stop !== null)) && <StepHeader states={states} withLink={sentLink} running={create.running} />}
        {done ? (
          <>
            {stop ? (
              <OutcomeBanner
                kind={stop === 'nametaken' || stop === 'exists' || stop === 'keylocked' || stop === 'runsignored' ? 'failed' : 'pending'}
                title={t(`newBot.stop.${stop}.title`)}
                body={stop === 'runsignored' ? t(lead.agent === 'antigravity' ? 'model.agyIgnored' : 'model.claudeIgnored') : t(`newBot.stop.${stop}.body`)}
              />
            ) : (
              <OutcomeBanner kind="done" title={t('newBot.done')} body={t('widget.nameOn', { name, computer: computerName })} />
            )}
            {/* A link just made takes a minute or two to start working: the API's check says when it does; when it cannot say, the kit's note. */}
            {!stop && result.link ? <LinkReady link={result.link} botKey={result.botKey ?? ''} fallback={<PropagatingNote variant="created" />} /> : null}
            {result.secret && (
              <>
                <SecretField label={t('keyForm.keyLabel')} value={result.secret} description={t('secret.note')} onWipe={() => create.reset()} />
                <MadeAccess access={result.keyAccess} cap={accessCap} />
                <KeyShare key={issueKey(result)} secret={result.secret} url={result.link?.url || undefined} />
              </>
            )}
          </>
        ) : picking ? (
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape from anything in the chooser is its Back; the chooser's own controls stay the interactive elements
          <div ref={chooserRef} tabIndex={-1} onKeyDown={chooserKeys}>
            <ModelChooser
              id="nb-mc"
              label={t('model.title')}
              catalogue={computer ? mc.catalogue : null}
              computer={mc.computer}
              value={member && !sidePick ? '' : model}
              choice={member && !sidePick ? null : held}
              onChoose={onChoose}
              rules={mc.rules}
              purpose="bot"
              defaultSpec={DEFAULT_MODEL}
              fallback={mc.fallback}
              offer={{ endpoint: true }}
              accountRealm={into}
              startAt={atAccounts ? 'accounts' : undefined}
              // The small model runs beside Claude Code: only a provider's model can be it, so only OpenAI's card stands there.
              accounts={sidePick ? undefined : botAccounts(claude, member, (id) => {
                setLead(selectAccount(lead, id));
                closeChooser();
              }, leadCap, leadCapRetry)}
              leave={leave}
              restore={trip}
              isDisabled={busy}
            />
          </div>
        ) : (
          <div className={styles.form}>
            <FormSection label={t('newBot.g.bot')}>
              {hostEnv().browserPage === true && <Preview name={name} computer={computer ? computerName : undefined} replies={!member && model0 ? t('newbot.inherited') : replies} link={link} />}
              <div className={styles.identity}>
                <PickerField label={t('picker.computer.label')} description={hostWhy ? (hostWhy.kind === 'none' ? t('newBot.host.none') : t(`newBot.host.${hostWhy.kind}`, { name: hostWhy.name })) : realmLine}>
                  <ComputerPicker label={t('picker.computer.label')} computers={pickRows} value={computer} onChange={pickComputer} placeholder={t('picker.computer.placeholder')} isDisabled={sending} />
                </PickerField>
                <TextField
                  label={t('newBot.name')}
                  description={botIdFromName(name) === name ? undefined : t('newBot.nameHelp', { id: botIdFromName(name) || '—' })}
                  value={name}
                  onChange={setName}
                  isDisabled={sending}
                  errorMessage={nameFieldError}
                  suffix={<IconButton icon="reload" size="sm" label={t('newBot.reroll')} isDisabled={sending} onPress={reroll} />}
                />
              </div>
            </FormSection>
            <FormSection title={t('newBot.g.access')}>
              {/* Keep both switches mounted when the link status changes; show a warn band only when a link cannot be made. */}
              <Band tone="warn" attach={access} /* noDetails: read from the offer (why a link cannot be given here); nothing was sent */>
                {doorShut || linkUnread ? linkWarn : undefined}
              </Band>
            </FormSection>
            <FormSection label={t('newBot.g.runtime')}>
              <div className={s.field} ref={modelRef} tabIndex={-1} id="nb-model">
                <Stack gap={2}>
                  <Row justify="between">
                    <PickerField label={t('model.title')} description={member ? t(`model.via.${member}`, { computer: computerName }) : undefined}>
                      <Row gap={1} wrap>{replies}{!member && <SpeedBars spec={model} onOwn={computer !== undefined && !busy ? () => openChooser(false, true) : undefined} />}{!member && modelMeta}</Row>
                    </PickerField>
                    {computer === undefined ? (
                      <ReasonButton variant="secondary" size="sm" reason={t('newBot.model.needComputer')} name={t('newBot.model.changeName')}>
                        {t('newBot.model.changeName')}
                      </ReasonButton>
                    ) : (
                      <Button size="sm" isDisabled={busy} onPress={() => openChooser()}>
                        {t('newBot.model.changeName')}
                      </Button>
                    )}
                  </Row>
                  {!member && computer !== undefined && (
                    // The person's own plan is a way to run this Bot, not a hidden setting of the chooser: said here, and one press away.
                    // The marks are items of the row itself: the terminal draws none, and its line then starts at the edge.
                    <Row gap={2}>
                      <Icon name="claude" size="sm" />
                      <Icon name="openai" size="sm" />
                      <Icon name="google" size="sm" />
                      <TextButton className={styles.ownLink} isDisabled={busy} onPress={() => openChooser(false, true)}>{t('newbot.ownAccount')}</TextButton>
                    </Row>
                  )}
                  {member && (
                    <>
                      <SettingGroup variant="field" label={replies}>
                        <RunsOnFields key={member} form={lead} onChange={setLead} disabled={busy} cap={leadCap} claude={claude} computer={computerName} />
                      </SettingGroup>
                      <RunsOnNeeds claude={claude} computer={computerName} agy={member === 'antigravity'} />
                      <Row justify="between">
                        <PickerField label={t('model.small')} description={t('newbot.smallModel')}>
                          <Row gap={1} wrap>{model0 ? t('newBot.model.inherit') : modelName}<SpeedBars spec={model} />{modelMeta}</Row>
                        </PickerField>
                        <Button size="sm" aria-label={t('model.changeSmall')} isDisabled={busy} onPress={() => openChooser(true)}>
                          {t('newBot.model.change')}
                        </Button>
                      </Row>
                    </>
                  )}
                  {waiting ? (
                    <Row gap={2} align="center">
                      <Spinner />
                      <RowNote>{t('newBot.model.waiting', { computer: computerName })}</RowNote>
                    </Row>
                  ) : (
                    shownWhy && (
                      <Stack gap={2}>
                        <Row gap={2} wrap align="center">
                          <RowNote>
                            {shownWhy === 'lost'
                              ? t('model.why.lost', { computer: computerName })
                              : readFailed && shownWhy === 'needs_consent'
                                ? t('newBot.model.readFailed', { model: modelName === t('model.anyName') ? t('model.anyNameMid') : modelName, computer: computerName })
                                : shownWhy === 'needs_setup'
                                  ? t('newBot.model.setup', { model: modelName, computer: computerName })
                                  : whyText(t, shownWhy, modelName, computerName)}
                          </RowNote>
                          {(shownWhy === 'lost' || readFailed) && (
                            <TextButton onPress={() => waitForRead(true)}>{t('action.tryAgain')}</TextButton>
                          )}
                          {shownWhy === 'needs_consent' && (
                            <TextButton onPress={consent}>{t('model.useAnyway')}</TextButton>
                          )}
                        </Row>
                        {readErr ? <Band tone="warn" size="table" error={readErr}>{undefined}</Band> : null}
                      </Stack>
                    )
                  )}
                </Stack>
              </div>
              {computer !== undefined && <RunsOnCapFailed cap={leadCap} computer={computerName} onRetry={leadCapRetry} />}
              <TextField label={t('newbot.instructions')} description={t('newBot.moreGuard')} placeholder={t('newBot.instructionsHelp')} multiline rows={2} value={instructions} onChange={setInstructions} isDisabled={sending} errorMessage={textProblem ? t(`newBot.instr.${textProblem}`) : undefined} />
            </FormSection>
          </div>
        )}
      </div>}
      <ConfirmDialog
        overlayId="bots-new-bot-autoapprove"
        isOpen={askYolo}
        onOpenChange={setAskYolo}
        title={t('allow.confirmTitle')}
        body={t('allow.confirmBody')}
        // The switch only changes the form: Create Bot makes it (the first line says so).
        consequences={allowConfirmLines(t, 'create')}
        confirmLabel={t('allow.confirmDraft')}
        onConfirm={() => {
          setYolo(true);
          setAskYolo(false);
        }}
      />
    </Drawer>
  );
}
