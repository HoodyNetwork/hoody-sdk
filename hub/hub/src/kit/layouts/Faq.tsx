// A page's FAQ: explanations live in a "Questions" section, the last thing on
// the page; a dialog, card or empty state keeps one short line and a FaqLink.
//   Faq      the section: closed, one row with the number of questions; open, one Disclosure per item (anchor `#faq-<id>`)
//            under the items' headings. A `#faq-<id>` location opens it, and the landing opens, scrolls to and focuses the
//            item it names. Every page starts with it closed.
//   FaqLink  on the page: a link to the item's anchor when the item (or the closed row that holds it) can be reached;
//            otherwise, and always inside an overlay, a peek (a Popover with the whole answer). Targets are found by their
//            anchor id in the DOM, never through a registry, so a FaqLink works beside any archetype.
// An answer is plain text. A blank line in it starts a new block: a paragraph, a list (every line starts "- ") or numbered
// steps (every line starts "1. ", "2. "…); `**words**` are bold. The section and the peek draw them the same way.
import { type MouseEvent, type ReactNode, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Button as AriaButton, Disclosure as AriaDisclosure, DisclosurePanel } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Disclosure, type DisclosureProps } from '../controls/Disclosure';
import { Link, type LinkProps } from '../controls/Link';
import { Icon } from '../icons';
import { useFaqHref, useFaqPush, useGo, useLandedMark, useLocationEntry, useLocationHash } from '../nav';
import { Popover } from '../overlays/Popover';
import { afterFrames, onOverlayClosed, onOverlaysIdle, overlaysBusy } from '../overlays/shared';
import { motionOff } from '../perf';
import strings from '../strings.en.json';
import { useStrings } from '../strings';
import { answerBlocks, boldRuns, groupsOf, isFaqHash, itemsOf, targetOf, validate } from './faq.pure';
import { clearHere, markHere } from './hereMark';
import { QuestionsAsideContext } from './questionsAside';
import s from './Faq.module.css';

export { isFaqHash };

export interface FaqItem {
  /** /^[a-z][a-zA-Z0-9]*$/, unique on the page; the anchor is `#faq-<id>`. */
  id: string;
  /** A question the person would ask; ends with "?". */
  q: string;
  /** The answer, plain text. A blank line starts a new block: a paragraph, a list (each line "- …") or steps (each line
   *  "1. …"). `**words**` are bold. */
  a: string;
  /** One optional navigation link after the answer (program rules, a Guide topic). */
  action?: { label: string; href: LinkProps['href'] };
  /** The screen this question stands on, where one list serves several screens (the AI tab): FaqSpec.on names it.
   *  'link': it stands on none, a FaqLink shows it where it is asked. */
  on?: string;
  /** The small heading it stands under ("Access"): questions with the same words are one group. A page gives every
   *  question one, or none. */
  group?: string;
}

/** Descriptors only, never a ReactNode. An empty `items` throws in dev. */
export interface FaqSpec {
  items: readonly FaqItem[];
  /** Only the questions of this screen (FaqItem.on). Without it, every item. */
  on?: string;
  /** `quiet`: a calmer well for a page that already leads with its own marks (Referrals): roomier question rows, the
   *  question underlined in ink on hover and keyboard focus instead of the accent hover bar, a muted chevron while
   *  closed. The open card keeps its ink bar.
   *  `panel`: one more card on a page of cards (Models & keys, Rules & hooks): the title in a card title's type and at its
   *  inset, the rows kept off the frame. Look only; the terminal draws the same questions. */
  appearance?: 'quiet' | 'panel';
}

export interface FaqProps {
  /** Questions and answers for this page. */
  faq: FaqSpec;
  /** Heading levels: the section title and its questions, one lower under group headings. 2 and 3 on a page root; 3 and 4
   *  in a ListDetail list pane or inspector. */
  titleLevel?: 2 | 3;
  /** How often the section was asked for by something beside it (a settings rail's "Questions" entry): each new number
   *  opens it. 0, the default: not yet. */
  asked?: number;
  /** Extra class for the section (the archetype's width/placement). */
  className?: string;
}

export interface FaqLinkProps {
  /** Entry to display. */
  item: FaqItem;
  /** Content supplied by the caller. */
  children: string;
}

const anchorId = (id: string): string => `faq-${id}`;

