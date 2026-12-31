// Buttons in the terminal: a pressable label in brackets, [Label], drawn by the one button face every control shares
// (prim ButtonFace, here PressFace: the kit's own ButtonFace is the web's self-drawn button body). Primary and the
// filled danger are the fill: ' Label ' bold on their colour, at every size, so the one main action of a surface stands
// out; in mono, where no fill is drawn, they are [Label] in bold. Icons are their glyphs; the chip is not drawn (the
// label carries the meaning; an IconButton shows its label). Busy puts "…" before the label and refuses presses;
// pressed marks "✓ ". A disabled button with a reason stays focusable, does nothing and shows the reason while
// focused (SoftPress). The pure rules (variants, chip, danger look, link targets, soft state) are Button.pure.ts.
import { useState, type ReactNode } from 'react';
import type * as Web from './Button';
import { Box, Text, type Key } from '../../term/prim';
import { PressFace } from '@term/kit';
import { Layer, useAnchor, useFocusWithin } from '../../term/prim/Overlay';
import { focusInk, heldFocusMark, heldWords } from '../../term/prim/FocusInk';
import { domKey, useSubmitTarget } from '../forms/termField';
import { useRouter } from '@tanstack/react-router';
import { useGoTerm } from '../../term/app/nav';
import { allowNextNavigation } from '../overlays/shared';
import { formatShortcut } from './Kbd';
import { useInButtonStrip } from './ButtonStrip';
import { buttonLook, softDisabled } from './Button.pure';
import { PRESS, SoftPress, useButtonWrap } from './termPress';
import { openOnWeb, openOutside } from '../states/openOutside';
import { maskedLabel, outsideLink, secretHref } from './Link.pure';
import { textOf } from '../../term/prim/semantics';
import { ICON_GLYPHS, iconText } from '../icons.glyphs';
import type { IconName } from '../icons';

/** A button icon in the terminal: its glyph; its word only on a button with no words of its own (beside a label the
 *  word would read as part of it: "lock Ask when needed"); a decorative icon draws nothing (icons.glyphs.ts). */
const glyphOf = (name: IconName | undefined, labelled = false): string => {
  const c = name ? ICON_GLYPHS[name] : undefined;
  return !c || (labelled && c.kind === 'label') ? '' : iconText(c);
};
const hasWords = (children: ReactNode): boolean => children !== undefined && children !== null && children !== false && children !== '';

export type { BusySlot, ButtonProps, ButtonLook, IconButtonProps, LinkButtonProps } from './Button';
export type { ButtonSize, ButtonTone, ButtonVariant, ChipVariant, SoftOwn } from './Button.pure';
export { SOFT_DISABLED_PROPS, TOOLTIP_DELAY_MS, anchorProps, buttonLook, chipFor, cx, isChipVariant, softDisabled, softDisabledProps } from './Button.pure';

/** No CSS here: the class names as words, for a caller that passes them on (nothing reads them). */
export const buttonClass: typeof Web.buttonClass = ({ variant, size, chipped }) => ['button', variant, size, chipped ? 'chipped' : ''].filter(Boolean).join(' ');

/** The busy mark in place of an icon. */
export const ButtonSpinner: typeof Web.ButtonSpinner = () => <Text colour="muted">…</Text>;

/** The inside of a self-drawn button: its label (the chip is not drawn in the terminal). */
export const ButtonFace: typeof Web.ButtonFace = ({ children }) => <>{children}</>;

/** No label floats over a terminal button, so none can cover what is beside it when focus comes back. */
export const cameBack: typeof Web.cameBack = () => false;

/** No element to watch here: the soft state is SoftPress's; this hands the caller's ref back unchanged. */
export const useSoftDisabled: typeof Web.useSoftDisabled = (_soft, _busy, _isDisabled, next) => ({ ref: next, el: { current: null } });

export const useReasonTip: typeof Web.useReasonTip = (soft, busy, isDisabled, next, own) => {
  const [open, setOpen] = useState(false);
  const { ref, el } = useSoftDisabled(soft, busy, isDisabled, next, setOpen, own);
  return { ref, el, open, setOpen };
};

/** A reason shown as a line where the caller puts it, while open (the kit's own controls use SoftPress's tip). */
export const ReasonTip: typeof Web.ReasonTip = ({ reason, shown, open }) => (shown && open && reason ? <Text colour="muted">{reason}</Text> : null);

interface FaceProps {
  label: ReactNode;
  /** Glyphs drawn before / after the words (already resolved; empty = none). */
  icon?: string;
  iconEnd?: string;
  look: Web.ButtonVariant;
  size: Web.ButtonSize;
  focused: boolean;
  /** The pointer is on it and a press would act (SoftPress). */
  hovered?: boolean;
  disabled: boolean;
  busy: boolean;
  shortcut?: string;
  pressed?: boolean;
  strip?: boolean;
  /** Wrap the words over several lines (ButtonWrap) instead of one line cut with "…". */
  wrap?: boolean;
  /** An outside address: the face is a terminal hyperlink to it (LinkButton). */
  href?: string;
}

