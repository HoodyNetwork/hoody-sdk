import { afterEach, expect, it } from 'vitest';
import { openMarks } from './openMarks';

const MARKS = [
  { box: 'li', open: '[aria-expanded="true"]', mark: 'data-holds-open' },
  { box: 'li', open: '[data-menu] [aria-expanded="true"]', mark: 'data-menu-open' },
];
let stop: (() => void) | undefined;
afterEach(() => { stop?.(); document.body.replaceChildren(); });

const told = () => new Promise<void>((ok) => { setTimeout(ok); });
function list(html: string): HTMLElement {
  const ul = document.createElement('ul');
  ul.innerHTML = html;
  document.body.append(ul);
  stop = openMarks(ul, MARKS);
  return ul;
}
const marks = (ul: HTMLElement) => [...ul.querySelectorAll('li')].map((li) => MARKS.map((m) => (li.hasAttribute(m.mark) ? 1 : 0)).join(''));

it('marks the row something opens in, each mark for what it asks, and takes it back', async () => {
  const ul = list('<li><button aria-expanded="false"></button></li><li><span data-menu><button aria-expanded="true"></button></span></li>');
  expect(marks(ul)).toEqual(['00', '11']);
  const [a, b] = ul.querySelectorAll('button');
  a!.setAttribute('aria-expanded', 'true');
  b!.setAttribute('aria-expanded', 'false');
  await told();
  expect(marks(ul)).toEqual(['10', '00']);
});

it('one of two open parts closes: the row stays marked', async () => {
  const ul = list('<li><button aria-expanded="true"></button><button aria-expanded="true"></button></li>');
  ul.querySelector('button')!.setAttribute('aria-expanded', 'false');
  await told();
  expect(marks(ul)).toEqual(['10']);
});

it('an open part that is taken out takes the mark with it, and a row that comes already open has it', async () => {
  const ul = list('<li><span data-menu><button aria-expanded="true"></button></span></li>');
  ul.querySelector('span')!.remove();
  ul.insertAdjacentHTML('beforeend', '<li><span data-menu><button aria-expanded="true"></button></span></li>');
  await told();
  expect(marks(ul)).toEqual(['00', '11']);
});

it('ended, it leaves no mark behind; begun again, it finds what is open', () => {
  const ul = list('<li><button aria-expanded="true"></button></li>');
  stop!();
  expect(marks(ul)).toEqual(['00']);
  stop = openMarks(ul, MARKS);
  expect(marks(ul)).toEqual(['10']);
});

it('follows another attribute when it is named', async () => {
  const ul = list('<li><i><button></button></i></li>');
  const end = openMarks(ul, [{ box: 'li', open: 'i [data-focus-visible]', mark: 'data-x' }], ['data-focus-visible']);
  ul.querySelector('button')!.setAttribute('data-focus-visible', 'true');
  await told();
  expect(ul.querySelector('li')!.hasAttribute('data-x')).toBe(true);
  end();
});

it('a row that is open itself holds nothing open', async () => {
  const ul = list('<li aria-expanded="false"><b></b></li>');
  ul.querySelector('li')!.setAttribute('aria-expanded', 'true');
  await told();
  expect(marks(ul)).toEqual(['00']);
});
