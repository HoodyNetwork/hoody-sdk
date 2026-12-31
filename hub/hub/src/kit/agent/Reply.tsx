// Reply: the agent's reply as markdown (md.ts nodes drawn as React text, never HTML), the streaming caret, and the
// reply footer (Copy · cost · time). Fenced code goes through the kit CodeBlock, folded after 14 lines. The dock and the
// AI page draw a reply with this one part; engine-free: props only. A script, a Hub view of one, or a local address without a
// mark is its words and Copy, never a link (Reply.term.tsx: its words, no hyperlink; the rule is linkHost.tsx unmarkedNeverOpens).
import { Fragment, createContext, memo, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { ExtLink, Link, TextButton, holdsId } from '../controls/Link';
import { BULLETS, secretHref } from '../controls/Link.pure';
import { CodeBlock, CopyButton } from '../data/Ids';
import { formatMoment, formatTime } from '../format';
import { ScrollRegion } from '../layouts/ScrollRegion';
import { useStrings } from '../strings';
import { AddressCard } from './AddressCard';
import { COLLAPSE_LINES, type KitLang, kitLang, langOf, lineCount, peekOf } from './code';
import { useFoldReport } from './folds';
import { LinkMark } from './LinkMark';
import { unmarkedNeverOpens, useLinkHost, type Mark } from './linkHost';
import { marksOf, numericColumns, pathsOf } from './Reply.pure';
import { money } from './Usage.pure';
import { maskAddress } from '@core';
import { hideSecrets, parseMd, plain, type Inline, type MdBlock } from './md';
export { siteMark } from './Reply.pure';
import { PathMark } from './PathMark';
import { ThingMark } from './things/ThingMark';
import { useNearThings } from './things/Things';
import { namesIn, piecesOf, type Thing, type Things } from './things/things.pure';
import { LIVE_NONE, liveMd, type LiveMd } from './streamMd.pure';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

/** The marks of one reply's links, by node: one per target, the first MARKS_MAX targets in reading order. Worked out once per
 *  text and host, before drawing, so a node's mark never depends on how often React draws it. */
const Marks = createContext<ReadonlyMap<Inline, Mark> | null>(null);
/** The targets of one reply's actionable paths: the first PATHS_MAX distinct ones in reading order; any other path is text. */
const Paths = createContext<ReadonlySet<string> | null>(null);
/** The names of one reply that are one of the chat's own things (things/things.pure.ts), and the things its plain words may name. */
const Names = createContext<{ readonly at: ReadonlyMap<Inline, Thing>; readonly all: Things } | null>(null);
/** The reply is still being written (a caret, or its turn has not ended): nothing in it is offered to copy as finished. */
const Unfinished = createContext(false);

/** A link the reply never draws as one without its mark: a script or a Hub view of one (opening it runs the script) or a
 *  local address (the person's own machine, never the chat's computer). linkHost.tsx unmarkedNeverOpens. */
const unopened = (x: Inline): boolean => x.k === 'a' && unmarkedNeverOpens(x.read, x.href);

function Inlines({ c }: { c: readonly Inline[] }) {
  const t = useStrings(strings);
  const marks = useContext(Marks);
  const paths = useContext(Paths);
  const unfinished = useContext(Unfinished);
  const names = useContext(Names);
  return (
    <>
      {c.map((x, i) => {
        const m = marks?.get(x);
        if (x.k === 'text') return <Fragment key={i}>{names ? piecesOf(x.s, names.all).map((p, j) => (typeof p === 'string' ? p : <ThingMark key={j} thing={p}>{p.name}</ThingMark>)) : x.s}</Fragment>;
        const thing = m ? undefined : names?.at.get(x);
        if (thing && (x.k === 'b' || x.k === 'i' || x.k === 'code')) {
          const words = x.k === 'code' ? <code className={s.icode} translate="no">{x.s}</code> : plain(x.c);
          return <Fragment key={i}>{x.k === 'b' ? <strong><ThingMark thing={thing}>{words}</ThingMark></strong> : x.k === 'i' ? <em><ThingMark thing={thing}>{words}</ThingMark></em> : <ThingMark thing={thing}>{words}</ThingMark>}</Fragment>;
        }
        if (x.k === 'path') {
          if (paths?.has(x.target)) return <PathMark key={i} target={x.target} flow {...(x.code ? { code: true } : {})} />;
          return <span key={i} className={s.pathFlow} translate="no">{x.code ? <code className={s.icode}>{x.s}</code> : x.s}</span>;
        }
        if (x.k === 'code') {
          const code = <code className={s.icode} translate="no">{x.s}</code>;
          return m ? <LinkMark key={i} mark={m}>{code}</LinkMark> : <Fragment key={i}>{code}</Fragment>;
        }
        if (x.k === 'b') return <strong key={i}><Inlines c={x.c} /></strong>;
        if (x.k === 'i') return <em key={i}><Inlines c={x.c} /></em>;
        if (x.k === 'blocked') return <Fragment key={i}><Inlines c={x.c} /> {t('agent.linkBlocked')}</Fragment>;
        // A bare marked address is replaced by its label; a labelled one keeps the agent's words, and they open the
        // mark (no path inside them is a button of its own). The kit's Link would show a computer's address masked in place of the words. Words that hold
        // an id (the Link's own rule, holdsId) are not shown: the mark stands alone, as for a bare address.
        if (m) return x.bare || holdsId(plain(x.c)) ? <LinkMark key={i} mark={m} /> : <LinkMark key={i} mark={m}><Paths.Provider value={null}><Names.Provider value={null}><Inlines c={x.c} /></Names.Provider></Paths.Provider></LinkMark>;
        // A script, a Hub view of one, or a local address left without a mark (the reply streams, no host, a repeated link, past
        // the reply's marks): opening it would run the script, or open the person's own machine, so it is never a link. Its
        // words (an address masked) and Copy, once the reply is finished (a refusal may still take back unfinished text).
        if (unopened(x)) {
          const words = plain(x.c);
          const masked = maskAddress(words);
          return (
            <span key={i} className={s.markLabelled}>
              {x.bare || holdsId(words) ? (holdsId(masked) ? BULLETS : masked) : <Inlines c={x.c} />}
              {!unfinished && (
                <span className={s.markTail}>
                  <CopyButton text={x.href} label={t('agent.linkCopy', { host: maskAddress(x.host) })} />
                </span>
              )}
            </span>
          );
        }
        // The tooltip names the host as every shown address is: a computer's ids masked. A computer's address without a mark (named
        // before in this reply, or no list to name it by) keeps the agent's words, or is readable with its ids cut: it was written
        // to this person, and "https://••••" told them nothing.
        const said = x.bare ? '' : plain(x.c);
        const link = (
          <AddressCard href={x.href} tip={t('agent.linkTip', { host: maskAddress(x.host) })}>
            {secretHref(x.href)
              ? <ExtLink url={x.href} secret cutIds>{said && !holdsId(said) ? said : undefined}</ExtLink>
              : <Link href={x.href} target="_blank" rel="noopener noreferrer"><Names.Provider value={null}><Inlines c={x.c} /></Names.Provider></Link>}
          </AddressCard>
        );
        return <Fragment key={i}>{link}</Fragment>;
      })}
    </>
  );
}

/** A fenced block: the kit CodeBlock, coloured for its tag or file name (kitLang), folded to its first lines past 14
 *  (Show all opens it). Every code block an agent surface draws comes through here. */
/** `whole`: never folded (a command shown as written, whose marks a fold could hide below the peek). `noCopy`: no Copy (a block of a
 *  reply still being written: never copied as finished). */
export function FoldedCode({ text, lang, label, path, whole, noCopy, noHeader }: {
  text: string; lang: string; label?: string; path?: string; whole?: boolean; noCopy?: boolean; noHeader?: boolean;
}) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const lines = lineCount(text);
  const long = !whole && lines > COLLAPSE_LINES;
  const shown = long && !open ? peekOf(text) : text;
  // On an approval card a folded input is counted at Allow once (folds.ts).
  useFoldReport(long && !open ? lines - lineCount(shown) : 0, () => setOpen(true));
  const title =(label ?? langOf(lang).label) || t('agent.code');
  // Read on the whole text, not on the lines a fold shows of it.
  // While it is written its language is only what it names itself: guessed from half a text, the whole block would change color midway.
  const known = useContext(Unfinished) ? '' : text;
  const read: KitLang | 'plain' = useMemo(() => kitLang(lang, path, known), [lang, path, known]);
  // A change of one file is read in that file's language.
  const diffOf = read === 'diff' && path ? kitLang('', path) : undefined;
  return (
    <div className={s.codeWrap}>
      <CodeBlock
        code={shown}
        // Copy gives the whole block, folded or not (the fold only shortens what shows).
        fullText={text}
        label={title}
        {...(!noHeader && { header: title })}
        noCopy={noCopy}
        wrap
        lang={read} // reason: a reply block with no known language shows as text
        {...(diffOf && { diffOf })}
      />
      {long && (
        <TextButton onPress={() => setOpen((v) => !v)}>
          {open ? t('agent.showLess') : t('agent.codeFolded', { n: lines - lineCount(shown) })}
        </TextButton>
      )}
    </div>
  );
}

