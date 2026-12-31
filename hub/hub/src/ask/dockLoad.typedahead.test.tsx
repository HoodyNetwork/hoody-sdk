// The AI chat at the side loads its panel on the first open. What is typed until its message field stands is in the field
// then; text typed before the focus went elsewhere is not.
// drawn: the letters go to a stand-in field and then to the real one, by the focus of a drawn page
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useRef, useState } from 'react';
import { expect, it, vi } from 'vitest';
import { setAskFocus } from '@kit/ask';
import { AskPanel } from './dockLoad';

const gate = vi.hoisted(() => {
  let come = () => {};
  const wait = new Promise<void>((go) => { come = go; });
  return { wait, come: () => come() };
});
vi.mock('./AskPanel', async () => {
  await gate.wait;
  function Panel() {
    const field = useRef<HTMLTextAreaElement>(null);
    const [text, setText] = useState('');
    useEffect(() => {
      setAskFocus(() => { field.current?.focus(); return true; });
      return () => setAskFocus(null);
    }, []);
    return <textarea ref={field} aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} />;
  }
  return { AskPanel: Panel, freshFaces: () => undefined };
});

it('typed before the panel has loaded: in the message field, in order, and typing goes on behind it', async () => {
  const user = userEvent.setup();
  const props = {} as Parameters<typeof AskPanel>[0];
  render(<><button type="button">Page</button><aside aria-label="Agent" data-hub-dock tabIndex={-1}><AskPanel {...props} /></aside></>);
  const dock = screen.getByRole('complementary', { name: 'Agent' });
  act(() => dock.focus());
  await user.keyboard('gone');
  act(() => screen.getByRole('button', { name: 'Page' }).focus());
  expect(document.querySelector('[data-hub-typed-ahead]')).toBeNull();
  act(() => dock.focus());
  await user.keyboard('stopp{Backspace} ag');
  expect(screen.queryByRole('textbox', { name: 'Message' })).toBeNull();
  await act(async () => { gate.come(); await gate.wait; });
  const field = await screen.findByRole('textbox', { name: 'Message' });
  await waitFor(() => expect(field).toHaveValue('stop ag'));
  expect(field).toHaveFocus();
  await user.keyboard('ents');
  expect(field).toHaveValue('stop agents');
  expect(document.querySelector('[data-hub-typed-ahead]')).toBeNull();
});
