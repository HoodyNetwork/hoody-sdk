// For tests: an answer's text as a person reads it. Its signs (lists, steps, bold and marked words) say how it is drawn, not what
// it says: a test of the facts reads it here, so a word that is marked tomorrow does not turn it red.
import { answerBlocks, boldRuns } from './faq.pure';

const words = (text: string): string => boldRuns(text).map((r) => r.text).join('');

/** One line per paragraph, bullet or step. */
export const answerLines = (answer: string): string[] => answerBlocks(answer).flatMap((b) => (b.kind === 'p' ? [words(b.text)] : b.items.map(words)));

/** The whole answer in one line. */
export const said = (answer: string): string => answerLines(answer).join(' ');
