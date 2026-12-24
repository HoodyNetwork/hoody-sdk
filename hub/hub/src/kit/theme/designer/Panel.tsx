// Settings → Theme → "Make with AI". The panel talks only to a DesignerSession (session.ts): it
// never calls a route, reads the catalogue or touches storage. What the model wrote (name, reason) and every line the
// session returns are shown as plain text, never as markup. Preview and Keep are the caller's (`preview`, `keep`): the
// panel never applies or stores a theme itself.
//
// The preview bar (Keep / Discard) is the designer's own way back: it is rendered outside the shell root, in a
// manual popover (the top layer, where the browser has it), so a previewed theme that hides every menu entry still
// leaves Discard reachable by pointer and by keyboard. Esc discards.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../controls/Button';
import { Select } from '../../forms/Select';
import { TextField } from '../../forms/fields';
import { Spinner } from '../../states/Spinner';
import { EmptyState } from '../../states/States';
import { useStrings, type StringTable, type Translate } from '../../strings';
import { useNow } from '../../useNow';
import { ServedSync } from './ServedSync';
import type { KeepResult } from './apply';
import type { ConformNote, DesignerSession, Line, MessageOutcome, ModelChoice, StartOutcome } from './session';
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
  /** The panel was closed (its Close button). */
  onClose: () => void;
}

/** 'idle': the computer is not running, so its catalogue is not read (it is read once it runs). */
type Models = { k: 'idle' } | { k: 'loading' } | { k: 'failed' } | { k: 'ready'; list: readonly ModelChoice[] };
type Shown = { k: 'none' } | { k: 'cancelled' } | { k: 'outcome'; out: Exclude<MessageOutcome, { k: 'stale' }> } | { k: 'failed' };
type Card = Extract<MessageOutcome, { k: 'card' }>;
/** A live preview: its identity, its card, its end, the last keep answer that left it live, and whether Keep is off
 *  (after an uncertain outcome, never tried again from here). */
interface Previewing { id: object; card: Card; end: () => void; note: Exclude<KeepResult, 'kept'> | null; keepOff: boolean }

/** The line under the computer after a Start press. */
const START_LINE = { sending: 'computer.startSending', sent: 'computer.startSent', busy: 'computer.startBusy', failed: 'computer.startFailed' } as const;

const NOTE_CODES = new Set(['unserved-page', 'unserved-entry', 'unserved-block', 'empty-nav', 'empty-page']);

