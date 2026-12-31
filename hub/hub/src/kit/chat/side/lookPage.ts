// A web page that is a file on a computer or in a Bot's store, made ready for the frame that only shows it (FileLook.tsx).
//
// The frame's empty `sandbox` is the first wall: no script, no form, no tab, an origin of its own. This is the second, as for a page
// draft of the Feed (pages/feed/parts/DraftFrame.tsx): a content policy before everything the file says, so that looking at it loads
// nothing from outside; only its own styles and the pictures that are part of its text. And no link of it leads anywhere: the frame
// has no address, so "/about/" would count from the Hub's own and open the Hub's server in it. A place on the same page works.
// Never loosen either.

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
/** Stands where an address stood: a frame without scripts does nothing with it, and it is still a link to the page's own styles. */
const NOWHERE = 'javascript:void 0';
/** A frame filled with `srcdoc` is this document; a place in it is this address with the place's name. */
const HERE = 'about:srcdoc';

/** Every element under `root`, what stands in a template too: a page can draw that without a script. */
const all = (root: Document | DocumentFragment): Element[] =>
  [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.localName === 'template' && 'content' in el ? all((el as HTMLTemplateElement).content) : [])]);

/** What leads somewhere at a press: a link and a part of a picture map, in a drawing too, and in a formula anything with an address. */
const leads = (el: Element): boolean => el.localName === 'a' || el.localName === 'area' || el.namespaceURI === 'http://www.w3.org/1998/Math/MathML';

/** What goes past the policy or past the cleaned links: a `<link>` may reach a server before anything is loaded (preconnect, dns-prefetch;
 *  the policy lets no other kind of it work), a refresh opens an address by itself, and a drawing's animation can write a link's address anew. */
const goes = (el: Element): boolean => el.localName === 'link'
  || (el.localName === 'meta' && el.getAttribute('http-equiv')?.trim().toLowerCase() === 'refresh')
  || /href\s*$/iu.test(el.getAttribute('attributeName') ?? '');

/** The words are read as a document that is never shown and runs nothing. */
export function lookPage(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of all(doc)) {
    if (goes(el)) { el.remove(); continue; }
    // A page written inside the page would be read past all of this: its frame stays empty, as one with an address does.
    el.removeAttribute('srcdoc');
    if (!leads(el)) continue;
    const addresses = [...el.attributes].filter((a) => a.localName === 'href');
    if (addresses.length === 0) continue;
    const to = addresses[0]!.value.trim();
    for (const a of addresses) el.removeAttributeNode(a);
    for (const name of ['target', 'download', 'ping']) el.removeAttribute(name);
    el.setAttribute('href', to === '' || to.startsWith('#') ? HERE + (to || '#') : NOWHERE);
  }
  // eslint-disable-next-line no-restricted-syntax -- read, not written: the words go into the closed frame (FileLook.tsx), never into the page
  const page = doc.documentElement.outerHTML;
  // Before the first byte of the file: a policy later in the text would come after what it must stop.
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="referrer" content="no-referrer">${page}`;
}
