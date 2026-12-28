// The Bot looks over an edge and has both hands on it: what stands under the edge is what it holds. The edge runs along
// row 26, so the picture stands two pixels down into the card below it.
import type { Art } from '../shapes';

export const artBotPeek: Art = {
  size: [45, 28],
  parts: [
    { tone: 'case', d: 'M10 4H33V3H34V2H35V1H36V26H9V5H10Z' },
    { tone: 'top', d: 'M14 0H36V1H35V2H34V3H33V4H11V3H12V2H13V1H14Z' },
    { tone: 'screen', d: 'M11 5H30V6H31V25H30V26H11V25H10V6H11Z' },
    { tone: 'lit', d: 'M13 7H16V13H25V16H28V20H25V23H16V20H25V16H16V20H13Z', move: 'blink' },
    { tone: 'lit', d: 'M14 15H27V17H14Z', move: 'shut' },
    { tone: 'case', d: 'M9 14H6V15H5V22H8V17H9ZM36 14H39V15H40V22H37V17H36Z' },
    { tone: 'pale', d: 'M4 21H8V22H9V27H8V28H4V27H3V22H4ZM37 21H41V22H42V27H41V28H37V27H36V22H37Z' },
    { tone: 'case', d: '5 25 1 3 7 25 1 3 38 25 1 3 40 25 1 3' },
  ],
};
