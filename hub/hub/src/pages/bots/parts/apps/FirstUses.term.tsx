// FirstUses in the terminal: the same answers, the same example and the same three uses, in words. The example's two decisions stand
// there without brackets: in a terminal those are what one can press, and nothing here can be pressed.
import { useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './FirstUses';
import strings from './apps.strings.en.json';

const COMMAND = 'git push';

export const FirstUses: typeof Web.FirstUses = ({ name }) => {
  const t = useStrings(strings);
  const said = (head: string, say: string) => (
    <Box key={head} dir="column" shrink={0}>
      <Text>{head}</Text>
      <Text colour="muted">{say}</Text>
    </Box>
  );
  const uses = (['phone', 'group', 'done'] as const).map((id) => `${t(`uses.${id}`)}: ${t(`uses.${id}.say`)}`);
  const example = [`> ${t('try.you')}`, `${name}: ${t('try.asks')}. ${t('try.wants')} ${COMMAND}`, `${t('try.once')} · ${t('try.deny')}`];
  return (
    <Box dir="column" gap={1} shrink={0} alignSelf="stretch">
      {(['who', 'cost'] as const).map((id) => said(t(`facts.${id}`), t(`facts.${id}.say`)))}
      <Box dir="column" shrink={0}>
        <Text bold>{t('uses.title')}</Text>
        {uses.map((line) => <Text key={line} colour="muted">{line}</Text>)}
      </Box>
      <Box dir="column" shrink={0}>
        <Text>{t('try.title')}</Text>
        {example.map((line) => <Text key={line} colour="muted">{line}</Text>)}
      </Box>
    </Box>
  );
};
