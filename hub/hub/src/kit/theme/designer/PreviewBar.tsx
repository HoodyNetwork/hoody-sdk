// The preview's Keep / Discard bar, and the preview that goes on after its panel went: a design is looked at on the page it
// changes, so leaving the settings leaves it drawing, with the same bar. The panel takes it back when it is opened again.
// Only the panel's Close button, Discard, Keep and the Hub itself (another account, Reset, unload) end it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from 'react-aria-components';
import { Button, cx } from '../../controls/Button';
import { TextButton } from '../../controls/Link';
import { hubLocale } from '../../lang';
import { ScrollRegion } from '../../layouts/ScrollRegion';
import { useStrings, type Translate } from '../../strings';
import type { KeepResult } from './apply';
import { NO_NEEDS_YOU, type CardView } from './session';
import { useRootFlag } from '../../useRootFlag';
import s from './Panel.module.css';
import panelStrings from './panel.strings.en.json';

/** A live preview: its card, its end, the last keep answer that left it live, and whether Keep is off (after an uncertain
 *  outcome, never tried again from here). `quiet`: it started by itself, so its bar leaves the focus where it is.
 *  `gone.tell`: called when the Hub ended it; whoever shows its bar sets it. */
export interface Previewing {
  readonly id: object;
  readonly card: CardView;
  readonly quiet: boolean;
  readonly end: () => void;
  readonly gone: { tell: () => void };
  readonly note: Exclude<KeepResult, 'kept'> | null;
  readonly keepOff: boolean;
}
/** How a keep's answer leaves the preview: null once it was kept. */
export const afterKeep = (p: Previewing, r: KeepResult): Previewing | null => (r === 'kept' ? null : { ...p, note: r, keepOff: p.keepOff || r === 'unknown' });

type PanelT = Translate<typeof panelStrings>;

const KEEP_NOTE = { changed: 'keep.changed', failed: 'keep.failed', unknown: 'keep.unknown', full: 'keep.full' } as const;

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

/** The Keep / Discard bar: outside the shell root, in the top layer where the browser has one. Esc discards. `saving`: a
 *  keep is out, so both buttons wait for its answer. `keepOff`: its outcome is not known, so Keep is gone and the other
 *  button only ends the preview (it discards nothing that may have been saved). `quiet`: it takes no focus when
 *  it appears. What the design (`card`) lacks, a person sees before they press Keep: a Home without "Needs you", and what the
 *  agent could not do of the wish. The bar says how many things that are, and a press opens the sentences. While they are
 *  open, Esc closes them first. */
