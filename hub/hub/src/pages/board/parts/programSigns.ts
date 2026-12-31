import type { PixelSignName } from '@kit';
import type { TileProgram } from '../embed/catalog';

export const programSigns: Record<TileProgram, PixelSignName> = {
  terminal: 'terminal', display: 'screen', files: 'folder', browser: 'browser',
  code: 'code', sqlite: 'disk', notes: 'book',
};
