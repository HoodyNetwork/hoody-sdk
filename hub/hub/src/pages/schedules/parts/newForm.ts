// The one state behind the New schedule window, web and terminal. What the person set by hand is never changed by anything else.
// The time in the words of an AI task is read by the AI that was chosen for it (data.useReadTime); this file takes its answer only
// in the fixed forms of readTime.ts, and while there is none the person sets the time.
import { byLocale, hubLocale, modelName, normalizeTime, useModelCatalogue, useStrings, useWipeOn, type ModelCatalogue, type PickDraft } from '@kit';
import { plan, providers, useCurrentComputer, type ComputerRow } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type SaveArgs, useDescribe, useReadTime } from '../data';
import { MAX_COMMAND, MAX_NAME, clock, oneLine } from '../logic';
import { CHOICES, type Choice, FIELDS0, type Fields, type Kind, type When, clockChange, fieldsOf, firstRun, kitOf, offsetOf, onceEnds, ruleOf, ruleProblem, shiftOf, WHEN0, whenOf } from '../newTime';
import { timeOf } from '../readTime';
import strings from '../strings.en.json';
import { type T, type Zone, exprText, pad } from './words';

/** The task is the first part of a message that also names its time; the agent takes 4000 characters in all (kit ASK_MAX_TEXT). */
export const MAX_TASK = 3500;
/** Nothing is asked while somebody writes: the words go to the AI after this pause. */
const PAUSE_MS = 900;

/** Real tasks with their own time: one press fills both. */
export const EXAMPLES = [
  { id: 'backups', when: { ...WHEN0, k: 'daily', h: 8 } },
  { id: 'disk', when: { ...WHEN0, k: 'hourly' } },
  { id: 'logs', when: { ...WHEN0, k: 'weekly', days: [1], h: 9 } },
] as const satisfies readonly { id: string; when: When }[];
export type ExampleId = (typeof EXAMPLES)[number]['id'];

// ── The AI ───────────────────────────────────────────────────────────────────

export interface AiPick {
  value: PickDraft;
  set: (d: PickDraft) => void;
  name: string;
  /** Each run costs something of the person's own (any AI but Hoody Free). */
  own: boolean;
  /** This AI can be asked for the time in the words (the one-answer call takes it). */
  reads: boolean;
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  catalogue: ModelCatalogue | null;
  computer: { id: string; name: string; row: ComputerRow } | null;
}

/** The AI of a new task: Hoody Free until the person takes another. The list of AIs is read once it is needed. */
function useAiPick(name: string): AiPick {
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const [value, set] = useState<PickDraft>({ spec: providers.FREE, thinking: '' });
  const [isOpen, setOpen] = useState(false);
  const free = value.spec === providers.FREE;
  const wanted = useMemo(() => [value.spec], [value.spec]);
  const needed = isOpen || !free;
  const catalogue = useModelCatalogue(needed ? target : null, { wanted, claude: true });
  const ev = catalogue.evidence;
  const explain = useMemo(() => providers.rulesFor('explain'), []);
  return {
    value, set, isOpen, setOpen,
    name: modelName(ev, value.spec, t('nw.ai')),
    own: !free,
    reads: free || (plan.planModelOf(value.spec) === null && ev?.catalogue.state === 'ok' && explain.eligible(value.spec, ev)),
    catalogue: needed && target ? catalogue : null,
    computer: target ? { id: target.container.id, name, row: { ...target.container, project_id: target.project.id } } : null,
  };
}

// ── Words for a time ───────────────────────────────────────────────────────────

const dayFmt = byLocale(() => new Map<string, Intl.DateTimeFormat>());
/** "Saturday, October 24" on the person's own clock. */
export function longDay(at: number, zone: string): string {
  const kept = dayFmt();
  const f = kept.get(zone) ?? new Intl.DateTimeFormat(hubLocale(), { weekday: 'long', month: 'long', day: 'numeric', timeZone: zone });
  kept.set(zone, f);
  return f.format(at);
}
export const hourOf = (at: number, zone: string): string => clock(at, zone, hubLocale(), false) ?? '';

