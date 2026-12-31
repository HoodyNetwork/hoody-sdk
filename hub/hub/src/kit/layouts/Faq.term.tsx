// The page's questions in the terminal: closed, one row ("▸ Questions  11"); open, the questions under their small
// headings, one fold per item (▸ question / ▾ question, the answer and its link under it). A location naming an item
// (#faq-<id>) opens both and brings it into view (the web's landing); #faq opens and brings the section. FaqLink: a
// link-look button; when the question is on the page and in sight (its section closed or open) it lands there (pushes
// the anchor), otherwise (in an overlay, in a pane hidden at this size, on another page) it unfolds the answer in place
// (the web's peek).
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type * as Web from './Faq';
import { Link } from '../controls/Link';
import { useFaqPush, useLandedMark, useLocationEntry, useLocationHash } from '../nav';
import { useStrings } from '../strings';
import strings from '../strings.en.json';
import { Box, Text, useFocusable, useFocusControl } from '../../term/prim';
import { useFocusSem } from './termParts';
import { answerBlocks, boldRuns, groupsOf, isFaqHash as isHash, itemsOf, targetOf, validate } from './faq.pure';
import { QuestionsAsideContext } from './questionsAside';
import { revealAnchor, useScrollOwner } from './termScroll';
import { measurementsPending } from '../../term/prim/measuring';
import { useLayer } from '../../term/prim/Overlay';
import { focusInk } from '@term/kit';

export type { FaqItem, FaqRich, FaqSpec, FaqProps, FaqLinkProps } from './Faq';
export const isFaqHash: typeof Web.isFaqHash = isHash;

const anchorId = (id: string): string => `faq-${id}`;
/** The section's row, as a focus target (no item id holds a colon). */
const HEAD = 'faq:head';
/** Reading widths, as the web's (Faq.module.css: an answer 62ch, a peeked answer 56ch): an answer never runs the
 *  width of a big terminal. */
const ANSWER_COLS = 62;
const PEEK_COLS = 56;

/** A block's words, the `**bold**` ones bold in full ink. */
const inked = (text: string): ReactNode => boldRuns(text).map((r, i) => (r.bold ? <Text key={i} bold colour="ink">{r.text}</Text> : r.text));

/** An item's answer: its paragraphs, lists and steps, one blank row between them. */
function Answer({ text }: { text: string }): ReactNode {
  return (
    <Box dir="column" shrink={0} gap={1}>
      {answerBlocks(text).map((b, i) => (b.kind === 'p' ? <Text key={i} colour="muted">{inked(b.text)}</Text> : (
        <Box key={i} dir="column" shrink={0}>
          {b.items.map((it, j) => (
            <Box key={j} dir="row" shrink={0}>
              <Text colour="muted" shrink={0}>{b.kind === 'ul' ? '• ' : `${j + 1}. `}</Text>
              <Box dir="column" grow={1} shrink={1} minWidth={0}><Text colour="muted">{inked(it)}</Text></Box>
            </Box>
          ))}
        </Box>
      )))}
    </Box>
  );
}

/** After a press opened the box with this anchor: once it is laid out, the page scrolls just far enough to show it
 *  whole, or from its first row when it is taller than the view (the web's showOpened). */
function useShowOpened(id: string): { pressed: () => void; onSize: (width: number, height: number) => void } {
  const owner = useScrollOwner();
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return {
    pressed: () => { waiting.current = true; },
    onSize: (_width, height) => {
      if (!waiting.current) return;
      waiting.current = false;
      const scroll = (): void => {
        // A page a row or two over its view is drawn once more without its scroll bar, and the place it had is put back
        // after that (prim/Scroll.ts): scrolling waits for that answer.
        if (measurementsPending() > 0) { timer.current = setTimeout(scroll, 16); return; }
        timer.current = null;
        const at = owner?.offsetOf(id);
        if (!owner || at === undefined) return;
        const by = Math.min(at + height - owner.top() - owner.rows(), at - owner.top());
        if (by > 0) owner.by(by);
      };
      timer.current = setTimeout(scroll, 0);
    },
  };
}