/** The Make with AI panel. */
export function DesignerPanel({ session, preview, keep, onClose }: DesignerPanelProps) {
  const t = useStrings(panelStrings);
  const tl = useStrings(LINE_TABLE);
  const titleId = useId();
  const line = (l: Line): string => tl(l.key, l.vars);

  const [models, setModels] = useState<Models>({ k: 'loading' });
  const [spec, setSpec] = useState<string | undefined>(undefined);
  const [wish, setWish] = useState('');
  const [busySince, setBusySince] = useState<number | null>(null);
  const [shown, setShown] = useState<Shown>({ k: 'none' });
  const [previewing, setPreviewing] = useState<Previewing | null>(null);
  const [noPreview, setNoPreview] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [startShown, setStartShown] = useState<{ id: string; out: StartOutcome | 'sending' } | null>(null);

  // One number per send: a result that arrives after Cancel, a newer send or close is dropped.
  const attempt = useRef(0);
  const closed = useRef(false);
  const live = useRef({ session, previewing });
  live.current = { session, previewing };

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
      setStartShown(null);
      setScope((n) => n + 1);
    });
  }, [session]);

  const computer = session.computer();
  const running = computer !== null && computer.running;
  // While the computer is not running, its state is read again every 2 s, so the line follows a Start and the models
  // are read once it runs.
  useNow(!running, 2000);

  useEffect(() => {
    if (!running) {
      setModels({ k: 'idle' });
      return undefined;
    }
    let on = true;
    setModels({ k: 'loading' });
    session.models().then(
      (list) => { if (on) setModels({ k: 'ready', list }); },
      () => { if (on) setModels({ k: 'failed' }); },
    );
    return () => { on = false; };
  }, [session, scope, running]);

  // Closing: by the Close button or by unmount (leaving the page), once. A preview still open is discarded.
  const closeSession = () => {
    if (closed.current) return;
    closed.current = true;
    attempt.current += 1;
    live.current.previewing?.end();
    live.current.session.close();
  };
  // Unmount closes after a microtask, and only if no mount followed: StrictMode's dev remount is synchronous, so it
  // keeps the session it was given.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => { if (!mounted.current) closeSession(); });
    };
  }, []);

  const list = models.k === 'ready' ? models.list : [];
  const picked = spec !== undefined && list.some((m) => m.spec === spec) ? spec : undefined;
  const busy = busySince !== null;
  const canSend = running && picked !== undefined && wish.trim() !== '' && !busy && previewing === null;

  const send = () => {
    if (!canSend) return;
    const mine = ++attempt.current;
    setShown({ k: 'none' });
    setNoPreview(false);
    setBusySince(Date.now());
    session.send(wish, picked).then(
      (out) => {
        if (mine !== attempt.current) return;
        setBusySince(null);
        setShown(out.k === 'stale' ? { k: 'none' } : { k: 'outcome', out });
      },
      () => {
        if (mine !== attempt.current) return;
        setBusySince(null);
        setShown({ k: 'failed' });
      },
    );
  };

  const cancel = () => {
    attempt.current += 1;
    session.cancel();
    setBusySince(null);
    setShown({ k: 'cancelled' });
  };

  // The documents whose keep had an uncertain outcome: Keep stays off for them in every later preview too (it may have
  // been saved; it is never written a second time from here).
  const uncertain = useRef(new Set<unknown>());
  const startPreview = (card: Card) => {
    const id = {};
    // The Hub ended it (not this panel): drop the bar if it is still this preview's.
    const end = preview(card.doc, () => setPreviewing((p) => (p?.id === id ? null : p)));
    if (end === null) {
      setNoPreview(true);
      return;
    }
    const held = uncertain.current.has(card.doc);
    setPreviewing({ id, card, end, note: held ? 'unknown' : null, keepOff: held });
  };
  // While a keep is being stored, Discard and Esc wait for its answer (the shell swaps preview -> kept itself). Answers
  // whether it discarded, so an Esc it did not act on goes on to whatever else handles it.
  const discard = (): boolean => {
    if (keeping || !previewing) return false;
    previewing.end();
    setPreviewing(null);
    return true;
  };
  const keepIt = () => {
    if (!previewing || keeping || previewing.keepOff) return;
    const p = previewing;
    const op = ++keepOp.current;
    setKeeping(true);
    keep(p.card.doc).then(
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
    setPreviewing((cur) => {
      if (cur?.id !== id) return cur;
      if (r === 'kept') return null;
      return { ...cur, note: r, keepOff: cur.keepOff || r === 'unknown' };
    });
  };

  // A model change moves the session's attempt on: a message still in flight for the old model is dropped.
  const pick = (next: string) => {
    if (next !== spec) session.changed();
    setSpec(next);
  };

  const startComputer = (id: string) => {
    const begin = session.start;
    if (!begin) return;
    const at = scopeNow.current;
    const mine = () => !closed.current && at === scopeNow.current;
    setStartShown({ id, out: 'sending' });
    begin.call(session).then(
      (out) => { if (mine()) setStartShown({ id, out }); },
      () => { if (mine()) setStartShown({ id, out: 'failed' }); },
    );
  };

  const close = () => {
    closeSession();
    setPreviewing(null);
    onClose();
  };

  return (
    <div className={s.panel} role="group" aria-labelledby={titleId} data-designer-panel="">
      <ServedSync />
      <div className={s.head}>
        <p id={titleId} className={s.title}>{t('panel.title')}</p>
        <Button variant="secondary" onPress={close}>{t('panel.close')}</Button>
      </div>

      <p className={s.line} data-designer-computer="">
        {running ? t('computer.runsOn', { name: computer.name }) : t('computer.needed')}
      </p>
      {computer !== null && !running && computer.startable === true && session.start && (startShown === null || startShown.id !== computer.id || startShown.out === 'failed' || startShown.out === 'busy') && (
        <div className={s.actions}>
          <Button variant="secondary" literal onPress={() => startComputer(computer.id)} data-designer-start="">{t('computer.start', { name: computer.name })}</Button>
        </div>
      )}
      {computer !== null && startShown !== null && startShown.id === computer.id && !running && (
        <p className={s.line} role="status" data-designer-start-status="">{t(START_LINE[startShown.out], { name: computer.name })}</p>
      )}

      {models.k === 'idle' ? null : models.k === 'loading' ? (
        <Spinner label={t('model.loading')} />
      ) : models.k === 'failed' ? (
        <EmptyState size="compact" icon="warn" title={t('model.failed')} />
      ) : list.length === 0 ? (
        <EmptyState size="compact" title={t('model.none')} />
      ) : (
        <Select
          label={t('model.label')}
          placeholder={t('model.placeholder')}
          options={list.map((m) => ({ value: m.spec, label: m.label }))}
          value={picked}
          onChange={pick}
          isDisabled={busy}
          width="lg"
        />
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
        <Button variant="primary" isDisabled={!canSend} onPress={send}>{t('send')}</Button>
        {busy && <Button variant="secondary" chip={false} onPress={cancel}>{t('cancel')}</Button>}
        {busy && <Elapsed since={busySince} t={t} />}
      </div>

      {shown.k === 'cancelled' && <p className={s.line} role="status">{t('cancelled')}</p>}
      {noPreview && previewing === null && <p className={s.line} role="status" data-designer-no-preview="">{t('noPreview')}</p>}
      {shown.k === 'failed' && <p className={s.line} role="status">{tl('end.failed')}</p>}
      {shown.k === 'outcome' && shown.out.k === 'end' && (
        <div className={s.card} data-designer-end="">
          <p className={s.name} role="status">{line(shown.out.text)}</p>
          {shown.out.detail && <p className={s.line} data-designer-refusal="">{line(shown.out.detail)}</p>}
          <Lines title={t('card.usage')} items={shown.out.usage.lines.map(line)} />
        </div>
      )}
      {shown.k === 'outcome' && shown.out.k === 'card' && (
        <CardView card={shown.out} t={t} line={line} onPreview={() => startPreview(shown.out as Card)} previewing={previewing !== null} />
      )}

      {previewing && <PreviewBar name={previewing.card.name} t={t} onKeep={keepIt} onDiscard={discard} keepOff={keeping || previewing.keepOff} note={previewing.note} />}
    </div>
  );
}

type PanelT = Translate<typeof panelStrings>;

function Elapsed({ since, t }: { since: number; t: PanelT }) {
  const now = useNow();
  return <Spinner label={t('busy', { seconds: Math.max(0, Math.floor((now - since) / 1000)) })} />;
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
  return NOTE_CODES.has(n.code)
    ? t(`note.${n.code}` as Parameters<PanelT>[0], { path: n.path })
    : t('note.other', { code: n.code, path: n.path });
}

function CardView({ card, t, line, onPreview, previewing }: { card: Card; t: PanelT; line: (l: Line) => string; onPreview: () => void; previewing: boolean }) {
  return (
    <div className={s.card} data-designer-card="">
      <p className={s.name} data-designer-name="">{card.name}</p>
      <p className={s.line}>{t('card.reason', { reason: card.reason })}</p>
      <Lines title={t('card.summary')} items={card.summary.map(line)} />
      <Lines title={t('card.notes')} items={card.notes.map((n) => noteText(n, t))} />
      <Lines title={t('card.usage')} items={card.usage.lines.map(line)} />
      <div className={s.actions}>
        <Button variant="primary" isDisabled={previewing} onPress={onPreview}>{t('card.preview')}</Button>
      </div>
    </div>
  );
}

/** The Keep / Discard bar: outside the shell root, in the top layer where the browser has one. Esc discards. */
const KEEP_NOTE = { changed: 'keep.changed', failed: 'keep.failed', unknown: 'keep.unknown' } as const;

/** Where focus sits in something that answers Esc itself: a dialog (the palette included), a menu, a list box or a
 *  popover. */
const ESC_OWNERS = '[role="dialog"], [role="alertdialog"], dialog, [role="menu"], [role="listbox"], [popover], [aria-modal="true"]';
/** An overlay open anywhere: a modal dialog or an open <dialog>. */
const OPEN_MODALS = '[aria-modal="true"], dialog[open]';

/** Whether an Esc that nothing else took discards the preview: focus is in the bar, or no Esc owner holds focus and no
 *  modal is open. Otherwise the Esc is the overlay's (it closes the palette, a menu or a list), never the preview's. */
export function escDiscards(active: Element | null, bar: Element, doc: Document): boolean {
  if (active && bar.contains(active)) return true;
  if (active?.closest(ESC_OWNERS)) return false;
  return ![...doc.querySelectorAll(OPEN_MODALS)].some((m) => !bar.contains(m));
}

function PreviewBar({ name, t, onKeep, onDiscard, keepOff, note }: { name: string; t: PanelT; onKeep: () => void; onDiscard: () => boolean; keepOff: boolean; note: Previewing['note'] }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const discardRef = useRef(onDiscard);
  discardRef.current = onDiscard;

  useEffect(() => {
    const el = document.createElement('div');
    el.setAttribute('popover', 'manual');
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', t('bar.label'));
    el.setAttribute('data-designer-bar', '');
    el.className = s.bar ?? '';
    document.body.appendChild(el);
    if (typeof el.showPopover === 'function') {
      try { el.showPopover(); } catch { /* not connected or already shown: the fixed position still holds it */ }
    }
    setHost(el);
    // Bubble phase on the document, after every overlay's own handler: an Esc an overlay took (stopped, or marked
    // handled) never reaches this; one this does not act on (an overlay holds focus, or a keep is pending) goes on.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
      if (!escDiscards(document.activeElement, el, document)) return;
      if (discardRef.current()) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      el.remove();
    };
  }, [t]);

  useEffect(() => {
    host?.querySelector<HTMLElement>('[data-designer-discard]')?.focus();
  }, [host]);

  if (!host) return null;
  const content: ReactNode = (
    <>
      <span>{t('bar.text', { name })}</span>
      {/* The shell pauses its rail toggle and light/dark pick while a preview draws: say so. */}
      <span data-designer-paused="">{t('bar.paused')}</span>
      {note && <span role="status" data-designer-keep-note={note}>{t(KEEP_NOTE[note])}</span>}
      <Button variant="primary" isDisabled={keepOff} onPress={onKeep}>{t('bar.keep')}</Button>
      <Button variant="secondary" onPress={onDiscard} data-designer-discard="">{t('bar.discard')}</Button>
    </>
  );
  return createPortal(content, host);
}
