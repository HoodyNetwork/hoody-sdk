// Needs you in the terminal: one warn band (a rule down its side, the "!" mark in the warn colour) with a line per
// thing Home has seen needs the person. Each line's one action follows its words, so the eye never crosses the pane
// to find it, and names what it opens ("Open ember"). The realm is not repeated on every line: the header's context
// line already says which realm is shown; only "sent from this browser" (the whole account) is said. No blank rows
// of its own: the page's grid sets the space around it. Absent when nothing needs the person, as on the web.
import { LinkButton, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import strings from '../strings.en.json';
import type { NeedItem } from '../logic';
import { useNeedAction, useNeedSentence } from './needsWords';
import type * as Web from './NeedsYou';

function Line({ item, sentence }: { item: NeedItem; sentence: string }) {
  const t = useStrings(strings);
  const action = useNeedAction(item, { named: true });
  const scope = item.scope === 'account' ? ` ${t('needs.scope.account')}` : '';
  return (
    <Box dir="row" wrap gapX={2} shrink={0} sem={{ role: 'listitem' }}>
      <Box dir="column" shrink={1} minWidth={0}>
        <Text colour="ink">{sentence}<Text colour="muted">{scope}</Text></Text>
        {item.key === 'changes' ? <Text colour="muted">{t('needs.changes.body', { count: item.count })}</Text> : null}
      </Box>
      {action ? <LinkButton literal variant="secondary" href={action.href}>{action.label}</LinkButton> : null}
    </Box>
  );
}

/** The band's mark: the warning sign every other warned line here leads with. */
const MARK = '!';

export const NeedsYou: typeof Web.NeedsYou = ({ items }) => {
  const t = useStrings(strings);
  const sentence = useNeedSentence();
  if (items.length === 0) return null;
  return (
    <Box dir="column" shrink={0} border={['left']} borderColour="warn" padX={1} sem={{ role: 'region', name: t('needs.title') }}>
      <Text colour="warn" bold>{MARK} <Text colour="ink" bold>{t('needs.title')}</Text></Text>
      <Box dir="column" shrink={0} sem={{ role: 'list', name: t('needs.title') }}>
        {items.map((item) => <Line key={item.key} item={item} sentence={sentence(item)} />)}
      </Box>
    </Box>
  );
};
