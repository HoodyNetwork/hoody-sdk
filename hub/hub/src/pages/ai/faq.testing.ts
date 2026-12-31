// For tests: a question's whole answer as the page draws it. An answer has paragraphs, lists and bold words, so no single
// text node holds it: these read it line by line.
import { answerLines } from '../../kit/layouts/faq.testing';

export { answerLines };

/** The element of every line of `answer` in `root`. A line that is missing, or drawn twice, throws. */
export function answerParts(answer: string, root: HTMLElement = document.body): HTMLElement[] {
  return answerLines(answer).map((line) => {
    const found = [...root.querySelectorAll<HTMLElement>('p, li')].filter((el) => el.textContent === line);
    if (found.length !== 1) throw new Error(`The answer's line is drawn ${found.length} times, not once: "${line}"`);
    return found[0]!;
  });
}