const Caret = () => <span className={s.caret} aria-hidden="true" />;

/** A table of a reply in the reading presentation: its number columns at the end edge in tabular figures (numericColumns). */
function ReadingTable({ b }: { b: Extract<MdBlock, { k: 'table' }> }) {
  const t = useStrings(strings);
  const num = useMemo(() => numericColumns(b), [b]);
  const at = (j: number) => (num[j] ? s.num : undefined);
  return (
    <ScrollRegion className={s.tableWrap} axis="inline" label={t('agent.table')}>
      <table className={s.table}>
        <thead><tr>{b.head.map((c, i) => <th key={i} scope="col" className={at(i)}><span className={s.cellContent}><Inlines c={c} /></span></th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={at(j)}><span className={s.cellContent}><Inlines c={c} /></span></td>)}</tr>)}</tbody>
      </table>
    </ScrollRegion>
  );
}

/** One block. A block that is the same object is not drawn again. */
const Block = memo(function Block({ b, caret, unfinished, reading }: { b: MdBlock; caret?: boolean; unfinished?: boolean; reading?: boolean }): ReactNode {
  const t = useStrings(strings);
  switch (b.k) {
    case 'p': return <p className={s.p} data-leads={plain(b.c).trimEnd().endsWith(':') ? '' : undefined}><Inlines c={b.c} />{caret && <Caret />}</p>;
    // A heading keeps its level: read out as one, drawn larger for the top two levels.
    case 'h': return <p className={cx(s.h, b.level <= 2 ? s.h1 : s.h3)} role="heading" aria-level={b.level}><Inlines c={b.c} /></p>;
    case 'hr': return <hr className={s.hr} />;
    case 'ul': return <ul className={s.list}>{b.items.map((it, i) => <li key={i}><Inlines c={it} />{caret && i === b.items.length - 1 && <Caret />}</li>)}</ul>;
    // Room for the widest number: the markers stand in the list's own indent, and the box around a reply cuts the rest.
    case 'ol': return <ol className={cx(s.list, s.olist)} start={b.start} style={{ '--olist-digits': String(b.start + b.items.length - 1).length } as CSSProperties}>{b.items.map((it, i) => <li key={i}><Inlines c={it} />{caret && i === b.items.length - 1 && <Caret />}</li>)}</ol>;
    case 'quote': return <blockquote className={s.quote}>{b.c.map((x, i) => <Block key={i} b={x} unfinished={unfinished} reading={reading} />)}</blockquote>;
    case 'table':
      if (reading) return <ReadingTable b={b} />;
      return (
        <ScrollRegion className={s.tableWrap} axis="inline" label={t('agent.table')}>
          <table className={s.table}>
            <thead><tr>{b.head.map((c, i) => <th key={i} scope="col"><span className={s.cellContent}><Inlines c={c} /></span></th>)}</tr></thead>
            <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><span className={s.cellContent}><Inlines c={c} /></span></td>)}</tr>)}</tbody>
          </table>
        </ScrollRegion>
      );
    case 'code': return <FoldedCode text={b.s.replace(/\n+$/, '')} lang={b.lang} noCopy={unfinished} />;
  }
});

