// Antigravity's sign-in in the setup terminal: reading its marker lines, and typing the pasted code once the sign-in waits for
// it. The rules and the code are core/plan/terminal.ts; this page's name for them.
import { plan } from '@core';

export const { agyCodeSpent, agyRunKey, agySendOpen, agySpent, readAgyLogin, readAgyLogout, sendAgyCode } = plan;
export type AgyCodeResult = plan.AgyCodeResult;