export function PreviewBar({ card, quiet, t, onKeep, onDiscard, saving, keepOff, note }: { card: CardView; quiet: boolean; t: PanelT; onKeep: () => void; onDiscard: () => boolean; saving: boolean; keepOff: boolean; note: Previewing['note'] }) {
  useRootFlag('data-shell-bottom-bar');
  const [host, setHost] = useState<HTMLElement | null>(null);
  const listId = useId();
  /** The design whose list is open: another one in this bar starts closed. */
  const [openCard, setOpenCard] = useState<CardView | null>(null);
  const cannot = card.cannot ?? [];
  const noNeeds = card.notes.some((n) => n.code === NO_NEEDS_YOU);
  const count = cannot.length + (noNeeds ? 1 : 0);
  const open = count > 0 && openCard === card;
  const openRef = useRef(open);
  openRef.current = open;
  const discardRef = useRef(onDiscard);
  discardRef.current = onDiscard;
  const shownOnce = useRef(false);

  useLayoutEffect(() => {
    const el = document.createElement('div');
    el.setAttribute('popover', 'manual');
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', t('bar.label'));
    el.setAttribute('data-designer-bar', '');
    el.setAttribute('data-hx-bottom-bar', ''); // the shell makes room for a bar at the foot of the page (shell/AppShell.module.css)
    el.setAttribute('data-hx-way-back', ''); // keeps Hoody's own colours over any previewed look (../look/css.ts WAY_BACK)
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
      if (openRef.current) {
        e.preventDefault();
        // The list may hold the focus and goes: the button that opened it takes it.
        if (el.contains(document.activeElement)) el.querySelector<HTMLElement>('[data-designer-notes]')?.focus();
        setOpenCard(null);
        return;
      }
      if (discardRef.current()) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      el.remove();
    };
  }, [t]);

  useEffect(() => {
    // Also once a save answered and the preview stays: its buttons were off meanwhile, so the focus they held is gone.
    if (saving || !host) return;
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (shownOnce.current ? lost : !quiet) host.querySelector<HTMLElement>('[data-designer-discard]')?.focus();
    shownOnce.current = true;
  }, [host, saving, quiet]);

  if (!host) return null;
  const content: ReactNode = (
    <>
      {count === 0
        ? <span className={s.barName}>{t('bar.text')} <bdi>{card.name}</bdi></span>
        : (
          <span className={s.barTop}>
            <span className={cx(s.barName, !open && s.barNameCut)}>{t('bar.text')} <bdi>{card.name}</bdi></span>
            <TextButton className={s.barNotes} aria-expanded={open} aria-controls={open ? listId : undefined} onPress={() => setOpenCard(open ? null : card)} data-designer-notes="">{t('bar.missing', { count })}</TextButton>
          </span>
        )}
      {open && (
        <div id={listId} className={s.barOpen}>
          <ScrollRegion label={t('bar.missing', { count })} className={s.barList}>
            {noNeeds && <p className={s.barWarn} data-designer-no-needs="">{t(`note.${NO_NEEDS_YOU}`)}</p>}
            {cannot.length > 0 && (
              <>
                <p className={s.sub}>{t('card.cannot')}</p>
                <ul className={s.list}>
                  {cannot.map((text, i) => <li key={i} dir="auto">{text}</li>)}
                </ul>
              </>
            )}
          </ScrollRegion>
        </div>
      )}
      {/* One line at a time: how the save went, else (where there is room) what a preview pauses: the shell's rail toggle
          and light/dark pick. A phone has neither, nor an Esc key: the style sheet leaves both out. */}
      {saving
        ? <span role="status" data-designer-saving="">{t('bar.saving')}</span>
        : note
          ? <span role="status" data-designer-keep-note={note}>{t(KEEP_NOTE[note])}</span>
          : <span className={s.barWide} data-designer-paused="">{t('bar.paused')}</span>}
      <span className={s.barActions}>
        {!keepOff && <Button variant="primary" isDisabled={saving} onPress={onKeep}>{t(note === null ? 'bar.keep' : 'bar.again')}</Button>}
        <Button variant="secondary" chip={false} isDisabled={saving} onPress={onDiscard} data-designer-discard="">{t(keepOff ? 'bar.end' : 'bar.discard')}</Button>
      </span>
    </>
  );
  return createPortal(content, host);
}

/** `out`: a keep of it that has not answered yet. */
export interface Handed { readonly now: Previewing; readonly out: Promise<KeepResult> | null }
type Keep = (doc: unknown) => Promise<KeepResult>;
let held: (Handed & { letGo: () => void }) | null = null;

function HeldBar({ keep, first, onOver }: { keep: Keep; first: Handed; onOver: () => void }) {
  const t = useStrings(panelStrings);
  const [p, setP] = useState(first.now);
  const [out, setOut] = useState(first.out);
  useEffect(() => {
    if (!out) return;
    const settle = (r: KeepResult) => {
      // Taken back or ended by the Hub meanwhile: nothing of it is shown here any more.
      if (held?.now.id !== p.id) return;
      const next = afterKeep(p, r);
      if (next === null) { onOver(); return; }
      held = { ...held, now: next, out: null };
      setOut(null);
      setP(next);
    };
    out.then(settle, () => settle('unknown'));
  }, [out, p, onOver]);
  const discard = (): boolean => {
    if (out) return false;
    p.end();
    onOver();
    return true;
  };
  const keepIt = () => {
    if (out || p.keepOff || !held) return;
    const sent = keep(p.card.doc);
    held = { ...held, out: sent };
    setOut(sent);
  };
  return <PreviewBar card={p.card} quiet t={t} onKeep={keepIt} onDiscard={discard} saving={out !== null} keepOff={p.keepOff} note={p.note} />;
}

/** The panel goes, the preview stays: its bar stands on its own from here. */
export function holdPreview(first: Handed, keep: Keep): void {
  held?.letGo();
  const { id, gone } = first.now;
  const root = createRoot(document.createElement('div'));
  const letGo = () => {
    if (held?.now.id !== id) return;
    held = null;
    // Not while React still draws the button that was pressed.
    queueMicrotask(() => root.unmount());
  };
  held = { ...first, letGo };
  gone.tell = letGo;
  root.render(<I18nProvider locale={hubLocale()}><HeldBar keep={keep} first={first} onOver={letGo} /></I18nProvider>);
}

/** The preview that stayed, for the panel that is there again. The caller sets `gone.tell`. */
export function takeHeldPreview(): Handed | null {
  const was = held;
  was?.letGo();
  return was;
}
