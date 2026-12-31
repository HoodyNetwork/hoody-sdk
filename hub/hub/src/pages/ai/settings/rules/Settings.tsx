// Settings → Rules & hooks: the checked rules and the hooks, for ONE place chosen in the bar above both (Place.tsx;
// a bar inside the rules would silently move the hooks with a folder picked there). They share the place because the settings
// chat serves one place at a time. Beside the bar, one press leads to Pause and Stop at the foot of the page (safety.tsx), so
// they are in reach without a scroll. Then the computer's files, folders & accounts switches (Features.tsx, not per place) and the
// folder path rules of the place shown (Where.tsx), under the same one provider: no second settings session.
import type { Target } from '@core';
import { focusSection, Stack } from '@kit';
import AgentFeatures from './Features';
import { HooksSection } from './Hooks';
import { PlaceBar, PlaceProvider, usePlace } from './Place';
import { RulesSection } from './Rules';
import sc from './Sentence.module.css';
import WhereAgentsWork from './Where';

/** The Pause and Stop section's anchor (safety.tsx). */
const EMERGENCY = 'ai-emergency';

export function RulesAndHooks({ computer, target, realm }: { computer: string; target: Target; realm: string }) {
  return (
    <PlaceProvider key={`${target.container.id}\u0000${realm}`} target={target} realm={realm}>
      <Stack gap={2}>
        <PlaceBar computer={computer} shared onJump={() => { focusSection(EMERGENCY); }} />
      </Stack>
      <RulesSection target={target} realm={realm} />
      <HooksSection computer={computer} />
      {/* Each in a box of its own: two kit sections side by side draw a line between them, over this look's card edge. */}
      <div><AgentFeatures target={target} realm={realm} selfTrust={false} /></div>
      <div className={sc.box}><PlaceWhere /></div>
    </PlaceProvider>
  );
}

/** The folder path rules of the place the bar shows: One folder's own; nothing for This realm, or while no folder is chosen. */
function PlaceWhere() {
  const { target, realm, at } = usePlace();
  return <WhereAgentsWork target={target} realm={realm} folder={at?.cwd ?? null} />;
}
