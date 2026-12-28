// The parts of the New schedule window that the web and the terminal share: its fields and choices, what its two sides say, and how
// a press on Create ends. New.tsx and New.term.tsx only decide where they stand.
import {
  ActionMenu, Band, Button, ConfirmDialog, DateTimeField, Disclosure, FormFooter, type FormFooterProps, FormSection, type IconName, ModelPickPanel, NumberField, PickCard, Popover, Row, RowNote, SegmentedControl, Stack, TextButton, TextField, TimeField, modelLevels, useIsPhone, useLevelName, useStrings,
  type AskStartOutcome, type OutcomeLike, type StringKey, type ThinkingLevel,
} from '@kit';
import { providers } from '@core';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { SaveArgs } from '../data';
import { MAX_NAME, type SchedRow, mask } from '../logic';
import { CHOICES, COMPLETE, type Kind, TIMED } from '../newTime';
import strings from '../strings.en.json';
import { DayPicker } from './DayPicker';
import { type AiPick, EXAMPLES, type NewForm, choiceWords, hourOf, longDay, useNewForm, whenWords } from './newForm';
import { type Zone, relText } from './words';

type Key = StringKey<typeof strings>;
export type NewSave = Omit<SaveArgs, 'row' | 'computer'>;
/** The AI chosen for a task and how hard it thinks. */
export interface AiChoice { model: string; level: ThinkingLevel }

export interface NewProps {
  /** The computer's name. */
  name: string;
  now: number;
  zone: Zone;
  busy: boolean;
  /** Why nothing can be saved now (its computer does not run), as the page's Band. */
  lost?: ReactNode;
  outcome: OutcomeLike | undefined;
  /** Check again; none for an earlier save no read can confirm. */
  onCheck?: () => void;
  checking: boolean;
  /** A check found nothing: the person may release the held save. */
  stuck?: boolean;
  /** Another new schedule sent earlier on this computer is held (READ_BACK_FIRST): only the person can release it. */
  earlier?: boolean;
  /** Releases exactly the held save `held` named when the question was opened. */
  onForget?: (held: unknown) => void;
  held?: unknown;
  /** What the save that is held sent, in words, from whichever opening. */
  sent?: Made;
  /** The save this opening sent is done, or one a Check again found, maybe an earlier opening's (`words`: what that one sent);
   *  its row once a read lists it. */
  saved?: { row?: SchedRow; words?: Made };
  onSave: (a: NewSave, words: Made) => void;
  /** Shows the saved schedule in the list. */
  onShow: (row: SchedRow) => void;
  onClose: () => void;
  onScripts?: () => void;
  /** Only while Ask is on (both or neither). Send starts a NEW Agent conversation with the message on the AI chosen here and tells
   *  each outcome change to `onStart`, which answers whether this window still showed it. The other opens the Agent panel. */
  onAskSend?: (text: string, ai: AiChoice, onStart: (o: AskStartOutcome) => boolean) => void;
  onAskPanel?: () => void;
  /** With Ask off: this computer's Bots, the only way to the agent then. */
  onBots?: () => void;
}

// ── The box: what should happen, and its three answers ───────────────────────

const KINDS: readonly Kind[] = ['ai', 'command', 'web', 'script'];
const MARK: Record<Kind, IconName> = { ai: 'ai', command: 'command', web: 'globe', script: 'scripts' };
const KIND_WORD = { ai: 'nw.kind.ai', command: 'kind.cron', web: 'nw.kind.web', script: 'kind.exec' } as const satisfies Record<Kind, Key>;

/** The one leading field of the kind that runs. It takes the keyboard as soon as it is there. */
export function What({ f, rows, locked }: { f: NewForm; rows: number; locked: boolean }) {
  const { t, kind } = f;
  const common = { value: f.what, onChange: f.setWhat, isReadOnly: locked, ...(f.whatError ? { errorMessage: f.whatError } : {}) };
  // eslint-disable-next-line jsx-a11y/no-autofocus -- the window's one leading field
  if (kind === 'ai') return <TextField key="ai" autoFocus label={t('nw.ai.what')} placeholder={t('nw.ai.ph')} multiline rows={rows} keepRows {...common} />;
  // eslint-disable-next-line jsx-a11y/no-autofocus -- as above
  if (kind === 'command') return <TextField key="command" autoFocus label={t('nw.cmd')} placeholder={t('ed.cmd.ph')} mono {...common} />;
  // eslint-disable-next-line jsx-a11y/no-autofocus -- as above
  if (kind === 'web') return <TextField key="web" autoFocus label={t('nw.web')} placeholder={t('nw.web.ph')} {...common} />;
  return <RowNote>{t('nw.scr')}</RowNote>;
}

