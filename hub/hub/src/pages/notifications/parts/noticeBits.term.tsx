// The notifications page's small pieces in the terminal. A message keeps each line break the person typed; a server
// label is drawn as it is (the terminal draws cells left to right, it has no direction isolate to keep); the tip row
// has no row above it (the web's 8 px is under one row: css-translate units). A link written in a notice is a kit
// Link under the message: an address inside a run of words could only be a terminal hyperlink there, which Tab never
// reaches and Enter never opens. The message already shows each address where it was written, so the Link under it is
// named by where it goes ("Open hoody.com/notifications"), and by the whole address only when two of them go to the
// same place.
import { Fragment, type ReactNode } from 'react';
import { noticeTextLink, officialPageSite } from '@core';
import { Facts, Link, useStrings } from '@kit';
import { Box, Br, Text } from '@term/prim';
import { noticeSegments } from '../logic';
import strings from '../strings.en.json';
import type * as Web from './noticeBits';

export const plainLines: typeof Web.plainLines = (text) => (
  <Text>
    {text.split('\n').map((l, i) => (
      <Fragment key={i}>
        {i > 0 && <Br />}
        {l}
      </Fragment>
    ))}
  </Text>
);

export const isolated: typeof Web.isolated = (text) => <Text>{text}</Text>;

// A row's title line is one line, cut where the room ends: a level after a long title would be the first thing lost.
// The marks start the sentence instead, which wraps onto the lines it needs.
export const titleMarks: typeof Web.titleMarks = () => null;

export const rowSentence: typeof Web.rowSentence = (marks, text) => (
  <Text>
    {marks.map((m, i) => (
      <Fragment key={i}>
        {m}
        {'  '}
      </Fragment>
    ))}
    {text}
  </Text>
);

export const metaWord: typeof Web.metaWord = (text) => <Text>{text}</Text>;

export const hintRow: typeof Web.hintRow = (hint) => <Box dir="column">{hint}</Box>;

// An access-key session's Inbox and Notices have no list and one action: with nothing focused the key line's Enter
// would open nothing, so that action takes the focus.
export const FIRST_FOCUS: typeof Web.FIRST_FOCUS = true;

// The section is titled "Reply" already: the box is named for a screen reader and draws no second label. While the box
// is read only (a reply is out) the line under it says so first: the field frame says it only on a label line.
export const REPLY_LABEL_DRAWN: typeof Web.REPLY_LABEL_DRAWN = false;

// The answer and Stop tracking are one block: no blank row between them, one after.
export const AckGroup: typeof Web.AckGroup = ({ children }) => (
  <Box dir="column" shrink={0}>
    {children}
  </Box>
);

// A label column and the value after it, two facts to a row where the drawer has the room: a ruled row per fact took
// two lines each and pushed the messages and the reply box off an 80x24 screen.
export const NoticeFacts: typeof Web.NoticeFacts = ({ items }) => <Facts items={items} layout="plain" columns={2} />;

// Each message: "Hoody · Oct 22, 2026, 3:00 AM" on one line, its words under it (a line break the person typed is
// kept). No "Message" label on every turn.
export const NoticeThread: typeof Web.NoticeThread = ({ label, messages }) => (
  // No blank row over it: under 30 rows a frame has no spacer rows, and the bold "Hoody · date" line starts the thread.
  <Box dir="column" shrink={0} sem={{ role: 'list', name: label }}>
    {messages.map((m) => (
      <Box key={m.id} dir="column" shrink={0} sem={{ role: 'listitem', name: m.author }}>
        <Text truncate>
          <Text bold colour="ink">{m.author}</Text>
          <Text colour="muted"> · {m.when}</Text>
        </Text>
        <Box pad={{ left: 2 }} shrink={0}>{plainLines(m.text)}</Box>
      </Box>
    ))}
  </Box>
);

// A terminal has too few lines to spend on cards above a feed: the feed starts at once. The unread count is on the
// Inbox tab, and what waits is the feed's first group.
export const cardsRow: typeof Web.cardsRow = () => null;

// No mark before a row: its title starts the line, and the words after it say what it is.
export const kindMark: typeof Web.kindMark = () => null;

/** One stretch of the message: its line breaks kept (the web's pre-wrap), bold as a bold span. */
const stretch = (text: string, bold: boolean, key: number): ReactNode =>
  text.split('\n').map((l, j) => (
    <Fragment key={`${key}.${j}`}>
      {j > 0 && <Br />}
      {bold && l ? <Text bold>{l}</Text> : l}
    </Fragment>
  ));

/** Where an address goes, as the person would say it: the site and the path ("hoody.com/notifications"), so a link
 *  never shares its name with another control that opens somewhere else on the same site (the notice's own "Open
 *  hoody.com"); '' when it does not read as an address. */
const siteOf = (href: string): string => {
  try {
    const u = new URL(href);
    return u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
  } catch {
    return '';
  }
};

/** The addresses written in a message, each once, in the order written, as the controls that open them outside the
 *  Hub (kit Link: the host's browser, else copied and shown). One of Hoody's official pages is named by its site
 *  ("Hoody on X"). */
function NoticeLinks({ links }: { links: readonly (readonly [href: string, text: string])[] }) {
  const t = useStrings(strings);
  const names = links.map(([href]) => {
    const official = officialPageSite(href);
    if (official) return t('action.officialPage', { site: official });
    const site = siteOf(href);
    return site ? t('action.linkTo', { host: site }) : '';
  });
  return (
    <>
      {links.map(([href, text], i) => {
        const name = names[i];
        // Named by its site (and path) while that tells it apart from the others; else by the address as written.
        const named = name && names.filter((x) => x === name).length === 1;
        return (
          <Box key={href} dir="row">
            <Link href={href}>{named ? name : text}</Link>
          </Box>
        );
      })}
    </>
  );
}

export const noticeMessage: typeof Web.noticeMessage = (message) => {
  const segs = noticeSegments(message, noticeTextLink);
  // The message reads whole, each address where it was written; the controls that open them follow it.
  const links = [...new Map(segs.flatMap((g) => (g.href ? [[g.href, g.text] as const] : []))).entries()];
  return (
    <Box dir="column">
      <Text>{segs.map((g, i) => stretch(g.text, g.bold === true, i))}</Text>
      <NoticeLinks links={links} />
    </Box>
  );
};

/** A picture's words in its place: one muted line that wraps, above the message. Nothing is fetched. */
function PictureWords({ alt }: { alt: string }) {
  const t = useStrings(strings);
  return <Text colour="muted">{t('notice.picture', { alt })}</Text>;
}

// News from Hoody has no drawn banner in the terminal: its body is its words, as every notice's. A notice's picture is
// its words ("Picture: <alt>"), a blank line above the message.
export const noticeBody: typeof Web.noticeBody = (message, _news, picture) =>
  picture ? (
    <Box dir="column" gap={1}>
      <PictureWords alt={picture.alt} />
      {noticeMessage(message)}
    </Box>
  ) : (
    noticeMessage(message)
  );
