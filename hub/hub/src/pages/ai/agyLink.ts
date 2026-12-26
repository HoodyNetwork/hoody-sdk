// Antigravity's sign-in in a computer's terminal, read from what the terminal printed: core/plan/agyLink.ts (its contract is
// there), which New Bot, the Bot's chat and the model lists use as well. This page's name for it.
import { plan } from '@core';

export const {
  agyCodeOf, agyCommandsOf, agyLinkOf, agyLoginOf, agyLogoutOf, CALLBACK, CALLBACK_HOST, CALLBACK_PATH, LINK_MAX, loginCommandOf, MARK_FAILED, MARK_OK, MARK_OUT_FAILED,
  MARK_OUT_OK, MARK_PASTE, MARK_URL, OUTPUT_MAX, SIGN_IN_HOST, SIGN_IN_PATHS, sinceTyped,
} = plan.agyLink;
export type AgyCommands = plan.agyLink.AgyCommands;
export type AgyLogin = plan.agyLink.AgyLogin;
