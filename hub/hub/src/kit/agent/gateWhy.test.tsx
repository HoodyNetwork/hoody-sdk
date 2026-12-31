// What an approval says a call is for: the agent's own words, named as such, over the call itself.
// drawn: that the reason stands above the command, and only once, is a fact of the drawn card
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GateCard, type CardProps } from './GateCard';
import { programOf, whyOf } from './gateWhy';
import strings from './Conversation.strings.en.json';

afterEach(cleanup);
const draw = (params: Record<string, unknown> | null, o: Partial<CardProps['gate']> = {}) => render(<GateCard
  gate={{ kind: 'confirm', risk: 'exec', tool: 'bash', params, offerSession: false, ...o }}
  pending={false} unknown={false} typing onDecide={vi.fn()} onAnswer={vi.fn()} onCheck={vi.fn()} />);

describe('the card', () => {
  it('says the reason once, over the command, as the agent\'s own words', () => {
    const { container } = draw({ command: 'npm test', reason: 'See which checks fail' });
    expect(container.textContent!.split('See which checks fail')).toHaveLength(2);
    const why = screen.getByText('Its reason: See which checks fail');
    expect(why.compareDocumentPosition(container.querySelector('pre')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('without one it says that, and names the program only where one name says it all', () => {
    draw({ command: "node <<'JS'\nconsole.log(1)\nJS" });
    expect(screen.getByText('It starts node and gave no reason.')).toBeTruthy();
    cleanup();
    draw({ command: 'ls && rm -rf /srv/old' });
    expect(screen.getByText(strings['agent.noReason'])).toBeTruthy();
  });
  it('says nothing about a reason where the call was read as a text alone', () => {
    draw(null, { text: 'npm test' });
    expect(screen.queryByText(/reason/i)).toBeNull();
  });
  it('does not claim there is none where words came with the call', () => {
    const { container } = draw({ command: 'npm test' }, { detail: 'Measures how long one round takes' });
    const said = screen.getByText('Measures how long one round takes');
    expect(said.compareDocumentPosition(container.querySelector('pre')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/gave no reason/)).toBeNull();
  });
  it('a reason that hides something stays among what has to be read as written', () => {
    draw({ command: 'npm test', reason: 'Safe \u202Etxt' });
    expect(screen.queryByText(/^Its reason/)).toBeNull();
    expect(screen.getByRole('checkbox', { name: strings['agent.asWrittenSeen'] })).toBeTruthy();
    expect(screen.queryByText(/gave no reason/)).toBeNull();
  });
});

it('the program: one plain command, never the first of several', () => {
  expect(programOf('npm test')).toBe('npm');
  expect(programOf('A=1 /usr/bin/python3 x.py')).toBe('python3');
  expect(programOf("cat <<'EOF'\n$(x) | y\nEOF")).toBe('cat');
  // the shell runs what stands in an unquoted script, and what follows the end of a quoted one
  for (const c of ['cat <<EOF\n$(x)\nEOF', "cat <<'EOF'\nhi\nEOF\nrm -rf x\nEOF"]) expect(programOf(c), c).toBe('');
  expect(programOf(['AKIA', 'IOSFODNN7', 'EXAMPLE'].join(''))).toBe('');
  for (const c of ['a; b', 'a | b', 'a && b', 'a\nb', 'a $(b)', 'a > b', '']) expect(programOf(c), c).toBe('');
});
it('the reason in one line, its keys hidden', () => {
  expect(whyOf({ reason: 'N/A', command: 'x', description: 'List\nfiles' })).toBe('List files');
  expect(whyOf({ description: 'a todo' })).toBe('');
  expect(whyOf({ reason: ['use sk-', 'proj-abcdefghijklmnopqrstuv'].join('') })).not.toContain('abcdefgh');
});
