// Needs you in the terminal: one warn band (a rule down its side, the "!" mark in the warn colour) with a line per
// thing Home has seen needs the person. The actions stand in ONE column, right after the longest words, so the eye finds
// each at the same place in every row and never crosses the pane for it; each names what it opens ("Open ember"). The
// realm is not repeated on every line: the header's context line already says which realm is shown; only "sent from this
// browser" (the whole account) is said. A short note stands behind its words in the same row ("Deploy the staging site ·
// Waits for your answer"), a longer one under them: with six things here every row spared shows more of the page. No blank
// rows inside; one under it, before the next block. Absent when nothing needs the person, as on the web.
import { ComputerWait, LinkButton, RowNote, useStrings } from '@kit';
import { Box, Text, cellWidth, useBoxSize } from '@term/prim';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import type { NewVersion } from '../logic';
import { useNeedAction, useNeedNote, useNeedSentence, useNeedsTitle } from './needsWords';
import { lineKey, useVersionItems, type VersionItem } from './useVersions';
import { Later, useVersionRestart, VersionsEnd } from './VersionEnd';
import type * as Web from './NeedsYou';

/** The most cells the words take: a longer note goes on in the next row, so its action stays near. */
const WORDS_MOST = 72;
/** The least they keep in a narrow pane. */
const WORDS_LEAST = 20;
/** What an action needs beside them, with the space before it. A longer one goes under its words. */
const ACTION_ROOM = 20;

/** `behind`: the note that fits into the row of its words. */
interface Said { sentence: string; scope: string; behind: string; under: readonly string[] }

interface LineProps { item: VersionItem; said: Said; width: number }

function Line(p: LineProps) {
  const [one] = p.item.versions ?? [];
  return one && !p.item.several ?<VersionLine key={one.id} {...p} of={one} /> : <Row {...p} />;
}

/** One computer's new version: once its restart is pressed, how far it is stands in the line's place. */
function VersionLine({ of, ...p }: LineProps & { of: NewVersion }) {
  const says = useVersionRestart(of);
  if (says.wait) return <Box dir="column" shrink={0} sem={{ role: 'listitem' }}><ComputerWait form="line" name={of.name} wait={says.wait} action={says.wayOut} /></Box>;
  return <Row {...p} end={<>{says.at === 'ask' && <Later of={[of]} name={p.said.sentence} />}{says.why && <RowNote>{says.why}</RowNote>}{says.action}</>} />;
}

function Row({ item, said, width, end }: LineProps & { end?: ReactNode }) {
  const action = useNeedAction(item, { named: true });
  return (
    <Box dir="row" wrap gapX={2} shrink={0} sem={{ role: 'listitem' }}>
      <Box dir="column" width={width} shrink={0}>
        <Text colour="ink">{said.sentence}<Text colour="muted">{said.scope}{said.behind}</Text></Text>
        {said.under.map((line) => <Text key={line} colour="muted">{line}</Text>)}
      </Box>
      {end ?? (item.versions ? <VersionsEnd of={item.versions} name={said.sentence} next={item.next} /> : action ? <LinkButton literal variant="secondary" href={action.href}>{action.label}</LinkButton> : null)}
    </Box>
  );
}

/** The band's mark: the warning sign every other warned line here leads with. */
const MARK = '!';

export const NeedsYou: typeof Web.NeedsYou = ({ items }) => {
  const t = useStrings(strings);
  const sentence = useNeedSentence();
  const note = useNeedNote();
  const title = useNeedsTitle(items);
  const [size, onSize] = useBoxSize();
  const versions = useVersionItems(items.find((i) => i.versions?.length));
  if (items.length === 0) return null;
  // News alone is no warning: no "!" and no warn colour.
  const news = items.every((i) => i.tone === 'info');
  const most = Math.min(WORDS_MOST, size ? Math.max(WORDS_LEAST, size.width - ACTION_ROOM) : WORDS_MOST);
  const lines = items.flatMap((i): readonly VersionItem[] => i.versions?.length ? versions : [i]).map((item) => {
    const under = [item.key === 'changes' ? t('needs.changes.body', { count: item.count }) : undefined, note(item)].filter((x): x is string => !!x);
    const words = { sentence: sentence(item), scope: item.scope === 'account' ? ` ${t('needs.scope.account')}` : '' };
    const behind = under.length === 1 ? ` · ${under[0]}` : '';
    const fits = behind !== '' && cellWidth(words.sentence + words.scope + behind) <= most;
    return { item, said: { ...words, behind: fits ? behind : '', under: fits ? [] : under } };
  });
  const longest = Math.max(...lines.flatMap(({ said }) => [cellWidth(said.sentence + said.scope + said.behind), ...said.under.map((x) => cellWidth(x))]));
  const width = Math.min(longest, most);
  return (
    <Box dir="column" shrink={0} pad={{ bottom: 1 }}>
      <Box dir="column" shrink={0} border={['left']} borderColour={news ? 'line' : 'warn'} padX={1} sem={{ role: 'region', name: title }}>
        {news ? <Text colour="ink" bold>{title}</Text> : <Text colour="warn" bold>{MARK} <Text colour="ink" bold>{title}</Text></Text>}
        <Box dir="column" shrink={0} onSize={onSize} sem={{ role: 'list', name: title }}>
          {lines.map(({ item, said }) => <Line key={lineKey(item)} item={item} said={said} width={width} />)}
        </Box>
      </Box>
    </Box>
  );
};
