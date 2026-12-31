// A page's questions and answers. They stand behind a small "?" in the page head, never at the end of a list or a page.
//   Faq      put anywhere on the page: it draws nothing there and lends the nearest head (headQuestions.tsx) its "?". The
//            press opens a panel at the page's side: one field that searches as one types and hands the words to the agent, and
//            every question of the page, the one about what is in sight first. An answer opens under its question.
//            A `#faq` or `#faq-<id>` location opens the panel too, once per history entry, and `#faq-<id>` with that answer
//            open and in focus.
//   FaqLink  on the page: a link to the question's anchor while the "?" can be reached; otherwise, and always inside an
//            overlay, a peek (a Popover with the whole answer).
// An answer is plain text. A blank line in it starts a new block: a paragraph, a list (every line starts "- ") or numbered
// steps (every line starts "1. ", "2. "…); `**words**` are bold, `==words==` are marked. The panel draws the first paragraph as
// the short answer (Answer.tsx); the peek and the terminal show the marked words in bold.
import { type MouseEvent, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heading } from 'react-aria-components';
import { useRouter } from '@tanstack/react-router';
import { askOn, focusAskDock, openAskDock } from '../ask';
import { Button, IconButton } from '../controls/Button';
import { Icon } from '../icons';
import { Link, type LinkProps } from '../controls/Link';
import { SearchField } from '../forms/fields';
import { useFaqHref, useFaqPush, useGo, useLandedMark, useLocationEntry, useLocationHash } from '../nav';
import { Popover } from '../overlays/Popover';
import { Drawer } from '../overlays/Drawer';
import { afterFrames, onOverlaysIdle, openCount, overlaysBusy, useCloseOnLeave, useIsPhone } from '../overlays/shared';
import { motionOff } from '../perf';
import strings from '../strings.en.json';
import { useStrings } from '../strings';
import { answerBlocks, boldRuns, findItems, groupsOf, isFaqHash, itemsOf, targetOf, validate } from './faq.pure';
import { useQuestionsSlot } from './headQuestions';
import { QuestionsAsideContext } from './questionsAside';
import panelStrings from './questions.strings.en.json';
import { Answer } from './Answer';
import { Illustration } from '../illus/Illustration';
import s from './Faq.module.css';

export { isFaqHash };

export interface FaqItem {
  /** /^[a-z][a-zA-Z0-9]*$/, unique on the page; the anchor is `#faq-<id>`. */
  id: string;
  /** A question the person would ask; ends with "?". */
  q: string;
  /** The answer, plain text. A blank line starts a new block: a paragraph, a list (each line "- …") or steps (each line
   *  "1. …"). `**words**` are bold, `==words==` are marked. */
  a: string;
  /** One optional navigation link after the answer (program rules, a Guide topic). */
  action?: { label: string; href: LinkProps['href'] };
  /** The screen this question stands on, where one list serves several screens (the AI tab): FaqSpec.on names it.
   *  'link': it stands on none, a FaqLink shows it where it is asked. */
  on?: string;
  /** The small heading it stands under ("Access"): questions with the same words are one group. A page gives every
   *  question one, or none. */
  group?: string;
  /** The id of the page's part it is about: with that part in the middle of the window, this question stands first. */
  near?: string;
  /** The answer in full, in place of `a` in the panel: a hook, called only where the answer stands open, so it may read
   *  prices and numbers. `a` stays what is searched and what a peek and the terminal show. */
  useRich?: () => FaqRich;
}

export interface FaqRich {
  /** The whole answer in a sentence; `==words==` are marked. */
  short: string;
  /** What else to know, written as `a` is; `==words==` are marked. */
  text?: string;
  /** Things compared: the first cell of a row names it. At most four columns, or it does not fit the panel. */
  table?: { head: readonly string[]; rows: readonly (readonly string[])[] };
  /** The one way on: the place in the Hub where it is done. */
  act?: { label: string; href: LinkProps['href'] };
}

/** Descriptors only, never a ReactNode. An empty `items` throws in dev. */
export interface FaqSpec {
  items: readonly FaqItem[];
  /** Only the questions of this screen (FaqItem.on). Without it, every item. */
  on?: string;
  /** Answers that take the place of an item's own, by its id: where a screen can say the name of the computer it shows. */
  answers?: Readonly<Record<string, string>>;
  /** The page's name under "Questions", where the menu calls it otherwise than its own title does (Files, whose title is the
   *  open folder). Left out: the title of the head. */
  page?: string;
  /** Kept for callers of the old section at the page's end: the panel has one look. */
  appearance?: 'quiet' | 'panel';
}

