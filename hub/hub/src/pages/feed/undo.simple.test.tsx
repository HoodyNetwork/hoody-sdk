// drawn: whether the button is still the same element, and keeps the focus, is known only to the drawn tree
// The way back from an answer: its button is one and the same from the press on, also when the agent has said until when it is there.
import { act } from '@testing-library/react';
import { render, screen, userEvent } from '@app/testing';
import { expect, test, vi } from 'vitest';
import { BotLine } from './parts/BotLine';

type User = ReturnType<typeof userEvent.setup>;
const button = (): HTMLElement => screen.getByRole('button', { name: 'Undo: The demo' });

test.each([
  ['the mouse', (u: User) => u.pointer({ keys: '[MouseLeft>]', target: button() }), (u: User) => u.pointer({ keys: '[/MouseLeft]', target: button() })],
  ['a finger', (u: User) => u.pointer({ keys: '[TouchA>]', target: button() }), (u: User) => u.pointer({ keys: '[/TouchA]', target: button() })],
  ['Enter', (u: User) => u.keyboard('{Enter>}'), (u: User) => u.keyboard('{/Enter}')],
])('Undo pressed with %s while its time becomes known: it is the same button, and the press counts once', async (_, down, up) => {
  // One person from the press to the release: what is held down is remembered between the two.
  const user = userEvent.setup();
  const onUndo = vi.fn();
  const at = (until: number | null) => (
    <BotLine
      bot="Chief" cardBot="Chief" sentTo="Chief"standing={null} yes={null} say={{ is: 'sent', undo: 'k1', until }} isMeanwhile={false} asker="" isFurtherOn={false} isOlder={false} onTheWay={1} answer="The demo"
      onUndo={onUndo} onUnwish={() => {}} onChat={undefined} onAddBot={() => {}} onCard={() => undefined}
      signIn={{ wasThere: () => false, onOpen: () => {}, onAgain: () => {}, isBusy: false }}
    />
  );
  const r = render(at(null));
  const first = button();
  act(() => first.focus());
  await down(user);
  r.rerender(at(Date.now() + 5000));
  expect(first.isConnected).toBe(true);
  expect(document.activeElement).toBe(first);
  await up(user);
  expect(onUndo).toHaveBeenCalledExactlyOnceWith('k1');
});

test.each([
  ['The Bot could not be reached.', 'The Bot could not be reached.'],
  ['', 'Your answer is not with Release notes yet. It goes out by itself later.'],
])('the Bot cannot be reached (%j): the line says it, and Undo stands beside it', (trouble, words) => {
  const r = render(
    <BotLine
      bot="Chief" cardBot="Chief" sentTo="Release notes" standing={null} yes={null} say={{ is: 'noted', undo: 'k1', until: null, trouble }} isMeanwhile={false} asker="" isFurtherOn={false} isOlder={false} onTheWay={1} answer="The demo"
      onUndo={() => {}} onUnwish={() => {}} onChat={undefined} onAddBot={() => {}} onCard={() => undefined}
      signIn={{ wasThere: () => false, onOpen: () => {}, onAgain: () => {}, isBusy: false }}
    />,
  );
  expect(r.container).toHaveTextContent(words);
  expect(r.container).not.toHaveTextContent('Noted');
  expect(button()).toBeVisible();
});
