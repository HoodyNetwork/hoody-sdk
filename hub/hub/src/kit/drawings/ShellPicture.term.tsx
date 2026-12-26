// ShellPicture in the terminal: nothing, and its drawings are never asked for. The words beside it say the same.
import type * as Web from './ShellPicture';
export type { ShellPictureKind, ShellPictureProps } from './ShellPicture';

/** Terminal ShellPicture — draws nothing: the words beside the picture say the same. */
export const ShellPicture: typeof Web.ShellPicture = () => <></>;
