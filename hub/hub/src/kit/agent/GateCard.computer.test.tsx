// Vitest: the approval card names the computer its decision goes to when the host says which (the AI page's open chat,
// whatever computer the top bar shows): "Run a command on atlas?". No host (the Board, the dock, a Bot) or an empty name
// keeps the plain "Run a command?". The name is a heading, never a control: the decisions are the same three buttons.
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GateCard, GateComputer, type CardProps, type GateView } from './GateCard';
import strings from './Conversation.strings.en.json';
import slim from './slim/slim.strings.en.json';

const bash: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' }, offerSession: true };
const props = (o: Partial<CardProps> = {}): CardProps => ({ gate: bash, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const heading = () => screen.getByRole('heading', { level: 3 }).textContent;
const plain = `${strings['agent.act.bash']}?`;
const on = (computer: string) => slim['gate.what'].replace('{{what}}', strings['agent.act.bash']).replace('{{computer}}', computer);

describe('the approval heading names the chat\'s computer', () => {
  it('with a host naming one: "Run a command on <computer>?"', () => {
    render(<GateComputer.Provider value="cedar"><GateCard {...props()} /></GateComputer.Provider>);
    expect(heading()).toBe(on('cedar'));
    expect(heading()).not.toBe(plain);
  });
  it('no host (the Board, the dock, a Bot), or a host naming none: the plain heading', () => {
    const { unmount } = render(<GateCard {...props()} />);
    expect(heading()).toBe(plain);
    unmount();
    render(<GateComputer.Provider value=""><GateCard {...props()} /></GateComputer.Provider>);
    expect(heading()).toBe(plain);
  });
  it('a helper\'s call says whose call it is and still names the computer', () => {
    render(<GateComputer.Provider value="borealis"><GateCard {...props({ helper: { name: 'tests' } })} /></GateComputer.Provider>);
    expect(heading()).toBe(on('borealis'));
  });
});
