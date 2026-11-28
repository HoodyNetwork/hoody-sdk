// Vitest: IntroPanel's states. The text column is always there; the stage is a picture that shows the map alone
// without a computer, the card without a pin when the computer has no place, and the pin with its wires otherwise.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IntroPanel, type IntroPanelComputer } from './IntroPanel';
import { phraseLines } from './IntroPanel.pure';
import { worldPath } from './worldDots';

const LEAD = 'Your own computers in the cloud, each with an AI agent. Reach them from anywhere.';
const computer: IntroPanelComputer = {
  name: 'atlas',
  state: <span>Running</span>,
  tiles: [
    { icon: 'agent', label: 'Agent' },
    { icon: 'terminal', label: 'Terminal' },
    { icon: 'display', label: 'Desktop' },
    { icon: 'files', label: 'Files' },
    { icon: 'browser', label: 'Browser' },
  ],
  place: { x: 78.8, y: 57.1 },
};

function draw(c?: IntroPanelComputer) {
  const view = render(
    <IntroPanel labelId="intro-lead" eyebrow="What is Hoody?" lead={LEAD} actions={<button type="button">Open</button>} hide={<button type="button">Hide</button>} computer={c} ways={['terminal', 'display', 'agent']} />,
  );
  const stage = view.container.querySelector('[data-intro-stage]') as HTMLElement;
  return { ...view, stage, pins: stage.querySelectorAll('circle'), paths: stage.querySelectorAll('svg[preserveAspectRatio] > path') };
}

describe('phraseLines', () => {
  it('cuts the line after each comma and full stop', () => {
    expect(phraseLines(LEAD)).toEqual(['Your own computers in the cloud,', 'each with an AI agent.', 'Reach them from anywhere.']);
  });

  it('a line with no such mark is one phrase; an empty line is none', () => {
    expect(phraseLines('Hello there')).toEqual(['Hello there']);
    expect(phraseLines('   ')).toEqual([]);
    // A mark inside a word (a version, a number) does not break.
    expect(phraseLines('Version 1.5 is out')).toEqual(['Version 1.5 is out']);
  });
});

describe('worldPath', () => {
  it('is a few thousand squares and stays small', () => {
    const d = worldPath();
    expect(d.match(/M/g)!.length).toBeGreaterThan(1500);
    expect(d.match(/M/g)!.length).toBeLessThan(2600);
  });
});

describe('IntroPanel', () => {
  it('names itself by its line, read as one text, with the eyebrow, the actions and Hide', () => {
    const { container } = draw(computer);
    const panel = container.querySelector('[aria-labelledby="intro-lead"]') as HTMLElement;
    expect(panel).toBeTruthy();
    expect(screen.getByText(LEAD).id).toBe('intro-lead');
    expect(screen.getByText('What is Hoody?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
  });

  it('no computer: the map alone, no card, no pin, no way in', () => {
    const { stage, pins, paths } = draw(undefined);
    expect(paths.length).toBe(2); // the world, twice (it turns without a seam)
    expect(pins.length).toBe(0);
    expect(stage.textContent).toBe('');
  });

  it('a computer with a place: its card with the name, the state word and the tiles, the pin and three wires', () => {
    const { stage, pins, paths } = draw(computer);
    expect(stage.textContent).toContain('atlas');
    expect(stage.textContent).toContain('Running');
    expect(['Agent', 'Terminal', 'Desktop', 'Files', 'Browser'].every((name) => stage.textContent!.includes(name))).toBe(true);
    expect(pins.length).toBe(2); // the dot and its halo
    expect(paths.length).toBe(2 + 3 + 1); // the world twice, three wires, the card's line
  });

  it('the pin stays at one spot and the world turns under it: two places differ in the map offset and the pin height only', () => {
    const sg = draw(computer);
    const sgShift = sg.paths[1]!.getAttribute('transform');
    const sgPin = [sg.pins[1]!.getAttribute('cx'), sg.pins[1]!.getAttribute('cy')];
    sg.unmount();
    const us = draw({ ...computer, place: { x: 28.5, y: 31.5 } });
    expect(us.pins[1]!.getAttribute('cx')).toBe(sgPin[0]);
    expect(us.pins[1]!.getAttribute('cy')).not.toBe(sgPin[1]);
    expect(us.paths[1]!.getAttribute('transform')).not.toBe(sgShift);
  });

  it('a computer with no place: the card is shown, with no pin and no wire', () => {
    const { stage, pins, paths } = draw({ ...computer, place: undefined });
    expect(stage.textContent).toContain('atlas');
    expect(pins.length).toBe(0);
    expect(paths.length).toBe(2);
  });

  it('Tab order is the actions, then Hide (Hide sits after the actions in the text column, drawn at the top end corner)', () => {
    draw(computer);
    const open = screen.getByRole('button', { name: 'Open' });
    const hide = screen.getByRole('button', { name: 'Hide' });
    expect(open.compareDocumentPosition(hide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the land is a layer of its own (it fades at the edges); the pin, its halo and the wires are drawn over it', () => {
    const { stage } = draw(computer);
    const land = stage.querySelector('[data-intro-land]')!;
    expect(land.querySelectorAll('path')).toHaveLength(2);
    expect(land.querySelector('circle')).toBeNull();
    expect(stage.querySelectorAll('[data-intro-pin]')).toHaveLength(1);
    expect(stage.querySelectorAll('[data-intro-halo]')).toHaveLength(1);
    expect(stage.querySelectorAll('[data-intro-mini]')).toHaveLength(1);
    expect([...stage.querySelectorAll('[data-intro-way]')].map((el) => el.getAttribute('data-intro-way'))).toEqual(['terminal', 'display', 'agent']);
  });

  it('the stage is a picture: nothing in it can be focused or pressed', () => {
    const { stage } = draw(computer);
    expect(stage.querySelector('a, button, [tabindex]')).toBeNull();
  });
});

describe('IntroPanel: the call on the map side', () => {
  const drawCall = (c?: IntroPanelComputer) =>
    render(
      <IntroPanel
        labelId="intro-lead"
        eyebrow="What is Hoody?"
        lead={LEAD}
        actions={<button type="button">Open</button>}
        hide={<button type="button">Hide</button>}
        computer={c}
        calloutLine="Open-source SDK and CLI"
        calloutAction={<a href="https://example.test/repo">Star on GitHub</a>}
      />,
    );

  it('without a computer: a group named by its caption, outside the picture, with its button after Hide', () => {
    const { container } = drawCall();
    const call = screen.getByRole('group', { name: 'Open-source SDK and CLI' });
    expect(call.closest('[aria-hidden="true"]')).toBeNull();
    const star = screen.getByRole('link', { name: 'Star on GitHub' });
    expect(call.contains(star)).toBe(true);
    // After the first actions and Hide in the document, so Tab reaches it after them.
    const hide = screen.getByRole('button', { name: 'Hide' });
    expect(hide.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('[data-intro-callout]').length).toBe(1);
  });

  it('with a computer on the map the call is not drawn: the card has that place', () => {
    const { container } = drawCall(computer);
    expect(container.querySelector('[data-intro-callout]')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Star on GitHub' })).toBeNull();
  });

  it('without a button the caption alone is not drawn', () => {
    const { container } = render(
      <IntroPanel labelId="intro-lead" eyebrow="What is Hoody?" lead={LEAD} actions={<button type="button">Open</button>} hide={<button type="button">Hide</button>} calloutLine="Open-source SDK and CLI" />,
    );
    expect(container.querySelector('[data-intro-callout]')).toBeNull();
  });
});
