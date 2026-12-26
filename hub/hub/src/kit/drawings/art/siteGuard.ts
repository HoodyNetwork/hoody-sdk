// Site Guard: a guard in a peaked cap, behind a shield that speaks up.
import { ARM, WORKER, type Art } from '../shapes';

export const artSiteGuard: Art = {
  size: [48, 48],
  bright: true,
  parts: [
    { at: [0, 9], of: WORKER },
    { at: [0, 9], of: ARM },
    { tone: 'lit', d: '14 26 4 6 23 26 4 6' },
    { tone: 'top', d: '13 7 21 1' },
    { tone: 'case', d: '11 8 25 4 13 12 22 3' },
    { tone: 'screen', d: '20 7 6 5 8 14 25 2 9 16 23 1' },
    { tone: 'green', d: '13 12 22 2 21 8 4 2 22 10 2 1' },
    { tone: 'case', d: 'M29 22H47V35H46V37H45V39H44V40H43V41H42V42H41V43H40V44H36V43H35V42H34V41H33V40H32V39H31V37H30V35H29Z', once: 'lift' },
    { tone: 'green', d: 'M31 24H45V34H44V36H43V38H42V39H41V40H40V41H39V42H37V41H36V40H35V39H34V38H33V36H32V34H31Z', once: 'lift' },
    { tone: 'screen', d: '37 27 2 7 37 36 2 2', once: 'lift' },
  ],
};