const Chip = ({ t, name, value, locked }: { t: NewForm['t']; name: string; value: string; locked: boolean }) => (
  <Button literal size="sm" variant="secondary" chip={false} iconEnd="chevron-down" isDisabled={locked} aria-label={t('nw.chip', { what: name, value })}>{value}</Button>
);

export function KindChip({ f, locked }: { f: NewForm; locked: boolean }) {
  const { t, kind } = f;
  return (
    <ActionMenu
      label={t('nw.kind')}
      trigger={Chip({ t, name: t('nw.kind'), value: t(KIND_WORD[kind]), locked })}
      items={[{ id: 'kind', label: t('nw.kind'), select: 'one', current: kind, items: KINDS.map((k) => ({ id: k, label: t(KIND_WORD[k]), icon: MARK[k], onAction: () => f.setKind(k) })) }]}
    />
  );
}

/** What belongs to one choice: its time, its days, its rule. `focus`: go into the time as soon as it shows. */
function WhenDetails({ f, focus }: { f: NewForm; focus: boolean }) {
  const { t, fields: w } = f;
  const box = useRef<HTMLDivElement>(null);
  const timed = TIMED.includes(w.c);
  useEffect(() => { if (focus) box.current?.querySelector('input')?.focus(); }, [focus, w.c]);
  return (
    <div ref={box}>
      <FormSection label={t('e.when')}><Stack gap={3}>
        {w.c === 'weekly' && <DayPicker selected={w.days} onChange={(days) => f.setFields({ days })} />}
        {w.c === 'monthly' && <NumberField label={t('e.dom')} minValue={1} maxValue={31} value={w.dom} onChange={(v) => f.setFields({ dom: Number.isFinite(v) ? v : 1 })} />}
        {timed && <TimeField label={t('ed.time')} value={w.time} onChange={(time) => f.setFields({ time })} {...(w.time.length > 4 && f.when === null && (w.c !== 'weekly' || w.days.length > 0) ? { errorMessage: t('ed.timeErr') } : {})} />}
        {w.c === 'hourly' && <NumberField label={t('e.minute')} minValue={0} maxValue={59} value={w.minute} onChange={(v) => f.setFields({ minute: Number.isFinite(v) ? v : 0 })} />}
        {w.c === 'once' && <DateTimeField label={t('nw.at')} value={w.once} onChange={(once) => f.setFields({ once })} minValue={f.now} />}
        {w.c === 'custom' && <TextField label={t('e.expr')} description={f.kind === 'web' ? t('nw.rule.web') : t('nw.rule.cron', { name: f.name })} placeholder={f.kind === 'web' ? t('e.exprPhCurl') : t('e.exprPh')} mono value={w.custom} onChange={(custom) => f.setFields({ custom })} {...(f.ruleError ? { errorMessage: f.ruleError } : {})} />}
      </Stack></FormSection>
    </div>
  );
}

