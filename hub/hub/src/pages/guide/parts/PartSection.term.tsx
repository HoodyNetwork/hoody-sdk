// A part of the reference in the terminal: the kit's section in the one long page.
import { AnatomySection } from '@kit';
import type Web from './PartSection';

const PartSection: typeof Web = ({ id, title, lede, actions, state, note, children }) => (
  <AnatomySection id={`guide-${id}`} headingStyle="feature" title={title} description={lede} actions={actions} state={state} note={note}>
    {children}
  </AnatomySection>
);
export default PartSection;