function Item({ item, open, onToggle }: { item: Web.FaqItem; open: boolean; onToggle: () => void }): ReactNode {
  const show = useShowOpened(anchorId(item.id));
  const press = () => { if (!open) show.pressed(); onToggle(); };
  const f = useFocusable({ domId: anchorId(item.id), onKey: (k) => (k.name === 'return' || k.name === 'space' ? (press(), true) : false) });
  // The web's Disclosure: a button named by the question, expanded while its answer shows.
  const ref = useFocusSem(f, { role: 'button', name: item.q, expanded: open });
  return (
    <Box dir="column" shrink={0} raw={{ id: anchorId(item.id) }} onSize={show.onSize}>
      <Box dir="row" boxRef={ref} onPress={() => { f.focus(); press(); }}>
        <Text colour="ink" {...focusInk(f.focused)}>{open ? '▾ ' : '▸ '}{item.q}</Text>
      </Box>
      {open && (
        <Box dir="column" pad={{ left: 2 }} maxWidth={ANSWER_COLS + 2}>
          <Answer text={item.a} />
          {item.action && <Box dir="row"><Link href={item.action.href}>{`${item.action.label} ›`}</Link></Box>}
        </Box>
      )}
    </Box>
  );
}

/** The section's own row: the heading holds the button, the number stands beside it. */
function Head({ count, level, open, onToggle }: { count: number; level: number; open: boolean; onToggle: () => void }): ReactNode {
  const name = useStrings(strings)('faq.title');
  const f = useFocusable({ domId: HEAD, onKey: (k) => (k.name === 'return' || k.name === 'space' ? (onToggle(), true) : false) });
  const ref = useFocusSem(f, { role: 'button', name, description: String(count), expanded: open });
  const aside = useContext(QuestionsAsideContext);
  const row = (
    <Box dir="row" shrink={0} gap={2} onPress={() => { f.focus(); onToggle(); }}>
      <Box dir="row" shrink={0} sem={{ role: 'heading', level, name }}>
        <Box dir="row" shrink={0} boxRef={ref}><Text bold colour="ink" {...focusInk(f.focused)}>{open ? '▾ ' : '▸ '}{name}</Text></Box>
      </Box>
      <Text colour="muted">{count}</Text>
    </Box>
  );
  // Open, what the shell puts here stands at the row's right end, outside the row's press area; in a narrow pane on a
  // line of its own.
  if (!open || !aside) return row;
  return (
    <Box dir="row" wrap shrink={0} gap={2}>
      {row}
      <Box grow={1} />
      <Box dir="row" shrink={0}>{aside}</Box>
    </Box>
  );
}

