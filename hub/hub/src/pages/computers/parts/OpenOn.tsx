// "Open on <computer>": what can be opened on it, a row a use with its address actions at the row's end. Its own file so
// the terminal draws it its own way (OpenOn.term.tsx: lines of links, each address with its menu); what each use says and
// does is shared (openUses.ts).
import { AnatomySection, Icon, useStrings, type IconName, type SectionState } from '@kit';
import type { UseId } from '../logic';
import strings from '../strings.en.json';
import { useOpenUses, type OpenOnProps } from './openUses';
import { ProgramActions } from './ProgramActions';
import { PressRow, Rows } from './TabA';

const READY: SectionState = { kind: 'ready' };
const USE_ICON: Record<UseId, IconName> = {
  terminal: 'terminal',
  screen: 'display',
  files: 'kit-files',
  browser: 'browser',
  agent: 'agent',
  site: 'link',
  ssh: 'key',
};

/** List what opens on this computer: the row opens it, Copy is beside it, the QR code and the Board are in its menu. */
export function OpenOn(props: OpenOnProps) {
  const { c } = props;
  const t = useStrings(strings);
  const uses = useOpenUses(props);
  return (
    <AnatomySection headingStyle="group" id="uses" title={t('uses.title', { name: c.name })} state={READY} flush>
      <Rows label={t('uses.title', { name: c.name })} across={2}>
        {uses.map((u) => (
          <PressRow
            key={u.id}
            icon={USE_ICON[u.id]}
            name={u.name}
            about={u.body}
            isDisabled={u.isDisabled}
            onPress={u.onPress}
            meta={
              <>
                {u.word}
                {u.mark ? <Icon name={u.mark} size="sm" /> : null}
              </>
            }
            // The address actions sit at the row's end, the same as on Connect: nothing floats over the row, nothing
            // appears or moves on hover (they only brighten), and an open QR keeps its anchor.
            actions={
              u.at ? <ProgramActions c={c} url={u.at.url} what={u.name} reach={u.at.reach} board={{ program: u.at.program, session: u.at.session }} /> : undefined
            }
          />
        ))}
      </Rows>
    </AnatomySection>
  );
}
