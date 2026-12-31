// The state and the one send of "a command on this computer", shared by the windows that ask for one: Keep a program
// running (../keep) and Run a program (../runwin). Each draws its own fields; what is checked, sent, held, checked again
// and said is written here once.
// Keep it adds a program (programs/add); Run once starts a temporary one (quick-start). The fields follow the sandbox editor's form (Drawer, Stack of kit
// fields, Outcome line in the footer); the send and its proofs are add.ts's. A refusal stays in the drawer, where
// the person fixes it; a send that reached the computer closes it, and the page opens the new row. A send whose
// outcome is unknown stays held in core (any tab, after a reload): the drawer shows it, with Check (a read, never a
// resend) and a warned Dismiss. A result that comes back after a switch to another account, realm or computer is
// still told (toast) and touches nothing else: its row is the old computer's, and the drawer (maybe a new draft for
// the new computer) is not its. A program kept may carry Advanced fields and a sandbox (the Sandbox panel's own fields,
// SandboxFields, judged against the draft); its environment values never appear in a note, a toast or a log.
import { useAttemptsVersion, type Target } from '@core';
import { showToast, useStrings, type EnvRow as KitEnvRow, type StringKey } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { checkHeld, heldAdds, sendAdd, type AddOutcome, type CheckResult } from './add';
import { EMPTY_ADD, checkAdd, type AddField, type AddForm } from './addform';
import { EMPTY_ADVANCED, advancedBody, checkAdvanced, draftFacts, forOnce, type AdvField, type Advanced } from './advanced';
import { noteAdded } from '../run/soon';
import { usePart } from './data';
import { ENTER_SENDS } from '../parts/listPlan';
import { EMPTY_FORM, check as checkSandbox, formRestricts, toBlock, type Field as SbField, type Form as SbForm, type Preset } from './form';
import { text as sbText } from './SandboxEditor';
import stateStrings from '@kit/states/strings.en.json';
import strings from './strings.en.json';

type Key = StringKey<typeof strings>;

/** A form put aside, with the account, realm and computer it was typed for. */
export interface Aside {
  part: string;
  form: AddForm;
  adv: Advanced;
  env: KitEnvRow[];
  sb: SbForm;
  sbUsed: Preset | null;
  policyTouched: boolean;
  advOpen: boolean;
  sbOpen: boolean;
  /** Handed over after a press that found problems: they are marked there at once. */
  showErrors?: boolean;
}

// The text fields a problem can mark, in the order the form draws them.
const FOCUS_ORDER: readonly (AddField | AdvField)[] = ['command', 'directory', 'port', 'rangeStart', 'rangeEnd', 'portParam', 'name', 'user', 'startSecs', 'logSizeMb', 'logBackups'];

export type Shown = Extract<AddOutcome, { kind: 'refused' | 'notSent' | 'stale' }> | null;

export interface UseAddInput {
  target: Target | null;
  /** The send made this row: the page reads the list and opens it. With '' it only reads the list. */
  onAdded: (key: string) => void | Promise<void>;
  openAsked?: boolean;
  onOpenTaken?: (() => void) | undefined;
  onAppOpened?: ((key: string) => void) | undefined;
  aside?: { current: Aside | null } | undefined;
  /** The window's own open state, when the window keeps it (its address). */
  openState?: readonly [boolean, (open: boolean) => void];
  /** What the form starts with (default: a program kept, not started with the computer). A constant: it is compared. */
  empty?: AddForm;
  /** The window has its own Computer field: another computer keeps what was typed and leaves the window open. */
  keepTyped?: boolean;
  /** What the window fills in for the person (a name). It is checked and sent; the fields show what was typed. */
  complete?: (typed: AddForm, adv: Advanced) => AddForm;
  /** A send found problems in these fields, by the button or by Enter: the window opens the parts that hold them. */
  onMarked?: (fields: readonly string[]) => void;
}

