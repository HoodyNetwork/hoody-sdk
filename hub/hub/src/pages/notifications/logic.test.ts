// Vitest: the notifications page's pure rules (links and bold, paragraphs and list lines, what a fresh list proves). The alert rules are tested in core/alerts.test.ts.
import { describe, expect, it } from 'vitest';
import { markAllProves, markReadProves, noticeBlocks, noticeLead, noticePlainText, noticeSegments, readAllShown } from './logic';
import { noticeTextLink } from '@core';

// The parser's own cases read with a rule that opens every address: what is a link is the last describe's subject.
const ANY = (url: string): string => new URL(url).href;

// The notice rule: the cases below define the expected text.
type Seg = { text: string; href?: string; bold?: boolean };
const CASES: Array<[string, Seg[]]> = [
  ['plain text', [{ text: 'plain text' }]],
  ['a **big** sale', [{ text: 'a ' }, { text: 'big', bold: true }, { text: ' sale' }]],
  ['**a** and **b**', [{ text: 'a', bold: true }, { text: ' and ' }, { text: 'b', bold: true }]],
  ['see https://hoody.com/x. ok', [{ text: 'see ' }, { text: 'https://hoody.com/x', href: 'https://hoody.com/x' }, { text: '. ok' }]],
  ['**https://hoody.com/deal**', [{ text: 'https://hoody.com/deal', href: 'https://hoody.com/deal', bold: true }]],
  ['**go to https://hoody.com now**', [{ text: 'go to ', bold: true }, { text: 'https://hoody.com', href: 'https://hoody.com/', bold: true }, { text: ' now', bold: true }]],
  ['http://x.example and javascript:alert(1)', [{ text: 'http://x.example and javascript:alert(1)' }]],
  ['2 ** 3 and a ** b', [{ text: '2 ** 3 and a ** b' }]],
  ['**unclosed', [{ text: '**unclosed' }]],
  ['****', [{ text: '****' }]],
  ['**one\n\ntwo**', [{ text: '**one\n\ntwo**' }]],
  ['**line one\nline two**', [{ text: 'line one\nline two', bold: true }]],
  ['https://a.example/x**y**z', [{ text: 'https://a.example/x**y**z', href: 'https://a.example/x**y**z' }]],
  ['(see https://a.example/(b))', [{ text: '(see ' }, { text: 'https://a.example/(b)', href: 'https://a.example/(b)' }, { text: ')' }]],
  ['<b>not html</b>', [{ text: '<b>not html</b>' }]],
  ['**one\r\n\r\ntwo**', [{ text: '**one\n\ntwo**' }]],
  ['**line one\r\nline two**', [{ text: 'line one\nline two', bold: true }]],
  ['***x***', [{ text: '*x', bold: true }, { text: '*' }]],
  ['**a **b**', [{ text: 'a **b', bold: true }]],
  ['http://https://evil.example and x:https://evil.example', [{ text: 'http://https://evil.example and x:https://evil.example' }]],
  ['http://u@https://evil.example and http://a.example/?u=https://evil.example', [{ text: 'http://u@https://evil.example and http://a.example/?u=https://evil.example' }]],
  ['http://a.example https://b.example', [{ text: 'http://a.example ' }, { text: 'https://b.example', href: 'https://b.example/' }]],
  ['"https://a.example","https://b.example"', [{ text: '"' }, { text: 'https://a.example', href: 'https://a.example/' }, { text: '","' }, { text: 'https://b.example', href: 'https://b.example/' }, { text: '"' }]],
  ['**a**\n \n**b**', [{ text: 'a', bold: true }, { text: '\n \n' }, { text: 'b', bold: true }]],
];

