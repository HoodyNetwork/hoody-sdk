// SpeedBars in the terminal: "▂▄___" after the name, two of five filled, in the ink of the text around it. Words only: no
// card and no stop of its own, so every row and button keeps its keys. A reader hears "Speed: 2 of 5", and a control that
// points its aria-describedby at `wordsId` is described by the card's sentence as well.
import { providers } from '@core';
import { useEffect } from 'react';
import type * as Web from './SpeedBars';
import { registerInlineIdText } from '@term/kit';
import { Text, useInText } from '@term/prim';
import { useStrings } from '../strings';
import strings from './SpeedBars.strings.en.json';

export type { SpeedBarsProps } from './SpeedBars';

/** Two filled bars and three empty ones, one cell each. */
const BARS = '▂▄___';

/** Terminal SpeedBars: say beside the name that this model answers at a relaxed speed. */
export const SpeedBars: typeof Web.SpeedBars = ({ spec, within, wordsId }) => {
  const t = useStrings(strings);
  const inText = useInText();
  const free = spec === providers.FREE;
  const words = `${t('speed.name')}. ${t('speed.text')}`;
  useEffect(() => (free && wordsId ? registerInlineIdText(wordsId, words) : undefined), [free, wordsId, words]);
  if (!free) return null;
  // Inside a run of text, or in a control beside its words, nothing else sets it apart from the name.
  const drawn = inText || within ? ` ${BARS}` : BARS;
  return inText ? <Text>{drawn}</Text> : <Text shrink={0} sem={{ role: 'text', name: t('speed.name') }}>{drawn}</Text>;
};
