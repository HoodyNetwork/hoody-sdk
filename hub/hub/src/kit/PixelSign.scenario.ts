import { loose } from './layouts/scenarioRoute';
import { PixelSign, SignOfLook } from './PixelSign';
import { scenarios } from './scenario-types';

const ONE_PALETTE = 'web only: part of the small picture of a look, and a terminal has one palette and no looks to choose';

export default [
  scenarios('PixelSign', loose(PixelSign), {
    ignored: { size: 'a terminal glyph occupies one cell at every pixel size' },
    unsupported: {},
    cases: [
      {
        name: 'a sign with a terminal glyph is still decorative',
        props: { name: 'mail', size: 22 },
        steps: [],
        expect: { nodes: [{ target: { role: 'img' }, absent: true }] },
      },
    ],
  }),
  scenarios('SignOfLook', loose(SignOfLook), {
    ignored: { name: ONE_PALETTE, size: ONE_PALETTE, x: ONE_PALETTE, y: ONE_PALETTE, width: ONE_PALETTE },
    unsupported: {},
    cases: [
      {
        name: 'a sign inside the picture of a look is decorative',
        props: { name: 'home', size: 24, x: 0, y: 0, width: 24 },
        steps: [],
        expect: { nodes: [{ target: { role: 'img' }, absent: true }] },
      },
    ],
  }),
];