/** Markdown prose. Memoised on the text: while a reply streams only its last block changes. `marks` (a reply's own text only):
 *  under a LinkHost its links get marks, never while it is unfinished; gate cards, file previews and your own messages pass none.
 *  The same reply's paths open their menu, host or not, never while it is unfinished. `unfinished` (or a caret): a reply still being
 *  written (also while an approval waits and no caret shows): no Copy of its code, its addresses or its paths.
 *  `presentation` (the Bot chat on the web, pages/bots ActivityLog `reading`): `reply` is a message read in a conversation
 *  column (prose at a reading measure, headings at least the body's size with a pause before them, tables at the full
 *  width with number columns at the end edge, code without a second frame); `sent` is the person's own message (the same,
 *  on a quiet plate as wide as its text). Absent: the shared presentation (the AI tab, the Ask dock, cards, previews). Every
 *  presentation sets the words' own direction (dir="auto" on its box), so the host keeps the interface's direction on the row
 *  around it. The terminal draws every presentation alike (Reply.term.tsx). */
export type ProsePresentation = 'reply' | 'sent';

export const Prose = memo(function Prose({ text, caret, marks, unfinished, presentation }: { text: string; caret?: boolean; marks?: boolean; unfinished?: boolean; presentation?: ProsePresentation }) {
  const host = useLinkHost();
  const open = !!caret || !!unfinished;
  // While it is written, what stands keeps its blocks and only the growing paragraph is read again (streamMd.pure.ts).
  const written = useRef<LiveMd>(LIVE_NONE);
  const blocks = useMemo(() => {
    if (!open) return parseMd(text);
    const now = liveMd(text, written.current);
    written.current = now.live;
    return now.blocks;
  }, [text, open]);
  const on = !!marks && !open && host !== null;
  const map = useMemo(() => (on && host ? marksOf(blocks, host) : null), [on, host, blocks]);
  const paths = useMemo(() => (marks && !open ? pathsOf(blocks) : null), [marks, open, blocks]);
  // Plain words first; the names once this answer is near the screen (things/Things.tsx).
  const box = useRef<HTMLDivElement>(null);
  const things = useNearThings(box, text, on);
  const names = useMemo(() => (on && things.all.length > 0 ? { at: namesIn(blocks, things), all: things } : null), [on, things, blocks]);
  // A link on some computer asks the host for the realm's list (read only once a reply needs it). A local address needs it only
  // when the chat runs on a computer (it is read there).
  const wants = !!map && [...map.values()].some((m) => m.kind !== 'hub' && (m.kind !== 'local' || !!host?.runs));
  const want = host?.want;
  useEffect(() => {
    if (wants) want?.();
  }, [wants, want]);
  return (
    <Marks.Provider value={map}>
      <Paths.Provider value={paths}><Names.Provider value={names}>
        <Unfinished.Provider value={open}>
          {/* dir="auto", the words' own direction: the host's row keeps the interface's, so an Arabic
              message in an English Hub (or English in an Arabic one) stays at the column's start edge and reads in its own
              direction inside it. `data-presentation` names it for a host's browser checks (a build's class names are
              hashed). */}
          <div ref={box} className={cx(s.prose, presentation && s.proseReading, presentation === 'sent' && s.proseSent)} dir="auto" data-prose={presentation === 'sent' ? undefined : ''} data-presentation={presentation}>
            {blocks.map((b, i) => <Block key={i} b={b} caret={caret && i === blocks.length - 1} unfinished={open} reading={!!presentation} />)}
            {/* In a list it stands after the last words (Block); under code or a table a line of its own for it would come and go. */}
            {caret && blocks.length === 0 && <Caret />}
          </div>
        </Unfinished.Provider>
      </Names.Provider></Paths.Provider>
    </Marks.Provider>
  );
});

