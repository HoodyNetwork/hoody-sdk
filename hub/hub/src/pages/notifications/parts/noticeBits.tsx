// Small pieces of the notifications page's markup, as render functions (the page's anatomy reads them where they are
// written). Their .term sibling draws the same text in the terminal.
import { Fragment, type ReactNode, type Ref } from 'react';
import { noticeTextLink, type NotificationImage } from '@core';
import { PixelSign, SrOnly, Stack, ThreadItem, WorldArt, type PixelSignName } from '@kit';
import { noticeBlocks, type Segment } from '../logic';
import { NoticePicture } from './NoticePicture';
import s from './Inbox.module.css';
import { Lamp, type LampState } from '@kit/chat/Lamp';
import { Surface } from '@kit/look';
import feed from './NeedsFirst.module.css';
import desk from './Desk.module.css';

/** The page's column: its head and the list. `joined`: the list's side of the one frame (feedFrame). */
export function feedColumn(parts: ReactNode, ref?: Ref<HTMLDivElement>, joined = false): ReactNode {
  return <div ref={ref} className={joined ? desk.list : feed.feed}>{parts}</div>;
}

/** The page in its frame: the page edge every page has. `joined`: list and reading pane are one thing, with one line between them. */
export function feedFrame(page: ReactNode, joined = false): ReactNode {
  return <div className={joined ? `${feed.frame} ${desk.joined}` : feed.frame}>{page}</div>;
}

/** What the reading pane holds: the opened notice, or while none is opened (`atRest`) the one it shows by itself. */
export function readingPane(read: ReactNode, ref?: Ref<HTMLDivElement>, atRest = false): ReactNode {
  return <div ref={ref} className={desk.pane} {...(atRest ? { 'data-at-rest': '' } : {})}>{read}</div>;
}

/** The one number of "Needs you", in the head of its group. */
export function needsCount(count: number): ReactNode {
  return <span className={desk.number}>{count}</span>;
}

/** The list's rows: one grid, each as high as the next. `apart`: rows that stand outside the table and scroll by themselves. */
export function rowsBox(list: ReactNode, apart = false): ReactNode {
  return <div className={apart ? `${desk.rows} ${desk.apart}` : desk.rows}>{list}</div>;
}

/** The lamp on the corner of a row's sign. */
function lampOn(state: LampState): ReactNode {
  return <span className={desk.lamp}><Lamp state={state} size={12} /></span>;
}

/** A row's sign, as in the bell: what the notice is about, and on it the lamp of one that is a warning or an error. `words`: what
 *  both say, for a screen reader. */
export function rowSign(sign: PixelSignName, words: readonly string[] = [], lamp?: LampState): ReactNode {
  return (
    <span className={desk.sign}>
      <PixelSign name={sign} size={24} />
      {lamp && lampOn(lamp)}
      {words.map((w) => <SrOnly key={w}>{w}</SrOnly>)}
    </span>
  );
}

/** A row's labels, at the end of its title's line: every one the same plain word. */
export function rowLabels(labels: readonly string[]): ReactNode {
  return <span key="labels" className={desk.labels}>{labels.map((w) => <span key={w}>{' '}{w}</span>)}</span>;
}

/** A row's second line: which one, where, and at its end the time. Only the first gives way, and the whole of it is in the opened notice:
 *  an address is never cut; a name drawn as a part of its own (a computer) may be. The two have their own direction each, and what may be
 *  cut has it on itself, so its end is cut. */
export function rowLine({ what, where, when }: { what: string; where: ReactNode; when: ReactNode }): ReactNode {
  return (
    <span className={desk.line} data-message-fit="">
      {what && <bdi className={desk.what}>{what}</bdi>}
      {/* The spaces keep the parts apart where the row is read as one text; between the parts of a line they draw nothing. */}
      {where && <>{' '}<span className={typeof where === 'string' ? desk.where : `${desk.where} ${desk.named}`}><bdi>{where}</bdi></span></>}
      {when && <>{' '}<span className={desk.when}>{when}</span></>}
    </span>
  );
}

/** The list of notices with one pane: in the kit's card without a head. `name`: what it is, for a screen reader; the tab shows it. */
export function listCard(name: string, list: ReactNode): ReactNode {
  return <Surface label={name}><div className={desk.card}>{list}</div></Surface>;
}

/** The opened notice, in the card the page's other parts stand in. */
export function openCard(notice: ReactNode, ref?: Ref<HTMLDivElement>): ReactNode {
  return <div ref={ref} className={feed.open}><span className={feed.openGround} />{notice}</div>;
}

