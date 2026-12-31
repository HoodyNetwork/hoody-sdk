import { hostEnv } from '@core';
import type * as Web from './exportHost';
import { localWriter } from './exportJob';

export const canSave: typeof Web.canSave = false;
export const copyLimit: typeof Web.copyLimit = 64 * 1024;
export const copyAll: typeof Web.copyAll = async text => hostEnv().clipboard?.write(text) === true;
export const writer: typeof Web.writer = localWriter;
export const download: typeof Web.download = () => { throw new Error('No file host'); };
