// The Instructions route in the terminal: the view alone. Its page then keeps the screen's height and scrolls inside it;
// a Stack around it would grow to the content and be cut below the screen.
import type * as Web from './InstructionsRoute';
import InstructionsView from './InstructionsView';

/** Instructions as the AI tab's route draws it in the terminal. */
export default function InstructionsRoute(): ReturnType<typeof Web.default> {
  return <InstructionsView />;
}
