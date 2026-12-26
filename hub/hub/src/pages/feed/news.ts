// Waiting for news of one Feed: one question at a time, and the next one as soon as the last is answered. The agent holds
// each question up to 25 s and answers at once on a change, so a finished draft and a card a second device settled come
// the same way. Pure: the question, the clock and the timer are handed in.
import { RETRY_MS } from './deck';

export const NEWS_WAIT_S = 25;
/** An agent that answers at once without news is asked again only after this (it must never be asked in a tight circle). */
const CALM_MS = 3000;

export interface NewsPorts {
  /** One question: true with news, false without, and it throws when there was no answer. */
  ask(waitSeconds: number, signal: AbortSignal): Promise<boolean>;
  now(): number;
  later(ms: number, run: () => void): () => void;
  /** No answer: the deck shows that there is no connection. */
  onLost(error: unknown): void;
}

export interface News {
  /** Whether to ask now: the page is visible and there is a connection. */
  run(on: boolean): void;
  stop(): void;
}

export function createNews(p: NewsPorts): News {
  let on = false;
  let failed = 0;
  let atOnce = true;
  let out: AbortController | null = null;
  let cancel: (() => void) | null = null;

  const go = (): void => {
    cancel = null;
    if (!on || out) return;
    const mine = new AbortController();
    out = mine;
    const from = p.now();
    // The first question does not wait: the cards are wanted now. Nor does the one after a lost answer: "No connection" stands
    // there until it is answered. The pauses begin anew only once a question that waits was answered too.
    const wait = atOnce ? 0 : NEWS_WAIT_S;
    p.ask(wait, mine.signal).then(
      (news) => {
        if (out !== mine) return;
        out = null;
        atOnce = false;
        if (wait > 0) failed = 0;
        if (on) cancel = p.later(wait > 0 && !news && p.now() - from < CALM_MS ? CALM_MS : 0, go);
      },
      (error: unknown) => {
        if (out !== mine) return;
        out = null;
        atOnce = true;
        failed++;
        p.onLost(error);
        if (on) cancel = p.later(RETRY_MS[Math.min(failed, RETRY_MS.length) - 1]!, go);
      },
    );
  };
  const halt = (): void => {
    cancel?.();
    cancel = null;
    const was = out;
    out = null;
    was?.abort();
  };
  return {
    run(next) {
      if (next === on) return;
      on = next;
      if (on) {
        failed = 0;
        go();
      } else halt();
    },
    stop() {
      on = false;
      halt();
    },
  };
}