describe('noticeSegments', () => {
  it.each(CASES)('%j', (input, want) => {
    expect(noticeSegments(input, ANY)).toEqual(want);
  });

  it('joins to the input without the paired markers', () => {
    expect(noticePlainText('a **big** sale at https://hoody.com')).toBe('a big sale at https://hoody.com');
    expect(noticePlainText('2 ** 3')).toBe('2 ** 3');
  });

  it('stays linear on a long message full of markers that never close', () => {
    const text = '**a '.repeat(150_000);
    const t0 = performance.now();
    expect(noticePlainText(text)).toBe(text);
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('stays fast on many bold pairs split by blank lines', () => {
    const text = '**a**\n\n'.repeat(100_000);
    const t0 = performance.now();
    expect(noticeSegments(text, ANY).filter((x) => x.bold)).toHaveLength(100_000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('stays linear on a URL followed by a long run of closing brackets', () => {
    const text = 'https://a.example/' + ')'.repeat(100_000);
    const t0 = performance.now();
    expect(noticeSegments(text, ANY)).toEqual([{ text: 'https://a.example/', href: 'https://a.example/' }, { text: ')'.repeat(100_000) }]);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

// Each box is its own read and stamps its pages (data.ts boxRead): answers[0] the unread box, answers[1] the archive.
const row = (id: string, read: boolean) => ({ id, title: id, message: '', severity: 'INFO' as const, at: null, read });
const page = (rows: ReturnType<typeof row>[], total = rows.length, box: 'unread' | 'archive' = 'unread') => ({ box, rows, total });
const arch = (rows: ReturnType<typeof row>[]) => page(rows, rows.length, 'archive');

describe('noticeBlocks: paragraphs and list lines', () => {
  const texts = (text: string) =>
    noticeBlocks(text, ANY).map((b) => (b.kind === 'text' ? b.segments.map((x) => x.text).join('') : b.items.map((i) => i.map((x) => x.text).join(''))));

  it('a message of one paragraph is one block, its line breaks kept', () => {
    expect(texts('plain text')).toEqual(['plain text']);
    expect(texts('one\ntwo')).toEqual(['one\ntwo']);
    expect(noticeBlocks('', ANY)).toEqual([]);
    expect(noticeBlocks('  \n\n ', ANY)).toEqual([]);
  });
  it('a blank line parts paragraphs; lines that each start with "- " are one list', () => {
    expect(texts('First.\n\nSecond.')).toEqual(['First.', 'Second.']);
    expect(texts('What is new:\n- one\n- two\n\nThanks.')).toEqual(['What is new:', ['one', 'two'], 'Thanks.']);
    expect(texts('- one\r\n- two')).toEqual([['one', 'two']]);
    expect(texts('- one\n\n- two')).toEqual([['one'], ['two']]);
  });
  it('only "- " and a word start a list line: a dash alone, a minus or a number stay text', () => {
    expect(texts('-\n-5 degrees\n-  \n1. one\n* two')).toEqual(['-\n-5 degrees\n-  \n1. one\n* two']);
  });
  it('bold and links are read inside each block, never across two', () => {
    const blocks = noticeBlocks('**New**: see https://hoody.com/x.\n- **fast** start\n- **open\n\nclosed** here', ANY);
    expect(blocks[0]).toEqual({ kind: 'text', segments: [{ text: 'New', bold: true }, { text: ': see ' }, { text: 'https://hoody.com/x', href: 'https://hoody.com/x' }, { text: '.' }] });
    expect(blocks[1]).toEqual({ kind: 'list', items: [[{ text: 'fast', bold: true }, { text: ' start' }], [{ text: '**open' }]] });
    expect(blocks[2]).toEqual({ kind: 'text', segments: [{ text: 'closed** here' }] });
  });
  it('stays linear on a long message of short lines', () => {
    const t0 = performance.now();
    expect(noticeBlocks('- a\n\nb\n'.repeat(20_000), ANY)).toHaveLength(40_000);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe('a link written in a notice goes by the rule of a notice\'s own link', () => {
  const hrefs = (text: string) => noticeSegments(text, noticeTextLink).filter((x) => x.href).map((x) => x.href);
  const words = (text: string) => noticeSegments(text, noticeTextLink).map((x) => x.text).join('');

  it('the platform\'s own pages and the public SDK repository are links', () => {
    expect(hrefs('See https://hoody.com/pricing and https://docs.hoody.com/guide.')).toEqual(['https://hoody.com/pricing', 'https://docs.hoody.com/guide']);
    expect(hrefs('Notes: https://github.com/HoodyNetwork/hoody-sdk/releases')).toEqual(['https://github.com/HoodyNetwork/hoody-sdk/releases']);
  });

  it.each([
    'https://example.org/guide',
    'https://hoody.com.evil.example/x',
    'https://evil.example/hoody.com',
    'https://evil.example/?next=https://hoody.com',
    'https://hoody.com@evil.example/x',
    'https://docs.hoody.com.evil.example',
    'https://xdocs.hoody.com/x',
    'https://hoody.com:8443/x',
    'https://user:pw@hoody.com/x',
    'https://github.com/HoodyNetwork/hoody-sdk-evil',
    'https://github.com/hoodynetwork/hoody-sdk',
    'https://github.com/HoodyNetwork/hoody-sdk/../other',
    'https://github.com/HoodyNetwork/hoody-sdk.git',
    'https://github.com/other/repo',
    'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/x',
  ])('%s stays plain text, as written', (url) => {
    expect(hrefs(`Open ${url} now`)).toEqual([]);
    expect(words(`Open ${url} now`)).toBe(`Open ${url} now`);
    // In a list line and in bold too.
    expect(noticeBlocks(`- **${url}**`, noticeTextLink)).toEqual([{ kind: 'list', items: [[{ text: url, bold: true }]] }]);
  });

  it("Hoody's official pages are links: in prose, in bold, in brackets and in list lines, a sentence's end left out", () => {
    expect(hrefs('Follow https://x.com/Hoody_AI, join https://t.me/hoody/5 and star https://github.com/HoodyNetwork.')).toEqual([
      'https://x.com/Hoody_AI', 'https://t.me/hoody/5', 'https://github.com/HoodyNetwork',
    ]);
    expect(noticeSegments('**https://x.com/Hoody_AI**', noticeTextLink)).toEqual([{ text: 'https://x.com/Hoody_AI', href: 'https://x.com/Hoody_AI', bold: true }]);
    expect(noticeSegments('Our chat (https://t.me/hoody).', noticeTextLink)).toEqual([
      { text: 'Our chat (' }, { text: 'https://t.me/hoody', href: 'https://t.me/hoody' }, { text: ').' },
    ]);
    expect(noticeBlocks('- X: https://x.com/Hoody_AI\n- Telegram: https://t.me/hoody', noticeTextLink)).toEqual([
      { kind: 'list', items: [[{ text: 'X: ' }, { text: 'https://x.com/Hoody_AI', href: 'https://x.com/Hoody_AI' }], [{ text: 'Telegram: ' }, { text: 'https://t.me/hoody', href: 'https://t.me/hoody' }]] },
    ]);
  });

  it.each([
    'https://x.com/someoneelse',
    'https://twitter.com/Hoody_AI',
    'https://t.me/s/hoody',
    'https://x.com/Hoody_AI?s=1',
    'https://x.com/Hoody_AI/status/1',
    'https://t.me/hoody/0',
    'https://github.com/HoodyNetwork/other-repo',
  ])('%s (not an official page as listed) stays plain text', (url) => {
    expect(hrefs(`Follow ${url} now`)).toEqual([]);
    expect(words(`Follow ${url} now`)).toBe(`Follow ${url} now`);
  });

  it('no part of a longer address is a link', () => {
    for (const text of ['https://evil.example/https://x.com/Hoody_AI', 'https://x.com/Hoody_AIs', 'http://x.com/Hoody_AI', 'xhttps://x.com/Hoody_AI']) {
      expect(hrefs(text), text).toEqual([]);
    }
  });

  it('an address that is not a link is still found: a ** inside it is no bold marker', () => {
    expect(noticeSegments('https://a.example/x**y**z', noticeTextLink)).toEqual([{ text: 'https://a.example/x**y**z' }]);
  });
});

describe('noticeLead: what a feed row says', () => {
  it('the first paragraph as one plain line, without its marks', () => {
    expect(noticeLead('Version **1.0.2** is out.\n\n- faster start\n- new commands')).toBe('Version 1.0.2 is out.');
    expect(noticeLead('one\n  two')).toBe('one two');
    expect(noticeLead('see https://hoody.com/x now')).toBe('see https://hoody.com/x now');
  });
  it('a message that opens with a list gives its first line; an empty one gives nothing', () => {
    expect(noticeLead('- first\n- second')).toBe('first');
    expect(noticeLead('')).toBe('');
    expect(noticeLead('\n\n')).toBe('');
  });
});

describe('what a fresh list proves about a mark-read', () => {
  it('proves it by the notice reading read, or by a whole unread box without it', () => {
    expect(markReadProves({ id: 'a' }, [[], [arch([row('a', true)])]])).toBe('applied');
    expect(markReadProves({ id: 'a' }, [[page([row('b', false)])]])).toBe('applied');
    // The last unread one: an empty, whole unread box.
    expect(markReadProves({ id: 'a' }, [[page([])]])).toBe('applied');
    expect(markReadProves({ id: 'a' }, [[page([])], [arch([row('b', true)])]])).toBe('applied');
  });
  it('proves nothing while the notice still reads unread, or the unread box is cut short or unknown', () => {
    expect(markReadProves({ id: 'a' }, [[page([row('a', false)])]])).toBeUndefined();
    expect(markReadProves({ id: 'a' }, [[page([row('b', false)], 140)]])).toBeUndefined();
    expect(markReadProves({ id: 'a' }, [[], [arch([row('b', true)])]])).toBeUndefined();
    expect(markReadProves({ id: 'a' }, [[]])).toBeUndefined();
    expect(markReadProves(undefined, [[page([])]])).toBeUndefined();
  });
  it('an empty archive never stands in for the unread box, and an unreadable unread answer is unknown', () => {
    // An empty archive is not the unread box, even when it is the only page that could be read.
    expect(markReadProves({ id: 'a' }, [[], [arch([])]])).toBeUndefined();
    expect(markReadProves({ id: 'a' }, [[undefined], [arch([])]])).toBeUndefined();
    expect(markReadProves({ id: 'a' }, [[undefined, page([])]])).toBeUndefined();
    // A page stamped as the archive among the unread answers is not the unread box.
    expect(markReadProves({ id: 'a' }, [[arch([])]])).toBeUndefined();
  });
});

describe('what a fresh list proves about Mark all read', () => {
  it('judges the notices unread at the press: none of them still unread in a whole unread box', () => {
    const at = { ids: ['a', 'b'] };
    // A notice that came after the press does not hold it.
    expect(markAllProves(at, [[page([row('c', false)])]])).toBe('applied');
    expect(markAllProves(at, [[page([])]])).toBe('applied');
    // One of them still reads unread, or the box is cut short: nothing proved.
    expect(markAllProves(at, [[page([row('c', false), row('b', false)])]])).toBeUndefined();
    expect(markAllProves(at, [[page([row('c', false)], 140)]])).toBeUndefined();
    expect(markAllProves(at, [[arch([row('a', true)])]])).toBeUndefined();
    expect(markAllProves(at, [[]])).toBeUndefined();
  });
  it('without a list at the press, proves it only by an empty unread box', () => {
    expect(markAllProves(undefined, [[page([])]])).toBe('applied');
    expect(markAllProves(undefined, [[page([row('b', false)])]])).toBeUndefined();
    expect(markAllProves(undefined, [[arch([])]])).toBeUndefined();
    expect(markAllProves(undefined, [[undefined]])).toBeUndefined();
    expect(markAllProves(undefined, [[]])).toBeUndefined();
  });
});

describe('Mark all read: what a press list can prove, and what an answer shows', () => {
  it('an empty press list is no list: only an empty unread box proves it', () => {
    expect(markAllProves({ ids: [] }, [[page([row('c', false)])]])).toBeUndefined();
    expect(markAllProves({ ids: [] }, [[page([])]])).toBe('applied');
  });
  it('BUSY changes nothing, READ_BACK_FIRST is pending, a refusal is failed', () => {
    expect(readAllShown({ outcome: 'done' })).toBe('done');
    expect(readAllShown({ outcome: 'pending' })).toBe('pending');
    expect(readAllShown({ outcome: 'not_sent', code: 'BUSY' })).toBeNull();
    expect(readAllShown({ outcome: 'not_sent', code: 'READ_BACK_FIRST' })).toBe('pending');
    expect(readAllShown({ outcome: 'stale' })).toBeNull();
    expect(readAllShown({ outcome: 'failed', code: 'ACK_FAILED' })).toBe('failed');
    expect(readAllShown({ outcome: 'not_sent', code: 'INPUT_INVALID' })).toBe('failed');
  });
});