export interface FaqProps {
  /** Questions and answers for this page. */
  faq: FaqSpec;
  /** Kept for callers of the old section: the panel brings its own heading levels. */
  titleLevel?: 2 | 3;
  /** How often something beside it asked for the questions (a `?section=faq` link): each new number opens the panel. */
  asked?: number;
  /** Kept for callers of the old section. */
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

/** The row of the question `id` in the open panel, found by its anchor in the DOM. */
function rowOf(id: string): HTMLElement | null {
  return document.getElementById(anchorId(id))?.querySelector<HTMLElement>('button') ?? null;
}

/** The "?" that holds the item `id`: its anchor opens the panel, so a link goes there. */
function foldOf(id: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-faq-folded]')].find((el) => el.dataset.faqFolded?.split(' ').includes(id)) ?? null;
}

/** Inside a dialog, drawer or sheet (the kit's, or any with the role). */
const OVERLAY = '[role="dialog"], [role="alertdialog"], [data-hub-overlay]';

// ── The panel ─────────────────────────────────────────────────────────────────────────

/** From so many questions on they stand under their headings. */
const GROUPED = 7;

/** The question about the part of the page that is in the middle of the window. */
function inSight(items: readonly FaqItem[]): string | undefined {
  const middle = window.innerHeight / 2;
  return items.find(({ near }) => {
    const r = near === undefined ? undefined : document.getElementById(near)?.getBoundingClientRect();
    return r !== undefined && r.top <= middle && r.bottom >= middle;
  })?.id;
}

/** The name of the page or pane whose head holds the "?". */
function pageOf(slot: HTMLElement | null): string {
  for (let up = slot?.parentElement, n = 0; up && n < 6; up = up.parentElement, n += 1) {
    const title = up.querySelector('h1, h2')?.textContent?.trim();
    if (title) return title;
  }
  return '';
}

/** A question, and its answer under it. */
function Question({ item, isOpen, onPress, onGo }: { item: FaqItem; isOpen: boolean; onPress: () => void; onGo: (e: MouseEvent, href: string) => void }): ReactNode {
  const id = anchorId(item.id);
  // Drawn from the first opening on: closing it is as soft as opening it.
  const [drawn, setDrawn] = useState(isOpen);
  if (isOpen && !drawn) setDrawn(true);
  // Opened by a press near the panel's end, its answer comes into sight as it unfolds.
  const card = useRef<HTMLLIElement>(null);
  const was = useRef(isOpen);
  useEffect(() => {
    if (was.current === isOpen) return;
    was.current = isOpen;
    if (!isOpen) return;
    const timer = window.setTimeout(() => card.current?.scrollIntoView({ block: 'nearest', behavior: motionOff() ? 'auto' : 'smooth' }), 200);
    return () => window.clearTimeout(timer);
  }, [isOpen]);
  return (
    <li ref={card} id={id} className={s.item} data-open={isOpen ? '' : undefined}>
      <Heading level={4} className={s.asked}>
        <button type="button" className={s.row} aria-expanded={isOpen} aria-controls={`${id}-answer`} onClick={onPress}>
          <span>{item.q}</span>
          <Icon name="chevron-down" size="sm" />
        </button>
      </Heading>
      <div id={`${id}-answer`} className={s.fold} inert={!isOpen}>
        <div className={s.folded}>{drawn && <div className={s.under}><Answer item={item} onGo={onGo} /></div>}</div>
      </div>
    </li>
  );
}

