// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

export const allow: PageAllow = {
  // What the tiles read and press loads with this page: a value the @core barrel exports is part of the Hub's start file.
  'std.deepImport': {
    'Choose.tsx': true,
    'fixtures.ts': true,
    'host.tsx': true,
  },
};
