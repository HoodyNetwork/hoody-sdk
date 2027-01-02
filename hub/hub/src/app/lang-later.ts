// What a page's strings.en.json waits on in a built Hub (vite.config.mts hubLanguages), where a translation comes in two
// parts: the texts of the first drawing are there before anything runs (app/lang-boot.ts), and the other pages' texts are
// waited for here, by the code that reads them and by nothing else. In English there is nothing to wait for.
// The build gives this module a file of its own: a module beside it would wait too.
import { pageTables } from './lang-boot';

export { localized } from '@kit/lang';

await pageTables;
