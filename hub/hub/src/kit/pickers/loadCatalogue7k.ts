// Fixture builds load the large model catalogue on demand.
import type * as Catalogue7k from './fixtures/catalogue7k';

/**
 * Fixture builds only (hub:dev, shots, tests): the real chat catalogue, 206 providers and 7,078 models, with the
 * model picker's scenarios. Loaded on demand so the 348 KB fixture never enters a page's chunk; production builds
 * fold the import away (__HUB_FIXTURES__ is false there). Its own module, not a declaration in the kit barrel: a local
 * declaration makes the barrel a real module, which pulls the whole kit into a fixtures build's boot chunk.
 */
export const loadCatalogue7k = (): Promise<typeof Catalogue7k> =>
  __HUB_FIXTURES__ ? import('./fixtures/catalogue7k') : Promise.reject(new Error('fixture builds only'));
