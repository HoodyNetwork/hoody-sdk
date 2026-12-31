// Settings → Theme → "Make with AI". The panel talks only to a DesignerSession (session.ts): it
// never calls a route, reads the catalogue or touches storage. What the model wrote (name, reason) and every line the
// session returns are shown as plain text, never as markup. Preview and Keep are the caller's (`preview`, `keep`): the
// panel never applies or stores a theme itself.
//
// The preview bar (Keep / Discard) is the designer's own way back: it is rendered outside the shell root, in a
// manual popover (the top layer, where the browser has it), so a previewed theme that hides every menu entry still
// leaves Discard reachable by pointer and by keyboard. Esc discards.
//
// The design is an agent's work, in a chat of its own on the person's computer. A new design is previewed at once; the
// next wish can be written while it draws, and changes it. When the agent waits for the person, one line says so with the
// way to its chat. Opened again, the panel takes up the last chat of the computer. A preview goes on when the person
// leaves the page to look at it, and is the panel's again when it is back (PreviewBar.tsx).
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { providers } from '@core';
import type { ThinkingLevel } from '../../pickers/modelPickLogic';
import thinkWords from '../../agent/ThinkLevel.strings.en.json';
import { levelFor } from '../../agent/useChatThinking';
import { Button } from '../../controls/Button';
import { Link, TextButton } from '../../controls/Link';
import { ModelPick, type PickModel } from '../../pick';
import { TextField } from '../../forms/fields';
import { Spinner } from '../../states/Spinner';
import { EmptyState } from '../../states/States';
import { useStrings, type StringTable, type Translate } from '../../strings';
import { useNow } from '../../useNow';
import { ServedSync } from './ServedSync';
import type { KeepResult } from './apply';
import { refOf } from './layoutSummary';
import { afterKeep, holdPreview, PreviewBar, takeHeldPreview, type Previewing } from './PreviewBar';
import { NO_NEEDS_YOU, type CardView as DesignView, type ChatPlace, type ConformNote, type DesignerSession, type Level, type Line, type MessageOutcome, type ModelChoice, type StartOutcome } from './session';
import s from './Panel.module.css';
import panelStrings from './panel.strings.en.json';
import lineStrings from './strings.en.json';

/** The longest wish the panel takes, in characters. */
export const WISH_MAX = 1000;

/** The session's lines are keys of the designer's strings table (strings.en.json beside this file). */
const LINE_TABLE: StringTable = lineStrings;

export interface DesignerPanelProps {
  /** The panel's session; the panel closes it when it closes or unmounts. */
  session: DesignerSession;
  /** Show `doc` in place of the current theme, in memory. Returns the function that ends that preview, or null when
   *  no preview started (the panel says preview isn't available). `onEnded` is called when the Hub ends the preview
   *  itself (another preview, an account/realm/computer change, Reset, unload): the panel then drops its bar. */
  preview: (doc: unknown, onEnded?: () => void) => (() => void) | null;
  /** Keep `doc` (apply.ts). 'kept': the kept theme takes over and the bar goes. Otherwise the preview stays live, so
   *  the person can Discard or try again; after 'unknown' Keep stays off for that preview (never retried). */
  keep: (doc: unknown) => Promise<KeepResult>;
  /** Opens the page where a model is connected; without it the panel offers no such link. */
  onAiSettings?: () => void;
  /** The address of the agent's chat ('' when it has none); without it the panel shows no link to it. */
  chatHref?: (chat: ChatPlace) => string;
  /** The panel was closed (its Close button). */
  onClose: () => void;
}

/** A model the session offers, as the Hub's one model list takes it: only ones that are ready are offered. */
const rowOf = (m: ModelChoice): PickModel => {
  const providerId = providers.prefixOf(m.spec);
  return { spec: m.spec, label: m.label, providerId, providerLabel: '', ready: 'ready', source: 'provider', priceIn: m.price?.in ?? null, priceOut: m.price?.out ?? null, ...(m.levels ? { levels: m.levels } : {}) };
};

