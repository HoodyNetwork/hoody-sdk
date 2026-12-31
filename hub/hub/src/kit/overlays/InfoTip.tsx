// InfoTip: the one "what is this" affordance, for one or two plain sentences (or `text` as rows: a short list of facts,
// or up to three statements with a picture each) about a label or a term. Use Tooltip
// instead for a control's name or shortcut (hover only, never tapped), and Why for an explanation that stays in the page.
//   Icon form: a small info glyph after a label, in a 24 px box (--touch-min on a coarse pointer).
//   Term form (children): the visible words are the trigger, with a dotted underline ("7 tools", "Critical").
//   Mark form (`mark`): a small picture is the trigger (SpeedBars). It takes no room beyond the picture (its press area
//   reaches past it), and keyboard focus opens it too. `within`: the picture sits inside a button or a list row; it is
//   then no control of its own: hover or a tap on it opens the tip and every other press stays the control's.
//   Press, tap, Enter or Space toggles a non-modal popover; a mouse also opens it after 250 ms of hover. Escape or an
//   outside press closes it and focus stays on the trigger. One InfoTip is open at a time. The popover is a
//   role="dialog" labelled by the trigger, with no focus trap and no focus move; while it is open its text is the
//   trigger's aria-describedby. A field label instead describes the control even when closed. Placement clears
//   the whole field and uses the available space at the logical end, above or below.
import { type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type SyntheticEvent, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Popover as AriaPopover, useLocale } from 'react-aria-components';
import { getInteractionModality } from 'react-aria/private/interactions/useFocusVisible';
import './windowStyle.css';
import labelStyle from './InfoTipLabel.module.css';
import { maskAddress } from '@core';
import { cx } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { CopyStatus, useCopy } from '../data/Ids';
import { frameEdge, hubFrame } from '../hubFrame';
import { Icon, type IconName } from '../icons';
import { FaqLink, type FaqItem } from '../layouts/Faq';
import { HUB_SOURCE_LANGUAGE, hubLanguage } from '../lang';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import type { PixelSignName } from '../PixelSign';
import { saysItsName } from './plainText.pure';
import { TipName } from './TipParts';
import { POPOVER_OFFSET, useIsPhone } from './shared';
import strings from './InfoTip.strings.en.json';
import s from './InfoTip.module.css';

/** One fact of a tip that is a short list: its name, small, over its value, and a small second line under the value. */
export interface InfoTipRow {
  label: string;
  value: string;
  note?: string;
  /** A small picture before the note (a flag). Decorative: the note says it in words. */
  noteMark?: ReactNode;
  /** The exact technical name of the same thing, after the note in the code type: it is what `copy` copies. */
  code?: string;
  /** The value itself is technical (an id): small, in the code type, always on one line. A full id shows shortened,
   *  as everywhere in the Hub; `copy` gives it whole. */
  mono?: boolean;
  /** The whole row copies its `code`, else its value, by this name ("Copy Server name"). */
  copy?: string;
}

/** One statement of a tip that says what something can do: a picture, a few bold words, and at most one quiet line. */
export interface InfoTipPoint {
  /** Decorative: the words say it. */
  icon: IconName;
  value: string;
  note?: string;
}

export interface InfoTipProps {
  /** One or two plain sentences, a short list of facts (its name over each value), or up to three statements with a
   *  picture each (give those a `title`): at most 200 characters in all (a dev assertion). */
  text: string | readonly InfoTipRow[] | readonly InfoTipPoint[];
  /** What it explains, for the button's name: "About Default". An empty subject names it "More information". */
  subject: string;
  /** The sign of the thing, before its name in the tip. Without it the tip takes that of the line it stands in (TipSign). */
  sign?: PixelSignName;
  /** Optional deeper answer: the page FAQ item (the kit FaqLink). */
  faq?: { item: FaqItem; label: string };
  /** Term form: the visible words become the trigger (dotted underline): "7 tools", "Critical", "3 days ago". */
  children?: ReactNode;
  /** The trigger's name where its visible words say too little alone ("1/5" is "1 of 5 realms in use"), and the mark
   *  form's name. The icon form names itself by `subject`. */
  name?: string;
  /** Mark form: the picture that is the trigger, instead of the info glyph. */
  mark?: ReactNode;
  /** Formatted inline words for a label definition. The plain text is also supplied for length and terminal output. */
  definition?: ReactNode;
  /** Inside another control: the picture sits inside a button or a list row, which keeps its own press and its own name. */
  within?: boolean;
  /** Optional first line over the text, a few words. Over a list of facts it is the card's heading, with a line under it. */
  title?: string;
  /** With a list of facts: what stands before the title (the object's mark) and after it (its state). */
  titleMark?: ReactNode;
  titleStatus?: ReactNode;
  /** Optional one thing to do, after the text: the tip closes, then it runs. */
  action?: { label: string; onPress: () => void };
  /** Optional one place to go, after the text: a Hub route or an absolute https address. `onPress` runs right before it
   *  is followed in this tab (a click, a tap or Enter), never when it opens in a new tab: what it prepares for the
   *  destination is in place before the destination renders. */
  link?: { href: string; label: string; onPress?: () => void };
}

