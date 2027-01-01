// What a schedule of the agent (the hoody-timer skill) writes into a chat, "[timer hourly-date 1557e72b8bd0 20261230T1600Z]", as a
// person would say it. The line is for the model; no view, title, copy or export shows it raw. Shared by the web and the terminal.
import { formatShortDateTime, formatTime } from '../format';
import { makeT } from '../strings';
import type { Sender } from './messageText';
import strings from './timerMessage.strings.en.json';

export interface TimerMessage {
  name: string;
  /** The time it was due, epoch ms. */
  at: number;
}

// timer.sh writes it as a whole message; the agent names a chat by the same rule.
const LINE = /^\[timer ([a-z0-9][a-z0-9-]*) [0-9a-f]+ (\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)Z\]$/;

/** The schedule and its time, when the whole message is such a line; null for any other text, also one that quotes it. */
export function timerMessage(text: string): TimerMessage | null {
  const m = LINE.exec(text.trim());
  if (!m) return null;
  const iso = `${m[2]}-${m[3]}-${m[4]}T${m[5]}:${m[6]}:00.000Z`;
  const at = Date.parse(iso);
  return Number.isFinite(at) && new Date(at).toISOString() === iso ? { name: m[1]!, at } : null;
}

/** Today by its time alone, any other day with its date. */
export const timerWhen = (at: number, now = Date.now()): string => (new Date(at).toDateString() === new Date(now).toDateString() ? formatTime(at) : formatShortDateTime(at, now));

/** The message in words. Only one the system sent: a line somebody typed or pasted stays as typed, and so does any other text. */
export function timerSaid(text: string, sender: Sender | undefined): string {
  const m = sender === 'system' ? timerMessage(text) : null;
  return m ? makeT(strings)('said', { name: m.name, at: timerWhen(m.at) }) : text;
}

/** What a person sends to have a failed run's task done after all. The line itself wakes its run only once: sent again, the agent
 *  ignores it. */
export function timerAgain(text: string, sender: Sender | undefined): string {
  const m = sender === 'system' ? timerMessage(text) : null;
  return m ? makeT(strings)('again', { name: m.name }) : text;
}

/** The same as a chat's title: shorter, the schedule first. */
export function timerTitle(text: string, sender: Sender | undefined): string {
  const m = sender === 'system' ? timerMessage(text) : null;
  return m ? makeT(strings)('title', { name: m.name, at: timerWhen(m.at) }) : text;
}

/** Schedules, searched for this one; `computer`: its handle (core computerSel), when known. */
export const timerHref = (name: string, computer?: string): string => `/schedules?${computer ? `computer=${encodeURIComponent(computer)}&` : ''}q=${encodeURIComponent(name)}`;
