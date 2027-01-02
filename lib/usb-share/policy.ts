// lib/usb-share/policy.ts: the two answers about sharing a phone that are the owner's to change. They stand here and nowhere else.

/** Whether the phone asks its person at every share, or once for this browser, which then has to keep a key. */
export const ASK_ON_THE_PHONE: 'every-time' | 'remember' = 'every-time';

/** What stands before the button when anybody who knows the computer's address could use the phone: a warning with a box to tick, the warning alone, or no button. */
export const COMPUTER_WITHOUT_ACCESS_RULES: 'warn-and-tick' | 'warn' | 'refuse' = 'warn-and-tick';
