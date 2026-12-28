// The links of a page a model wrote, where that page is only looked at (DraftFrame.tsx).
//
// The page stands in a frame without an address of its own, so "/about/", "about" and even "#contact" would count from the Hub's
// address and lead there, into the frame. The page does not exist anywhere yet: a link in it can only say where it will lead.
//   - A place on the same page works: it is written so that it stays in the frame.
//   - Every other link keeps its look and does nothing: no jump, no step in the browser's history, no tab. While the pointer or the
//     focus is on it, a line beside it says where it leads.
//   - The addresses of other websites are handed back (`web`), for the Hub to offer beside the page: the frame opens nothing.
// The words are read as a document that is never shown and runs nothing; no script and no permission of the frame is needed.

/** Stands where an address stood: a frame without scripts does nothing with it, and it is still a link to the page's own styles. */
const NOWHERE = 'javascript:void 0';
/** A frame filled with `srcdoc` is this document; a place in it is this address with the place's name. */
const HERE = 'about:srcdoc';
const MARK = 'data-hoody-link';
/** The longest address that is written out. */
const SHOWN_MAX = 200;

export interface DraftLinks {
  /** The page, with links that stay in it. */
  html: string;
  /** The addresses of other websites it links to, each once, in the order of the page. */
  web: string[];
}

const webOf = (to: string): string | null => {
  try {
    const url = new URL(to);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
};

/** Every element under `root`, what stands in a template too: a page can draw that without a script. */
const all = (root: Document | DocumentFragment): Element[] =>
  [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.localName === 'template' && 'content' in el ? all((el as HTMLTemplateElement).content) : [])]);

/** What leads somewhere at a press: a link and a part of a picture map, in a drawing too, and in a formula anything with an address. */
const leads = (el: Element): boolean => el.localName === 'a' || el.localName === 'area' || el.namespaceURI === 'http://www.w3.org/1998/Math/MathML';

/** `says` is the line for one address, in the person's language; `web`: it is another website's. */
export function draftLinks(html: string, says: (to: string, web: boolean) => string): DraftLinks {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const web = new Set<string>();
  /** The line of each address, by the words it says. */
  const lines = new Map<string, number>();
  for (const el of all(doc)) {
    if (!leads(el)) continue;
    const addresses = [...el.attributes].filter((a) => a.localName === 'href');
    if (addresses.length === 0) continue;
    const to = addresses[0]!.value.trim();
    for (const a of addresses) el.removeAttributeNode(a);
    for (const name of ['target', 'download', 'ping']) el.removeAttribute(name);
    if (to === '' || to.startsWith('#')) {
      el.setAttribute('href', HERE + (to || '#'));
      continue;
    }
    el.setAttribute('href', NOWHERE);
    const url = webOf(to);
    if (url) web.add(url);
    const line = says(to.length > SHOWN_MAX ? `${to.slice(0, SHOWN_MAX)}…` : to, url !== null);
    if (!lines.has(line)) lines.set(line, lines.size + 1);
    el.setAttribute(MARK, String(lines.get(line)));
    el.setAttribute('aria-describedby', `hoody-link-${lines.get(line)}`);
  }
  if (lines.size > 0) {
    const style = doc.createElement('style');
    // Kept out of the page's own rules (`all`), drawn over it, and in the system's two colours: it is the frame's, not the page's.
    const look = '[id^="hoody-link-"]{all:initial;display:none;position:fixed;inset:auto auto 0 0;z-index:2147483647;pointer-events:none;max-inline-size:100%;box-sizing:border-box;padding:.3em .6em;font:small/1.4 system-ui,sans-serif;overflow-wrap:anywhere;background:CanvasText;color:Canvas}';
    // One line at a time: the link under the pointer, else the one with the focus.
    const free = 'body:not(:has(:any-link:hover))';
    const shown = [...lines.values()].map((n) => `body:has([${MARK}="${n}"]:hover) #hoody-link-${n},${free}:has([${MARK}="${n}"]:focus) #hoody-link-${n}{display:block}`).join('');
    // Right at its link, for the foot of the frame can be out of sight; at the foot where a browser cannot place it so.
    const near = `@supports (position-area:block-end){[${MARK}]:hover,${free} [${MARK}]:focus{anchor-name:--hoody-link}[id^="hoody-link-"]{inset:auto;margin-block:.3em;position-anchor:--hoody-link;position-area:block-end span-inline-end;position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline}}`;
    style.textContent = look + shown + near;
    doc.body.append(style, ...[...lines].map(([line, n]) => {
      const el = doc.createElement('div');
      el.id = `hoody-link-${n}`;
      el.dir = 'auto';
      el.textContent = line;
      return el;
    }));
  }
  // eslint-disable-next-line no-restricted-syntax -- read, not written: the words go into the closed frame (DraftFrame.tsx), never into the page
  return { html: doc.documentElement.outerHTML, web: [...web] };
}