/** One button as drawn: the shared face. `size` changes nothing here (a terminal has one text size). */
function Face({ label, look, focused, hovered, disabled, busy, shortcut, pressed, strip, icon, iconEnd, wrap, href }: FaceProps): ReactNode {
  // Off and focused (it turned off under the focus and keeps it): the disabled look, and the focus on its brackets
  // (FocusInk heldFocusMark), drawn also where an enabled solid button has none.
  if (disabled && focused) {
    return (
      <Text truncate={!wrap}>
        <Text {...heldFocusMark()}>[</Text>
        <Text colour="faint" dim {...heldWords()}>
          {pressed ? '✓ ' : ''}
          {busy ? '… ' : icon ? `${icon} ` : ''}
          {label}
          {iconEnd ? ` ${iconEnd}` : ''}
          {shortcut ? <Text colour="faint">{` ${formatShortcut(shortcut)}`}</Text> : null}
        </Text>
        <Text {...heldFocusMark()}>]</Text>
      </Text>
    );
  }
  return (
    <PressFace label={label} kind={look === 'primary' || look === 'danger' || look === 'dangerSolid' ? look : 'secondary'} focused={focused} hovered={hovered} off={disabled} busy={busy}
      done={pressed === true} flat={strip} icon={icon || undefined} iconEnd={iconEnd || undefined} shortcut={shortcut ? formatShortcut(shortcut) : undefined} wrap={wrap} href={href} />
  );
}

/** Terminal Button — run a labelled action with shared focus, busy and disabled behaviour. */
export const Button: typeof Web.Button = ({ variant = 'secondary', tone, size = 'md', busy, isDisabled, disabledReason, onPress, children, autoFocus, shortcut, fullWidth, icon, iconEnd, shrink, wrap: longWords, pressed, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, type, form, id, onKeyDown }) => {
  const strip = useInButtonStrip();
  // Over several lines where the caller says so (the web's `wrap`), and in a row whose labels are data (ButtonWrap).
  const wrap = useButtonWrap() || longWords === true;
  const submit = useSubmitTarget(type, form, () => isDisabled === true || busy === true);
  const soft = softDisabled(disabledReason, isDisabled, busy);
  // The web Button's onKeyDown, for keys other than Enter and Space: a handler that calls preventDefault took the key
  // (Escape closing a bar the button sits in), so it goes no further (the drawer around it stays open).
  const keys = onKeyDown ? (k: Key) => { const d = domKey(k); onKeyDown(d.event as never); return d.taken(); } : undefined; // contract-any: a DOM-shaped key slice, not a KeyboardEvent
  return (
    <SoftPress off={isDisabled === true} busy={busy === true} soft={soft} reason={disabledReason} autoFocus={autoFocus} domId={id} onKey={keys} grow={fullWidth} shrink={shrink || wrap} onPress={() => { onPress?.(PRESS); submit(); }}
      // Named as React Aria names it: aria-label, else aria-labelledby (resolved only while the name is unset), else the words.
      sem={{ id, name: ariaLabel ?? (labelledBy ? undefined : textOf(children)), labelledBy, describedBy, busy: busy || undefined, pressed }}>
      {({ focused, hovered }) => <Face hovered={hovered} label={children} look={buttonLook(variant, tone)} size={size} focused={focused} disabled={isDisabled === true && !busy} busy={busy === true} shortcut={shortcut} pressed={pressed} strip={strip} icon={glyphOf(icon, hasWords(children))} iconEnd={glyphOf(iconEnd, hasWords(children))} wrap={wrap} />}
    </SoftPress>
  );
};

/** A button that goes somewhere: a Hub path through the router. An absolute web address cannot be opened from here; the
 *  press does nothing more than the caller's own onPress (ExtLink shows such an address as a terminal link). */
