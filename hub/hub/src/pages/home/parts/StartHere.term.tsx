// "Start here" in the terminal: the three steps under each other, one line each for the done and the later ones (mark,
// name, what it says), and the next one with its sentence and its button under its name.
import { Button, LinkButton, TextButton, Widget, openOutside, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import homeStrings from '../strings.en.json';
import strings from './start.strings.en.json';
import type * as Web from './StartHere';

/** The mark's column: a digit or a check, and its space. */
const MARK = 2;

export const StartHere: typeof Web.StartHere = ({ card, onHide }) => {
  const t = useStrings(strings);
  const th = useStrings(homeStrings);
  return (
    <Widget
      size="l"
      fit
      title={t('title')}
      actions={<Text colour="muted">{t('progress', { done: card.done, total: card.items.length })}</Text>}
      menu={onHide ? [{ id: 'hide', label: t('hide'), icon: 'eye-off', onAction: onHide }] : undefined}
    >
      <Box dir="column" alignSelf="stretch" shrink={0} sem={{ role: 'list', name: t('title') }}>
        {card.items.map((item, i) => {
          const now = item.state === 'now';
          const done = item.state === 'done';
          const { button: b, terminal } = item;
          const variant = b?.primary ? 'primary' : 'secondary';
          return (
            <Box key={item.id} dir="row" shrink={0} sem={{ role: 'listitem', name: done ? `${th('steps.status.done')}: ${item.title}` : item.title, ...(now ? { current: 'step' } : {}) }}>
              <Box width={MARK} shrink={0}><Text colour={done ? 'acc' : now ? 'ink' : 'muted'} bold={now}>{done ? '✓' : String(i + 1)}</Text></Box>
              <Box dir="column" grow={1} shrink={1} minWidth={0}>
                <Box dir="row" wrap gap={2} gapY={0} shrink={0}>
                  <Text bold={now} colour={now || done ? 'ink' : 'muted'}>{item.title}</Text>
                  {now ? null : <Text colour="muted">{item.text}</Text>}
                </Box>
                {now && item.text ? <Text colour="muted">{item.text}</Text> : null}
                {now && (b || terminal !== undefined) ? (
                  <Box dir="row" wrap gap={2} gapY={0} shrink={0}>
                    {b?.href !== undefined ? <LinkButton variant={variant} href={b.href}>{b.name ?? b.label}</LinkButton> : null}
                    {b?.claim ? <Button variant={variant} busy={b.claim.busy} isDisabled={b.claim.isDisabled} onPress={b.claim.press}>{b.label}</Button> : null}
                    {terminal !== undefined ? <TextButton onPress={() => { openOutside(terminal); }}>{t('computer.terminal')}</TextButton> : null}
                  </Box>
                ) : null}
              </Box>
            </Box>
          );
        })}
      </Box>
    </Widget>
  );
};
