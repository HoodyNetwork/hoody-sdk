// The way back in the head of a phone's program view: to where one came from (the frame's own arrow, which holds the last places
// too), or to the program's computer when the view was opened by its address.
import { IconButton, useStrings } from '@kit';
import { BackArrow } from '@kit/look';
import { WayBackContext } from '@kit/look/places';
import { useContext } from 'react';
import strings from './terminalPick.strings.en.json';

export function HeadBack({ name, onComputer }: { name: string; onComputer: (() => void) | null }) {
  const t = useStrings(strings);
  if (useContext(WayBackContext)) return <BackArrow />;
  return onComputer ? <IconButton icon="arrow-left" label={t('back', { name })} size="sm" onPress={onComputer} /> : null;
}
