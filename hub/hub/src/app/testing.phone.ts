// Page tests on a phone's width.

/** Every width query answers for 390 px. Undone by what it returns. */
export function onAPhone(): () => void {
  const real = window.matchMedia;
  window.matchMedia = ((q: string) => {
    const px = /(\d+(?:\.\d+)?)px/.exec(q);
    const narrow = /max-width|width\s*</.test(q);
    const matches = px && /width/.test(q) ? (narrow ? 390 <= Number(px[1]) : 390 >= Number(px[1])) : real.call(window, q).matches;
    return { matches, media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
  return () => { window.matchMedia = real; };
}