// ── Answer ────────────────────────────────────────────────────────────────────────────

/** A block's words, the `**bold**` ones as <strong>. */
const inked = (text: string): ReactNode => boldRuns(text).map((r, i) => (r.bold ? <strong key={i} className={s.strong}>{r.text}</strong> : r.text));

/** An item's answer: one paragraph as it is written, or its blocks in order. */
function FaqAnswer({ text }: { text: string }): ReactNode {
  const blocks = answerBlocks(text);
  if (blocks.length <= 1 && blocks[0]?.kind !== 'ul' && blocks[0]?.kind !== 'ol') return <p className={s.answer}>{inked(text)}</p>;
  return (
    <div className={s.blocks}>
      {blocks.map((b, i) => {
        if (b.kind === 'p') return <p key={i} className={s.answer}>{inked(b.text)}</p>;
        const List = b.kind;
        return (
          <List key={i} className={`${s.answerList} ${b.kind === 'ul' ? s.bullets : s.steps}`}>
            {b.items.map((it, j) => <li key={j}>{inked(it)}</li>)}
          </List>
        );
      })}
    </div>
  );
}

// ── Reachable ─────────────────────────────────────────────────────────────────────────

/** An ancestor that takes the target off the page for the person: inert (a modal open), hidden or aria-hidden. */
const SHUT = '[inert], [hidden], [aria-hidden="true"]';

/**
 * Whether the person could land on `el` now: connected, drawn (checkVisibility with the visibility property; where the
 * engine has none, a box and a computed visibility), and under no inert, hidden or aria-hidden ancestor. A ListDetail
 * list hidden by a selection at narrow widths or by `?list=0`, and a page under an open modal, are not reachable.
 */
function reachable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.closest(SHUT) !== null) return false;
  if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true });
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
}

/** The question button of the item `id`, found by its anchor in the DOM. */
function triggerOf(id: string): HTMLElement | null {
  return document.getElementById(anchorId(id))?.querySelector<HTMLElement>('button[aria-expanded]') ?? null;
}

/** The closed "Questions" row that holds the item `id`: its anchor opens the section, so a link goes there. */
function foldOf(id: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-faq-folded]')].find((el) => el.dataset.faqFolded?.split(' ').includes(id)) ?? null;
}

// ── "Here" mark and scroll ────────────────────────────────────────────────────────────

// The "here" mark (markHere) is the page's one mark, shared with settings sections: hereMark.ts.

