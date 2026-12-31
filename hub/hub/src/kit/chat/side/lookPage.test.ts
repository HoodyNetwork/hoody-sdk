// A web page file shown beside a talk (lookPage.ts): the policy stands before all of it, and no link of it leads to the Hub's address.
import { describe, expect, it } from 'vitest';
import { lookPage } from './lookPage';

const read = (html: string) => new DOMParser().parseFromString(lookPage(html), 'text/html');
const href = (attrs: string) => read(`<a id="l" ${attrs}>x</a>`).getElementById('l')!;

describe('a web page file in its frame', () => {
  it('the policy comes before the first byte of the file, and lets nothing be loaded from outside', () => {
    const out = lookPage('<html><head><meta http-equiv="Content-Security-Policy" content="default-src *"><link rel="stylesheet" href="https://example.com/a.css"></head><body><img src="https://example.com/a.png"></body></html>');
    expect(out.startsWith('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; ')).toBe(true);
    expect(out.indexOf("default-src 'none'")).toBeLessThan(out.indexOf('example.com'));
    const policy = /content="([^"]+)"/.exec(out)![1]!;
    expect(policy).not.toMatch(/https?:|\*|script-src|connect-src|frame-src/);
    expect(policy).toContain('img-src data:');
  });

  it.each(['/about/', 'about', '../index.html#top', '?page=2', '//cdn.example.com/x', 'mailto:hello@example.com', 'https://example.com/a'])('%s leads nowhere', (to) => {
    expect(href(`href="${to}" target="_self" download="a" ping="https://example.com/"`).outerHTML).toBe('<a id="l" href="javascript:void 0">x</a>');
  });

  it.each([['#x', 'about:srcdoc#x'], ['', 'about:srcdoc#'], [' #über ', 'about:srcdoc#über']])('"%s" stays in the frame', (to, there) => {
    expect(href(`href="${to}"`).getAttribute('href')).toBe(there);
  });

  it('also in a picture map, a drawing and a template; a name without an address is left as it is', () => {
    const doc = read('<map><area id="m" href="/a"></map><svg><a id="s" xlink:href="/b"><text>x</text></a></svg><template><a href="/c">x</a></template><a id="n" name="x">x</a>');
    for (const id of ['m', 's']) expect([...doc.getElementById(id)!.attributes].filter((a) => a.localName === 'href').map((a) => a.value)).toEqual(['javascript:void 0']);
    expect(doc.querySelector('template')!.content.querySelector('a')!.getAttribute('href')).toBe('javascript:void 0');
    expect(doc.getElementById('n')!.hasAttribute('href')).toBe(false);
  });

  it.each([
    ['a link that reaches a server early', '<link rel="preconnect" href="https://example.com"><link rel="dns-prefetch" href="//example.com">', 'link'],
    ['a link in a template', '<template><link rel="preconnect" href="https://example.com"></template>', 'link'],
    ['a refresh', '<meta http-equiv=" Refresh" content="0;url=https://example.com/">', 'meta[content*="example"]'],
    ['an animation of an address', '<svg><a href="#x"><set attributeName="href" to="https://example.com/"/><animate attributeName="xlink:href " values="https://example.com/"/><text>x</text></a></svg>', 'set, animate'],
    ['a page inside the page', '<iframe srcdoc="<a href=https://example.com/>x</a>"></iframe>', '[srcdoc]'],
  ])('%s is taken out', (_, html, what) => {
    expect(new DOMParser().parseFromString(html, 'text/html').documentElement.outerHTML).toContain('example.com');
    expect(read(html).querySelector(what)).toBeNull();
    expect(lookPage(html)).not.toContain('example.com');
  });

  it('a drawing keeps its other movements', () => {
    expect(read('<svg><circle r="2"><animate attributeName="r" to="9"/></circle></svg>').querySelector('animate')).not.toBeNull();
  });

  it('keeps the words and the own styles of the page', () => {
    const doc = read('<style>p{color:red}</style><p>Hello &lt;b&gt;</p>');
    expect(doc.querySelector('p')!.textContent).toBe('Hello <b>');
    expect(doc.querySelector('style')!.textContent).toBe('p{color:red}');
  });
});