/** The longest text an InfoTip takes. */
export const INFO_TIP_MAX = 200;
/** A mouse resting on the trigger opens the tip after this long. */
const HOVER_MS = 250;
/** A hover-opened tip waits this long after the pointer leaves, so the pointer can cross into the popover. */
const LEAVE_MS = 150;
/** The popover's widest inline size in px; equals `--tip-max-w` in InfoTip.module.css. */
const TIP_MAX_W = 280;
/** From the word to the plate: the step between them is 9 px high (tipStyle.css). */
const TIP_OFFSET = 11;
/** The same for a tip that is a list of facts (`.list`). */
const ROWS_MAX_W = 320;
/** The same for a tip of statements (`.card`). */
const POINTS_MAX_W = 336;
/** The viewport inset the popover keeps, in px. */
const EDGE = 8;
/** A tip of statements is a card of its own: it stands clear of the line its trigger sits in, its end edge under the
 *  trigger's, and as far from the viewport's edges (a phone page's own margin). */
const POINTS_GAP = 16;

const isPoints = (text: InfoTipProps['text']): text is readonly InfoTipPoint[] => typeof text !== 'string' && text[0] !== undefined && 'icon' in text[0];
const count = (r: InfoTipRow | InfoTipPoint) => r.value.length + (r.note?.length ?? 0) + ('label' in r ? r.label.length + (r.code?.length ?? 0) : 0);

const TIP_SCOPE = '[data-tip-scope], [role="tab"], [data-side-tab]';
type Mode = 'press' | 'hover';

/** The open InfoTip, if any: opening another closes it (one at a time). */
let current: { close: () => void } | null = null;

/** The plain words of a label, for an InfoTip subject ("" when the label is not plain text). */
export function plainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (isValidElement<{ children?: ReactNode; name?: string }>(node)) return plainText(saysItsName.has(node.type as object) ? node.props.name : node.props.children);
  return '';
}

