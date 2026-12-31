// Fixture data only: the sheets of paper of the sample, for Ada’s app. Each is a whole page of its own, as a Bot writes
// one (the files beside this one), and two of them are finished here: the notice with an answer in its gap, and the slip.
import { escaped } from '../things/fixtures';
import notice from './notice-with-gap.html?raw';
import priceList from './price-list.html?raw';
import signHoursFirst from './sign-hours-first.html?raw';
import signPricesFirst from './sign-prices-first.html?raw';
import slipHalfDone from './slip-half-done.html?raw';

export { notice, priceList, signHoursFirst, signPricesFirst, slipHalfDone };

/** The centre of the gap is (360 + 474 + 189 / 2) / 1123 of the way down. */
export const NOTICE_GAP = 0.827;

/** The notice as the Bot finishes it. A long answer takes several small lines. */
export function noticeWith(answer: string): string {
  const { length } = [...answer];
  const style = length <= 14 ? `white-space:nowrap;zoom:${Math.min(1, 4.2 / length)}` : 'display:block;zoom:.25;max-width:9em';
  return notice.replace('<mark>?</mark>', () => `<mark style="${style}">${escaped(answer)}</mark>`);
}

const ROWS = [
  ['Shared links', 'Choose who can edit a list when you share it.'],
  ['CSV export', 'Save the tasks on screen as a CSV file.'],
] as const;
const REST = ROWS.map(([title, detail]) => `  <section><h2>${title}</h2><p>${detail}</p></section>`).join('\n') +
  `\n  <footer>https://my-app.example/releases/2</footer>\n`;
export const slip = slipHalfDone.replace('</body>', () => `${REST}</body>`);
/** The same with a last line that runs over the edge of the paper. */
export const slipFaulty = slip.replace('https://my-app.example/releases/2', '<span style="white-space:nowrap">https://my-app.example/releases/2 has the full list of changes and instructions for updating your app.</span>');
