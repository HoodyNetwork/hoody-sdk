// The terminal draws the Files page as one list, without a folder panel beside it: no folder is read for one.
import type * as Web from './FolderTree';

const NONE: ReturnType<typeof Web.useFolderTree> = { shown: false, hide: () => undefined, actions: [] };
export const useFolderTree: typeof Web.useFolderTree = () => NONE;
export const BesideTree: typeof Web.BesideTree = ({ children }) => <>{children}</>;