/** Plain text as typed: each line break kept, nothing read as markup, its direction its own (an isolate). */
export function plainLines(text: string): ReactNode {
  return (
    <bdi>
      {text.split('\n').map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {l}
        </Fragment>
      ))}
    </bdi>
  );
}

/** A name from outside (a server label) in a sentence or a fact, its direction its own (an isolate). */
export function isolated(text: string): ReactNode {
  return <bdi>{text}</bdi>;
}

/** One more word on a notice's line of facts (it is read). */
export function metaWord(text: string): ReactNode {
  return <span><span aria-hidden="true">· </span>{text}</span>;
}

/** A feed row's mark: what its notice is about, as an icon named by that kind (the terminal draws none: a row there
 *  starts with its title). */
export function kindMark(sign: PixelSignName, label: string): ReactNode {
  return <><PixelSign name={sign} size={20} />{label && <SrOnly>{label}</SrOnly>}</>;
}

/** The row above the list for its cards: 12 px over the table's frame. */
export function cardsRow(cards: ReactNode): ReactNode {
  return <div className={s.cardsRow}>{cards}</div>;
}

/** What the menu counts beside the notices (the Bots' reports, chats that wait), above the list. The same row as the
 *  cards here; the terminal leaves the cards out and draws these. */
export function countedRow(rows: ReactNode): ReactNode {
  return cardsRow(rows);
}

/** The row under the list for its tip: 8 px under the table's frame, gone when the tip draws nothing. */
export function hintRow(hint: ReactNode): ReactNode {
  return <div className={s.hintRow}>{hint}</div>;
}

/** A mark-read's answer with the control that stops tracking it: one after the other. */
export function AckGroup({ children }: { children: ReactNode }): ReactNode {
  return <>{children}</>;
}

/** The lines over a server notice's messages: its facts, and an active suspension under them. */
export function NoticeHead({ children }: { children: ReactNode }): ReactNode {
  return <div className={s.noticeHead}>{children}</div>;
}

/** One message of a server notice's thread: who wrote it, when, and its words as typed. */
export interface ThreadMessage {
  id: string;
  author: string;
  own?: boolean;
  /** The time as the API sent it, when known. */
  at?: string | null;
  when: string;
  text: string;
}

/** A server notice's thread, oldest first, as the kit draws a conversation: Hoody's messages at the start, one's own at
 *  the end. */
export function NoticeThread({ label, messages }: { label: string; textLabel?: string; messages: readonly ThreadMessage[] }): ReactNode {
  return (
    <ul aria-label={label} className={s.thread}>
      {messages.map((m) => (
        <ThreadItem key={m.id} label={m.author} author={m.author} time={m.when} {...(m.at ? { dateTime: m.at } : {})} {...(m.own ? { mine: true } : {})}>
          {plainLines(m.text)}
        </ThreadItem>
      ))}
    </ul>
  );
}

/** One block's words: **bold** and bare https links drawn, the rest as written. */
function segments(segs: readonly Segment[]): ReactNode {
  return segs.map((seg, i) => {
    // Links written into a notice stay raw: kit Link has no nofollow.
    const part = seg.href ? (
      <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer nofollow">
        {seg.text}
      </a>
    ) : (
      seg.text
    );
    return seg.bold ? <strong key={i}>{part}</strong> : part;
  });
}

/** A notice's message in the inspector: its paragraphs and its list lines (noticeBlocks), with **bold** and bare https
 *  links drawn inside each, the rest as written, its direction its own. Here so the terminal can draw each link as a
 *  control it can focus and press. */
export function noticeMessage(message: string): ReactNode {
  return (
    <div className={`${s.body} ${desk.readable}`}>
      {noticeBlocks(message, noticeTextLink).map((b, i) =>
        b.kind === 'text' ? (
          <p key={i} className={s.message}>
            <bdi>{segments(b.segments)}</bdi>
          </p>
        ) : (
          <ul key={i} className={s.lines}>
            {b.items.map((item, j) => (
              <li key={j}>
                <bdi>{segments(item)}</bdi>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/** A notice's body in the inspector. A notice with a picture shows it above its words (NoticePicture: the one place a
 *  picture is drawn). Else news from Hoody opens under the Hub's own drawn banner (the kit's dotted world with the Hoody
 *  mark: a drawing, never a picture file), a band above the words; every other notice is its words alone. */
export function noticeBody(message: string, news: boolean, picture?: NotificationImage): ReactNode {
  const words = noticeMessage(message);
  if (picture) {
    return (
      <Stack gap={4}>
        <NoticePicture picture={picture} />
        {words}
      </Stack>
    );
  }
  return news ? (
    <WorldArt variant="mark" align="start" place="above">
      {words}
    </WorldArt>
  ) : (
    words
  );
}
