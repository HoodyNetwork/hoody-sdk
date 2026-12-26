// An answer with a piece missing is made whole in the open chat while the person types the next message: the same reply on screen gets
// its text, no line comes or goes, and the message box keeps its words and the keyboard. (The terminal's twin:
// wholeText.view.term.test.tsx.)
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import kc from '@kit/agent/Conversation.strings.en.json';
import { SessionView } from '@kit/agent/SessionView';
import { Composer } from './Composer';
import type { AskEngine } from './engine';
import type { EngineSource } from './source';
import { HOLED, WHOLE, holedChat } from './fixtures.wholeText';

afterEach(cleanup);

function Chat({ eng, source }: { eng: AskEngine; source: EngineSource }) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <SessionView source={source} size="l" typing={draft !== ''} />
      <Composer eng={eng} snap={eng.getSnapshot()} computer="atlas" draft={draft} setDraft={setDraft} note={null} onDismissNote={() => {}} flash={false} inputRef={inputRef} onTyping={() => {}} />
    </>
  );
}

it('the reply on screen becomes whole, and what the person types stays', async () => {
  const t = await holedChat(true);
  t.eng.decide('once');
  await t.run(1000);
  const source = t.source();
  const { container } = render(<Chat eng={t.eng} source={source} />);
  const prose = () => [...container.querySelectorAll('p')].filter((p) => p.textContent?.startsWith('The build is green.'));
  expect(prose().map((p) => p.textContent)).toEqual([HOLED]);
  const box = screen.getByRole('textbox', { name: kc['agent.composer'] });
  await userEvent.type(box, 'And now the docs');
  await act(async () => { await t.end(); });
  // (saved history above holds the turn too, whole: it does not show the decision)
  expect(prose().length).toBeGreaterThan(0);
  for (const p of prose()) expect(p.textContent).toBe(WHOLE);
  expect(screen.getByRole('textbox', { name: kc['agent.composer'] })).toHaveValue('And now the docs');
  expect(box).toHaveFocus();
  source.release();
});