export function useAdd({ target, onAdded, openAsked = false, onOpenTaken, onAppOpened, aside, openState, empty = EMPTY_ADD, keepTyped = false, complete, onMarked }: UseAddInput) {
  const t = useStrings(strings);
  const ts = useStrings(stateStrings);
  useAttemptsVersion();
  const part = usePart();
  const ownOpen = useState(false);
  const [open, setOpen] = openState ?? ownOpen;
  // What was typed; `form` is that with what the window fills in by itself (a name made from the command).
  const [typed, setForm] = useState<AddForm>(empty);
  const [adv, setAdv] = useState<Advanced>(EMPTY_ADVANCED);
  // The environment rows, as the kit editor keeps them (row ids); `advIn` reads them as name/value.
  const [env, setEnv] = useState<KitEnvRow[]>([]);
  const envNext = useRef(1);
  const [sb, setSb] = useState<SbForm>(EMPTY_FORM);
  const [sbUsed, setSbUsed] = useState<Preset | null>(null);
  const [advOpen, setAdvOpen] = useState(false);
  const [sbOpen, setSbOpen] = useState(false);
  // Bumped by a submit that found problems: after that render, focus goes to the first marked field.
  const [focusTick, setFocusTick] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);
  // Each text field's own input (the kit's inputRef), by field: where there is no DOM to search (the terminal), the
  // first marked field takes the focus through it.
  const inputs = useRef<Partial<Record<AddField | AdvField, { focus: () => void } | null>>>({});
  const inputOf = (f: AddField | AdvField) => (el: { focus: () => void } | null) => void (inputs.current[f] = el);
  // Enter in a one-line field sends as the primary does, where listPlan says so (the terminal): through send, so the
  // page's own check runs first and marks every field with a problem, the first one taking the focus.
  const sendRef = useRef<() => void>(() => undefined);
  const onEnter = (e: { key: string; preventDefault: () => void }) => {
    if (!ENTER_SENDS || e.key !== 'Enter') return;
    e.preventDefault();
    sendRef.current();
  };
  // The same Enter in a number field, which hands over its number first.
  const onNumberEnter = ENTER_SENDS ? () => sendRef.current() : undefined;
  const [policyTouched, setPolicyTouched] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  // The parts (account | realm | computer) with a send of this drawer out, set at the press itself, before any render:
  // two Enters in one keystroke chunk (a terminal reads both at once) or two presses in one tick send once. `busy` is
  // the render's copy and is seen only after the next render. A send out on one part never blocks another part's.
  const sending = useRef(new Set<string>());
  const [shown, setShown] = useState<Shown>(null);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<{ hold: string; r: CheckResult['kind'] | 'notStopped'; name: string } | null>(null);
  const mounted = useRef(true);
  // Set in setup too: StrictMode runs cleanup then setup again on a live mount.
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);

  // Another account, realm or computer: the form and its notes belong to the old one.
  const partRef = useRef(part);
  useEffect(() => {
    if (partRef.current === part) return;
    partRef.current = part;
    if (keepTyped) {
      // The window's own Computer field changed it: what was typed is meant for the new computer.
      setShown(null);
      setChecked(null);
      setBusy(sending.current.has(part));
      setChecking(false);
      return;
    }
    setOpen(false);
    setForm(empty);
    setAdv(EMPTY_ADVANCED);
    setEnv([]);
    setSb(EMPTY_FORM);
    setSbUsed(null);
    setAdvOpen(false);
    setSbOpen(false);
    setPolicyTouched(false);
    setShowErrors(false);
    setShown(null);
    setChecked(null);
    // An old part's send or Check still in flight is its own (core holds it); this part's drawer is free, unless a send
    // of this very part is still out (a switch away and back while it was).
    setBusy(sending.current.has(part));
    setChecking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the part is the trigger
  }, [part]);

  // The link's ask opens the form on the computer shown, once: the ask is dropped as it is taken.
  // After the part reset above, so a part that changes in the same commit (the computer shown arriving) never closes it.
  useEffect(() => {
    if (!openAsked || !target) return;
    setOpen(true);
    onOpenTaken?.();
  }, [openAsked, target, onOpenTaken]);

  const keep = typed.mode === 'keep';
  const held = heldAdds(target);
  const pend = held[0];
  // The sandbox and most of Advanced belong to a program kept: a run once shows and sends its folder and variables only.
  const sandboxed = keep && formRestricts(sb);
  const advIn: Advanced = { ...adv, env: env.map((r) => ({ name: r.key, value: r.value })) };
  const form = complete ? complete(typed, advIn) : typed;
  const facts = draftFacts(form, advIn);
  const advProblems = checkAdvanced(keep ? advIn : forOnce(advIn), sandboxed);
  // A touched sandbox form is checked even when it restricts nothing yet, so a mistyped limit is never dropped quietly.
  const sbTouched = keep && JSON.stringify(sb) !== JSON.stringify(EMPTY_FORM);
  const sbProblems = sbTouched ? checkSandbox(sb, facts) : [];
  const problems = [...checkAdd(form), ...advProblems, ...sbProblems];
  const errOf = (f: AddField) => {
    const p = showErrors ? problems.find((x) => x.field === f) : undefined;
    return p ? t(`np.err.${p.code}` as Key) : undefined;
  };
  // The sandbox's refusals of the program's own folder: marked on the Working folder field too, so it is in sight.
  const sbDirProblem = sbProblems.find((x) => x.field === 'program' && (x.code === 'runUser' || x.code === 'privateTmpDirectory'));
  const advErr = (f: Exclude<AdvField, 'env'>) => {
    if (!showErrors) return undefined;
    const hit = advProblems.find((x) => x.field === f);
    if (hit) return t(`np.err.${hit.code}` as Key);
    return f === 'directory' && sbDirProblem ? sbText(t, sbDirProblem) : undefined;
  };
  const sbErrOf = (f: SbField) => {
    const hit = sbProblems.find((x) => x.field === f);
    return hit && showErrors ? sbText(t, hit) : undefined;
  };
  // The environment's sandbox refusals are marked on its rows (checkAdvanced), not repeated here.
  const sbProgramProblems = sbProblems.filter((x) => x.field === 'program' && !x.code.startsWith('env.'));
  const set = <K extends keyof AddForm>(k: K) => (v: AddForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setShown(null);
  };
  // While a send is in flight the Advanced and sandbox handlers change nothing (the fields are held too): what was
  // sent is what stays shown, whatever reaches a handler.
  const setA = <K extends keyof Advanced>(k: K) => (v: Advanced[K]) => {
    if (busy) return;
    setAdv((a) => ({ ...a, [k]: v }));
    setShown(null);
  };
  const setS = <K extends keyof SbForm>(k: K) => (v: SbForm[K]) => {
    if (busy) return;
    setSb((f) => ({ ...f, [k]: v }));
    setSbUsed(null);
    setShown(null);
  };
  const dirty = JSON.stringify(typed) !== JSON.stringify(empty) || JSON.stringify(advIn) !== JSON.stringify(EMPTY_ADVANCED) || JSON.stringify(sb) !== JSON.stringify(EMPTY_FORM);

  const reset = () => {
    setForm(empty);
    setAdv(EMPTY_ADVANCED);
    setEnv([]);
    setSb(EMPTY_FORM);
    setSbUsed(null);
    setAdvOpen(false);
    setSbOpen(false);
    setPolicyTouched(false);
    setShowErrors(false);
    setShown(null);
  };

  // Put aside: what was typed goes to the page's memory and the drawer closes. `then` runs after that render, when the
  // drawer's question about unsaved changes is gone with it: nothing is lost, so nothing is asked. `keepIt` false: the
  // form is done with (an app was opened by the name alone).
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const putAside = (then: () => void, keepIt = dirty) => {
    if (busy) return;
    if (aside) aside.current = keepIt ? { part, form: typed, adv, env, sb, sbUsed, policyTouched, advOpen, sbOpen } : null;
    setOpen(false);
    reset();
    setLeaving(() => then);
  };
  useEffect(() => {
    if (!leaving) return;
    setLeaving(null);
    leaving();
  }, [leaving]);
  /** Everything typed goes to another window that keeps this state too (Run a program, Keep a program running): it takes it
   *  as it opens. `then` moves on after this form is empty, so nothing asks about unsaved changes. */
  const handOver = (to: { current: Aside | null }, then: () => void) => {
    if (busy) return;
    to.current = { part, form: typed, adv, env, sb, sbUsed, policyTouched, advOpen, sbOpen, showErrors };
    reset();
    setLeaving(() => then);
  };
  // Opened again on the same computer: what was put aside is back, once. Another computer's form is dropped.
  useEffect(() => {
    const was = aside?.current;
    if (!open || !was) return;
    aside.current = null;
    if (was.part !== part) return;
    setForm(was.form);
    setAdv(was.adv);
    setEnv(was.env);
    envNext.current = Math.max(0, ...was.env.map((r) => Number(r.id) || 0)) + 1;
    setSb(was.sb);
    setSbUsed(was.sbUsed);
    setPolicyTouched(was.policyTouched);
    setAdvOpen(was.advOpen);
    setSbOpen(was.sbOpen);
    if (!was.showErrors) return;
    setShowErrors(true);
    setArrived(true);
  }, [open, part, aside]);
  // It came with problems that were found in the other window: marked and in sight here, as after a press.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!arrived) return;
    setArrived(false);
    if (!problems.length) return;
    onMarked?.(problems.map((p) => p.field));
    setFocusTick((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it arrives
  }, [arrived]);
  // Something typed besides the name: opening an app from the line under the name then keeps the form.
  const moreThanName = JSON.stringify({ ...typed, name: '' }) !== JSON.stringify(empty) || JSON.stringify(advIn) !== JSON.stringify(EMPTY_ADVANCED) || JSON.stringify(sb) !== JSON.stringify(EMPTY_FORM);
  const appOpened = (key: string) => putAside(() => onAppOpened?.(key), moreThanName);

  // `from`: the part the send or check started in. After a switch the drawer is the new part's: left as it is.
  const opened = async (key: string, from: string) => {
    if (partRef.current !== from) return;
    setOpen(false);
    reset();
    // Until the list knows it, the page says that it is being added.
    noteAdded(from, key);
    await onAdded(key);
  };
  /** Check again found an earlier send's program. A new program begun in the form meanwhile stays, with the drawer: the
   *  toast says what was found and the list is read again. An empty form closes and the found program opens. `hold`: the
   *  earlier send, answered now, so a refusal that named it ("still has no answer") goes. */
  const dirtyNow = useRef(dirty);
  dirtyNow.current = dirty;
  const openEarlier = async (key: string, from: string, hold: string) => {
    if (partRef.current === from && dirtyNow.current) {
      setShown((s) => (s?.kind === 'notSent' && s.why === 'held' && s.heldId === hold ? null : s));
      await onAdded('');
    } else await opened(key, from);
  };

  const send = async () => {
    setShowErrors(true);
    // A marked field must be in sight: open every section that holds one, then focus the first (after the render).
    if (advProblems.length || sbDirProblem) setAdvOpen(true);
    if (sbProblems.length) setSbOpen(true);
    if (problems.length) {
      onMarked?.(problems.map((p) => p.field));
      setFocusTick((n) => n + 1);
    }
    const from = partRef.current;
    if (problems.length || !target || busy || sending.current.has(from)) return;
    sending.current.add(from);
    setBusy(true);
    setShown(null);
    const block = sandboxed ? toBlock(sb) : null;
    const extra = { body: { ...advancedBody(keep ? advIn : forOnce(advIn)), ...(block ? { sandbox: block } : {}) }, env: advIn.env };
    let out: Awaited<ReturnType<typeof sendAdd>>;
    try {
      out = await sendAdd(form, target, extra);
    } finally {
      // Only this send's own part is freed: a send of another account, realm or computer keeps its own guard.
      sending.current.delete(from);
    }
    if (!mounted.current) return;
    if (partRef.current === from) setBusy(false);
    if (out.kind === 'done') {
      // The words follow what was asked (add or run once), never the row key: a 2xx whose row could not be found has
      // none, and says so (nothing opens).
      const found = out.key !== '';
      const once = out.mode === 'once';
      showToast({ title: found ? t(once ? 'np.done.once' : 'np.done.keep', { name: out.name }) : t(once ? 'np.done.onceUnlisted' : 'np.done.keepUnlisted', { name: out.name }), tone: 'ok' });
      await opened(out.key, from);
    } else if (out.kind === 'doneProblem') {
      const body = out.withheld ? t('np.out.withheld') : out.text;
      const { name } = out;
      const once = out.mode === 'once';
      // The plain sentence first; the computer's own words behind Details.
      showToast({ title: t(once ? 'np.problem.once' : 'np.problem.keep', { name }), ...(body ? { action: { from: 'any' as const, label: ts('err.details'), onAction: () => void showToast({ title: t(once ? 'np.problem.once' : 'np.problem.keep', { name }), body, tone: 'warn' /* noDetails: these are the details */ }) } } : {}), tone: 'warn' /* noDetails: the row exists; add.ts keeps the daemon's cleaned text (body), never the rejection, and withholds one that holds an environment value */ });
      await opened(out.key, from);
    } else if (partRef.current !== from) {
      // A pending send is the old part's band (core holds it); a refusal is the old form's.
      return;
    } else if (out.kind === 'pending') {
      // The send is the band's now (held in core); the form starts over, so closing asks nothing.
      setChecked(null);
      reset();
    } else {
      setShown(out);
    }
  };
  sendRef.current = () => void send();

  const check = async (hold: string, name: string) => {
    if (!target || checking) return;
    setChecking(true);
    const from = partRef.current;
    const r = await checkHeld(hold, target);
    if (!mounted.current) return;
    if (partRef.current === from) setChecking(false);
    if (r.kind === 'proved') {
      setChecked(null);
      if (r.start === 'started') showToast({ title: t('np.found.once'), tone: 'ok' });
      else if (r.start === 'notStarted') showToast({ title: t('np.problem.once', { name }), tone: 'warn' /* noDetails: read from the list (status failed); there is no rejection */ });
      else showToast({ title: t('np.found.onceUnknown', { name }), tone: 'info' });
      await openEarlier(r.key, from, hold);
      return;
    }
    if (r.kind === 'found') {
      // Not this send's success: the list cannot say who made it (add.ts).
      setChecked(null);
      showToast({ title: t('np.found.keep', { name }), tone: 'info' });
      await openEarlier(r.key, from, hold);
      return;
    }
    if (partRef.current === from) setChecked({ hold, r: r.kind, name });
  };

  // The marked fields that have an input of their own, in the order the form draws them.
  const marked = FOCUS_ORDER.filter((f) => problems.some((p) => p.field === f) || (f === 'directory' && sbDirProblem !== undefined));
  const markedRef = useRef(marked);
  markedRef.current = marked;
  useEffect(() => {
    if (!focusTick) return;
    const first = formRef.current?.querySelector<HTMLElement>('input[aria-invalid="true"], textarea[aria-invalid="true"], [role="radiogroup"][aria-invalid="true"] input, [data-np-focus]');
    if (first) {
      first.focus();
      return;
    }
    // No such element (the terminal draws no DOM inputs): the first marked field's own input, which the kit scrolls
    // into view as it takes the focus. Without it the focus stayed on the button, with the marked field off screen.
    for (const f of markedRef.current) {
      const el = inputs.current[f];
      if (el) {
        el.focus();
        return;
      }
    }
  }, [focusTick]);

  return {
    t, part, open, setOpen, typed, form, setForm, setPolicyTouched, policyTouched, keep, set, setShown, reset, dirty, busy, shown, showErrors,
    adv, setA, env, setEnv, envNext, advOpen, setAdvOpen, advProblems, advErr, errOf, problems,
    sb, setSb, sbUsed, setSbUsed, sbOpen, setSbOpen, setS, sbErrOf, sbProgramProblems, sandboxed, facts,
    pend, checked, setChecked, checking, check, mounted, send, putAside, handOver, appOpened, formRef, inputOf, onEnter, onNumberEnter,
  };
}

export type Add = ReturnType<typeof useAdd>;
