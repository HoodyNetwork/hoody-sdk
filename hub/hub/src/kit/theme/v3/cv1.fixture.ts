// Tests only: a cv 1 catalogue and its migration to cv 2, handed to the reader through its catalogue-set argument so
// the parse -> source walk -> migrate -> strict read order is exercised, over two steps (cv 1 to 2, cv 2 to 3). No built module
// imports this file (SHIPPED in catalogue.ts holds cv 2 and 3). cv 1 names programs.running-list `programs.list`, has a
// home.legacy-tip block and a `hero` shell region, and lacks computers.tab-run and the programs ports view.
import { ALL, blocks, CURRENT, CV2, D, FROM_CV2, PAGE_SPECS, REGION_IDS, type BlockSpec, type Catalogue, type CatalogueSet, type Migration, type PageSpec } from './catalogue';

const renameBack = (b: BlockSpec): BlockSpec => (b.id === 'programs.running-list' ? { ...b, id: 'programs.list' } : b);
const programs = PAGE_SPECS.programs!;
const CV1_PROGRAMS: PageSpec = {
  ...programs,
  views: { running: programs.views.running!, apps: programs.views.apps! },
  route: { ...programs.route!, values: { running: null, apps: 'apps' } },
};
export const CV1: Catalogue = {
  ...CV2,
  cv: 1,
  regionIds: [...REGION_IDS, 'hero'],
  pages: { ...PAGE_SPECS, programs: CV1_PROGRAMS },
  blocksByPage: {
    home: [...CV2.blocksByPage.home!, ...blocks('home', [['legacy-tip', D, 'cards', 's', ALL]])],
    programs: CV2.blocksByPage.programs!.map(renameBack),
    computers: CV2.blocksByPage.computers!.filter((b) => b.id !== 'computers.tab-run'),
  },
};
export const CV1_MIGRATIONS: readonly Migration[] = [{ from: 1, renameBlocks: { 'programs.list': 'programs.running-list' }, removedBlocks: ['home.legacy-tip'], removedRegions: ['hero'] }, FROM_CV2];
export const WITH_CV1: CatalogueSet = { catalogues: { 1: CV1, 2: CV2, [CURRENT.cv]: CURRENT }, migrations: CV1_MIGRATIONS };
