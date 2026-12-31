// The geometry of the faces in the one list of Bots and agents. Two sizes only, 20 and 32 px.
//   A Bot    = the head of its figure with its own coloured shape on the glass (botBody.tsx, botShape.ts).
//   An agent = a folder drawn on its own pixels, with its provider's own mark on it, unchanged.
export type FaceSize = 20 | 32;
export type FaceState = 'rest' | 'working' | 'needs' | 'failed';

export const FOLDER: Readonly<Record<FaceSize, { back: string; front: string; light: string }>> = {
  20: { back: 'M0 2h1V1h7v1h1v2h11v3H0z', front: 'M0 6h20v10l-4 4H0z', light: 'M0 6h20v1H0z' },
  32: { back: 'M0 4h2V2h11v2h2v2h17v5H0z', front: 'M0 9h32v17l-6 6H0z', light: 'M0 9h32v1H0z' },
};
/** Where the provider's mark stands: x, y and its width. */
export const MARK_AT: Readonly<Record<FaceSize, readonly [x: number, y: number, size: number]>> = { 20: [4, 7.5, 11.5], 32: [7, 11.5, 18] };
/** The lamp at the top corner: where it stands and how large one of its 8 units is. */
export const LAMP_AT: Readonly<Record<FaceSize, readonly [x: number, y: number, unit: number]>> = { 20: [13, -1, 1], 32: [21, -1, 1.5] };
/** What the lamp shows besides its colour, on 8 x 8 units, so it is told apart without colour too. */
export const LAMP_SIGN: Readonly<Record<Exclude<FaceState, 'rest'>, string>> = {
  working: 'M2 2h4v4H2z',
  needs: 'M3 1h2v4H3zM3 6h2v1H3z',
  failed: 'M2 2h1v1h2V2h1v1H5v2h1v1H5V5H3v1H2V5h1V3H2z',
};
