// Links in words somebody else wrote (a Bot, a model, a mail, a file, a reply of support), wherever the Hub shows them: none may lead
// to the Hub's own address. "/about/" in such a text belongs to a website the text is about; in the Hub it would open the Hub's own
// server. A web address is a link to a new tab, every other one is words.
//
// Pages with an address of their own (a program, a website, a note: a frame with `src`) are not here: their links count from it.
// An email's formatted view is one too; the mail server takes every link out of it that is not http, https or mailto.
// The Hub fills two frames with words itself, each behind an empty sandbox and a content policy, with links that lead nowhere: a page
// draft (pages/feed/draftLinks.test.ts) and a web page that is a file, beside a talk (kit/chat/side/lookPage.test.ts).
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { MailFrame, MarkdownViewer, Prose, autolink } from '@kit';

const WEB = 'https://example.com/a';
const OTHERS = ['/about/', 'about', '#x', 'mailto:hello@example.com'];
const markdown = [...OTHERS, WEB].map((to) => `[words](${to})`).join(' and ');
const bare = [...OTHERS, WEB].join(' and ');
const html = [...OTHERS, WEB].map((to) => `<a href="${to}">words</a>`).join(' and ');

afterEach(cleanup);

describe('only a web address is a link, and it opens beside the Hub', () => {
  it.each<[string, (text: string) => ReactNode]>([
    ['an answer of a Bot or a model, a task report, a text draft', (text) => <Prose text={text} />],
    ['a Markdown file', (text) => <MarkdownViewer label="notes.md" source={text} />],
    ['a reply of support', (text) => <p>{autolink(text)}</p>],
    ['the text of an email', (text) => <MailFrame plain mint={() => Promise.reject(new Error('not asked'))} title="Mail" text={text} />],
  ])('%s', async (_place, draw) => {
    let found = 0;
    for (const text of [markdown, bare, html]) {
      const { container, unmount } = render(<>{draw(text)}</>);
      // Markdown is drawn a moment later (its own chunk). Markup in it stands there as words.
      await waitFor(() => expect(container.textContent).toMatch(/words|example\.com/), { timeout: 10_000 });
      const links = [...container.querySelectorAll('a')];
      found += links.length;
      for (const a of links) {
        expect(a.getAttribute('href')).toMatch(/^https:\/\/example\.com\/a/);
        expect(a.getAttribute('target')).toBe('_blank');
      }
      expect(container.querySelector('iframe')).toBeNull();
      unmount();
    }
    // The web address is a link in at least one of them, so the rule above was asked of something.
    expect(found).toBeGreaterThan(0);
  });
});

it('no other place fills a frame with words, or puts foreign markup into the page', () => {
  const src = join(__dirname, '..');
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/'))
    .filter((f) => /\.tsx?$/.test(f) && !/\.(test|spec|gen|scenario)\./.test(f) && !f.startsWith('term/'));
  const having = (what: RegExp) => files.filter((f) => what.test(readFileSync(join(src, f), 'utf8')));
  expect(having(/\bsrcDoc=|\.srcdoc\b|setAttribute\('srcdoc'/).sort()).toEqual(['kit/chat/side/FileLook.tsx', 'pages/feed/parts/DraftFrame.tsx']);
  // The file's page goes into its frame only through lookPage, and the frame has no right at all.
  const look = readFileSync(join(src, 'kit/chat/side/FileLook.tsx'), 'utf8');
  expect(look.match(/<iframe\b[^>]*>/g)).toEqual([expect.stringMatching(/ sandbox="" .* srcDoc=\{page\} \/>$/)]);
  expect(look).toContain('const page = useMemo(() => lookPage(text), [text]);');
  expect(having(/dangerouslySetInnerHTML=|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\(|document\.write\(/)).toEqual([]);
});