/** The time as the list says it ("Every day at 08:00"), on the person's own clock. */
export function whenWords(t: T, w: When, zone: string): string {
  if (w.k === 'once') return w.once === null ? t('nw.k.once') : t('p.once', { at: `${longDay(w.once, zone)}, ${hourOf(w.once, zone)}` });
  const rule = w.k === 'custom' ? null : ruleOf('cron', w, 0);
  return (rule === null ? null : exprText(t, 'cron', rule)) ?? t('nw.rule');
}
/** A choice of the list: a kind of schedule, or "every 5 minutes" as one press. */
export function choiceWords(t: T, c: Choice): string {
  if (c === 'm5' || c === 'm10' || c === 'm15' || c === 'm30') return t('p.every', { d: t('dur.min', { count: Number(c.slice(1)) }) });
  return c === 'once' || c === 'custom' ? t(`nw.k.${c}`) : t(`ed.k.${c}`);
}

// ── The form ─────────────────────────────────────────────────────────────────

type Reading = 'idle' | 'reading' | 'said' | 'nothing' | 'bad' | 'cannot';
/** What the computer said about a rule only it can read. */
type Asked = { k: 'wait' | 'fail' | 'bad' | 'never' } | { k: 'at'; at: number };
/** What stops Create, in one sentence. `shown`: the field or the line under the box says it already. */
export interface Need { text: string; shown: boolean }

export interface NewForm {
  t: T;
  name: string;
  now: number;
  zone: Zone;
  kind: Kind;
  setKind: (k: Kind) => void;
  /** The one leading field of the kind: the task, the command, the address. */
  what: string;
  setWhat: (v: string) => void;
  /** Why that field can never become right as it stands. */
  whatError: string | undefined;
  pick: (id: ExampleId) => void;
  label: string;
  setLabel: (v: string) => void;
  labelError: string | undefined;
  root: boolean;
  setRoot: (v: boolean) => void;
  post: boolean;
  setPost: (v: boolean) => void;
  body: string;
  setBody: (v: string) => void;
  fields: Fields;
  setFields: (p: Partial<Fields>) => void;
  /** The choice under When is the person's or was read: before that the list marks none. */
  chosen: boolean;
  ruleError: string | undefined;
  when: When | null;
  whenLine: string;
  reading: boolean;
  /** One line under the box: where the time came from, what is wrong with it, or what its clock does. */
  note: string | null;
  chat: boolean;
  setChat: (v: boolean) => void;
  ai: AiPick;
  /** The first run: its moment, or the words that stand for it. */
  first: { at: number | null; big: string | null; text: string };
  /** Something is written: the examples go, and the road says all of its steps. */
  begun: boolean;
  dirty: boolean;
  need: Need | null;
  save: () => Omit<SaveArgs, 'row' | 'computer'> | null;
  /** The message for the AI: the task, its time and the rule for it. */
  message: () => string;
}

/** Whether an address is there: 'short' while more letters can still make one. */
function addressState(v: string): 'ok' | 'short' | 'bad' {
  const u = v.trim();
  if (['http://', 'https://'].some((p) => p.startsWith(u.toLowerCase()))) return 'short';
  if (!/^https?:\/\/\S*$/i.test(u)) return 'bad';
  try { return new URL(u).hostname ? 'ok' : 'short'; } catch { return 'short'; }
}

