// LiveView in the terminal: no live picture can be drawn here, so nothing is ever loaded. It says what it is and how it is, and
// where to see it: the web Hub, its own address, or the Board. What stands in its place when it is off is the page's own.
import type * as Web from './LiveView';
import { Box, Text } from '@term/prim';
import { Button } from '../controls/Button';
import { ActionMenu } from '../overlays/Menu';
import { openOutside } from '../states/openOutside';
import { Handoff } from '../states/Handoff';
import { useStrings } from '../strings';
import strings from './LiveView.strings.en.json';

export type { LiveKind, LiveViewProps } from './LiveView';

/** Terminal LiveView: its name, its state and the ways to it. */
export const LiveView: typeof Web.LiveView = ({ kind, title, off, halted, over, foot, address, onBoard, boardOff, boardLabel, more, moreLabel }) => {
  const t = useStrings(strings);
  return (
    <Box dir="column" gap={1} shrink={0} sem={{ role: 'region', name: title }}>
      {over ?? (
        <>
          <Text>{t(`name.${kind}`)} · {t(`state.${off?.state ?? (halted ? 'paused' : 'running')}`)}</Text>
          {off ? off.face : (
            <>
              <Handoff reason={t('terminal')} what={t(`name.${kind}`)} size="line" />
              <Box dir="row" gap={2} wrap>
                {address ? <Button size="sm" onPress={() => { openOutside(address); }}>{t('window')}</Button> : null}
                {onBoard ? <Button size="sm" isDisabled={!!boardOff} disabledReason={boardOff ?? ''} onPress={onBoard}>{boardLabel ?? t('board')}</Button> : null}
                {more?.length ? <ActionMenu items={more} label={moreLabel ?? t('more')} size="sm" /> : null}
              </Box>
            </>
          )}
        </>
      )}
      {foot}
    </Box>
  );
};
