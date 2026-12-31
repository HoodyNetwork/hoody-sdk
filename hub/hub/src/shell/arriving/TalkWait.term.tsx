// The terminal draws no layer over a page: a talk there says itself that it is being read.
import type * as Web from './TalkWait';

export const useTalkFills: typeof Web.useTalkFills = () => false;
export const nameShown: typeof Web.nameShown = () => null;
export const useKnownTalk: typeof Web.useKnownTalk = () => null;
export const TalkWait: typeof Web.TalkWait = () => null as never;
export const RouteTalkWait: typeof Web.RouteTalkWait = () => null;
export const TalkWaits: typeof Web.TalkWaits = ({ children }) => <>{children}</>;