/** Reveal contextual help by pointer or keyboard. */
export function InfoTip({ text, subject, sign, faq, children, name: termName, mark, within, definition, title, titleMark, titleStatus, action, link }: InfoTipProps) {
  // The limit is on the English a page writes; a translation of it may run longer.
  const chars = typeof text === 'string' ? text.length : text.reduce((n, r) => n + count(r), 0);
  const points = isPoints(text);
  const maxW = points ? POINTS_MAX_W : typeof text === 'string' ? TIP_MAX_W : ROWS_MAX_W;
  if (import.meta.env.DEV && hubLanguage() === HUB_SOURCE_LANGUAGE && chars > INFO_TIP_MAX) {
    throw new Error(`hub InfoTip: the text for "${subject}" is ${chars} characters; an InfoTip takes at most ${INFO_TIP_MAX}`);
  }
  const t = useStrings(strings);
  const isPhone = useIsPhone();
  const { direction } = useLocale();
  const triggerRef = useRef<HTMLElement | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const setTrigger = useCallback((el: HTMLElement | null) => {
    triggerRef.current = el;
  }, []);
  /** The tip is giving the focus back to its trigger: that focus opens nothing. */
  const givingBack = useRef(false);
  /** The press on a `within` mark came from a finger or a pen: it is the tip's; a mouse press stays the control's. */
  const tapped = useRef(false);
  const popRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [placement, setPlacement] = useState<'end' | 'top' | 'bottom'>('end');
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const distance = useRef(Infinity);
  const self = useRef({ close: () => setMode(null) });
  const triggerId = useId();
  const popId = useId();
  const textId = useId();
  const titleId = useId();
  const open = mode !== null;
  const term = children !== undefined && children !== null;
  // `subject` is written to be heard ("About the disk"). It heads the tip only as the very words one points at, or with a sign.
  const head = title ?? (sign || (term && plainText(children).trim() === subject.trim()) ? subject : '');

  const field = within && term;
  const owner = () => triggerRef.current?.closest<HTMLElement>(TIP_SCOPE);
  const cancelLeave = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = undefined;
  };
  const clearTimers = () => {
    clearTimeout(hoverTimer.current);
    cancelLeave();
  };
  const show = (m: Mode) => {
    clearTimers();
    if (current && current !== self.current) current.close();
    current = self.current;
    // React Aria flips and clamps against the whole control, so flipping below a label still clears its input.
    const el = (field && owner()) || triggerRef.current;
    anchor.current = el;
    if (el) {
      const r = el.getBoundingClientRect();
      const hub = hubFrame();
      const room = direction === 'rtl' ? r.left - hub.left : hub.right - r.right;
      // An explanation stands over its word and points at it: beside it, it would lie on the rest of the line.
      if (typeof text === 'string' && !field) setPlacement('top');
      else setPlacement(!isPhone && room >= maxW + 2 * EDGE ? 'end' : field && r.top > window.innerHeight - r.bottom ? 'top' : 'bottom');
    }
    setMode(m);
  };
  const hide = (refocus: boolean) => {
    clearTimers();
    if (current === self.current) current = null;
    setMode(null);
    if (refocus) giveBack();
  };
  const giveBack = () => {
    givingBack.current = true;
    triggerRef.current?.focus();
    givingBack.current = false;
  };

  // An element outside this tip: not its trigger or popover, and not inside another overlay this tip does not sit in
  // (a FaqLink peek opened from the popover is a layer above it, not an outside press).
  const outside = (el: Element | null) => {
    if (!el || triggerRef.current?.contains(el) || popRef.current?.contains(el)) return false;
    const layer = el.closest('[role="dialog"], [role="alertdialog"]');
    return !layer || layer.contains(triggerRef.current);
  };
  // Focus that belongs to this tip: on the trigger or inside the popover. Nowhere (the document body) counts only for a
  // tip opened or pinned by a press on its trigger, where focus was; a hover-opened tip moves focus onto the trigger only
  // when focus is inside its popover.
  const focusHere = () => {
    const a = document.activeElement;
    if (!a || a === document.body) return mode === 'press';
    return a === triggerRef.current || Boolean(popRef.current?.contains(a));
  };
  // A layer above this tip owns focus: focus is in a dialog that does not hold the trigger (a FaqLink peek opened from
  // the popover). Escape then belongs to that layer.
  const higherOwnsFocus = () => {
    const a = document.activeElement;
    if (!a || a === document.body || popRef.current?.contains(a)) return false;
    const layer = a.closest('[role="dialog"], [role="alertdialog"]');
    return Boolean(layer && !layer.contains(triggerRef.current));
  };

  const onKey = (e: globalThis.KeyboardEvent) => {
    if (e.key === 'Escape' && !higherOwnsFocus()) {
      // One Escape closes one layer: the open tip, wherever focus is below it (a hover-opened tip leaves focus in
      // another field), and the dialog or drawer under the tip stays open. Focus moves back to the trigger only
      // when it was the tip's own.
      e.preventDefault();
      e.stopPropagation();
      hide(!field && focusHere());
    } else if (e.key === 'Tab' && e.target instanceof Node && popRef.current?.contains(e.target)) {
      // Inside, Tab goes from one control to the next (a list of facts has a copy button on more than one row); React
      // Aria's own hidden Dismiss buttons stand outside the dialog and are no stop.
      // The popover is portalled: leaving it returns to the trigger's place in the page order. Shift+Tab lands on the
      // trigger; Tab goes on from the trigger to whatever follows it.
      e.stopPropagation();
      const stops = [...(document.getElementById(popId)?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])];
      const at = stops.findIndex((x) => x === e.target);
      const next = at < 0 ? undefined : stops[at + (e.shiftKey ? -1 : 1)];
      if (next) {
        e.preventDefault();
        next.focus();
        return;
      }
      if (e.shiftKey) e.preventDefault();
      hide(true);
    }
  };
  const onDown = (e: globalThis.PointerEvent) => {
    if (!outside(e.target instanceof Element ? e.target : null)) return;
    const held = focusHere();
    hide(false);
    // A press on nothing focusable leaves focus on the trigger, not on the page body.
    if (held && !field)
      setTimeout(() => {
        const a = document.activeElement;
        if (!a || a === document.body) giveBack();
      }, 0);
  };
  // The listeners are added when the tip opens and removed when it closes, never on a render in between (a parent's
  // live counter would otherwise take them off and put them back each time). They call through this ref, so they
  // always act on the current mode.
  const live = useRef({ onKey, onDown, show, hide });
  live.current = { onKey, onDown, show, hide };
  // The control is the only keyboard stop. Follow its focus even when the label is a sibling of the input.
  useLayoutEffect(() => {
    if (!field) return;
    const scope = owner();
    if (!scope) return;
    const focus = (event: globalThis.FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(TIP_SCOPE) !== scope) return;
      if (getInteractionModality() !== 'pointer' && target.matches(':focus-visible')) live.current.show('hover');
    };
    const blur = () => live.current.hide(false);
    scope.addEventListener('focusin', focus);
    scope.addEventListener('focusout', blur);
    return () => {
      scope.removeEventListener('focusin', focus);
      scope.removeEventListener('focusout', blur);
    };
  }, [field]);
  useEffect(() => {
    if (!open) return;
    // On the window, in capture, so it runs before React Aria's own focus-scope Tab handling on the document.
    const key = (e: globalThis.KeyboardEvent) => live.current.onKey(e);
    const down = (e: globalThis.PointerEvent) => live.current.onDown(e);
    // A label can be a whole input away from the card. Keep the crossing open while the pointer approaches.
    const approach = (e: globalThis.PointerEvent) => {
      if (!leaveTimer.current || !popRef.current || e.pointerType !== 'mouse') return;
      const r = popRef.current.getBoundingClientRect();
      const d = Math.hypot(Math.max(0, r.left - e.clientX, e.clientX - r.right), Math.max(0, r.top - e.clientY, e.clientY - r.bottom));
      if (d >= distance.current) return;
      distance.current = d;
      clearTimeout(leaveTimer.current);
      leaveTimer.current = setTimeout(() => live.current.hide(false), LEAVE_MS);
    };
    document.addEventListener('pointermove', approach, true);
    window.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', down, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', approach, true);
    };
  }, [open]);

  useEffect(
    () => () => {
      clearTimers();
      if (current === self.current) current = null;
    },
    [],
  );

  const onPress = () => {
    // A press on a hover-opened tip keeps it open (pinned); a press on a pinned one closes it.
    if (mode === 'press') hide(false);
    else show('press');
  };
  const onPointerEnter = (e: PointerEvent) => {
    cancelLeave();
    if (e.pointerType !== 'mouse' || open) return;
    hoverTimer.current = setTimeout(() => show('hover'), HOVER_MS);
  };
  const onPointerLeave = (e: PointerEvent) => {
    clearTimeout(hoverTimer.current);
    if (mode === 'hover' || (mode === 'press' && definition != null && e.pointerType === 'mouse')) {
      cancelLeave();
      distance.current = Infinity;
      leaveTimer.current = setTimeout(() => hide(false), LEAVE_MS);
    }
  };
  // The popover is portalled, so Tab from the trigger steps into it (the FAQ link); leaving it is handled in onKey.
  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.shiftKey || !open) return;
    const first = popRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])');
    if (!first) return;
    e.preventDefault();
    first.focus();
  };
  // A keyboard user can read the definition without pinning it.
  const onFocus = (e: FocusEvent<HTMLElement>) => {
    if (!open && !givingBack.current && e.currentTarget.matches(':focus-visible')) show('hover');
  };
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if ((mode === 'hover' || definition != null) && !popRef.current?.contains(e.relatedTarget)) hide(false);
  };
  const name = term ? termName : (mark && termName) || (subject ? t('info.about', { subject }) : t('info.more'));
  // The popover is drawn elsewhere on the page but its events still go to the control around a `within` mark: none may.
  const keep = within ? (e: SyntheticEvent) => e.stopPropagation() : undefined;
  return (
    <>
      {within ? (
        <span
          ref={setTrigger}
          id={triggerId}
          className={term ? labelStyle.label : cx(s.mark, s.within)}
          aria-hidden={term ? undefined : true}
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          onPointerDown={(e) => {
            const child = e.target instanceof Element ? e.target.closest('a,button,[role="link"],[role="button"]') : null;
            tapped.current = e.pointerType !== 'mouse' && !e.currentTarget.contains(child);
            if (tapped.current) e.stopPropagation();
          }}
          onPointerCancel={() => { tapped.current = false; }}
          onPointerUp={(e) => { if (tapped.current) e.stopPropagation(); }}
          onTouchStart={(e) => { if (tapped.current) e.stopPropagation(); }}
          onTouchEnd={(e) => { if (tapped.current) e.stopPropagation(); }}
          onMouseDown={(e) => { if (tapped.current) e.stopPropagation(); }}
          onClick={(e) => {
            if (!tapped.current) return;
            tapped.current = false;
            e.stopPropagation();
            e.preventDefault(); // a link around the mark is not followed
            onPress();
          }}
        >
          {term ? children : mark}
        </span>
      ) : <button
        ref={setTrigger}
        type="button"
        id={triggerId}
        className={cx(term ? s.term : mark ? s.mark : s.icon, definition != null && labelStyle.label, open && !term && !mark && s.open)}
        {...(mark || term ? { onFocus, onBlur } : {})}
        aria-label={name}
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        aria-describedby={open ? textId : undefined}
        onClick={onPress}
        onKeyDown={onTriggerKey}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        {term ? children : (mark ?? <Icon name="info" size="sm" />)}
      </button>}
      <AriaPopover
        {...(typeof text === 'string' ? { 'data-tp-window': head ? '' : 'bare' } : { 'data-window-frame': 'popup' })}
        ref={popRef}
        triggerRef={field ? anchor : triggerRef}
        isOpen={open}
        onOpenChange={(o) => {
          if (!o) hide(false);
        }}
        isNonModal
        shouldCloseOnInteractOutside={outside}
        placement={points && placement === 'bottom' ? 'bottom end' : placement}
        offset={typeof text === 'string' ? TIP_OFFSET : POPOVER_OFFSET}
        {...frameEdge()}
        containerPadding={points ? POINTS_GAP : EDGE}
        className={cx(s.pop, definition != null && labelStyle.card, points ? cx(s.card, isPhone && s.cardPhone) : typeof text !== 'string' && s.list)}
      >
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- they only keep the tip's events from the control around it */}
        <div role="dialog" id={popId} aria-labelledby={title ? titleId : triggerId} className={s.body} onPointerEnter={cancelLeave} onPointerLeave={onPointerLeave} onClick={keep} onPointerDown={keep} onKeyDown={keep} onFocus={keep}>
          {typeof text === 'string' ? (head ? <TipName id={titleId} sign={sign} title={head} /> : null) : title && (
            <div className={s.head}>
              {titleMark}
              <p id={titleId} className={s.headTitle}><bdi>{title}</bdi></p>
              {titleStatus}
            </div>
          )}
          {typeof text === 'string' ? (
            <p id={textId} className={s.text}>
              {definition ?? text}
            </p>
          ) : isPoints(text) ? (
            <ul id={textId} className={s.points}>
              {text.map((p) => (
                <li key={p.value} className={s.point}>
                  <span className={s.pointMark} aria-hidden="true"><Icon name={p.icon} /></span>
                  <span className={s.pointWords}>
                    <strong className={s.pointLead}>{p.value}</strong>
                    {p.note && <span className={s.pointNote}>{p.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <dl id={textId} className={s.rows}>
              {text.map((r) => <FactRow key={r.label} row={r} />)}
            </dl>
          )}
          {action && (
            <p className={s.faq}>
              <TextButton
                literal
                onPress={() => {
                  hide(true); // what the action opens gives the focus back here, not to a button that is gone
                  action.onPress();
                }}
              >
                {action.label}
              </TextButton>
            </p>
          )}
          {link && (
            // The link's own press fires after the browser has followed it (Enter follows on key down, the press on key
            // up), so `onPress` runs from the click on the link itself, which every way of following it sends first. A
            // modified click on an in-Hub link (a new tab or window) prepares nothing; a click beside the link nothing.
            <p
              className={s.faq}
              onClickCapture={(e) => {
                const onLink = e.target instanceof Element && e.target.closest('a') !== null;
                const external = /^https?:\/\//i.test(link.href);
                const plain = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
                if (onLink && (external || plain)) link.onPress?.();
              }}
            >
              <Link href={link.href} variant="nav">
                {link.label}
              </Link>
            </p>
          )}
          {faq && (
            <p className={s.faq}>
              <FaqLink item={faq.item}>{faq.label}</FaqLink>
            </p>
          )}
        </div>
      </AriaPopover>
    </>
  );
}

/** One fact of a list: its name over its value. With `copy` the whole row is the button, its icon at the row's end, so the
 *  icons of a card stand in one column; after a press the row says "Copied" beside its name for a moment. */
function FactRow({ row: r }: { row: InfoTipRow }) {
  const t = useStrings(kitStrings);
  const [state, copy] = useCopy();
  return (
    <div className={cx(s.row, r.copy !== undefined && s.rowCopies)}>
      <dt className={s.rowLabel}>
        {r.label}
        {state === 'copied' && <span className={s.rowDone} aria-hidden="true">{t('action.copied')}</span>}
      </dt>
      <dd className={s.rowValue}>
        <bdi className={cx(r.mono && s.mono)} translate={r.mono ? 'no' : undefined}>{maskAddress(r.value)}</bdi>
        {(r.note || r.code) && (
          <span className={s.rowNote}>
            {r.noteMark && <span aria-hidden="true">{r.noteMark}</span>}
            {r.note && <bdi>{r.note}</bdi>}
            {r.note && r.code && <span aria-hidden="true">·</span>}
            {r.code && <bdi className={s.mono} translate="no">{r.code}</bdi>}
          </span>
        )}
        {r.copy !== undefined && (
          <>
            <button type="button" className={s.rowPress} aria-label={r.copy} onClick={() => copy(r.code ?? r.value)}>
              <Icon name={state === 'copied' ? 'check' : 'copy'} size="sm" />
            </button>
            <CopyStatus state={state} />
          </>
        )}
      </dd>
    </div>
  );
}

/** Within a field or tab the control owns the press and focus. A standalone term owns both itself. */
export function TipLabel({ tip, children, within, descriptionId }: {
  tip?: ReactNode;
  children: ReactNode;
  within?: boolean;
  descriptionId?: string;
}) {
  if (!tip) return <>{children}</>;
  const subject = plainText(children);
  const text = plainText(tip);
  return (
    <>
      <InfoTip text={text} definition={tip} subject={subject} title={subject} within={within}>{children}</InfoTip>
      {descriptionId && <span hidden id={descriptionId}>{text || tip}</span>}
    </>
  );
}

export interface InfoLineProps {
  /** The InfoTip text; without it the label renders alone, exactly as before. An element instead: the page's own help
   *  button (a `?` that opens a Popover), for an explanation longer than an InfoTip takes; it sits beside the label,
   *  outside the label's element, so the control the label names keeps the label's words as its name. */
  tip?: string | ReactElement;
  /** The InfoTip subject (the label's words). */
  subject: string;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** Kit-internal: a label followed by its icon-form InfoTip (or the page's help button) on one line. No tip, no wrapper:
 *  the label's markup is unchanged. */
export function InfoLine({ tip, subject, children }: InfoLineProps) {
  if (!tip) return <>{children}</>;
  return (
    <span className={s.line}>
      {children}
      {typeof tip === 'string' ? <InfoTip text={tip} subject={subject} /> : tip}
    </span>
  );
}