/** One list of times. A choice that is complete by itself closes it; one that needs more asks for it right below. */
export function WhenChip({ f, locked }: { f: NewForm; locked: boolean }) {
  const { t } = f;
  const [open, setOpen] = useState(false);
  /** The choice pressed since the list opened: the keyboard goes into its field. */
  const [touched, setTouched] = useState(false);
  const chat = f.kind === 'ai' && f.when?.k === 'every';
  return (
    <Popover label={t('e.when')} title={t('e.when')} width="picker" phone="sheet" isOpen={open} onOpenChange={(o) => { setOpen(o); setTouched(false); }}
      trigger={Chip({ t, name: t('e.when'), value: f.whenLine, locked })}
    >
      <Stack gap={4}>
        <Row gap={2} wrap>
          {CHOICES[f.kind].map((c) => (
            <Button key={c} literal size="sm" variant="secondary" chip={false} pressed={f.chosen && f.fields.c === c}
              onPress={() => { f.setFields({ c }); setTouched(true); if (COMPLETE.includes(c) && f.kind !== 'ai') setOpen(false); }}>
              {choiceWords(t, c)}
            </Button>
          ))}
        </Row>
        {f.chosen && <WhenDetails f={f} focus={touched} />}
        {/* "Timer or loop", as a question a person can answer; only where both are possible. */}
        {chat && <SegmentedControl label={t('nw.lasts')} showLabel value={f.chat ? 'chat' : 'always'} onChange={(v) => f.setChat(v === 'chat')} items={[{ id: 'always', label: t('nw.lasts.always') }, { id: 'chat', label: t('nw.lasts.chat') }]} />}
        <Row><Button variant="secondary" size="sm" onPress={() => setOpen(false)}>{t('toast.done')}</Button></Row>
      </Stack>
    </Popover>
  );
}

const LEVELS: readonly ThinkingLevel[] = ['', 'low', 'medium', 'high', 'xhigh', 'max'];
const RULES = providers.rulesFor('default', { plans: true });

function AiPanel({ ai, t }: { ai: AiPick; t: NewForm['t'] }) {
  const levels = useMemo(() => [...modelLevels(ai.catalogue?.evidence, ai.value.spec)], [ai.catalogue?.evidence, ai.value.spec]);
  return (
    <ModelPickPanel
      id="schedules-new-ai"
      label={t('nw.ai')}
      catalogue={ai.catalogue}
      computer={ai.computer}
      value={ai.value}
      draft={ai.value}
      onDraft={() => undefined}
      mode="live"
      onCommit={(d) => { ai.set(d); return { kind: 'done' }; }}
      onDone={() => ai.setOpen(false)}
      rules={RULES}
      purpose="default"
      defaultSpec={providers.FREE}
      thinking={levels.length > 0 ? { levels: LEVELS, inheritLabel: t('nw.ai.own') } : null}
    />
  );
}

export function AiChip({ f, locked }: { f: NewForm; locked: boolean }) {
  const { t, ai } = f;
  const level = useLevelName();
  const said = ai.value.thinking ? t('nw.ai.level', { ai: ai.name, level: level(ai.value.thinking) }) : ai.name;
  return (
    <Popover label={t('nw.ai')} title={t('nw.ai')} width="picker" phone="sheet" isOpen={ai.isOpen} onOpenChange={ai.setOpen} trigger={Chip({ t, name: t('nw.ai'), value: said, locked })}>
      <AiPanel ai={ai} t={t} />
    </Popover>
  );
}

/** Real tasks with their time, only while the box is empty. */
export function Examples({ f, locked }: { f: NewForm; locked: boolean }) {
  const { t } = f;
  const phone = useIsPhone();
  if (f.kind !== 'ai' || f.what !== '' || locked) return null;
  return (
    <Stack gap={2}>
      <RowNote>{t('nw.ex')}</RowNote>
      {EXAMPLES.map((e) => {
        const when = whenWords(t, e.when, f.zone.mine);
        // On a phone the time stands below: beside it a longer language's task was cut.
        return <PickCard key={e.id} title={t(`nw.ex.${e.id}`)} {...(phone ? { line: when } : { end: when })} onPress={() => f.pick(e.id)} />;
      })}
    </Stack>
  );
}

