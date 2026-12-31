// A second stopped computer picked while the first one's Start is not answered yet: its own Start works at once, and each computer keeps
// its own word on what became of its start. And the band's icon for a wait is the hourglass, as everywhere else in the Hub.
import { render, screen, userEvent, waitFor } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, fixtureWorld, reply } from '@core';
import { Icon } from '@kit';
import { beforeEach, expect, it } from 'vitest';
import { ComputerNotice } from './ComputerBand';
import conv from './Conversation.strings.en.json';
import { useStoppedHere } from './stoppedHere';

const atlas = fixtureWorld.computer('atlas');
const cedar = fixtureWorld.computer('cedar');
const READ = { error: { code: 'COMPUTER_STOPPED' }, reading: false, refetch: () => undefined };
const word = (key: keyof typeof conv, computer: string) => conv[key].replaceAll('{{computer}}', computer);
let sent: string[];

function Here({ c }: { c: { id: string; name: string } }) {
  const state = useStoppedHere(c.id, c.name, `${c.name}.${c.id.slice(-4)}`, READ);
  return state && <ComputerNotice state={state} />;
}
beforeEach(() => {
  sent = [];
  bootFixtureCore({ rules: [reply(computerLifecycleRoute, (r) => {
    sent.push(r.path.includes(atlas.id) ? 'atlas' : 'cedar');
    // atlas answers late, and refuses; cedar starts.
    return r.path.includes(atlas.id) ? { status: 409, body: { error: 'INVALID_STATE' }, delayMs: 600 } : answers.ok({ status: 'success', data: {} });
  })] });
});

it('its Start is sent at once, and the first one\'s late answer changes nothing there', async () => {
  const at = render(<Here c={atlas} />);
  await userEvent.click(screen.getByRole('button', { name: word('conv.at.start', 'atlas') }));
  at.rerender(<Here c={cedar} />);
  await userEvent.click(screen.getByRole('button', { name: word('conv.at.start', 'cedar') }));
  expect(await screen.findByText(word('conv.at.starting', 'cedar'))).toBeInTheDocument();
  expect(sent).toEqual(['atlas', 'cedar']);
  await new Promise((r) => { setTimeout(r, 800); });
  expect(screen.getByText(word('conv.at.starting', 'cedar'))).toBeInTheDocument();
  at.rerender(<Here c={atlas} />);
  await waitFor(() => expect(screen.getByText(word('conv.at.startFailed', 'atlas'))).toBeInTheDocument());
  expect(sent).toEqual(['atlas', 'cedar']);
});

it.each([
  { k: 'finding' }, { k: 'starting', computer: 'atlas', handle: 'atlas.tlas' }, { k: 'provisioning', computer: 'atlas', handle: 'atlas.tlas' },
] as const)('a wait ($k) has the hourglass', (state) => {
  // The notice's own mark (its buttons have theirs) is the kit's hourglass, whatever it is drawn like.
  const hourglass = render(<Icon name="hourglass" size="sm" />).container.querySelector('svg')!.innerHTML;
  expect(hourglass).not.toBe('');
  const { container } = render(<ComputerNotice state={state} />);
  expect([...container.querySelectorAll('[data-notice] > svg')].map((x) => x.innerHTML)).toEqual([hourglass]);
});