/** The element the item scrolls in: the nearest ancestor that scrolls (overflow auto or scroll, with room), else the page's. */
function scrollParentOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return document.getElementById('hub-main') ?? (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** Scrolls the item's scroller so its top sits at its scroll margin; no smooth scroll under reduced motion. */
function scrollToItem(el: HTMLElement): void {
  const parent = scrollParentOf(el);
  const base = parent === document.documentElement || parent === document.scrollingElement ? 0 : parent.getBoundingClientRect().top;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const top = Math.max(0, parent.scrollTop + el.getBoundingClientRect().top - base - margin);
  if (typeof parent.scrollTo === 'function') parent.scrollTo({ top, behavior: motionOff() ? 'auto' : 'smooth' });
  else parent.scrollTop = top;
}

/** After a press opened the section, or a question of it, at the page's end: scrolls just far enough to show it whole, or
 *  from its row down when it is taller than the view. In view already, nothing moves. */
function showOpened(el: HTMLElement | null): void {
  if (!el) return;
  const parent = scrollParentOf(el);
  const base = parent === document.documentElement || parent === document.scrollingElement ? 0 : parent.getBoundingClientRect().top;
  const box = el.getBoundingClientRect();
  const end = base + parent.clientHeight - (parseFloat(getComputedStyle(parent).paddingBottom) || 0);
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const by = Math.min(box.bottom + margin - end, box.top - base - margin);
  if (by <= 0) return;
  if (typeof parent.scrollTo === 'function') parent.scrollTo({ top: parent.scrollTop + by, behavior: motionOff() ? 'auto' : 'smooth' });
  else parent.scrollTop += by;
}

/** On a page shorter than the window the section stands at the bottom edge, under the page's free height. An answer that
 *  opens there would push its own question up, away from the pointer: from the first one on the free height stays as it is
 *  (--faq-free, read by the layouts' margin above the section), and the page grows downwards. */
function holdPlace(el: HTMLElement | null): void {
  const host = el?.parentElement;
  if (!el || !host) return;
  // The margin is the section's own, or that of the box a layout wraps around it alone.
  const free = parseFloat(getComputedStyle(el.previousElementSibling ? el : host).marginTop) || 0;
  if (free > 0) host.style.setProperty('--faq-free', `${free}px`);
}
const letGo = (host: HTMLElement | null | undefined): void => void host?.style.removeProperty('--faq-free');

// ── Landing ───────────────────────────────────────────────────────────────────────────

/** Inside a dialog, drawer or sheet (the kit's, or any with the role). */
const OVERLAY = '[role="dialog"], [role="alertdialog"], [data-hub-overlay]';

/**
 * A kit modal still mounted may be closing, and one just unmounted has its focus restore a frame away (`overlaysBusy`):
 * React Aria lifts the page's hiding when the exit starts, but the modal's focus scope holds focus, and gives it back to the
 * opener, past the unmount. Nothing lands before then, observers included, whichever modal hid the target or sits above
 * it (landing is for the page: an overlay's FAQ is read through a FaqLink's peek); the idle signal and the overlay's close
 * notice bring the landing back.
 */
const behindOverlay = (): boolean => overlaysBusy();


/** List expandable questions and support links to individual answers. */
export function Faq({ faq, titleLevel = 2, asked = 0, className }: FaqProps) {
  const items = itemsOf(faq);
  if (import.meta.env.DEV) validate(items);
  const t = useStrings(strings);
  const aside = useContext(QuestionsAsideContext);
  const hash = useLocationHash();
  const entry = useLocationEntry();
  const titleId = useId();
  const countId = useId();
  const section = useRef<HTMLElement>(null);
  const toggle = useDisabledPressRef<HTMLButtonElement>();
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const ids = items.map((i) => i.id).join('|');
  const target = targetOf(hash);
  const key = `${entry}|${hash}`;
  // The section starts closed. A location naming it or one of its questions opens it, once per history entry (so the
  // person can close it again there), Back to one included; so does each press of a settings rail's entry (`asked`).
  const [shown, setShown] = useState(false);
  const names = target !== null && (target.kind === 'section' || items.some((i) => i.id === target.id)) ? key : null;
  const [opened, setOpened] = useState<{ by: string | null; asked: number }>({ by: null, asked: 0 });
  if (opened.by !== names || opened.asked !== asked) {
    setOpened({ by: names, asked });
    if ((names !== null && names !== opened.by) || asked !== opened.asked) setShown(true);
  }
  const press = (isOpen: boolean) => {
    setShown(isOpen);
    if (isOpen) afterFrames(() => showOpened(section.current));
    else letGo(section.current?.parentElement);
  };
  // The held height is that view's and that window's: another view of the page (its address, its questions), another
  // window size, or the section's end lets it go.
  useEffect(() => {
    const host = section.current?.parentElement;
    const release = () => letGo(host);
    window.addEventListener('resize', release);
    return () => {
      window.removeEventListener('resize', release);
      release();
    };
  }, [ids, entry]);
  // Without a history key (a router that gives none) the section remembers for itself.
  const own = useRef<string | null>(null);
  // The mark lives on the history entry itself (its state), however many entries the person has been through.
  const mark = useLandedMark();
  const landed = () => (entry ? mark.has(hash) : own.current === key);
  // What the current entry has already done: scrolled and marked once, however often the retry runs.
  const placed = useRef<string | null>(null);

  const setItemOpen = useCallback((id: string, isOpen: boolean) => {
    setOpen((cur) => {
      if (cur.has(id) === isOpen) return cur;
      const next = new Set(cur);
      if (isOpen) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  // One attempt at landing, always the latest closure (the observers and the overlay notice call through the ref).
  const attempt = useRef<() => void>(() => undefined);
  attempt.current = () => {
    if (!target || landed()) return;
    if (target.kind === 'section') {
      const el = section.current;
      if (!reachable(el) || behindOverlay()) return;
      if (placed.current !== key) {
        placed.current = key;
        scrollToItem(el);
        markHere(el);
      }
      const head = el.querySelector<HTMLElement>('[data-faq-title]');
      head?.focus({ preventScroll: true });
      if (head && document.activeElement === head) {
        if (entry) mark.set(hash);
        else own.current = key;
      }
      return;
    }
    const trigger = triggers.current.get(target.id);
    // An unknown id does nothing and leaves the URL; an unreachable target waits (never reveals a hidden pane itself).
    if (!trigger || !reachable(trigger) || behindOverlay()) return;
    const root = document.getElementById(anchorId(target.id));
    if (!root) return;
    setItemOpen(target.id, true);
    if (placed.current !== key) {
      placed.current = key;
      scrollToItem(root);
      markHere(root);
    }
    trigger.focus({ preventScroll: true });
    // Landed only when the question really has focus (an overlay's focus restore may still be on its way).
    if (document.activeElement === trigger) {
      if (entry) mark.set(hash);
      else own.current = key;
    }
  };

  // Retry while the entry is pending: on every render that changes the items or an item's open state (the disclosure's
  // expand commit), on size and visibility changes of the target and its scroller (a list shown at a wider width, a pane
  // revealed by CSS alone), and when a kit overlay has finished closing (a modal that was hiding the page).
  useEffect(() => {
    if (!target || landed()) return;
    attempt.current();
    if (landed()) return;
    const cleanups: Array<() => void> = [];
    let pendingFrames: (() => void) | null = null;
    const retry = () => attempt.current();
    cleanups.push(
      onOverlayClosed(() => {
        pendingFrames?.();
        pendingFrames = afterFrames(retry);
      }),
    );
    cleanups.push(() => pendingFrames?.());
    // The gate above may hold the first attempt (or any later one): it ends here, even for a section drawn inside the window.
    cleanups.push(onOverlaysIdle(retry));
    const watched = target.kind === 'item' ? document.getElementById(anchorId(target.id)) : section.current;
    if (watched) {
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(retry);
        ro.observe(watched);
        const parent = scrollParentOf(watched);
        if (parent !== watched) ro.observe(parent);
        cleanups.push(() => ro.disconnect());
      }
      if (typeof IntersectionObserver === 'function') {
        const io = new IntersectionObserver(retry);
        io.observe(watched);
        cleanups.push(() => io.disconnect());
      }
    }
    return () => cleanups.forEach((c) => c());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` and `landed` read the latest render through refs
  }, [hash, entry, ids, open, shown]);

  // The mark belongs to the section: it goes with it. The section is read when the effect runs: by the time the cleanup
  // runs React has already let go of the ref, so a read then would leave the mark and its timer behind.
  useEffect(() => {
    const host = section.current;
    return () => {
      clearHere(host ?? null);
    };
  }, []);

  const H = `h${titleLevel}` as 'h2' | 'h3';
  const GroupH = `h${titleLevel + 1}` as 'h3' | 'h4';
  const groups = groupsOf(items);
  const grouped = groups.some((g) => g.title !== undefined);
  // Without headings: two halves from four questions on, side by side where the card is wide, else one list.
  const half = Math.ceil(items.length / 2);
  const columns: ReturnType<typeof groupsOf> = grouped || items.length < 4 ? groups : [{ items: items.slice(0, half) }, { items: items.slice(half) }];
  const question = (item: FaqItem, level: DisclosureProps['level']) => (
    <Disclosure
      key={item.id}
      id={anchorId(item.id)}
      level={level}
      title={item.q}
      className={s.item}
      isExpanded={open.has(item.id)}
      onExpandedChange={(isOpen) => {
        if (isOpen) holdPlace(section.current);
        setItemOpen(item.id, isOpen);
        if (isOpen) afterFrames(() => showOpened(document.getElementById(anchorId(item.id))));
      }}
      triggerRef={(el) => {
        if (el) triggers.current.set(item.id, el);
        else triggers.current.delete(item.id);
      }}
    >
      <div className={s.body}>
        <FaqAnswer text={item.a} />
        {item.action && (
          <Link variant="nav" href={item.action.href} iconEnd="chevron-right">
            {item.action.label}
          </Link>
        )}
      </div>
    </Disclosure>
  );
  return (
    <section id="faq" ref={section} className={[s.faq, faq.appearance === 'quiet' ? s.quiet : faq.appearance === 'panel' ? s.panel : '', className].filter(Boolean).join(' ')} aria-labelledby={titleId}>
      <AriaDisclosure isExpanded={shown} onExpandedChange={press} className={s.fold}>
        {/* The whole row is the press area. The number stands beside the heading, so the heading reads "Questions". */}
        <div className={s.title} data-faq-folded={shown ? undefined : items.map((i) => i.id).join(' ')}>
          <H id={titleId} className={s.heading}>
            <AriaButton ref={toggle} slot="trigger" className={s.toggle} data-faq-title="" aria-describedby={countId}>
              <Icon name="chevron-right" size="sm" className={s.chevron} />
              {t('faq.title')}
            </AriaButton>
          </H>
          <span id={countId} className={s.count}>{items.length}</span>
          {shown && aside && <div className={s.aside}>{aside}</div>}
        </div>
        <DisclosurePanel className={s.panelBody}>
          <div className={s.groups} data-groups={columns.length} data-plain={grouped ? undefined : ''}>
            {columns.map((g, i) => (
              <div key={g.title ?? i} className={s.group}>
                {g.title !== undefined && <GroupH className={s.groupTitle}>{g.title}</GroupH>}
                <div className={s.list}>{g.items.map((item) => question(item, (titleLevel + (grouped ? 2 : 1)) as 3 | 4 | 5))}</div>
              </div>
            ))}
          </div>
        </DisclosurePanel>
      </AriaDisclosure>
    </section>
  );
}

// ── FaqLink ───────────────────────────────────────────────────────────────────────────

/** A plain primary-button click: a Cmd/Ctrl/Shift/Alt click, or any other button, keeps the browser default. */
const plain = (e: MouseEvent): boolean => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** An action the kit routes (a hub path); an absolute URL opens its own tab and is left alone. */
const routed = (href: string): boolean => !/^https?:\/\//i.test(href);

/**
 * A link to a FAQ question. On the page, with the question reachable, it is a link to the question's anchor (a pushed
 * history entry that the section lands on). Otherwise, and always inside an overlay, a press opens a peek instead: a
 * Popover with the whole answer. Inside an overlay the peek shows no `action` (the answer is complete, and no
 * navigation can start under a drawer's leave guard); on the page the action closes the peek and then navigates.
 * Escape or an outside press closes only the peek and focus returns here.
 */
export function FaqLink({ item, children }: FaqLinkProps): ReactNode {
  const t = useStrings(strings);
  const href = useFaqHref(item.id);
  const go = useGo();
  const push = useFaqPush();
  const atAnchor = useLocationHash() === anchorId(item.id);
  const [peek, setPeek] = useState<'page' | 'overlay' | null>(null);
  // The capture handler sees the press before the link (and before the popover trigger's own press), so a peek stops the
  // link's navigation and a navigation is left entirely to the link.
  const onPressCapture = (e: MouseEvent<HTMLSpanElement>) => {
    if (!plain(e)) return;
    const from = e.target instanceof Element ? e.target : null;
    const mode = from?.closest(OVERLAY) ? 'overlay' : reachable(triggerOf(item.id)) || reachable(foldOf(item.id)) ? null : 'page';
    if (!mode && !atAnchor) return;
    e.preventDefault();
    e.stopPropagation();
    // Already at this anchor: the router would take the press for a reload, so push the entry ourselves (it lands again).
    if (mode) setPeek(mode);
    else push(item.id);
  };
  return (
    <Popover
      trigger={
        <span className={s.inText} onClickCapture={onPressCapture}>
          <Link variant="nav" href={href}>
            {children}
          </Link>
        </span>
      }
      label={t('faq.peek')}
      width="wide"
      isOpen={peek !== null}
      // The popover only closes itself (Escape, an outside press, the action); opening is the press handler's.
      onOpenChange={(isOpen) => {
        if (!isOpen) setPeek(null);
      }}
    >
      {(close) => (
        <div className={s.peek}>
          <FaqAnswer text={item.a} />
          {peek === 'page' && item.action && (
            <span
              className={s.linkWrap}
              onClickCapture={(e) => {
                if (!plain(e) || !routed(item.action!.href)) return;
                e.preventDefault();
                e.stopPropagation();
                close();
                go(item.action!.href);
              }}
            >
              <Link variant="nav" href={item.action.href} iconEnd="chevron-right">
                {item.action.label}
              </Link>
            </span>
          )}
        </div>
      )}
    </Popover>
  );
}