export const LinkButton: typeof Web.LinkButton = ({ href, secret, leaveDrawer, variant = 'secondary', tone, size = 'md', isDisabled, disabledReason, onPress, children, autoFocus, shrink, wrap: longWords, 'aria-describedby': describedBy }) => {
  const go = useGoTerm();
  // An absolute http(s) address is the web's new tab: here the one way out of the Hub (openOutside: the host's
  // browser, else the address copied and shown, never nothing). A Hub route navigates; outside a router (a bare
  // component harness) a press reports itself and goes nowhere.
  const routed = Boolean(useRouter({ warn: false }));
  // As Button: over several lines where the caller says so, and in a row whose labels are data.
  const wrap = useButtonWrap() || longWords === true;
  const soft = softDisabled(disabledReason, isDisabled);
  // An outside address that grants nothing is also a terminal hyperlink (OSC 8) to the whole address, so a terminal over
  // SSH (no browser to open here) still opens it in one click. One that could grant access is never linked
  // (outsideLink: marked secret, an id, a credential in its query, a name before its host), and is drawn masked when it
  // cannot be opened. secret={false}: the caller knows its query grants nothing (a sign-in page's public challenge), so
  // the address is shown whole there, or nobody could open it; one that holds an id stays masked.
  const outside = outsideLink(href, secret);
  return (
    <SoftPress off={isDisabled === true} soft={soft} reason={disabledReason} autoFocus={autoFocus} shrink={shrink || wrap} onPress={() => {
      onPress?.(PRESS);
      if (/^https?:\/\//i.test(href)) openOutside(href, secretHref(href) || (!outside && secret !== false) ? { shownAs: maskedLabel(href) } : {});
      else if (href.startsWith('/auth/')) openOnWeb(href);
      else if (routed) {
        if (leaveDrawer) allowNextNavigation();
        go(href);
      }
    }}
      sem={{ role: 'link', name: textOf(children), describedBy }}>
      {({ focused, hovered }) => <Face hovered={hovered} label={children} look={buttonLook(variant, tone)} size={size} focused={focused} disabled={isDisabled === true} busy={false} wrap={wrap} href={outside} />}
    </SoftPress>
  );
};

/** IconButton's info form: "ⓘ", named by its label; the label shows as a tip while the focus is on it, after a press,
 *  or while the pointer rests on it. Esc hides it until the focus leaves and comes back. */
function InfoMark({ label, description, describedBy, autoFocus }: { label: string; description?: string; describedBy?: string; autoFocus?: boolean }) {
  const anchor = useAnchor();
  const [hover, setHover] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const [muted, setMuted] = useState(false);
  useFocusWithin(anchor.ref, (inside) => { setFocusIn(inside); if (!inside) setMuted(false); });
  const show = hover || (focusIn && !muted);
  return (
    <>
      <Box boxRef={anchor.ref} dir="row" shrink={0} raw={{ onMouseOver: () => setHover(true), onMouseOut: () => setHover(false) }}>
        <SoftPress off={false} soft={false} autoFocus={autoFocus} onPress={() => setMuted(false)} sem={{ name: label, description, describedBy }}>
          {({ focused }) => <Text colour={show ? 'focus' : 'muted'} {...focusInk(focused)}>ⓘ</Text>}
        </SoftPress>
      </Box>
      <Layer open={show} kind="tip" sem={{ role: 'tooltip', name: label }} place={{ at: 'anchor', anchor: anchor.rect, side: 'top', align: 'start', width: Math.min(40, label.length + 4) }} padX={1} onEscape={() => { setHover(false); setMuted(true); }}>
        <Text>{label}</Text>
      </Layer>
    </>
  );
}

/** Terminal IconButton — run an action from an icon with an accessible label. */
export const IconButton: typeof Web.IconButton = ({ icon, label, tooltip, variant = 'ghost', tone, size = 'md', isDisabled, disabledReason, description, busy, pressed, onPress, autoFocus, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, type, form }) => {
  const strip = useInButtonStrip();
  const submit = useSubmitTarget(type, form, () => isDisabled === true || busy === true);
  const reason = isDisabled ? (disabledReason ?? description) : undefined;
  const soft = softDisabled(reason, isDisabled, busy);
  // An info mark with no action (CreateDrawer's feature tips): on the web an ⓘ whose label is its tooltip. Drawn as its
  // label it was the whole sentence (76 cells past the row); it is the ⓘ with the label as a tip on
  // focus, press or pointer, as InfoTip's icon form. A press handler (a Popover trigger: withPress) keeps the button.
  if (icon === 'info' && !onPress && tooltip === undefined && !isDisabled && !busy && type !== 'submit' && !form) return <InfoMark label={label} description={description} describedBy={describedBy} autoFocus={autoFocus} />;
  return (
    <SoftPress off={isDisabled === true} busy={busy === true} soft={soft} reason={reason} autoFocus={autoFocus} onPress={() => { onPress?.(PRESS); submit(); }}
      sem={{ name: labelledBy ? undefined : label, labelledBy, describedBy, busy: busy || undefined, pressed: pressed === undefined ? undefined : pressed, description: soft ? undefined : description }}>
      {({ focused, hovered }) => <Face hovered={hovered} label={label} look={buttonLook(variant, tone)} size={size} focused={focused} disabled={isDisabled === true && !busy} busy={busy === true} pressed={pressed} strip={strip} />}
    </SoftPress>
  );
};
