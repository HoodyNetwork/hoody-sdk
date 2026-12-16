// The account's level as one line of words: the share as the API sends it, or that it is not known. Its own file, with
// no stylesheet, so the terminal's parts read the same words as the web's level tile without loading the web ladder.
import type { Me } from '../logic';
import type { T } from './types';

export const levelText = (t: T, me: Me) =>
  me.level === 'unknown' ? t('level.notKnown') : me.ratePercent ? t(me.level === 'creator' ? 'level.creator' : 'level.referrer', { rate: me.ratePercent }) : t('level.unknown');