export function useNewForm({ name, now, zone }: { name: string; now: number; zone: Zone }): NewForm {
  const t = useStrings(strings);
  const readTime = useReadTime();
  const describe = useDescribe();
  const ai = useAiPick(name);
  const [kind, setKindNow] = useState<Kind>('ai');
  const [texts, setTexts] = useState<Record<Kind, string>>({ ai: '', command: '', web: '', script: '' });
  const [label, setLabel] = useState('');
  const [root, setRoot] = useState(false);
  const [post, setPost] = useState(false);
  const [body, setBody] = useState('');
  const [fields, setF] = useState<Fields>(FIELDS0);
  /** Who set the time last. `hand` stays: no words change it afterwards. */
  const [by, setBy] = useState<'nobody' | 'words' | 'example' | 'hand'>('nobody');
  const [reading, setReading] = useState<Reading>('idle');
  const [chat, setChat] = useState(false);
  // A command, an address and its data may hold a secret: the end of this context clears them.
  useWipeOn(() => { setTexts((x) => ({ ...x, command: '', web: '' })); setBody(''); });

  const kit = kitOf(kind);
  const mine = offsetOf(zone.mine, now);
  const clocks = useMemo(() => ({ program: kit === 'curl' ? 0 : zone.offset, mine }), [kit, zone.offset, mine]);
  const what = texts[kind];

  // The words go to the chosen AI once the person pauses. A newer word, another AI or a time set by hand drops that answer.
  const ask = kind === 'ai' && by !== 'hand' && by !== 'example' ? what.trim() : '';
  /** The words last read: another AI alone is no reason to read them again. */
  const read = useRef('');
  /** What reading them came to. */
  const came = useRef<Reading>('idle');
  /** An example whose words were changed since: its time stands until the new words name another one. */
  const kept = useRef(false);
  useEffect(() => {
    if (!ask) {
      read.current = '';
      kept.current = false;
      setReading('idle');
      // No words are left that said it.
      if (kind === 'ai' && by === 'words') { setF(FIELDS0); setBy('nobody'); }
      return undefined;
    }
    // Back at the words already read (a letter typed and taken away again): what they said still stands.
    if (read.current === ask) { setReading(came.current); return undefined; }
    if (!ai.reads || ask.length > MAX_TASK) {
      read.current = '';
      if (!kept.current) { setF(FIELDS0); setBy('nobody'); }
      // Said beside a kept time too: this AI did not read the new words.
      setReading(ai.reads ? 'idle' : 'cannot');
      return undefined;
    }
    const ctl = new AbortController();
    // From the first new letter, not from the send: a time read from older words must not be created meanwhile.
    setReading('reading');
    const id = setTimeout(() => {
      void readTime(ai.value.spec, ask, now, zone.mine, ctl.signal).then((answer) => {
        if (ctl.signal.aborted) return;
        read.current = ask;
        const end = (r: Reading) => { came.current = r; setReading(r); };
        const w = answer === null ? 'bad' : timeOf(answer, now, mine);
        if (w !== 'none' && w !== 'bad') {
          kept.current = false;
          // A day after the clocks change has another distance from UTC than today.
          const once = w.once === null ? null : w.once + (mine - offsetOf(zone.mine, w.once)) * 1000;
          setF(fieldsOf({ ...w, once }));
          setBy('words');
          end('said');
          return;
        }
        if (kept.current) { end(w === 'bad' ? 'bad' : 'idle'); return; }
        setF(FIELDS0);
        setBy('nobody');
        end(w === 'none' ? 'nothing' : 'bad');
      });
    }, PAUSE_MS);
    return () => { ctl.abort(); clearTimeout(id); };
    // `now` and the hooks' fresh functions are no reason to ask again; `by` only decides what an emptied box clears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, ai.reads, ai.value.spec, mine, zone.mine]);

  const when = useMemo(() => (by === 'nobody' ? null : whenOf(fields)), [by, fields]);
  const problem = when?.k === 'custom' ? ruleProblem(kit, when.custom) : null;
  const run = useMemo(() => firstRun(kit, problem ? null : when, now, clocks), [kit, problem, when, now, clocks]);

  // Only the computer can read a rule with names, and any rule while its clock is not known here.
  const [asked, setAsked] = useState<Asked>({ k: 'wait' });
  const askRule = run.k === 'ask' ? run.rule : null;
  useEffect(() => {
    if (askRule === null) return undefined;
    setAsked({ k: 'wait' });
    let live = true;
    const id = setTimeout(() => {
      void describe(askRule).then((p) => {
        if (!live) return;
        const at = p?.next[0];
        setAsked(!p ? { k: 'fail' } : p.error ? { k: 'bad' } : p.never || at === undefined ? { k: 'never' } : { k: 'at', at });
      });
    }, 350);
    return () => { live = false; clearTimeout(id); };
    // describe is a fresh function each render; the rule is the only input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askRule]);

  // ── What is wrong, each said once ──────────────────────────────────────────
  const address = kind === 'web' ? addressState(what) : 'ok';
  const whatError = kind === 'ai' ? (what.length > MAX_TASK ? t('nw.bad.task', { max: MAX_TASK }) : undefined)
    : kind === 'command' ? (what.length > MAX_COMMAND || !oneLine(what) ? t('e.badCmd') : undefined)
      : address === 'bad' ? t('nw.bad.web') : undefined;
  const labelError = kind === 'command' && (label.length > MAX_NAME || !oneLine(label)) ? t('e.badName') : undefined;
  const shape = t(kit === 'curl' ? 'e.curlFields' : 'pv.shape');
  const ruleError = problem?.k === 'range' ? (problem.field === 'weekday' ? t('pv.errWeekday') : t('pv.err', { field: t(`pv.f.${problem.field}`), min: problem.min, max: problem.max }))
    : problem?.k === 'shape' || (run.k === 'ask' && asked.k === 'bad' && when?.k === 'custom') ? shape : undefined;
  // A once-only command is a rule with its day and month on the computer's clock: without that clock it would be another moment.
  const noClock = kind === 'command' && when?.k === 'once' && clocks.program === null;
  const badTime = noClock ? t('nw.onceNoClock', { name })
    : run.k === 'past' ? t('nw.past')
      : run.k === 'day' ? t('nw.day', { name })
        : run.k === 'never' || (run.k === 'ask' && asked.k === 'never') ? t('pv.never') : null;

  const clockNote = (): string | null => {
    if (!when || (when.k !== 'daily' && when.k !== 'weekdays' && when.k !== 'weekly' && when.k !== 'monthly')) return null;
    if (clocks.program === null) return t('nw.theirs', { name });
    if (clocks.program === mine && kit !== 'curl') return null;
    const hour = (seconds: number): string => { const m = (((when.h * 60 + when.m + seconds / 60) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
    const change = clockChange(zone.mine, now);
    if (change) return t('nw.change', { date: longDay(change.at, zone.mine), at: hour(change.by) });
    return kit === 'curl' ? null : t('nw.clock', { name, theirs: hour(shiftOf(clocks)) });
  };
  const note = kind === 'script' ? null
    : badTime ?? (reading === 'nothing' || reading === 'bad' ? t(`nw.when.${reading}`)
      : reading === 'cannot' ? t('nw.when.cannot', { ai: ai.name })
        : clockNote() ?? (reading === 'said' ? t('nw.when.said') : null));

  const need = ((): Need | null => {
    if (kind === 'script') return null;
    if (whatError) return { text: whatError, shown: true };
    if (!what.trim() || address === 'short') return { text: t(`nw.need.${kind}`), shown: false };
    if (labelError) return { text: labelError, shown: false };
    if (reading === 'reading') return { text: t('nw.need.reading'), shown: false };
    if (ruleError) return { text: ruleError, shown: false };
    if (problem) return { text: shape, shown: false };
    if (badTime) return { text: badTime, shown: true };
    return when === null || run.k === 'none' ? { text: t('nw.need.when'), shown: false } : null;
  })();

  const begun = kind !== 'script' && what.trim() !== '';
  const at = run.at ?? (run.k === 'ask' && asked.k === 'at' ? asked.at : null);
  const first: NewForm['first'] = reading === 'reading' ? { at: null, big: null, text: t('nw.first.reading') }
    : at !== null && !noClock ? { at, big: null, text: '' }
      : run.k === 'start' ? { at: null, big: t('nw.first.start'), text: '' }
        : run.k === 'later' ? { at: null, big: null, text: t('e.checkedOnSave') }
          : run.k === 'ask' && asked.k === 'wait' ? { at: null, big: null, text: t('ed.previewWait') }
            : run.k === 'ask' && asked.k === 'fail' ? { at: null, big: null, text: t('ed.previewFail') }
              : { at: null, big: null, text: t(begun ? 'nw.first.none' : kind === 'ai' ? 'nw.hint.ai' : 'nw.hint.hand') };

  const inChat = chat && kind === 'ai' && when?.k === 'every';
  const rule = when ? ruleOf(kit, when, when.k === 'custom' ? 0 : shiftOf(clocks)) : null;
  return {
    t, name, now, zone, kind, what, whatError, label, setLabel, labelError, root, setRoot, post, setPost, body, setBody,
    setKind: (k) => {
      if (k === kind) return;
      setKindNow(k);
      // A time that was read belongs to its words; one set by hand goes along where the other kind can keep it.
      if (by !== 'hand' || !CHOICES[k].includes(fields.c) || fields.c === 'custom') { setF(FIELDS0); setBy('nobody'); }
    },
    setWhat: (v) => {
      setTexts((x) => ({ ...x, [kind]: v }));
      if (kind === 'ai' && by === 'example') { kept.current = true; setBy('words'); }
    },
    pick: (id) => {
      const e = EXAMPLES.find((x) => x.id === id);
      if (!e) return;
      setTexts((x) => ({ ...x, ai: t(`nw.ex.${id}.t`) }));
      setF(fieldsOf(e.when));
      setBy('example');
    },
    fields,
    setFields: (p) => {
      setF((f) => ({ ...f, ...p, ...(p.time !== undefined ? { time: p.time.length === 5 ? normalizeTime(p.time) : p.time } : {}) }));
      setBy('hand');
      setReading('idle');
    },
    chosen: by !== 'nobody',
    ruleError, when, reading: reading === 'reading', note,
    whenLine: reading === 'reading' ? t('nw.when.reading') : when ? whenWords(t, when, zone.mine) : t('nw.when.none'),
    chat: inChat, setChat, ai, first, begun, need,
    dirty: Object.values(texts).some((x) => x.trim() !== '') || label !== '' || body !== '' || by === 'hand',
    save: () => {
      if (need || !when || rule === null || (kind !== 'command' && kind !== 'web')) return null;
      const base = { name: kind === 'command' ? label.trim() : '', command: kind === 'command' ? what.trim() : '', schedule: rule, runAs: root && kind === 'command' ? 'root' as const : 'user' as const };
      if (kind === 'web') return { ...base, web: { url: what.trim(), post, body: post ? body : '' } };
      return { ...base, ...(when.k === 'once' && when.once !== null ? { expires: onceEnds(when.once) } : {}) };
    },
    message: () => {
      if (!when || rule === null) return '';
      const task = what.trim();
      const said = whenWords(t, when, zone.mine);
      if (inChat) return t('nw.msg.chat', { task, when: said });
      if (when.k === 'once') return t('nw.msg.once', { task, when: said, zone: zone.mine, utc: when.once === null ? '' : new Date(when.once).toISOString().slice(0, 16).replace('T', ' ') });
      if (when.k === 'custom') return t('nw.msg.rule', { task, rule });
      if (when.k === 'every' || when.k === 'hourly') return t('nw.msg.every', { task, when: said, rule });
      return clocks.program === null ? t('nw.msg.theirs', { task, when: said }) : t('nw.msg.timer', { task, when: said, zone: zone.mine, rule });
    },
  };
}
