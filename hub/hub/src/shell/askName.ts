// The top bar and phone bar share the same accessible name for AI.

/** Include the running count and mention a waiting conversation only once. */
export function askButtonName(words: { ask: string; waiting: string }, waiting: boolean, count: string, countSaysWaiting: boolean): string {
  const head = waiting && !(count && countSaysWaiting) ? words.waiting : words.ask;
  return count ? `${head}, ${count}` : head;
}
