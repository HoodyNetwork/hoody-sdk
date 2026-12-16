// Small pieces of the notifications page's markup, as render functions (the page's anatomy reads them where they are
// written). Their .term sibling draws the same text in the terminal.
import { Fragment, type ReactNode } from 'react';
import { noticeTextLink, type NotificationImage } from '@core';
import { Facts, Icon, Row, RowNote, Stack, When, WorldArt, type Fact, type IconName } from '@kit';
import { noticeBlocks, type Segment } from '../logic';
import { NoticePicture } from './NoticePicture';
import s from './Inbox.module.css';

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

/** A feed row's marks (level, tags) after its title: the title wraps, so they are never cut. */
export function titleMarks(marks: readonly ReactNode[]): ReactNode {
  return marks;
}

/** A feed row's sentence, its direction its own. Its marks are not here: they follow the title. */
export function rowSentence(_marks: readonly ReactNode[], text: string): ReactNode {
  return <bdi>{text}</bdi>;
}

/** One more word on a notice's line of facts (it is read). */
export function metaWord(text: string): ReactNode {
  return <span>{text}</span>;
}

/** A feed row's mark: what its notice is about, as an icon named by that kind (the terminal draws none: a row there
 *  starts with its title). */
export function kindMark(icon: IconName, tone: 'danger' | 'warn' | 'dangerQuiet' | 'warnQuiet' | 'ink' | 'muted', label: string): ReactNode {
  return <Icon name={icon} tone={tone} size="sm" label={label} />;
}

/** The row above the list for its cards: 12 px over the table's frame. */
export function cardsRow(cards: ReactNode): ReactNode {
  return <div className={s.cardsRow}>{cards}</div>;
}

/** The row under the list for its tip: 8 px under the table's frame, gone when the tip draws nothing. */
export function hintRow(hint: ReactNode): ReactNode {
  return <div className={s.hintRow}>{hint}</div>;
}

/** Whether an access-key session's one action (Sign out) starts focused. Not in the browser: a page that moved the
 *  focus on load would take it from wherever the reader is. The terminal's copy says yes. */
export const FIRST_FOCUS = false as boolean;

/** Whether the reply box draws its label over the box. The terminal's copy says no: the section is titled "Reply"
 *  already, and the box keeps its name for a screen reader. */
export const REPLY_LABEL_DRAWN = true as boolean;

/** A mark-read's answer with the control that stops tracking it: one after the other. */
export function AckGroup({ children }: { children: ReactNode }): ReactNode {
  return <>{children}</>;
}

/** A server notice's facts: plain body-weight key/value pairs, two columns where space allows. */
export function NoticeFacts({ items, label }: { items: readonly Fact[]; label: string }): ReactNode {
  return <Facts items={items} layout="plain" columns={2} label={label} />;
}

/** One message of a server notice's thread: who wrote it, when, and its words as typed. */
export interface ThreadMessage {
  id: string;
  author: string;
  own?: boolean;
  /** Raw ISO timestamp when known (for exact hover time on <When>). */
  at?: string | null;
  when: string;
  text: string;
}

/** A server notice's thread, oldest first: unframed row list with author, relative time and indented own replies. */
export function NoticeThread({ label, messages }: { label: string; textLabel?: string; messages: readonly ThreadMessage[] }): ReactNode {
  return (
    <ul aria-label={label} className={s.thread}>
      {messages.map((m) => (
        <li key={m.id} aria-label={m.author} className={m.own ? `${s.turn} ${s.turnOwn}` : s.turn}>
          <Row gap={2} wrap>
            <strong>{m.author}</strong>
            <RowNote>{m.at ? <When at={m.at} text={m.when} /> : m.when}</RowNote>
          </Row>
          <p className={s.message}>{plainLines(m.text)}</p>
        </li>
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
    <div className={s.body}>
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
