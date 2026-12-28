// Whether the Hub is drawn by a browser, for code that may not read the host itself (@kit/pure: the space between a number and
// its unit). core/host-env.ts gives the answer as it loads; where it is never loaded the answer is no.
let ask: () => boolean = () => false;

/** core/host-env.ts only. */
export function answerBrowserPage(answer: () => boolean): void { ask = answer; }

/** True in a browser, false in a terminal. */
export const onBrowserPage = (): boolean => ask();
