// The browser half of sampleStart.ts: the text of the page's own block, or none. A page that people walk through carries it in
// its HTML; the terminal has no page (sampleBlock.web.term.ts).

/** The text of <script id="hub-sample">; undefined where the page has none (and in a test without a document). */
export const sampleBlock = (): string | null | undefined => (typeof document === 'undefined' ? undefined : document.getElementById('hub-sample')?.textContent);