/** 'idle': the computer is not running, so its catalogue is not read (it is read once it runs). */
type Models = { k: 'idle' } | { k: 'loading' } | { k: 'failed' } | { k: 'ready'; list: readonly ModelChoice[] };
/** `asked`: the wish that produced the outcome (the box may hold the next one by now). */
type Shown = { k: 'none' } | { k: 'cancelled' } | { k: 'outcome'; out: Exclude<MessageOutcome, { k: 'stale' }>; asked: string } | { k: 'failed' };
type Card = Extract<MessageOutcome, { k: 'card' }>;

/** What the agent waits for, or that its chat cannot be reached. */
const CHAT_LINE = { question: 'chat.question', approval: 'chat.approval', reach: 'chat.reach' } as const;
const NO_CHAT = () => null;
const NEVER = () => () => {};

/** The line under the computer after a Start press. */
const START_LINE = { sending: 'computer.startSending', sent: 'computer.startSent', busy: 'computer.startBusy', failed: 'computer.startFailed', slow: 'computer.startSlow' } as const;
/** How long a sent Start may take before the panel stops saying "is starting" and offers Start again. */
const START_WAIT_MS = 120_000;
/** Ends that say the picked model cannot be used: it is unpicked, and the models are read again. */
const MODEL_GONE: ReadonlySet<string> = new Set(['noModel', 'uncapped']);

const NOTE_CODES = new Set(['unserved-page', 'unserved-entry', 'unserved-block', 'empty-nav', 'empty-page', NO_NEEDS_YOU]);
/** What is hard to read in the draft's own colours (look/contrast.ts LOOK_NOTE_CODES). */
const LOOK_CODES = new Set(['contrast-text', 'contrast-muted', 'contrast-link', 'contrast-ok', 'contrast-accent', 'contrast-menu', 'contrast-status']);

