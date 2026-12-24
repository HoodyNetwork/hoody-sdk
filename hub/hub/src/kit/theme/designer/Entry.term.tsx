// The designer's entry in the terminal: the terminal Hub has no AI theme designer (its panel is a web part: a
// top-layer Keep / Discard bar over the web shell's preview), so the row draws nothing whatever the flag, and the
// wiring opens nothing. Nothing else of kit/theme/designer is imported here, so none of it is in the terminal's
// module graph (designer/bundle.test.ts builds the terminal ship bundle and checks its module list). Behaviour
// contract: Entry.scenario.ts (draws nothing; `wiring` ignored).
import type * as Web from './Entry';

export type { DesignerWiring } from './Entry';

export const ThemeDesignerEntry: typeof Web.ThemeDesignerEntry = () => null;

const INERT: ReturnType<typeof Web.designerWiring> = {
  open: () => {
    throw new Error('TERM_UNSUPPORTED: the AI theme designer is not in the terminal Hub');
  },
  preview: () => null,
  keep: () => Promise.resolve('failed'),
};

export const designerWiring: typeof Web.designerWiring = () => INERT;
