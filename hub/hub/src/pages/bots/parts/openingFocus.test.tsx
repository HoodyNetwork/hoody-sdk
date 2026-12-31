// Vitest: an approval that arrives while a Bot is being opened, before its message box took the keyboard (openingFocus.ts): the box
// does not take it, then or later. The page's own cases: ../opening.focus.page.test.tsx.
import { act, render, screen } from '@testing-library/react';
import { PageBoxContext } from '@kit/pageBox';
import { useRef } from 'react';
import { expect, it } from 'vitest';
import { useOpeningFocus } from './openingFocus';

function Box({ gate }: { gate: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useOpeningFocus(box, 'c1~r1~chief', useRef(''), gate);
  return <textarea ref={box} aria-label="Message" />;
}
const settle = () => act(() => new Promise((r) => window.setTimeout(r, 200)));

it('an approval that arrives before the box took the keyboard: the box leaves it', async () => {
  const h = render(<Box gate={false} />);
  h.rerender(<Box gate />);
  await settle();
  expect(screen.getByRole('textbox')).not.toHaveFocus();
  // Answered, the opening is over: the box takes nothing by itself any more.
  h.rerender(<Box gate={false} />);
  await settle();
  expect(screen.getByRole('textbox')).not.toHaveFocus();
});

it('in a tile the box takes the keyboard only from within the tile', async () => {
  const region: { current: HTMLElement | null } = { current: null };
  const box = { width: () => 400, subscribe: () => () => undefined, region: () => region.current };
  for (const inside of [false, true]) {
    const h = render(
      <div data-bot-pane="">
        <h1 data-hub-title="" tabIndex={-1} data-testid="board">Board</h1>
        <PageBoxContext value={box}><div ref={(el) => { region.current = el; }}><h2 data-hub-title="" tabIndex={-1} data-testid="tile">Bot</h2><Box gate={false} /></div></PageBoxContext>
      </div>,
    );
    act(() => screen.getByTestId(inside ? 'tile' : 'board').focus());
    await settle();
    expect(document.activeElement === screen.getByRole('textbox')).toBe(inside);
    h.unmount();
  }
});

it('the details panel, or a control the person is on, keeps the keyboard; the Bot\'s title gives it to the box', async () => {
  for (const [attrs, taken] of [['data-details-panel', false], ['data-switch', false], ['data-hub-title', true]] as const) {
    const h = render(<div data-bot-pane=""><div tabIndex={-1} data-testid="at" {...{ [attrs]: '' }} /><Box gate={false} /></div>);
    act(() => screen.getByTestId('at').focus());
    await settle();
    expect(document.activeElement === screen.getByRole('textbox'), attrs).toBe(taken);
    h.unmount();
  }
});

it('without one the box takes it', async () => {
  render(<Box gate={false} />);
  await settle();
  expect(screen.getByRole('textbox')).toHaveFocus();
});