/** One reply: its prose, what the turn made, and the turn's foot. */
export function ReplyBox({ children }: { children: ReactNode }) {
  return <div className={s.reply} data-copy-host="" data-reply="">{children}</div>;
}

/** Copy on one message of a conversation, the reply footer's control: shown while the pointer is on the message or the keyboard in
 *  it, always on touch. The host marks the message with `data-copy-host`. It takes no room, so nothing moves when it shows and
 *  messages stay as far apart as without it. `at`:
 *  - `under`: in the space under the message, its drawing on the text's edge. The message is its containing block, and the host keeps
 *    --sp-6 free under it (a host with less space there sets the height of this box). On touch the press area reaches a little into
 *    the message: a host whose message ends with controls of its own lays them over it (a z-index above --z-raised);
 *  - `beside`: on the free side of a bubble at the end edge, level with its lower edge. The bubble's wrapper is its containing block;
 *  - `line`: in the message's sender line, which keeps its height.
 *  `text` is what is copied: what the message shows, with what is hidden there already hidden. Nothing to copy draws nothing. */
export type MessageCopyPlace = 'under' | 'beside' | 'line';
export function MessageCopy({ text, at, time, end = false }: { text: string; at: MessageCopyPlace; /** `under`: when it was sent or finished, beside Copy. */ time?: number; /** `under`: the message stands at the end edge, and so does its foot. */ end?: boolean }) {
  const t = useStrings(strings);
  const when = at === 'under' && time !== undefined && Number.isFinite(time) && time > 0 ? <FootTime at={time} /> : null;
  if (!text && !when) return null;
  return (
    <span className={cx(s.msgCopy, s[`msgCopy_${at}`])} data-message-copy={at} data-end={end ? '' : undefined}>
      {end && when}
      {text && <CopyButton text={text} label={t('agent.copy')} />}
      {!end && when}
    </span>
  );
}

