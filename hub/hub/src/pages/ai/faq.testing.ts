// For tests: a question's whole answer as the page draws it. An answer has paragraphs, lists and bold words, so no single
// text node holds it: these read it line by line.

/** The lines a person reads: one per paragraph, bullet or step, without the marks of the list and of the bold words. */
export const answerLines = (answer: string): string[] =>
  answer.split('\n').map((l) => l.replace(/^(- |\d+\. )/, '').replaceAll('**', '').trim()).filter(Boolean);

/** The element of every line of `answer` in `root`. A line that is missing, or drawn twice, throws. */
export function answerParts(answer: string, root: HTMLElement = document.body): HTMLElement[] {
  return answerLines(answer).map((line) => {
    const found = [...root.querySelectorAll<HTMLElement>('p, li')].filter((el) => el.textContent === line);
    if (found.length !== 1) throw new Error(`The answer's line is drawn ${found.length} times, not once: "${line}"`);
    return found[0]!;
  });
}
