// The links of a page draft that is looked at in the Hub (parts/draftLinks.ts): none leads to the Hub's own address, a place on the
// same page works, every other one says where it leads. How a browser takes them is in draftLinks.spec.ts.
import { describe, expect, it } from 'vitest';
import { draftLinks } from './parts/draftLinks';

const says = (to: string, web: boolean) => `${web ? 'web' : 'own'}: ${to}`;
const read = (html: string) => {
  const { html: out, web } = draftLinks(html, says);
  const doc = new DOMParser().parseFromString(out, 'text/html');
  const line = (el: Element) => doc.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? null;
  return { doc, web, line, out };
};
const one = (attrs: string) => {
  const r = read(`<a id="l" ${attrs}>x</a>`);
  const el = r.doc.getElementById('l')!;
  return { href: el.getAttribute('href'), says: r.line(el), web: r.web, el };
};

describe('one link', () => {
  it.each([
    ['/about/', 'own: /about/', []],
    ['about', 'own: about', []],
    ['../index.html#top', 'own: ../index.html#top', []],
    ['?page=2', 'own: ?page=2', []],
    ['//cdn.example.com/x', 'own: //cdn.example.com/x', []],
    ['mailto:hello@example.com', 'own: mailto:hello@example.com', []],
    ['javascript:alert(1)', 'own: javascript:alert(1)', []],
    ['https://example.com/a?b=1', 'web: https://example.com/a?b=1', ['https://example.com/a?b=1']],
  ])('%s does nothing and says where it leads', (to, line, web) => {
    expect(one(`href="${to}"`)).toMatchObject({ href: 'javascript:void 0', says: line, web });
  });
  it.each([['#x', 'about:srcdoc#x'], ['#', 'about:srcdoc#'], ['', 'about:srcdoc#'], [' #über ', 'about:srcdoc#über']])('"%s" stays in the frame', (to, href) => {
    expect(one(`href="${to}"`)).toMatchObject({ href, says: null, web: [] });
  });
  it('opens nowhere else and loads nothing down; without an address it is left as it is', () => {
    const { el } = one('href="/a.zip" target="_blank" download="a" ping="https://example.com/"');
    expect([...el.attributes].map((a) => a.name).sort()).toEqual(['aria-describedby', 'data-hoody-link', 'href', 'id']);
    expect(one('name="x"')).toMatchObject({ href: null, says: null });
  });
});

describe('a whole page', () => {
  it('finds a picture map, a drawing, and what a template draws', () => {
    const { doc, web } = read('<map><area href="/area/"></map><svg><a xlink:href="/svg/"><use href="#icon"/></a></svg><div><template shadowrootmode="open"><a href="/deep/">d</a></template></div>');
    expect(web).toEqual([]);
    expect(doc.querySelector('area')!.getAttribute('href')).toBe('javascript:void 0');
    expect(doc.querySelector('svg a')!.outerHTML).not.toContain('/svg/');
    expect(doc.querySelector('use')!.getAttribute('href')).toBe('#icon');
    expect(doc.querySelector('template')!.innerHTML).not.toContain('/deep/');
  });
  it('one line for one address, and every website once', () => {
    const { doc, web } = read('<a href="/a/">1</a><a href="/a/">2</a><a href="https://a.example/">3</a><a href="https://a.example">4</a>');
    expect(doc.querySelectorAll('[id^="hoody-link-"]')).toHaveLength(3);
    expect(web).toEqual(['https://a.example/']);
  });
  it('an address is words, never markup, and a very long one is cut', () => {
    const { doc } = read(`<a href="/&lt;b&gt;x&lt;/b&gt;">1</a><a href="/${'y'.repeat(500)}">2</a>`);
    const lines = [...doc.querySelectorAll('[id^="hoody-link-"]')];
    expect(lines[0]!.innerHTML).toBe('own: /&lt;b&gt;x&lt;/b&gt;');
    expect(lines[1]!.textContent!.length).toBeLessThan(220);
  });
  it('the page itself stays: its head, its styles, the attributes of its body; without links nothing is added', () => {
    const { out } = read('<!doctype html><html lang="de"><head><title>T</title><style>h1{color:red}</style></head><body class="b"><h1>H</h1></body></html>');
    expect(out).toBe('<html lang="de"><head><title>T</title><style>h1{color:red}</style></head><body class="b"><h1>H</h1></body></html>');
  });
});
