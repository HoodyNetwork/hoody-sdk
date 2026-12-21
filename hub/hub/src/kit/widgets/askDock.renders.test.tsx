// Vitest: the kit parts that only OPEN the Ask dock (Ask the Agent's Look, a hint task handed to the dock) do not read
// its state, so dragging the dock's edge, which commits a width per frame, does not draw the page sections that use
// them again. Opening still works from both.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { dropAskDraft, useAskDock, type AskDock } from '../ask';
import { useAskAgent } from './AskAgent';
import { useTasks, type PromptProps } from './AgentHintParts';
import type { AgentHintFacts } from './agentHints';

const C = { id: 'c'.repeat(24), name: 'atlas', status: 'running' };
const PERSONAL = { id: 'f1f1f1f1f1f1f1f1f1f1f1f1', name: 'Personal' };
const F: AgentHintFacts = { realm: PERSONAL, computer: { computer: { id: 'c0a7150000000000000000a1', name: 'atlas' }, realm: PERSONAL } };

let dock: AskDock | null = null;
function DockProbe() { dock = useAskDock(); return null; }

let askRenders = 0;
function Section() {
  askRenders += 1;
  useAskAgent({ askKey: 'k1', subject: 'the firewall of atlas', source: 'Firewall', computer: C, explain: { run: () => {} } });
  return null;
}
let hintRenders = 0;
let hand: ((text: string) => void) | null = null;
function Hint() {
  hintRenders += 1;
  hand = useTasks({ page: 'notes', facts: F, choice: {} as PromptProps['choice'], close: () => {} }).hand;
  return null;
}

afterEach(() => {
  act(() => { dock?.close(); dock?.setWidth(undefined); dropAskDraft(); });
  cleanup();
  dock = null;
  askRenders = 0;
  hintRenders = 0;
});

describe('a dock drag does not draw the sections that only open the dock', () => {
  it('ten width commits draw neither an Ask the Agent section nor a hint again; a hint still opens the dock', () => {
    render(<><DockProbe /><Section /><Hint /></>);
    const ask0 = askRenders;
    const hint0 = hintRenders;
    act(() => dock!.open());
    for (let w = 0; w < 10; w++) act(() => dock!.setWidth(420 + w * 10));
    expect(askRenders).toBe(ask0);
    expect(hintRenders).toBe(hint0);
    act(() => dock!.close());
    act(() => hand!('Explain the notes of atlas'));
    expect(dock!.isOpen).toBe(true);
  });
});
