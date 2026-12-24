// Vitest: the open step of a Track closes again. Its head is a button (aria-expanded) in the heading; pressing it folds the
// step to its row, which takes the focus, and the same row opens it again. A track that owns `open` is asked through
// `onClose` and decides; without `onClose` the head stays a plain heading (a wizard's open step is its flow's).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Track, TrackStep } from './Track';

const steps = () => [
  <TrackStep key="a" id="a" state="done" name="Connect" result="Done" why="It reads the token." />,
  <TrackStep key="b" id="b" state="now" name="Let it read groups" why="Telegram hides group messages." />,
  <TrackStep key="c" id="c" state="later" name="Pick a home" why="Where it posts." />,
];
const head = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

describe('Track: the open step closes again', () => {
  it('its head is a button with aria-expanded true; every closed row says false', () => {
    render(<Track label="Setup">{steps()}</Track>);
    expect(head('Let it read groups')).toHaveAttribute('aria-expanded', 'true');
    expect(head('Connect')).toHaveAttribute('aria-expanded', 'false');
    expect(head('Pick a home')).toHaveAttribute('aria-expanded', 'false');
  });

  it('pressing the head folds the step, nothing is open, and the focus is on the step\'s row', async () => {
    render(<Track label="Setup">{steps()}</Track>);
    await userEvent.click(head('Let it read groups'));
    expect(screen.queryByText('Telegram hides group messages.')).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
    const row = head('Let it read groups');
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(row).toHaveFocus();
  });

  it('Enter on the head closes it, and Enter on the row opens it again (one open at most)', async () => {
    render(<Track label="Setup">{steps()}</Track>);
    head('Let it read groups').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('region')).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(screen.getByText('Telegram hides group messages.')).toBeInTheDocument();
  });

  it('a page that owns `open` is asked through onClose and keeps the step open until it says otherwise', async () => {
    const onClose = vi.fn();
    render(<Track label="Setup" open="b" onClose={onClose}>{steps()}</Track>);
    await userEvent.click(head('Let it read groups'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Telegram hides group messages.')).toBeInTheDocument();
  });

  it('a page that owns `open` and gives no onClose keeps a plain heading: no head button', () => {
    render(<Track label="Setup" open="b">{steps()}</Track>);
    expect(screen.getByRole('heading', { name: /Let it read groups/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Let it read groups/ })).toBeNull();
  });

  it('opening still tells the page: onOpen gets the id', async () => {
    const onOpen = vi.fn();
    render(<Track label="Setup" onOpen={onOpen}>{steps()}</Track>);
    await userEvent.click(head('Pick a home'));
    expect(onOpen).toHaveBeenCalledWith('c');
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });

  it('flat: no head is a button, every row stays as it was', () => {
    render(<Track label="Setup" flat defaultOpen="b">{steps()}</Track>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('across: nothing opens or closes, the step to do is the current one, and its main button comes first', () => {
    render(
      <Track label="Start" across>
        {steps().filter((x) => x.key !== 'b')}
        <TrackStep id="d" state="now" name="Open it" foot={{ primary: <button type="button">Open</button>, secondary: <button type="button">Terminal</button> }} />
      </Track>,
    );
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByText('It reads the token.')).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Open', 'Terminal']);
    expect(screen.getAllByRole('listitem').map((li) => li.getAttribute('aria-current'))).toEqual([null, null, 'step']);
  });

  it('a step with nothing to hide has no head button', () => {
    render(<Track label="Setup" defaultOpen="x"><TrackStep id="x" state="now" name="Bare" /></Track>);
    expect(screen.queryByRole('button', { name: /Bare/ })).toBeNull();
  });
});
