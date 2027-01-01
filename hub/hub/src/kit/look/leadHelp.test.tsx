// A phone's head whose name would break with less than about nine letters in a line: the "?" goes, and the page's "..." has Help instead.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Button } from '../controls/Button';
import { useQuestionsSlot } from '../layouts/headQuestions';
import { NamedMenu, NameMenuScope } from '../overlays/NameMenu';
import { createPortal } from 'react-dom';
import { type ReactNode, useRef, useState } from 'react';
import { PageLead } from './parts';

const asked = vi.fn();
let words = 60;
/** How wide the quiet buttons stand: up to 48 px is one sign alone. */
let quietWide = 40;
let spies: { mockRestore: () => void }[] = [];

beforeEach(() => {
  asked.mockClear();
  quietWide = 40;
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('width < 768px'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
  const read = (name: 'scrollWidth' | 'clientWidth' | 'clientHeight' | 'offsetWidth', of: (el: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) { return of(this); });
  const isRow = (el: HTMLElement) => el.hasAttribute('data-step');
  spies = [
    // The row is too narrow until its last step; there everything stands in it, and the name has `words` px on two lines.
    read('scrollWidth', (el) => (isRow(el) && el.dataset.step !== '2' ? 400 : isRow(el) ? 328 : 0)),
    read('clientWidth', (el) => (isRow(el) ? 328 : words)),
    read('clientHeight', () => 44),
    read('offsetWidth', () => quietWide),
  ];
});
afterEach(() => { cleanup(); spies.forEach((x) => x.mockRestore()); vi.unstubAllGlobals(); });

function Questions() {
  const home = useRef<HTMLSpanElement>(null);
  const slot = useQuestionsSlot(home);
  return <><span ref={home} />{slot && createPortal(<button onClick={asked}>Questions</button>, slot)}</>;
}
const menu = <NamedMenu items={[{ id: 'rename', label: 'Rename', onAction: () => {} }]} label="Actions" about={{ name: 'staging-frankfurt' }} />;
const page = (more: ReactNode) => render(<><PageLead title="staging-frankfurt" more={more} short="Switch" action={<Button variant="primary">Switch</Button>} /><Questions /></>);
const row = () => document.querySelector('[data-step]')!;

it('the "?" goes behind the page\'s own "...", whose row Help presses it', async () => {
  words = 60;
  page(menu);
  await waitFor(() => expect(row()).toHaveAttribute('data-tucked'));
  expect(row()).toHaveAttribute('data-step', '2');
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual(['Rename', 'Help…']);
  await userEvent.click(screen.getByRole('menuitem', { name: 'Help…' }));
  await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
});

it('a menu that comes into the head from further below the page (an opened folder in Files) has Help too', async () => {
  words = 60;
  function Folder() {
    const [at, setAt] = useState<HTMLElement | null>(null);
    return <NameMenuScope><PageLead title="staging-frankfurt" more={<span ref={setAt} />} short="Switch" action={<Button variant="primary">Switch</Button>} /><Questions />{at && createPortal(menu, at)}</NameMenuScope>;
  }
  render(<Folder />);
  await waitFor(() => expect(row()).toHaveAttribute('data-tucked'));
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Help…' }));
  await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
});

it('where the head folds several buttons into its own window, Help stands in it, once', async () => {
  words = 60;
  quietWide = 200;
  page(<><Button>Copy</Button>{menu}</>);
  await waitFor(() => expect(row()).toHaveAttribute('data-tucked'));
  await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Help' }));
  await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
});

it('a name with room enough leaves the "?" where it is, and the menu has no Help', async () => {
  words = 120;
  page(menu);
  await waitFor(() => expect(row()).toHaveAttribute('data-step', '2'));
  expect(row()).not.toHaveAttribute('data-tucked');
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual(['Rename']);
});

it('without a "..." that could take it, the "?" stays', async () => {
  words = 60;
  page(undefined);
  await waitFor(() => expect(row()).toHaveAttribute('data-step', '2'));
  expect(row()).not.toHaveAttribute('data-tucked');
  expect(document.querySelector('[data-head-questions] button')).not.toBeNull();
});

it('a head without questions has nothing to put away', async () => {
  words = 60;
  render(<PageLead title="staging-frankfurt" more={menu} short="Switch" action={<Button variant="primary">Switch</Button>} />);
  await waitFor(() => expect(row()).toHaveAttribute('data-step', '2'));
  expect(row()).not.toHaveAttribute('data-tucked');});
