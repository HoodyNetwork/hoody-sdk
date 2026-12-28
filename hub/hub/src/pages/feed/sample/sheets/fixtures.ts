// Fixture data only: the sheets of paper of the sample, for a made-up bicycle workshop. Each is a whole page of its own, as a Bot writes
// one (the files beside this one), and two of them are finished here: the notice with an answer in its gap, and the slip.
import { escaped } from '../things/fixtures';
import notice from './notice-with-gap.html?raw';
import priceList from './price-list.html?raw';
import signHoursFirst from './sign-hours-first.html?raw';
import signPricesFirst from './sign-prices-first.html?raw';
import slipHalfDone from './slip-half-done.html?raw';

export { notice, priceList, signHoursFirst, signPricesFirst, slipHalfDone };

/** How far down the notice its gap is. */
export const NOTICE_GAP = 0.827;

/** The notice as the Bot finishes it. A long answer takes several small lines. */
export function noticeWith(answer: string): string {
  const { length } = [...answer];
  const style = length <= 14 ? `white-space:nowrap;zoom:${Math.min(1, 4.2 / length)}` : 'display:block;zoom:.25;max-width:9em';
  return notice.replace('<mark>?</mark>', () => `<mark style="${style}">${escaped(answer)}</mark>`);
}

const ROWS = [['Tune-up', '45', ''], ['New chain and sprocket', '38', 'plus parts'], ['A flat tyre', '12', '']] as const;
const REST = `<div class="prices">${ROWS.map(([name, price, more]) => `<div class="row"><span class="n">${name}${more && `<small>${more}</small>`}</span><span class="p">${price} <small>euro</small></span></div>`).join('')}</div>
<div class="foot"><div class="hours">Tuesday to Friday 14 to 18, Saturday 10 to 13</div><div class="addr">Hafen street 12, in the yard behind the bakery</div></div>`;
export const slip = slipHalfDone.replace('</body>', () => `${REST}</body>`);
/** The same with a last line that runs over the edge of the paper. */
export const slipFaulty = slip.replace('in the yard behind the bakery', '<span style="white-space:nowrap">in the yard behind the bakery, second door on the left, please ring twice and wait</span>');