/** Terminal Faq — list expandable questions and support links to individual answers. */
export const Faq: typeof Web.Faq = ({ faq, titleLevel = 2, asked = 0 }) => {
  const t = useStrings(strings);
  const items = itemsOf(faq);
  if (import.meta.env.DEV) validate(items);
  const hash = useLocationHash();
  const entry = useLocationEntry();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const focus = useFocusControl();
  const show = useShowOpened('faq');
  // The questions by id: a page that builds its items on every render (account's `pageFaq(t)`) gives a new array each
  // time, so the landing is keyed on the ids, never on the array.
  const ids = items.map((x) => x.id).join('\n');
  // Closed at the start of every page, as on the web: a location naming the section or one of its questions opens it once
  // per history entry (Back to one included), and so does each press of a settings menu's entry (`asked`).
  const [shown, setShown] = useState(false);
  const named = targetOf(hash);
  const names = named !== null && (named.kind === 'section' || items.some((x) => x.id === named.id)) ? `${entry}|${hash}` : null;
  const [opened, setOpened] = useState<{ by: string | null; asked: number }>({ by: null, asked: 0 });
  if (opened.by !== names || opened.asked !== asked) {
    setOpened({ by: names, asked });
    if ((names !== null && names !== opened.by) || asked !== opened.asked) setShown(true);
  }
  // An entry lands once, and a later render, a closed answer or a focus moved elsewhere is left alone. The mark lives on
  // the history entry itself (nav useLandedMark, as on the web), so going Back to an entry that already landed does
  // not open its answer again or take the focus; without a history key the section remembers for itself.
  const { has: landedHere, set: markLanded } = useLandedMark();
  const landed = useRef<string | null>(null);
  // Landing: each new history entry naming the questions opens its item and reveals it (or the section). The focus
  // moves there too (the web's fragment navigation sets the sequential-focus start): the item's question, or the
  // section's row, so the link that led here is not left focused off screen. An item not listed yet (questions that
  // arrive later) waits for them.
  useEffect(() => {
    const target = targetOf(hash);
    if (!target) return;
    const key = `${entry}|${hash}`;
    if (entry ? landedHere(hash) : landed.current === key) return;
    const item = target.kind === 'item' ? target.id : null;
    if (item !== null) {
      if (!ids.split('\n').includes(item)) return;
      setOpen((s) => (s.has(item) ? s : new Set(s).add(item)));
    }
    const id = setTimeout(() => {
      // Landed only once it took: the question (or the section's row) focused. One hidden at this size or not drawn yet
      // is tried again on the next change, and Back to this entry still finds it not landed. (A section outside any page
      // scroll has no owner to reveal it, so the focus is what counts.)
      revealAnchor(item !== null ? anchorId(item) : 'faq');
      if (!focus.focusDomId(item !== null ? anchorId(item) : HEAD)) return;
      if (entry) markLanded(hash);
      else landed.current = key;
    }, 0);
    return () => clearTimeout(id);
  }, [hash, entry, ids, shown, focus, landedHere, markLanded]);
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const press = () => {
    if (!shown) show.pressed();
    setShown(!shown);
  };
  return (
    <Box dir="column" shrink={0} pad={{ top: 1 }} raw={{ id: 'faq' }} onSize={show.onSize} sem={{ role: 'region', name: t('faq.title') }}>
      <Head count={items.length} level={titleLevel} open={shown} onToggle={press} />
      {/* Closed, each question keeps its anchor on the row, so a FaqLink finds it here and lands. */}
      {shown
        ? groupsOf(items).map((g, i) => (
          <Box key={g.title ?? ''} dir="column" shrink={0} pad={{ left: 2, ...(g.title !== undefined || i > 0 ? { top: 1 } : {}) }}>
            {g.title !== undefined && <Text colour="muted" bold sem={{ role: 'heading', level: titleLevel + 1, name: g.title }}>{g.title}</Text>}
            {g.items.map((x) => <Item key={x.id} item={x} open={open.has(x.id)} onToggle={() => toggle(x.id)} />)}
          </Box>
        ))
        : items.map((x) => <Box key={x.id} raw={{ id: anchorId(x.id) }} height={0} shrink={0} />)}
    </Box>
  );
};

/** Terminal FaqLink — open a specific answer from related content. */
export const FaqLink: typeof Web.FaqLink = ({ item, children }) => {
  const push = useFaqPush();
  const [peek, setPeek] = useState(false);
  // Inside an overlay (a drawer, a dialog) the page lies under it: a landing there opens the answer where nobody sees
  // it, so the link peeks, as the web's does inside an overlay.
  const layer = useLayer();
  const f = useFocusable({ onKey: (k) => (k.name === 'return' || k.name === 'space' ? (press(), true) : false) });
  function press(): void {
    // On the page and in sight: land on it. Not reachable (an overlay, another pane, a pane hidden at this size):
    // unfold the answer here.
    if (!peek && layer === null && revealAnchor(anchorId(item.id), 'nearest')) push(item.id);
    else setPeek((p) => !p);
  }
  const ref = useFocusSem(f, { role: 'link', ...(typeof children === 'string' ? { name: children } : {}) });
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" boxRef={ref} onPress={() => { f.focus(); press(); }}>
        <Text colour="blueText" underline {...focusInk(f.focused)}>{children}</Text>
      </Box>
      {peek && (
        <Box dir="column" border={['left']} borderColour="line" pad={{ left: 1 }} maxWidth={PEEK_COLS + 2}>
          <Answer text={item.a} />
          {item.action && <Box dir="row"><Link href={item.action.href}>{`${item.action.label} ›`}</Link></Box>}
        </Box>
      )}
    </Box>
  );
};