/** A message's time in its foot; the full date, and how long the answer took, when one points at it. */
function FootTime({ at, took }: { at: number; took?: string }) {
  const full = formatMoment(at);
  return <time className={s.replyMeta} dateTime={new Date(at).toISOString()} title={took ? `${full}\n${took}` : full}>{formatTime(at)}</time>;
}

const noMenuOpen = (_open: boolean): void => undefined;
const FooterMenuOpen = createContext<(open: boolean) => void>(noMenuOpen);
/** For a menu drawn in a reply footer: tell the footer when the menu is open (`data-menu-open` on the foot, which stays
 *  shown for as long). */
export const useFooterMenuOpen = (): ((open: boolean) => void) => useContext(FooterMenuOpen);

/** `menu`: the host's own control for this turn (a turn menu), drawn right after Copy in the same footer. */
export function ReplyFooter({ text, cost, at, took, menu }: { /** How long the answer took, in words. */ took?: string; /** What Copy gives; null: no Copy (a failed answer has no words of its own). */ text: string | null; cost: number | null; at: number | null; menu?: ReactNode }) {
  const t = useStrings(strings);
  const [menuOpen, setMenuOpen] = useState(false);
  // Copy writes what the reply shows: a key the Prose hides is hidden in the copy too.
  const copied = useMemo(() => (text === null ? null : hideSecrets(text)), [text]);
  return (
    <div className={cx(s.replyFoot)} data-reply-foot="" data-menu-open={menuOpen ? 'true' : undefined}>
      {copied !== null && <CopyButton text={copied} label={t('agent.copy')} />}
      <FooterMenuOpen.Provider value={setMenuOpen}>{menu}</FooterMenuOpen.Provider>
      {/* The cost as Usage writes it (fixed dollar digits), the time in the Hub's language. */}
      {cost !== null && cost > 0 && <span className={s.replyMeta}>{money(cost)}</span>}
      {at !== null && Number.isFinite(at) && at > 0 && <FootTime at={at} took={took} />}
    </div>
  );
}
