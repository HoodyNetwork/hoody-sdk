// The two ways to start something on a computer: open an app, or keep a program running. Each form starts with one quiet
// line that leads to the other, in the same words as the button that opens it. The page keeps what was typed
// (view.tsx), so the press loses nothing.
import { Button, Row, RowNote, useStrings } from '@kit';
import strings from '../strings.en.json';

export interface OtherWayProps {
  /** The way the line leads to. */
  to: 'open' | 'keep';
  onPress: () => void;
  isDisabled?: boolean;
}

export function OtherWay({ to, onPress, isDisabled = false }: OtherWayProps) {
  const t = useStrings(strings);
  const open = to === 'open';
  return (
    <Row gap={2} align="center" justify="between" wrap>
      <RowNote>{t(open ? 'way.openAsk' : 'way.keepAsk')}</RowNote>
      <Button size="sm" icon={open ? 'apps' : 'programs'} onPress={onPress} isDisabled={isDisabled}>
        {t(open ? 'runApp' : 'way.keep')}
      </Button>
    </Row>
  );
}
