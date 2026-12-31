// The terminal keeps the section switch above the current screen.
import type * as Web from './SectionStrip';

export const useSectionSlot: typeof Web.useSectionSlot = () => null;
export const SectionStrip: typeof Web.SectionStrip = ({ chooser, children }) => <>{chooser}{children}</>;