/** The panel with the questions. */
function Questions({ items, page, about, landing, call, isOpen, close }: {
  items: readonly FaqItem[]; page: string; about?: string; landing: string | null; call: number; isOpen: boolean; close: () => void;
}): ReactNode {
  const t = useStrings(strings);
  const p = useStrings(panelStrings);
  const aside = useContext(QuestionsAsideContext);
  const phone = useIsPhone();
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const words = query.trim();
  const found = useMemo(() => findItems(items, query), [items, query]);
  // Asked for by a link, that one is open; else the one about what is in sight, or the first: one sees what an answer is like.
  const [first] = useState(() => (landing === null ? inSight(items) : undefined));
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([landing ?? first ?? items[0]!.id]));
  const lead = words === '' ? items.find((i) => i.id === first) : undefined;
  const rest = lead ? found.filter((i) => i !== lead) : found;
  const groups: ReturnType<typeof groupsOf> = [
    ...(lead ? [{ title: p('sight'), items: [lead] }] : []),
    ...(words === '' && items.length >= GROUPED ? groupsOf(rest) : [{ items: [...rest] }]).map((g) => (lead && g.title === undefined ? { ...g, title: p('more') } : g)),
  ];

  // A question a link asked for takes the keyboard. The list gives it to the field, but on a phone, where the keys would cover
  // the questions. A page that has just loaded puts the focus on its title a moment later, so a second look follows; it leaves
  // the keyboard where it is as long as that is somewhere in the panel.
  const calls = useRef(call);
  useEffect(() => {
    if (!isOpen) return;
    // A link to a question while the panel stands open: the question opens there, whatever was searched or folded.
    const again = calls.current !== call;
    calls.current = call;
    if (again && landing === null) return;
    if (again && landing !== null) {
      setQuery('');
      setOpened((was) => new Set([...was, landing]));
    }
    const take = (stay: Element | null | undefined) => {
      const row = landing === null ? null : rowOf(landing);
      const at = row ?? (phone ? null : field.current);
      const now = document.activeElement;
      if (!at || now === at || stay?.contains(now)) return;
      at.focus({ preventScroll: true });
      row?.closest('li')?.scrollIntoView({ block: 'nearest' });
    };
    const frames = afterFrames(() => take(again ? null : list.current));
    const later = window.setTimeout(() => take(list.current?.closest('[role="dialog"]')), 400);
    return () => { frames(); window.clearTimeout(later); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as the panel opens, and at each link to a question
  }, [isOpen, call]);

  const toggle = (id: string) => setOpened((was) => {
    const next = new Set(was);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const ask = (text: string) => {
    close();
    afterFrames(() => {
      openAskDock(text || undefined);
      focusAskDock();
    });
  };
  // The answer sends the person on: first the panel goes, then they do, so a window opened there never stands on it.
  const leave = useGo();
  const go = (e: MouseEvent, href: string) => {
    if (!plain(e) || !routed(href)) return;
    e.preventDefault();
    e.stopPropagation();
    close();
    afterFrames(() => leave(href));
  };
  const canAsk = askOn();
  const foot = aside || canAsk ? (
    <div className={s.team} data-questions-team="">
      {canAsk && <Button size="sm" variant="secondary" icon="bot" onPress={() => ask('')}>{t('faq.ask')}</Button>}
      {aside}
    </div>
  ) : undefined;
  const body = (
    <div className={s.list} ref={list}>
      <div className={s.find}>
        <SearchField
          inputRef={field}
          label={canAsk ? p('field') : t('faq.search')}
          placeholder={canAsk ? p('field') : t('faq.search')}
          value={query}
          onChange={(v) => { setQuery(v); list.current?.scrollIntoView({ block: 'start' }); }}
          onSubmit={() => { if (words && found.length > 0) { setOpened((was) => new Set([...was, found[0]!.id])); rowOf(found[0]!.id)?.focus(); } else if (canAsk && words) ask(words); }}
          width="full"
        />
      </div>
      {about && words === '' && <p className={s.about}>{about}</p>}
      <div role="status" aria-live="polite" hidden={found.length > 0}>
        {found.length === 0 && <p className={s.none}>{t(canAsk ? 'faq.noneAsk' : 'faq.none')}</p>}
      </div>
      {groups.map((g, i) => g.items.length > 0 && (
        <section key={g.title ?? i} className={s.group}>
          {g.title !== undefined && <Heading level={3} className={s.groupTitle}>{g.title}</Heading>}
          <ul className={s.rows}>
            {g.items.map((q) => <Question key={q.id} item={q} isOpen={opened.has(q.id)} onPress={() => toggle(q.id)} onGo={go} />)}
          </ul>
        </section>
      ))}
      {canAsk && words !== '' && (
        <button type="button" className={s.askRow} onClick={() => ask(words)}>
          <Icon name="bot" size="sm" />
          <span>{p('askThis', { words })}</span>
          <Icon name="arrow-right" size="sm" />
        </button>
      )}
    </div>
  );
  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => { if (!open) close(); }}
      title={t('faq.title')}
      subtitle={page || undefined}
      figure={<span data-questions-bot=""><Illustration name="newbot" px={64} /></span>}
      size="sm"
      resizeKey="kit-questions"
      overlayId="questions"
      className={s.panel}
      // On a phone the panel fills the screen: the arrow leads back to the page too.
      {...(phone ? { onBack: close, backLabel: p('backToPage') } : {})}
      footer={foot}
    >
      {body}
    </Drawer>
  );
}

/** The panel of a page that drew itself anew while it stood open (its first list came in): the next one goes on from it. Only in the
 *  same Hub: a test's page has a router of its own and starts shut. */
