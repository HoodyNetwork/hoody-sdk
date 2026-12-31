// The open thing in a sent message: its label with what is selected, and messages a Retry joined, each with its own thing.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { SentText } from './agent/SentMessage';
import { sentCopy, sentLine } from './agent/SentMessage.pure';
import { ASK_LABEL_MAX, agentStartText, askOwnWords, parseAskMessage, splitAskMessages } from './ask.pure';
import { aboutContext, aboutIds, aboutIn, aboutLabel } from './askAbout.pure';

afterEach(cleanup);
const sent = (words: string, id: string, title: string, part?: string) => agentStartText(words, aboutContext(id, [`note “${title}”`, 'Read it:\n\n  \nhoody notes get'], part), { contextLabel: aboutLabel(title, part) })!;
const first = sent('Check prices', 'c~a', 'Pricing', 'selected text');
const second = sent('Check dates', 'c~b', 'Roadmap');
const both = `${first}\n\n${second}`;

it('a long title is cut, never what is selected', () => {
  const label = aboutLabel('x'.repeat(300), 'selected text');
  expect([...label]).toHaveLength(ASK_LABEL_MAX);
  expect(label.endsWith('… · selected text')).toBe(true);
  expect(aboutLabel('Pricing')).toBe('Pricing');
});

it('a chat is about the thing, not about what was selected in it', () => {
  expect(aboutIn([first])).toEqual({ id: 'c~a', title: 'Pricing' });
  expect(aboutIn(['Hello', second])).toEqual({ id: 'c~b', title: 'Roadmap' });
});

it('joined messages keep each thing with its own words', () => {
  expect(splitAskMessages(both)).toEqual([first, second]);
  expect(aboutIds(both)).toEqual(['c~a', 'c~b']);
  expect(askOwnWords(both)).toBe('Check prices\n\nCheck dates');
  expect(sentCopy(`${both}\n\nCompare`, ['a.txt'])).toBe('Check prices\n\nCheck dates\n\nCompare\na.txt');
  expect(sentLine(both)).toBe('Check prices\n\nCheck dates');
  expect(aboutIds('Open item ID: typed by hand')).toEqual([]);
});

it('any other context goes to the end of the text, blank lines and all', () => {
  const other = agentStartText('Explain', 'one\n\ntwo', { contextLabel: 'Details' })!;
  expect(splitAskMessages(other)).toEqual([other]);
  expect(aboutIds(`${other}\n\n${both}`), 'what follows it still names its things').toEqual(['c~a', 'c~b']);
});

it('a name with invisible marks makes no blank line in the context', () => {
  const odd = agentStartText('Check', aboutContext('c~d', ['computer “a\n\u2060\nb”', 'last line']))!;
  expect(splitAskMessages(odd)).toEqual([odd]);
  expect(parseAskMessage(odd).context).toContain('last line');
});

it('shows both requests, each over its own closed fold', () => {
  const { container } = render(<SentText text={both} />);
  expect(screen.getByRole('button', { name: /Context sent: Pricing · selected text/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Context sent: Roadmap/ })).toBeInTheDocument();
  expect([...container.querySelectorAll('pre')].map((el) => el.textContent)).toEqual([parseAskMessage(first).context, parseAskMessage(second).context]);
});
