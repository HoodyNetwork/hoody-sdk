// Projects: several computers that belong together.
import { SCREEN_H, SCREEN_PROMPT, SCREEN_WEB, type Art } from '../shapes';

export const artComputers: Art = {
  size: [83, 44],
  parts: [
    { computer: [0, 0], screen: SCREEN_PROMPT },
    { computer: [46, 0], screen: SCREEN_WEB },
    { computer: [23, 6], screen: SCREEN_H },
  ],
};
