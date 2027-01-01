// The terminal keeps its own Home (view.tsx draws this one on a web page only): it never draws this page and has no line under its greeting.
import type * as Web from './Now';

export type Said = Web.Said;

export const useSay: typeof Web.useSay = () => undefined;
export const HomeNow: typeof Web.HomeNow = () => <></>;
export const NowSoon: typeof Web.NowSoon = () => <></>;
export const WaitsPart: typeof Web.WaitsPart = () => <></>;
export const firstOf: typeof Web.firstOf = (places) => places;
