// The fixed values of a web page shown inside a card, shared by the frame (WebFrame.tsx) and its terminal sibling.
/** Scripts, forms and popups run in the page's own origin; it can never navigate the Hub. */
export const FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';
/** After this long on screen without a load, the frame says that it still loads. */
export const SLOW_MS = 20_000;
