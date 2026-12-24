// The terminal's copy of detailLook.ts. The switch's face already reads "on" or "off" ("[■ on ]"), so its label carries
// no second state word: "Status  [■ on ]", never "Status  [■ on ] On".
import type * as Web from './detailLook';

export const SWITCH_SAYS_STATE: typeof Web.SWITCH_SAYS_STATE = false;
export const FACT_LINES: typeof Web.FACT_LINES = 'start';
