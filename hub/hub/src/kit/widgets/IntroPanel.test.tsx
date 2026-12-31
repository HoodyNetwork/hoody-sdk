// Vitest: IntroPanel's states. The words, their actions and Hide are always there; beside them one drawing of the kit, a
// picture and nothing else; and a quiet call where the page gives one.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { artComputerReady } from '../drawings/art/computerReady';
import { artHoody } from '../drawings/art/hoody';
import { IntroPanel, type IntroPanelProps } from './IntroPanel';
import { phraseLines } from './IntroPanel.pure';
import { worldPath } from './worldDots';

const LEAD = 'Your own computers in the cloud, each with an AI agent. Reach them from anywhere.';

const draw = (over: Partial<IntroPanelProps> = {}) =>
  render(<IntroPanel labelId="intro-lead" eyebrow="What is Hoody?" lead={LEAD} actions={<button type="button">Open</button>} hide={<button type="button">Hide</button>} art={artHoody} {...over} />).container;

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
    const container = draw();
    const panel = container.querySelector('[aria-labelledby="intro-lead"]') as HTMLElement;
    expect(panel).toBeTruthy();
    expect(screen.getByText(LEAD).id).toBe('intro-lead');
    expect(screen.getByText('What is Hoody?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
  });

  for (const [name, art] of [['what Hoody is', artHoody], ['a computer that is ready', artComputerReady]] as const) {
    it(`the drawing (${name}): one picture of the kit, whole, without a word, a line or anything to press`, () => {
      const pictures = draw({ art }).querySelectorAll('[aria-hidden="true"][data-intro-picture]');
      expect(pictures).toHaveLength(1);
      expect(pictures[0]!.querySelectorAll('svg, img')).toHaveLength(1);
      expect(pictures[0]!.querySelector('[data-drawing]')).not.toBeNull();
      expect(pictures[0]!.textContent).toBe('');
      expect(pictures[0]!.querySelector('a, button, [tabindex], line, circle, [stroke-dasharray]')).toBeNull();
    });
  }

  it('Tab order is the actions, then Hide (Hide sits after the actions in the text column, drawn at the top end corner)', () => {
    draw();
    const open = screen.getByRole('button', { name: 'Open' });
    const hide = screen.getByRole('button', { name: 'Hide' });
    expect(open.compareDocumentPosition(hide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('IntroPanel: the quiet call', () => {
  it('a group named by its caption, outside the picture, with its button after Hide', () => {
    const container = draw({ calloutLine: 'Open-source SDK and CLI', calloutAction: <a href="https://example.test/repo">Star on GitHub</a> });
    const call = screen.getByRole('group', { name: 'Open-source SDK and CLI' });
    expect(call.closest('[aria-hidden="true"]')).toBeNull();
    const star = screen.getByRole('link', { name: 'Star on GitHub' });
    expect(call.contains(star)).toBe(true);
    // After the first actions and Hide in the document, so Tab reaches it after them.
    const hide = screen.getByRole('button', { name: 'Hide' });
    expect(hide.compareDocumentPosition(star) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('[data-intro-callout]').length).toBe(1);
  });

  it('the button without its caption, or the caption without its button, is not drawn', () => {
    expect(draw({ calloutLine: 'Open-source SDK and CLI' }).querySelector('[data-intro-callout]')).toBeNull();
    expect(draw({ calloutAction: <a href="https://example.test/repo">Star on GitHub</a> }).querySelector('[data-intro-callout]')).toBeNull();
  });
});
