import { expect, it } from 'vitest';
import { lookOf, tableRows, tabType } from './fileLook.pure';

it('a name says how a file is shown; one without a known ending is text', () => {
  expect(['a.PNG', 'a.md', 'a.csv', 'a.html', 'a.svg', 'a.mp3', 'a.webm', 'a.pdf', 'a.zip', 'a.ts', 'Makefile'].map(lookOf))
    .toEqual(['picture', 'markdown', 'table', 'web', 'web', 'sound', 'film', 'pdf', 'sealed', 'text', 'text']);
});

it('nothing that could run as a page of the Hub gets a tab made from its bytes', () => {
  expect(['a.html', 'a.HTM', 'a.xhtml', 'a.svg', 'a.zip'].map(tabType)).toEqual(['', '', '', '', '']);
  expect(['a.pdf', 'a.png', 'a.js', 'a.html.txt'].map(tabType)).toEqual(['application/pdf', 'image/png', 'text/plain;charset=utf-8', 'text/plain;charset=utf-8']);
});

it('a table keeps commas, quotes and line breaks inside quotes, and drops empty lines', () => {
  expect(tableRows('a,b\r\n"x, y","say ""hi""\nnow"\n\n1,', ',')).toEqual([['a', 'b'], ['x, y', 'say "hi"\nnow'], ['1', '']]);
  expect(tableRows('a\tb', '\t')).toEqual([['a', 'b']]);
});
