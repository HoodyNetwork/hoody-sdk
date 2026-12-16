// The Instructions route of the AI tab: the view in a Stack, so on a phone the editor takes its content height below
// both tab bars (InstructionsRoute.term.tsx draws the view alone).
import { Stack } from '@kit';
import InstructionsView from './InstructionsView';

/** Instructions as the AI tab's route draws it. */
export default function InstructionsRoute() {
  return <Stack><InstructionsView /></Stack>;
}