/** The Make with AI panel. */
export function DesignerPanel({ session, preview, keep, onAiSettings, chatHref, onClose }: DesignerPanelProps) {
  const t = useStrings(panelStrings);
  const tl = useStrings(LINE_TABLE);
  const think = useStrings(thinkWords);
  const titleId = useId();
  // A line's vars: "#<key>" names a page, screen or value in the same table (layoutSummary.ts refOf); a numeric `count`
  // picks the plural form.
  const line = (l: Line): string => {
    if (!l.vars) return tl(l.key);
    const named = (k: string): string | undefined => { const v = tl(k); return v === k ? undefined : v; };
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(l.vars)) vars[k] = k === 'count' && /^\d+$/.test(v) ? Number(v) : refOf(v, named);
    return tl(l.key, vars);
  };

  const [models, setModels] = useState<Models>({ k: 'loading' });
  const [spec, setSpec] = useState<string | undefined>(undefined);
  /** How hard the model thinks; null: the chat taken up again does not say, so it keeps its own until one is picked. */
  const [level, setLevel] = useState<Level | null>('');
  const [wish, setWish] = useState('');
  const [busySince, setBusySince] = useState<number | null>(null);
  const [shown, setShown] = useState<Shown>({ k: 'none' });
  const [previewing, setPreviewing] = useState<Previewing | null>(null);
  const [noPreview, setNoPreview] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [startShown, setStartShown] = useState<{ id: string; out: StartOutcome | 'sending'; at: number } | null>(null);
  /** Moves when the models are to be read again in the same scope (Check again, or the picked one is gone). */
  const [modelRead, setModelRead] = useState(0);
  const readModels = () => setModelRead((n) => n + 1);
  /** The conversation: 'begun' once a message went out, 'drafted' once one brought a draft. It goes on after a Cancel or
   *  an error, so the next message still builds on it, and Start over stays offered. */
  const [talk, setTalk] = useState<'none' | 'begun' | 'drafted'>('none');
  /** What the panel's own status line says (a screen reader hears it; the draft itself is not a live region). */
  const [said, setSaid] = useState<'said.ready' | 'said.saved' | 'said.resumed' | null>(null);
  const chat = useSyncExternalStore(session.onChat ?? NEVER, session.chat ?? NO_CHAT);
  const chatAt = chat && chatHref ? chatHref(chat.place) : '';
  // Several buttons go away when they are pressed, and the bar takes its focus with it: whoever does that says where
  // focus goes next, and it goes there only when it was really lost.
  const root = useRef<HTMLDivElement>(null);
  const focusTo = useRef<'panel' | 'preview' | null>(null);
  useEffect(() => {
    const to = focusTo.current;
    focusTo.current = null;
    if (to === null || (document.activeElement !== null && document.activeElement !== document.body)) return;
    const el = to === 'preview' ? root.current?.querySelector<HTMLElement>('[data-designer-preview]') : null;
    (el ?? root.current)?.focus({ preventScroll: true });
  });

  /** How often the person picked a model or a level. */
  const touched = useRef(0);
  // One number per send: a result that arrives after Cancel, a newer send or close is dropped.
  const attempt = useRef(0);
  const closed = useRef(false);
  const live = useRef({ session, previewing, keeping, keep });
  live.current = { session, previewing, keeping, keep };
  /** The keep that has not answered yet, for the bar that goes on without the panel. */
  const keepOut = useRef<Promise<KeepResult> | null>(null);

  // The scope moved (computer, realm or account): the session has dropped its message and history; the panel drops
  // what it shows of the old scope (the wish typed, the answer, a preview drawing, the model picked, the Start line)
  // and reads the models again. A new wish is needed: nothing of the old scope is sent to the new one. A keep or a
  // Start still answering for the old scope settles nothing on screen (scopeNow, keepOp).
  const [scope, setScope] = useState(0);
  const scopeNow = useRef(0);
  const keepOp = useRef(0);
  useEffect(() => {
    if (!session.onScope) return undefined;
    return session.onScope(() => {
      attempt.current += 1;
      scopeNow.current += 1;
      keepOp.current += 1;
      setKeeping(false);
      live.current.previewing?.end();
      setPreviewing(null);
      setWish('');
      setBusySince(null);
      setShown({ k: 'none' });
      setNoPreview(false);
      setSpec(undefined);
      setLevel('');
      setStartShown(null);
      setTalk('none');
      setSaid(null);
      // The bar and most of the panel's buttons go, with the focus they may hold.
      if (live.current.previewing || root.current?.contains(document.activeElement)) focusTo.current = 'panel';
      setScope((n) => n + 1);
    });
  }, [session]);

  const computer = session.computer();
  const running = computer !== null && computer.running;
  // While the computer is not running, its state is read again every 2 s, so the line follows a Start and the models
  // are read once it runs.
  const now = useNow(!running, 2000);
  // A Start that was sent and has not made it run in START_WAIT_MS: said so, and Start is offered again.
  const startLine = startShown === null || startShown.id !== computer?.id ? null
    : startShown.out === 'sent' && now - startShown.at > START_WAIT_MS ? 'slow' as const : startShown.out;

  useEffect(() => {
    if (!running) {
      setModels({ k: 'idle' });
      return undefined;
    }
    let on = true;
    setStartShown(null); // it runs: what a Start said is over, also if it stops again later
    setModels({ k: 'loading' });
    session.models().then(
      (list) => { if (on) setModels({ k: 'ready', list }); },
      () => { if (on) setModels({ k: 'failed' }); },
    );
    return () => { on = false; };
  }, [session, scope, running, modelRead]);

  // Closing, once: the Close button ends a preview still open; leaving the page (unmount) leaves it drawing, with its bar.
  const closeSession = (by: 'button' | 'leaving') => {
    if (closed.current) return;
    closed.current = true;
    attempt.current += 1;
    const { previewing: p, keep: store } = live.current;
    if (p && by === 'button') p.end();
    else if (p) holdPreview({ now: p, out: live.current.keeping ? keepOut.current : null }, store);
    live.current.session.close();
  };
  // Unmount closes after a microtask, and only if no mount followed: StrictMode's dev remount is synchronous, so it
  // keeps the session it was given.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    // It stands in the place of the row whose button opened it: the focus that button held goes on into the panel.
    if (document.activeElement === null || document.activeElement === document.body) root.current?.focus({ preventScroll: true });
    const back = takeHeldPreview();
    if (back) {
      const { now: p, out } = back;
      p.gone.tell = () => hubEnded(p.id);
      setPreviewing(p);
      if (out) waitForKeep(p, out);
    }
    return () => {
      mounted.current = false;
      queueMicrotask(() => { if (!mounted.current) closeSession('leaving'); });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival only; waitForKeep works on refs and state setters
  }, []);

  const list = models.k === 'ready' ? models.list : [];
  // Until the person picks one (or their last chat had one) it is the model a new chat takes here.
  const model = list.find((m) => (spec === undefined ? m.usual === true : m.spec === spec));
  const picked = model?.spec;
  const levels = model?.levels ?? [];
  const busy = busySince !== null;
  const hasCard = shown.k === 'outcome' && shown.out.k === 'card';
  const canSend = running && picked !== undefined && wish.trim() !== '' && !busy && !keeping;

  /** Shows how the wish `asked` ended, unless something newer took its place. `fresh`: sent from here in this visit, not found again after a reload. */
  const settle = (mine: number, asked: string, outcome: Promise<MessageOutcome>, fresh: boolean) => outcome.then(
    (out) => {
      if (mine !== attempt.current) return;
      setBusySince(null);
      setShown(out.k === 'stale' ? { k: 'none' } : { k: 'outcome', out, asked });
      if (out.k === 'card') {
        setTalk('drafted');
        // The preview's bar stands over the page and names the design; focus stays where the person is.
        if (fresh && out.show === true && !live.current.keeping) startPreview(out, true);
        setSaid(fresh ? 'said.ready' : 'said.resumed');
      }
      if (out.k === 'end' && MODEL_GONE.has(out.why)) {
        setSpec(undefined);
        setLevel('');
        readModels();
      }
    },
    () => {
      if (mine !== attempt.current) return;
      setBusySince(null);
      setShown({ k: 'failed' });
    },
  );

  const send = () => {
    if (!canSend) return;
    const mine = ++attempt.current, asked = wish.trim();
    focusTo.current = 'panel';
    setShown({ k: 'none' });
    setSaid(null);
    setTalk((was) => (was === 'none' ? 'begun' : was));
    setNoPreview(false);
    setBusySince(Date.now());
    void settle(mine, asked, session.send(wish, picked, levels.length > 0 ? level ?? undefined : undefined), true);
  };

  // The last chat of this computer, taken up again: a design made before a reload, or an agent still at work. Read once
  // per scope, and dropped when the person sent something first.
  useEffect(() => {
    if (!running || !session.resume) return undefined;
    let on = true;
    const mine = attempt.current;
    const before = touched.current;
    session.resume().then((r) => {
      if (!on || r === null || mine !== attempt.current) return;
      setTalk('begun');
      const its = r.spec;
      // What the person picked meanwhile stays, the model and its level.
      if (its !== null && touched.current === before) {
        setSpec(its);
        setLevel(r.level);
      }
      if (r.running) setBusySince(Date.now());
      void settle(mine, r.wish, r.outcome, false);
    }, () => undefined);
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per scope; settle works on refs and state setters
  }, [session, scope, running]);

  const cancel = () => {
    attempt.current += 1;
    session.cancel();
    focusTo.current = 'panel';
    setBusySince(null);
    setShown({ k: 'cancelled' });
  };

  // The conversation from the start: the earlier wishes and the last draft no longer steer the next one.
  const startOver = () => {
    attempt.current += 1;
    session.startOver();
    focusTo.current = 'panel';
    setTalk('none');
    setSaid(null);
    setBusySince(null);
    setShown({ k: 'none' });
    setNoPreview(false);
    setWish('');
    setLevel((was) => was ?? '');
  };

  // The documents whose keep had an uncertain outcome: Keep stays off for them in every later preview too (it may have
  // been saved; it is never written a second time from here).
  const uncertain = useRef(new Set<unknown>());
  // The Hub ended it (not this panel): drop the bar if it is still this preview's. A save still out for it settles
  // nothing on screen any more (its answer is recorded, settleKeep), so nothing waits for it.
  const hubEnded = (id: object) => {
    if (live.current.previewing?.id === id) {
      keepOp.current += 1;
      setKeeping(false);
      focusTo.current = 'preview';
    }
    setPreviewing((p) => (p?.id === id ? null : p));
  };
  const startPreview = (card: DesignView, quiet = false) => {
    const id = {};
    const gone = { tell: () => hubEnded(id) };
    setSaid(null);
    session.look?.(card.doc);
    const end = preview(card.doc, () => gone.tell());
    if (end === null) {
      setNoPreview(true);
      return;
    }
    const held = uncertain.current.has(card.doc);
    setNoPreview(false);
    setPreviewing({ id, card, quiet, end, gone, note: held ? 'unknown' : null, keepOff: held });
  };
  // While a keep is being stored, Discard and Esc wait for its answer (the shell swaps preview -> kept itself). Answers
  // whether it discarded, so an Esc it did not act on goes on to whatever else handles it.
  const discard = (): boolean => {
    if (keeping || !previewing) return false;
    previewing.end();
    focusTo.current = 'preview';
    setPreviewing(null);
    return true;
  };
  const keepIt = () => {
    if (!previewing || keeping || previewing.keepOff) return;
    waitForKeep(previewing, keep(previewing.card.doc));
  };
  const waitForKeep = (p: Previewing, out: Promise<KeepResult>) => {
    const op = ++keepOp.current;
    keepOut.current = out;
    setKeeping(true);
    out.then(
      (r) => settleKeep(op, p.id, p.card.doc, r),
      () => settleKeep(op, p.id, p.card.doc, 'unknown'),
    );
  };
  // 'kept': the shell ended the preview itself ('kept'), so the bar goes. Otherwise the preview stays live with a line
  // saying why, so the person can Discard or try again; an uncertain outcome is never tried again from here. A keep
  // answering after a scope change only records an uncertain outcome (the keep steps hold it per account too).
  const settleKeep = (op: number, id: object, doc: unknown, r: KeepResult) => {
    if (r === 'unknown') uncertain.current.add(doc);
    if (op !== keepOp.current) return;
    setKeeping(false);
    if (closed.current) return;
    if (r === 'kept') {
      setSaid('said.saved');
      focusTo.current = 'preview';
    }
    setPreviewing((cur) => (cur?.id === id ? afterKeep(cur, r) : cur));
  };

  // A model change moves the session's attempt on: a message still in flight for the old model is dropped.
  const pick = (next: string, to: ThinkingLevel) => {
    touched.current += 1;
    if (next !== picked) session.changed();
    setLevel(levelFor(to, list.find((m) => m.spec === next)?.levels ?? []) as Level);
    setSpec(next);
  };

  const startComputer = (id: string) => {
    const begin = session.start;
    if (!begin) return;
    const at = scopeNow.current;
    const mine = () => !closed.current && at === scopeNow.current;
    focusTo.current = 'panel';
    setStartShown({ id, out: 'sending', at: Date.now() });
    begin.call(session).then(
      (out) => { if (mine()) setStartShown({ id, out, at: Date.now() }); },
      () => { if (mine()) setStartShown({ id, out: 'failed', at: Date.now() }); },
    );
  };

  const close = () => {
    closeSession('button');
    setPreviewing(null);
    onClose();
  };

  return (
    <div ref={root} tabIndex={-1} className={s.panel} role="group" aria-labelledby={titleId} data-designer-panel="">
      <ServedSync />
      <div className={s.head}>
        <p id={titleId} className={s.title}>{t('panel.title')}</p>
        {/* While a theme is being saved, closing would end the preview before the answer: it waits, as Discard does. */}
        <Button variant="secondary" chip={false} isDisabled={keeping} onPress={close}>{t('panel.close')}</Button>
      </div>

      <p className={s.line} data-designer-computer="">
        {running ? t('computer.runsOn', { name: computer.name }) : t('computer.needed')}
      </p>
      {computer !== null && !running && computer.startable === true && session.start && startLine !== 'sending' && startLine !== 'sent' && (
        <div className={s.actions}>
          <Button variant="secondary" literal onPress={() => startComputer(computer.id)} data-designer-start="">{t('computer.start', { name: computer.name })}</Button>
        </div>
      )}
      {computer !== null && startLine !== null && !running && (
        <p className={s.line} role="status" data-designer-start-status="">{t(START_LINE[startLine], { name: computer.name })}</p>
      )}

      {models.k === 'idle' ? null : models.k === 'loading' ? (
        <Spinner label={t('model.loading')} />
      ) : models.k === 'failed' || list.length === 0 ? (
        // The ways on stand below the sentence, not beside it: a phone's width holds one of them only.
        <>
          <EmptyState size="compact" icon={models.k === 'failed' ? 'warn' : undefined} title={t(models.k === 'failed' ? 'model.failed' : 'model.none', { name: computer?.name?.trim() || t('computer.this') })} />
          <div className={s.actions}>
            {models.k !== 'failed' && onAiSettings && <TextButton onPress={onAiSettings}>{t('model.connect')}</TextButton>}
            <TextButton onPress={() => { focusTo.current = 'panel'; readModels(); }}>{t('model.again')}</TextButton>
          </div>
        </>
      ) : (
        <>
          <ModelPick
            label={t('model.label')}
            placeholder={t('model.placeholder')}
            models={list.map(rowOf)}
            value={picked}
            level={level ?? ''}
            levelBeside={level === null}
            onChange={pick}
            isDisabled={busy}
          />
          {/* The last chat did not say its level: the field leaves it out, and this line says so. */}
          {level === null && levels.length > 0 && <p className={s.line}>{think('tl.line', { level: think('tl.unknown') })}</p>}
        </>
      )}

      <TextField
        label={t('wish.label')}
        description={t('wish.help')}
        multiline
        rows={4}
        maxLength={WISH_MAX}
        value={wish}
        onChange={(v) => setWish(v.slice(0, WISH_MAX))}
        isReadOnly={busy}
        width="full"
      />

      {picked !== undefined && <p className={s.line} data-designer-estimate="">{line(session.estimate(picked, wish))}</p>}

      <div className={s.actions}>
        {/* With a draft on screen Preview is the main step, so the next message steps back. */}
        {busy
          ? <Elapsed since={busySince} t={t} />
          : <Button variant={hasCard ? 'secondary' : 'primary'} isDisabled={!canSend} onPress={send}>{t(talk === 'drafted' ? 'refine' : 'send')}</Button>}
        {busy && <Button variant="secondary" chip={false} onPress={cancel}>{t('cancel')}</Button>}
        {talk !== 'none' && !busy && <Button variant="secondary" chip={false} isDisabled={previewing !== null} onPress={startOver} data-designer-start-over="">{t('startOver')}</Button>}
      </div>

      {/* The agent's chat: that it waits for the person comes first, else only the way there. */}
      {chat && (chat.waits !== null || chatAt !== '') && (
        <p className={s.line} role={chat.waits === null ? undefined : 'status'} data-designer-chat={chat.waits ?? ''}>
          {chat.waits !== null && t(CHAT_LINE[chat.waits])}{chat.waits !== null && ' '}
          {chatAt !== '' && <Link href={chatAt}>{t('chat.open')}</Link>}
        </p>
      )}

      {/* Always here, so a screen reader hears it change. */}
      <p className={s.said} role="status" data-designer-said="">{said && t(said)}</p>
      {shown.k === 'cancelled' && <p className={s.line} role="status">{t('cancelled')}</p>}
      {/* A dashboard shows on the first page, not here: the preview and its bar go along. */}
      {previewing && <p className={s.line} data-designer-look=""><Link href="/overview">{t('preview.look')}</Link></p>}
      {noPreview && previewing === null && <p className={s.line} role="status" data-designer-no-preview="">{t('noPreview')}</p>}
      {shown.k === 'failed' && <p className={s.line} role="status">{tl('end.failed')}</p>}
      {shown.k === 'outcome' && shown.out.k === 'end' && (
        <div className={s.card} data-designer-end="">
          <Asked text={shown.asked} t={t} />
          <p className={s.name} role="status">{line(shown.out.text)}</p>
          {shown.out.detail && <p className={s.line} data-designer-refusal="">{line(shown.out.detail)}</p>}
          <Said text={shown.out.answer} t={t} />
          <Lines title={t('card.usage')} items={shown.out.usage.lines.map(line)} />
        </div>
      )}
      {shown.k === 'outcome' && shown.out.k === 'card' && (
        <>
          <CardView card={shown.out} asked={shown.asked} t={t} line={line} onPreview={startPreview} drawing={previewing?.card.doc} keeping={keeping} />
          {shown.out.others?.map((other, i) => (
            <CardView key={i} card={{ ...other, k: 'card', usage: { lines: [] } }} t={t} line={line} onPreview={startPreview} drawing={previewing?.card.doc} keeping={keeping} />
          ))}
        </>
      )}

      {previewing && <PreviewBar card={previewing.card} quiet={previewing.quiet} t={t} onKeep={keepIt} onDiscard={discard} saving={keeping} keepOff={previewing.keepOff} note={previewing.note} />}
    </div>
  );
}