/** Rarely needed, so behind one press: a command's name and account, what a web address is sent. */
export function More({ f, locked }: { f: NewForm; locked: boolean }) {
  const { t } = f;
  if (f.kind !== 'command' && f.kind !== 'web') return null;
  return (
    <Disclosure title={t('nw.more')}>
      <FormSection label={t('nw.more')}><Stack gap={4}>
        {f.kind === 'command' ? (
          <>
            <TextField label={t('e.name')} placeholder={t('ed.name.ph')} value={f.label} onChange={f.setLabel} maxLength={MAX_NAME + 1} isReadOnly={locked} {...(f.labelError ? { errorMessage: f.labelError } : {})} />
            <SegmentedControl label={t('e.user')} showLabel value={f.root ? 'root' : 'user'} onChange={(v) => f.setRoot(v === 'root')} isDisabled={locked} info={t('e.userTip')} description={f.root ? t('e.userRootHelp') : t('e.userMainHelp')} items={[{ id: 'user', label: t('e.userMain') }, { id: 'root', label: t('ed.runAsRoot') }]} />
          </>
        ) : (
          <>
            <SegmentedControl label={t('nw.web.how')} showLabel value={f.post ? 'post' : 'get'} onChange={(v) => f.setPost(v === 'post')} isDisabled={locked} items={[{ id: 'get', label: t('nw.web.get') }, { id: 'post', label: t('nw.web.post') }]} />
            {f.post && <TextField label={t('nw.web.body')} mono multiline rows={3} value={f.body} onChange={f.setBody} isReadOnly={locked} />}
          </>
        )}
      </Stack></FormSection>
    </Disclosure>
  );
}

// ── The other side: what will happen, step by step ─────────────────────────────

export interface RoadStep { id: string; title: string; text: string; /** The first run: its hour is the biggest thing here. */ big?: string; lit?: boolean }

/** A run at a moment: its hour, big, with its day. */
const runAt = (f: NewForm, title: string, at: number): RoadStep => ({ id: 'run', title, big: hourOf(at, f.zone.mine), text: `${longDay(at, f.zone.mine)}, ${relText(at, f.now, f.zone.mine)}`, lit: true });

/** What still comes once it is saved: the next run. An AI task is set up by the AI in its chat first, which may ask the
 *  person there (never with Allow everything on), so nothing about it is a fact yet. */
export function roadAfter(f: NewForm, made: Made): RoadStep[] {
  const { t } = f;
  const title = t(made.kind === 'ai' ? 'nw.first' : 'd.next');
  const run: RoadStep = made.at !== null ? runAt(f, title, made.at) : { id: 'run', title, text: made.note, lit: true };
  return made.kind === 'ai' && !made.chat ? [{ id: 'allow', title: t('nw.s.allow'), text: '' }, run] : [run];
}

/** The way of this schedule: each step once, in the order it comes. */
export function roadOf(f: NewForm): RoadStep[] {
  const { t, name, kind, first } = f;
  const k = f.when?.k;
  if (kind === 'script') return [{ id: 'time', title: t('nw.s.script'), text: t('nw.s.script.w'), lit: true }, { id: 'answer', title: t('nw.s.answer'), text: t('nw.r.script') }];
  const run: RoadStep = first.at !== null ? runAt(f, t('nw.first'), first.at)
    : { id: 'run', title: t('nw.first'), ...(first.big ? { big: first.big } : {}), text: first.text, lit: true };
  if (!f.begun) return [run];
  const off = t(f.chat ? 'nw.off.chat' : k === 'reboot' ? 'nw.off.reboot' : k === 'once' ? (kind === 'ai' ? 'nw.off.once.ai' : 'nw.off.once') : 'nw.off.skip', { name });
  const uses = kind === 'ai' && f.ai.own ? ` ${t('nw.uses')}` : '';
  return [
    ...(kind === 'ai' && !f.chat ? [{ id: 'allow', title: t('nw.s.allow'), text: t('nw.s.allow.w') }] : []),
    run,
    { id: 'answer', title: t(kind === 'ai' ? 'nw.s.answer.ai' : 'nw.s.answer'), text: t(f.chat ? 'nw.r.chat' : `nw.r.${kind}`) },
    k === 'once' ? { id: 'end', title: t('nw.s.once'), text: off + uses }
      : { id: 'end', title: t('nw.s.on'), text: `${t(f.chat ? 'nw.stop.chat' : 'nw.stop.list')} ${off}${uses}` },
  ];
}

// ── A press on Create, and how it ends ───────────────────────────────────────────

const NO_CODES = { EXISTS: 'exists', ENTRY_EXISTS: 'exists', INVALID: 'invalid', INVALID_SCHEDULE: 'invalid', INVALID_CRON_EXPRESSION: 'invalid', INVALID_URL: 'badUrl' } as const;

/** What was saved, as it stood at the press: the window shows this afterwards, never the form again. */
export interface Made { kind: Kind; title: string; what: string; when: string; at: number | null; /** In place of a moment. */ note: string; /** What the person has to do or know now. */ left?: string; /** Ends with its chat. */ chat: boolean }

