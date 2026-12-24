// For tests: what a part of the page says, line by line, as a person reads it.
const INLINE = new Set(['SPAN', 'BDI', 'B', 'STRONG', 'A', 'SMALL', 'EM', 'I', 'BUTTON']);
const clean = (s: string) => s.replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();

/** Every line drawn: the inline text of each block; a value has its label before it ("Short by: $1.20"). */
export function linesOf(root: Element): string[] {
  const out: string[] = [];
  const inline = (n: Node): string =>
    n.nodeType === 3 ? (n.textContent ?? '') : n.nodeType === 1 && INLINE.has((n as Element).tagName) ? [...n.childNodes].map(inline).join('') : ' ';
  const walk = (el: Element) => {
    const own = clean([...el.childNodes].map(inline).join(' '));
    if (own) {
      const label = el.tagName === 'DD' ? clean(el.parentElement?.querySelector('dt')?.textContent ?? '') : '';
      out.push(label ? `${label}: ${own}` : own);
    }
    const deep = (x: Element) => { for (const c of x.children) { if (INLINE.has(c.tagName)) deep(c); else walk(c); } };
    deep(el);
  };
  walk(root);
  return out;
}

/** The lines that carry an amount, dates left out (a fixture's dates move with the day). */
export const moneyLinesOf = (root: Element): string[] =>
  linesOf(root).filter((l) => /\$\d/.test(l)).map((l) => l.replace(/[A-Z][a-z]{2} \d{1,2}, \d{4}/g, '<date>'));