type PanelT = Translate<typeof panelStrings>;

function Elapsed({ since, t }: { since: number; t: PanelT }) {
  const now = useNow();
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  // The seconds are for the eye: a screen reader hears that it is working once, not a new number every second.
  return (
    <span className={s.busy} data-designer-busy="">
      <Spinner label={t('busyLabel')} />
      <span aria-hidden="true">{t('busy', { seconds })}</span>
    </span>
  );
}

/** The wish an answer is for, as the person wrote it (its own direction). */
function Asked({ text, t }: { text: string; t: PanelT }) {
  return <p className={s.line} data-designer-asked="">{t('card.asked')} <bdi>{text}</bdi></p>;
}

/** The summary's lines in groups: a "compared with" line is the heading of the lines after it, not one more line. */
function groupsOf(lines: readonly Line[]): Array<{ head: Line | null; items: Line[] }> {
  const out: Array<{ head: Line | null; items: Line[] }> = [{ head: null, items: [] }];
  for (const l of lines) {
    if (l.key === 'summary.against' || l.key === 'summary.againstLast') out.push({ head: l, items: [] });
    else out[out.length - 1]!.items.push(l);
  }
  return out;
}

function Lines({ title, items }: { title: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <p className={s.sub}>{title}</p>
      <ul className={s.list}>
        {items.map((text, i) => <li key={i}>{text}</li>)}
      </ul>
    </>
  );
}