export interface NewWindow {
  f: NewForm;
  locked: boolean;
  title: string;
  subtitle: string;
  dirty: boolean;
  /** Set once it is saved or sent. */
  made: Made | null;
  footer: ReactNode;
  /** Over the form: its computer does not run, or an earlier send is held. */
  bands: ReactNode;
  confirm: ReactNode;
}

export function useNewWindow(p: NewProps): NewWindow {
  const t = useStrings(strings);
  const f = useNewForm({ name: p.name, now: p.now, zone: p.zone });
  /** What the last press sent, in words. */
  const [pressed, setPressed] = useState<Made | null>(null);
  const [sent, setSent] = useState<AskStartOutcome | 'sending' | null>(null);
  // A start's later word reaches this window only while it is open.
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // Allowing another save lets the held one go: asked once more, for exactly the save the question was opened for.
  const [allowAsk, setAllowAsk] = useState<{ held: unknown } | null>(null);
  const showsBand = !!(p.stuck || p.earlier);
  const heldNow = showsBand ? p.held : undefined;
  useEffect(() => { setAllowAsk((a) => (a && (!showsBand || a.held !== heldNow) ? null : a)); }, [showsBand, heldNow]);
  const startOutcome = useMemo<OutcomeLike | undefined>(
    () => (sent === 'notSent' ? { kind: 'not_sent', message: t('new.agentNotSent') } : sent === 'unknown' ? { kind: 'pending', message: t('new.agentUnknown') } : undefined),
    [sent, t],
  );

  const asks = !!p.onAskSend && !!p.onAskPanel;
  const waits = sent === 'sending' || sent === 'unknown';
  const locked = p.busy || p.outcome?.kind === 'pending' || waits;
  // What a Check again found is the save it proved, whatever was pressed here since.
  const made = p.saved ? (p.saved.words ?? pressed) : sent === 'sent' ? pressed : null;
  // A command or an address is on its way or held, maybe sent from an earlier opening: this one stands at an AI task then, and still
  // has to say it and offer Check again. An AI task itself never has either.
  const saving = p.busy || p.outcome?.kind === 'pending';
  const off = !!p.lost || !!f.need || locked;

  const submit = () => {
    if (f.kind === 'script') { p.onScripts?.(); return; }
    if (f.kind === 'ai' && !asks) { p.onBots?.(); return; }
    if (off || !f.when) return;
    const words: Made = {
      kind: f.kind,
      chat: f.chat,
      title: t(f.kind !== 'ai' ? 'nw.saved' : f.chat ? 'nw.sent' : 'nw.wait'),
      ...(f.kind === 'ai' ? { left: t(f.chat ? 'nw.sent.w' : 'nw.wait.w', { name: f.name }) } : {}),
      what: mask(f.kind === 'command' && f.label.trim() ? f.label.trim() : f.what.trim()),
      when: whenWords(t, f.when, f.zone.mine),
      at: f.first.at,
      note: f.first.big ?? f.first.text,
    };
    if (f.kind === 'ai') {
      setPressed(words);
      setSent('sending');
      p.onAskSend?.(f.message(), { model: f.ai.value.spec, level: f.ai.value.thinking }, (o) => {
        if (!live.current) return false;
        setSent(o);
        return true;
      });
      return;
    }
    const save = f.save();
    if (!save) return;
    setPressed(words);
    p.onSave(save, words);
  };

  const code = p.outcome?.kind === 'failed' ? (p.outcome.code ?? '') : '';
  const known = (NO_CODES as Record<string, (typeof NO_CODES)[keyof typeof NO_CODES] | undefined>)[code.toUpperCase()];
  const footer: FormFooterProps = !saving && f.kind === 'script'
    ? { dirty: false, requireDirty: false, submitDisabled: !p.onScripts, submitLabel: t('nw.scr.go'), onSubmit: submit }
    : !saving && f.kind === 'ai' && !asks
      ? { dirty: false, requireDirty: false, submitDisabled: !p.onBots, submitLabel: t('action.bots'), onSubmit: submit }
      : !saving && f.kind === 'ai'
        ? {
            dirty: f.dirty && sent !== 'sending', requireDirty: false, submitDisabled: off, explain: true, onSubmit: submit,
            submitLabel: sent === 'sending' ? t('new.agentSending') : t('ed.create'),
            ...(f.need && !waits ? { reason: f.need.text, reasonAtField: f.need.shown } : {}),
            ...(startOutcome ? { outcome: startOutcome } : {}),
            // The panel holds the conversation and says how it went: Check again goes there, and closing leaves no toast.
            // noDetails: a start's outcome carries no rejection (sent, notSent or unknown, kit startAgentConversation).
            onCheck: () => p.onAskPanel?.(),
            toastOnLeave: false,
          }
        : {
            dirty: f.dirty, requireDirty: false, submitDisabled: off, explain: true, busy: p.busy, onSubmit: submit, checking: p.checking,
            submitLabel: p.outcome?.kind === 'failed' ? t('ed.createAgain') : t('ed.create'),
            busyLabel: t('u.working.save'),
            ...(f.need && !locked ? { reason: f.need.text, reasonAtField: f.need.shown } : {}),
            ...(p.outcome ? { outcome: p.outcome } : {}),
            ...(p.outcome?.kind === 'failed' ? { failedDetail: known ? t(`no.${known}`) : t('no.generic') } : {}),
            pendingDetail: t('ed.pendingDetail'),
            ...(p.onCheck ? { onCheck: p.onCheck } : {}),
          };

  const row = p.saved?.row;
  const savedFooter = made?.kind === 'ai'
    ? <Row justify="end" gap={2} wrap><Button variant="secondary" onPress={p.onClose}>{t('toast.done')}</Button><Button variant="primary" onPress={() => p.onAskPanel?.()}>{t('action.chat')}</Button></Row>
    : <Row justify="end" gap={2} wrap>{row && <Button variant="secondary" onPress={() => p.onShow(row)}>{t('nw.saved.show')}</Button>}<Button variant="primary" onPress={p.onClose}>{t('toast.done')}</Button></Row>;

  return {
    f, locked,
    title: made ? made.title : t('new.title'),
    subtitle: t('sum.onComputer', { name: p.name }),
    dirty: !made && f.dirty && sent !== 'sending',
    // The list knows best: once it shows the new row, its own next run stands here. One found later may have run since its press:
    // a moment gone by is no next run, so its time stands there.
    made: made && row && 'at' in row.next ? { ...made, at: row.next.at } : made && made.at !== null && made.at <= p.now ? { ...made, at: null, note: made.when } : made,
    footer: made ? savedFooter : <FormFooter {...footer} /* noDetails: a save hands back a refusal's code, not its error (live-act.ts); the no.* words say it */ />,
    bands: (
      <>
        {p.lost ?? null}
        {/* Held from an earlier opening: what everything here waits for. The footer says why and has Check again. A press refused
            because an older save is held (`earlier`) never went out: its words are not the held one's. */}
        {p.sent && !p.earlier && p.sent !== pressed && (
          <Band /* noDetails: a held send whose outcome is not known, not a rejection */ tone="warn" size="table">{t('nw.chip', { what: p.sent.what, value: p.sent.when })}</Band>
        )}
        {showsBand && p.onForget && (
          <Band /* noDetails: a held send whose outcome is not known, not a rejection */ tone="warn" size="table" actions={<TextButton onPress={() => setAllowAsk({ held: heldNow })}>{t('ed.stuck.go')}</TextButton>}>{t(p.earlier ? 'ed.earlierNew' : 'ed.stuck')}</Band>
        )}
      </>
    ),
    confirm: (
      <ConfirmDialog overlayId="schedules-new-allow-again" confirmIcon="x"
        isOpen={allowAsk !== null && !!p.onForget && showsBand && allowAsk.held === heldNow}
        onOpenChange={(o) => !o && setAllowAsk(null)}
        title={t('ed.stuck.go')}
        body={t('ed.stuck.body')}
        confirmLabel={t('ed.stuck.go')}
        tone="danger"
        onConfirm={() => { const a = allowAsk; setAllowAsk(null); if (a) p.onForget?.(a.held); }}
      />
    ),
  };
}