let handed: { hub: unknown; path: string; ids: string; landing: string | null; at: number } | null = null;

/** The page's questions behind the "?" of the nearest head. */
export function Faq({ faq, asked = 0 }: FaqProps) {
  const items = itemsOf(faq);
  if (import.meta.env.DEV) validate(items);
  const t = useStrings(strings);
  const home = useRef<HTMLSpanElement>(null);
  const slot = useQuestionsSlot(home);
  const hash = useLocationHash();
  const entry = useLocationEntry();
  const mark = useLandedMark();
  const [open, setOpen] = useState(false);
  const [landing, setLanding] = useState<string | null>(null);
  const [opening, setOpening] = useState(0);
  const [call, setCall] = useState(0);
  // Another page, or a window that opens, closes the panel. A page that only writes its own address anew (Files names its
  // folder there as it loads) does not.
  const router = useRouter({ warn: false });
  const path = useRef('');
  const pathNow = () => router?.history.location.pathname ?? '';
  useCloseOnLeave(open, () => {
    if (pathNow() !== path.current) return setOpen(false);
    // The panel itself is one drawer.
    afterFrames(() => { if (openCount('drawer') - 1 + openCount('over') + openCount('dialog') > 0) setOpen(false); });
  });

  // A location naming the questions, or one of them, opens the panel once per history entry: Back to it does not open it
  // again over what the person went back for. It waits for a head to stand in, and for a window that is still closing.
  const target = targetOf(hash);
  const names = target !== null && (target.kind === 'section' || items.some((i) => i.id === target.id)) ? `${entry}|${hash}` : null;
  const done = useRef<string | null>(null);
  // A page without a head to lend it to keeps its "?" where the questions stand: they can always be reached.
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (slot) return setLost(false);
    const timer = window.setTimeout(() => setLost(true), 300);
    return () => window.clearTimeout(timer);
  }, [slot]);
  const ready = slot !== null || lost;
  const show = (id: string | null) => {
    path.current = pathNow();
    // Opened anew it starts with the list, not with the answer that was read last.
    if (!now.current.open) setOpening((n) => n + 1);
    setLanding(id);
    setCall((n) => n + 1);
    setOpen(true);
  };
  const ids = items.map((i) => i.id).join(' ');
  const now = useRef({ open, landing, ids });
  now.current = { open, landing, ids };
  // What a location asked for, until it is shown: a page may write its address anew, without the anchor, before its head stands.
  const due = useRef<{ id: string | null } | null>(null);
  useEffect(() => {
    if (names !== null && done.current !== names && !(entry && mark.has(hash))) {
      done.current = names;
      if (entry) mark.set(hash);
      due.current = { id: target?.kind === 'item' ? target.id : null };
    }
    if (!due.current || !ready) return;
    const land = () => {
      const asks = due.current;
      due.current = null;
      if (asks) show(asks.id);
    };
    // The panel itself is open: it shows what is asked for, it does not wait for itself.
    if (now.current.open || !overlaysBusy()) return land();
    return onOverlaysIdle(land);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `names` stands for the location
  }, [names, ready]);
  useLayoutEffect(() => {
    const from = handed;
    handed = null;
    if (from && from.hub === router && from.ids === now.current.ids && from.path === pathNow() && performance.now() - from.at < 500) show(from.landing);
    return () => {
      const last = now.current;
      handed = last.open ? { hub: router, path: path.current, ids: last.ids, landing: last.landing, at: performance.now() } : null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as this one comes and goes
  }, []);
  const seen = useRef(0);
  useLayoutEffect(() => {
    if (asked === seen.current) return;
    seen.current = asked;
    if (asked > 0) show(null);
  }, [asked]);

  if (items.length === 0) return null;
  const button = (
    <>
      <IconButton icon="help" variant="secondary" label={t('faq.title')} aria-haspopup="dialog" aria-expanded={open} data-faq-folded={ids} onPress={() => (open ? setOpen(false) : show(null))} />
      <Questions key={opening} call={call} items={items} page={open ? faq.page ?? pageOf(slot) : ''} about={slot?.dataset.about} landing={landing} isOpen={open} close={() => setOpen(false)} />
    </>
  );
  return (
    <>
      <span ref={home} hidden data-faq-home="" />
      {slot ? createPortal(button, slot) : lost && <div className={s.alone}>{button}</div>}
    </>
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
    const mode = from?.closest(OVERLAY) ? 'overlay' : reachable(foldOf(item.id)) ? null : 'page';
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