function noteText(n: ConformNote, t: PanelT): string {
  if (n.half && n.ratio !== undefined && LOOK_CODES.has(n.code)) return t(`note.${n.code}` as Parameters<PanelT>[0], { where: t(`note.where.${n.half}`), ratio: n.ratio });
  return NOTE_CODES.has(n.code)
    ? t(`note.${n.code}` as Parameters<PanelT>[0], { path: n.path })
    : t('note.other', { code: n.code, path: n.path });
}

/** The agent's own words, as it wrote them (its own direction, its own lines). */
function Said({ text, t }: { text: string | undefined; t: PanelT }) {
  if (!text) return null;
  return (
    <>
      <p className={s.sub}>{t('card.answer')}</p>
      <p className={s.answer} dir="auto" data-designer-answer="">{text}</p>
    </>
  );
}

/** The name and the reason are the model's own words: their own blocks and their own direction. What changes comes from
 *  the document itself, so it stands above the model's explanation. `drawing`: the design being previewed now; another
 *  one of the same wish can take its place. */
function CardView({ card, asked, t, line, onPreview, drawing, keeping }: { card: Card; asked?: string; t: PanelT; line: (l: Line) => string; onPreview: (card: DesignView) => void; drawing: unknown; keeping: boolean }) {
  return (
    <div className={s.card} data-designer-card="">
      {asked !== undefined && <Asked text={asked} t={t} />}
      <p className={s.name} dir="auto" data-designer-name="">{card.name}</p>
      {groupsOf(card.summary).map((g, i) => <Lines key={i} title={g.head ? line(g.head) : t('card.summary')} items={g.items.map(line)} />)}
      <Lines title={t('card.notes')} items={card.notes.map((n) => noteText(n, t))} />
      {card.reason !== '' && (
        <>
          <p className={s.sub}>{t('card.reason')}</p>
          <p className={s.line} dir="auto" data-designer-reason="">{card.reason}</p>
        </>
      )}
      <Said text={card.answer} t={t} />
      <Lines title={t('card.cannot')} items={card.cannot ?? []} />
      {card.open ? <p className={s.line} data-designer-open="">{t('card.open', { count: card.open })}</p> : null}
      <Lines title={t('card.usage')} items={card.usage.lines.map(line)} />
      <div className={s.actions}>
        <Button variant="primary" isDisabled={keeping || (drawing !== undefined && drawing === card.doc)} onPress={() => onPreview(card)} data-designer-preview="">{t('card.preview')}</Button>
      </div>
    </div>
  );
}
