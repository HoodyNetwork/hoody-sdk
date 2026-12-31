// The terminal draws the panel's head, start and list with its own parts (dockHead.term.tsx, AskPanel's shared markup).
import type * as Web from './PanelParts';

export const freshFaces: typeof Web.freshFaces = () => undefined;
export const PanelFace:typeof Web.PanelFace = () => null as never;
export const PanelHead: typeof Web.PanelHead = () => null as never;
export const PanelEmpty: typeof Web.PanelEmpty = () => null as never;
export const PageLine: typeof Web.PageLine = () => null as never;
export const PanelMode: typeof Web.PanelMode = () => null as never;
